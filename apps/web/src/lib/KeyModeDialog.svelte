<script lang="ts" module>
  import type { KeyModeOptions, KeyModeSegment } from "./keyMode";

  /** 바꿔 보면 어떻게 되는지 (창에 미리 보여 준다) */
  export interface KeyModeCheck {
    /** 범위 안 음 수 (타악기 뺀) */
    readonly count: number;
    /** 바뀌는 음 수 */
    readonly changed: number;
    readonly outOfScale: number;
    readonly unisons: number;
    /** 0~127을 넘는 음 (있으면 적용을 막는다) */
    readonly invalid: number;
    /** 뺀 타악기 트랙 수 */
    readonly percussion: number;
    /** 구간마다 음계 안 음 비율 */
    readonly shares: readonly (number | undefined)[];
    readonly folded: number;
    readonly timbre: number;
    readonly timbreKnown: boolean;
    readonly tabMissing: number;
    /** 글자 수 한도를 새로 넘는 트랙 이름 */
    readonly overLimit: readonly string[];
  }
  export type { KeyModeOptions, KeyModeSegment };
</script>

<script lang="ts">
  import { fifthsOf, otherMode, parseBarList, type BarRange, type KeyMode, type MinorKind } from "@mmlce/core";
  import ApplyScope from "./ApplyScope.svelte";
  import { initialLoopMode } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";
  import { LOW_SHARE } from "./keyMode";
  import type { TransposeScope } from "./TransposeDialog.svelte";

  /**
   * 장조·단조 바꾸기 (실험실): 으뜸음은 그대로 두고 장조 곡을 같은 으뜸음 단조로, 단조 곡을 장조로 바꾼다.
   * 범위·마디 칸은 조표에 맞추기·조옮김 창과 같다. 지금 조는 음으로 추정해 채우고(조표가 있으면 그 조표 둘 가운데) 사용자가 고친다.
   * 적용하면 바뀐 음을 고른 채로 창을 닫는다. 실행 취소 한 칸 (음과 조표가 함께)
   */
  interface Props {
    scopes: readonly { readonly id: TransposeScope; readonly label: string }[];
    initialScope: TransposeScope;
    /** 반복 구간이 걸친 마디 [첫, 끝]. 반복 구간이 없으면 undefined */
    loopBars?: BarRange | undefined;
    segmentsFor: (scope: TransposeScope, bars: readonly BarRange[] | undefined) => readonly KeyModeSegment[];
    check: (scope: TransposeScope, bars: readonly BarRange[] | undefined, segments: readonly KeyModeSegment[], options: KeyModeOptions) => KeyModeCheck;
    onapply: (scope: TransposeScope, bars: readonly BarRange[] | undefined, segments: readonly KeyModeSegment[], options: KeyModeOptions) => void;
    onclose: () => void;
  }

  let { scopes, initialScope, loopBars, segmentsFor, check, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let scope = $state<TransposeScope>(initialScope);
  // svelte-ignore state_referenced_locally
  let barMode = $state<"all" | "loop" | "typed">(initialLoopMode(loopBars, scopes));
  let barText = $state("");
  const typedBars = $derived(parseBarList(barText));
  const bars = $derived<readonly BarRange[] | undefined>(
    scope === "selection" || barMode === "all" ? undefined : barMode === "loop" ? (loopBars ? [loopBars] : []) : (typedBars ?? []),
  );
  const barSpan = (b: readonly [number, number]) => (b[0] === b[1] ? `${b[0]}` : `${b[0]}-${b[1]}`);
  /** 적용 버튼 옆에 적을 마디 */
  const barsLabel = $derived(scope === "selection" ? undefined : barMode === "all" ? "all" : barMode === "loop" ? (loopBars ? barSpan(loopBars) : "") : typedBars ? barText.trim() : "");

  const segments = $derived(segmentsFor(scope, bars));
  /** 사용자가 고친 으뜸음 (구간 시작 자리 → 음 번호 % 12). 고치지 않은 구간은 추정 그대로 */
  let picked = $state<Record<string, number>>({});
  let chosenMode = $state<KeyMode | undefined>(undefined);
  let minorKind = $state<MinorKind>("natural");
  let withKeys = $state(true);
  const segKey = (s: KeyModeSegment) => `${s.at.n}/${s.at.d}`;
  const mode = $derived<KeyMode>(chosenMode ?? segments[0]?.guess.mode ?? "major");
  const tonics = $derived(segments.map((s) => picked[segKey(s)] ?? s.guess.tonic));
  const options = $derived<KeyModeOptions>({ mode, minorKind, tonics, withKeys: scope === "song" && withKeys });
  const result = $derived(check(scope, bars, segments, options));
  const target = $derived(otherMode(mode));

  // 음 이름: 그 조의 조표가 내림표면 ♭, 아니면 #으로 적는다 (이벤트 줄 조 이름과 같은 영문 음 이름)
  const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
  const pitchName = (pc: number, tonic: number, m: KeyMode) => (fifthsOf(tonic, m) < 0 ? FLAT : SHARP)[((pc % 12) + 12) % 12]!;
  const keyName = (tonic: number, m: KeyMode) => t(m === "major" ? "ui.keyModeMajorName" : "ui.keyModeMinorName", { name: pitchName(tonic, tonic, m) });
  /** 고른 종류에서 바뀌는 음 (첫 구간 으뜸음으로): "E → E♭, A → A♭, B → B♭" */
  const moves = $derived.by(() => {
    const tonic = tonics[0] ?? 0;
    const from = mode === "major" ? { natural: [4, 9, 11], harmonic: [4, 9], melodic: [4] }[minorKind] : [3, 8, 10];
    const step = mode === "major" ? -1 : 1;
    return from.map((d) => `${pitchName(tonic + d, tonic, mode)} → ${pitchName(tonic + d + step, tonic, target)}`).join(", ");
  });
  const percent = (x: number | undefined) => (x === undefined ? "-" : `${Math.round(x * 100)}`);

  function setTonic(s: KeyModeSegment, value: string) {
    picked = { ...picked, [segKey(s)]: Number(value) };
  }

  $effect(() => {
    dialog.showModal();
  });

  const canApply = $derived(result.changed > 0 && result.invalid === 0);
  function apply() {
    if (!canApply) return;
    onapply(scope, bars, segments, options);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.keyMode")}</h2>
  <div class="row">
    {#each scopes as s (s.id)}
      <label><input type="radio" name="scope" value={s.id} bind:group={scope} /> {s.label}</label>
    {/each}
  </div>
  {#if scope !== "selection"}
    <div class="row">
      <span>{t("ui.volumeBars")}</span>
      <label><input type="radio" name="bars" value="all" bind:group={barMode} /> {t("ui.volumeBarsAll")}</label>
      <label title={loopBars ? undefined : t("ui.volumeBarsNoLoop")}>
        <input type="radio" name="bars" value="loop" bind:group={barMode} disabled={!loopBars} />
        {loopBars ? t("ui.volumeBarsLoop", { bars: barSpan(loopBars) }) : t("ui.volumeBarsLoopNone")}
      </label>
      <label><input type="radio" name="bars" value="typed" bind:group={barMode} /> {t("ui.volumeBarsTyped")}</label>
      {#if barMode === "typed"}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="bars" type="text" inputmode="text" autofocus placeholder={t("ui.volumeBarsPlaceholder")} bind:value={barText} aria-label={t("ui.volumeBarsTyped")} />
      {/if}
    </div>
    {#if barMode === "typed" && barText.trim() !== "" && !typedBars}
      <p class="msg-error">{t("ui.volumeBarsInvalid")}</p>
    {:else if barMode !== "all"}
      <p class="muted small">{t("ui.keyModeBarsHelp")}</p>
    {/if}
  {/if}

  <div class="row">
    <span>{t("ui.keyModeCurrent")}</span>
    <label><input type="radio" name="mode" value="major" checked={mode === "major"} onchange={() => (chosenMode = "major")} /> {t("ui.keyModeMajor")}</label>
    <label><input type="radio" name="mode" value="minor" checked={mode === "minor"} onchange={() => (chosenMode = "minor")} /> {t("ui.keyModeMinor")}</label>
  </div>
  {#each segments as s, i (segKey(s))}
    <div class="seg">
      {#if segments.length > 1}<span class="muted">{t("ui.keyModeBars", { bars: barSpan(s.bars) })}</span>{/if}
      <select value={String(tonics[i])} onchange={(e) => setTonic(s, e.currentTarget.value)} aria-label={t("ui.keyModeCurrent")}>
        {#each [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as pc (pc)}
          <option value={String(pc)}>{keyName(pc, mode)}</option>
        {/each}
      </select>
      <span class="muted small">{s.fromKey ? t("ui.keyModeFromKey") : t("ui.keyModeGuessed")} · {t("ui.keyModeShare", { percent: percent(result.shares[i]) })}</span>
      <span>→ {keyName(tonics[i] ?? 0, target)}</span>
    </div>
    {#if (result.shares[i] ?? 1) < LOW_SHARE}
      <p class="msg-warn small">{t("ui.keyModeShareLow", { percent: percent(result.shares[i]) })}</p>
    {/if}
    {#if s.alt && picked[segKey(s)] === undefined && chosenMode === undefined}
      <p class="muted small">{t("ui.keyModeAlt", { key: keyName(s.alt.tonic, s.alt.mode) })}</p>
    {/if}
  {/each}

  {#if mode === "major"}
    <div class="row">
      <span>{t("ui.keyModeKind")}</span>
      <label><input type="radio" name="kind" value="natural" bind:group={minorKind} /> {t("ui.keyModeNatural")}</label>
      <label><input type="radio" name="kind" value="harmonic" bind:group={minorKind} /> {t("ui.keyModeHarmonic")}</label>
      <label><input type="radio" name="kind" value="melodic" bind:group={minorKind} /> {t("ui.keyModeMelodic")}</label>
    </div>
    {#if minorKind !== "natural"}
      <p class="muted small">{t("ui.keyModeRaisedHelp")}</p>
    {/if}
  {/if}
  {#if segments.length > 0}
    <p class="small">{moves}</p>
  {/if}
  <div class="row">
    <label title={t("ui.keyModeWithKeysHelp")}>
      <input type="checkbox" checked={scope === "song" && withKeys} disabled={scope !== "song"} onchange={(e) => (withKeys = e.currentTarget.checked)} />
      {t("ui.keyModeWithKeys")}
    </label>
  </div>
  {#if scope !== "song"}
    <p class="muted small">{t("ui.keyModeWithKeysHelp")}</p>
  {/if}

  <p class="muted small">{t("ui.keyModeHelp")}</p>
  <p>{result.changed > 0 ? t("ui.keyModeCount", { changed: result.changed, count: result.count }) : t("ui.keyModeNone")}</p>
  <ul class="small">
    {#if result.percussion > 0}<li>{t("ui.keyModePercussion", { count: result.percussion })}</li>{/if}
    {#if result.outOfScale > 0}<li>{t("ui.keyModeOutOfScale", { count: result.outOfScale })}</li>{/if}
    {#if result.unisons > 0}<li>{t("ui.keyModeUnison", { count: result.unisons })}</li>{/if}
    {#if result.folded > 0}<li class="msg-warn msg-row">{t("ui.keyModeFolded", { count: result.folded })}</li>{/if}
    {#if result.timbreKnown && result.timbre > 0}<li class="msg-warn msg-row">{t("ui.keyModeTimbre", { count: result.timbre })}</li>{/if}
    {#if result.overLimit.length > 0}<li class="msg-warn msg-row">{t("ui.keyModeOverLimit", { names: result.overLimit.join(", ") })}</li>{/if}
    {#if result.tabMissing > 0}<li class="msg-warn msg-row">{t("ui.keyModeTabMissing", { count: result.tabMissing })}</li>{/if}
    {#if result.invalid > 0}<li class="msg-warn msg-row">{t("ui.keyModeInvalid", { count: result.invalid })}</li>{/if}
  </ul>
  <div class="actions">
    <ApplyScope scope={scopes.find((s) => s.id === scope)?.label} bars={barsLabel} />
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!canApply} onclick={apply}>{t("ui.keyModeApply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    overflow: auto;
  }
  h2 {
    margin: 0 0 8px;
  }
  .row,
  .seg {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-top: 6px;
  }
  .bars {
    width: 10em;
  }
  .small {
    font-size: var(--size-label);
  }
  p.muted {
    margin: 6px 0 0;
  }
  .muted {
    color: var(--muted, inherit);
  }
  .msg-error,
  .msg-warn {
    margin: 6px 0 0;
  }
  ul {
    margin: 6px 0 0;
    padding-left: 1.2em;
  }
</style>
