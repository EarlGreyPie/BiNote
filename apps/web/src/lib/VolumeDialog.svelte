<script lang="ts" module>
  import type { BarRange, Rat, VolumeChange } from "@mmlce/core";
  import type { TransposeScope } from "./TransposeDialog.svelte";

  /** 마디 경계가 아닌 한 칸 [start, end) (원곡 대조 셈여림의 마디·반 마디 칸). label은 보여 줄 칸 이름 (12, 12½) */
  export interface VolumeSpan {
    readonly start: Rat;
    readonly end: Rat;
    readonly label: string;
  }
  /** 바꿀 곳: 마디 범위들, 또는 한 칸 */
  export type VolumeWhere = readonly BarRange[] | VolumeSpan;
  export const isVolumeSpan = (w: VolumeWhere): w is VolumeSpan => !Array.isArray(w);

  /** 바꿔 보면 어떻게 되는지 (창에 미리 보여 준다). 소리 수는 & 사슬 하나를 한 음으로 센다 */
  export interface VolumeCheck {
    readonly count: number;
    readonly changed: number;
    /** ±로 옮기다 v0·v15에서 멈춘 소리 수 */
    readonly clamped: number;
    /** 긴 음 맞추기에서 최대 단계까지만 올리고 멈춘 소리 수 */
    readonly limited: number;
    /** & 뒤 이어진 음만 골라 바꾸지 않은 수 */
    readonly viaTie: number;
    /** 지금 / 바꾼 뒤 v [최소, 최대] */
    readonly before: readonly [number, number] | undefined;
    readonly after: readonly [number, number] | undefined;
    /** 세기 흩뜨리기: 바뀌는 트랙들의 게임 글자 수 합 (지금 → 뒤)와 한도를 넘게 되는 트랙 수 */
    readonly chars?: { readonly before: number; readonly after: number; readonly over: number } | undefined;
  }
</script>

<script lang="ts">
  import { dbOfVolume, parseBarList, SCATTER_MAX, volumeForDb, type GameProfile } from "@mmlce/core";
  import ApplyScope from "./ApplyScope.svelte";
  import { initialLoopMode } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";

  interface Props {
    scopes: readonly { readonly id: TransposeScope; readonly label: string }[];
    initialScope: TransposeScope;
    profile: Pick<GameProfile, "volume" | "volumeCurve">;
    /** 처음 보여 줄 한 값 (범위 안 음들의 가운데 v 등) */
    initialVol: number;
    /** 반복 구간이 걸친 마디 [첫, 끝]. 반복 구간이 없으면 undefined */
    loopBars?: BarRange | undefined;
    /** 원곡 대조 셈여림에서 연 칸. 있으면 "이 칸만"을 고른 채로 연다 */
    cell?: VolumeSpan | undefined;
    /** 처음 고를 방식과 값 (원곡 대조 셈여림의 제안: ±N) */
    initialChange?: VolumeChange | undefined;
    /** 실험실 소리 줄어듦을 켰으면 긴 음 맞추기를 보인다 */
    held?: boolean;
    /** 세기 흩뜨리기를 보인다 */
    scatter?: boolean;
    /** bars: 바꿀 마디 범위나 한 칸 (undefined면 모든 마디). 고른 음 범위에는 쓰지 않는다 */
    check: (scope: TransposeScope, change: VolumeChange, bars: VolumeWhere | undefined) => VolumeCheck;
    onapply: (scope: TransposeScope, change: VolumeChange, bars: VolumeWhere | undefined) => void;
    onclose: () => void;
  }

  let { scopes, initialScope, profile, initialVol, loopBars, cell, initialChange, held = false, scatter = false, check, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let scope = $state<TransposeScope>(initialScope);
  // svelte-ignore state_referenced_locally
  let mode = $state<VolumeChange["kind"]>(initialChange && initialChange.kind !== "held" ? initialChange.kind : "set");
  // svelte-ignore state_referenced_locally
  let vol = $state(initialChange?.kind === "set" ? initialChange.vol : initialVol);
  // svelte-ignore state_referenced_locally
  let by = $state(initialChange?.kind === "shift" ? initialChange.by : 0);
  let db = $state(-6);
  let maxUp = $state(3);
  // 세기 흩뜨리기: ±단계와 섞는 씨앗 (다시 섞기로 바꾼다)
  let range = $state(1);
  let seed = $state(Math.floor(Math.random() * 0x7fffffff));
  const min = $derived(profile.volume.min);
  const max = $derived(profile.volume.max);
  const change = $derived<VolumeChange>(
    mode === "set"
      ? { kind: "set", vol }
      : mode === "shift"
        ? { kind: "shift", by }
        : mode === "held"
          ? { kind: "held", maxUp }
          : mode === "scatter"
            ? { kind: "scatter", range, seed }
            : { kind: "db", db },
  );
  // 마디: 모든 마디 / 선택 마디(반복 구간) / 적은 마디 / 원곡 대조 셈여림에서 연 한 칸
  // svelte-ignore state_referenced_locally
  let barMode = $state<"all" | "loop" | "typed" | "cell">(cell ? "cell" : initialLoopMode(loopBars, scopes));
  let barText = $state("");
  const typedBars = $derived(parseBarList(barText));
  const bars = $derived<VolumeWhere | undefined>(
    scope === "selection" || barMode === "all"
      ? undefined
      : barMode === "cell"
        ? (cell ?? [])
        : barMode === "loop"
          ? loopBars
            ? [loopBars]
            : []
          : (typedBars ?? []),
  );
  const barSpan = (b: BarRange) => (b[0] === b[1] ? `${b[0]}` : `${b[0]}-${b[1]}`);
  /** 적용 버튼 옆에 적을 마디 */
  const barsLabel = $derived(scope === "selection" ? undefined : barMode === "all" ? "all" : barMode === "loop" ? (loopBars ? barSpan(loopBars) : "") : barMode === "cell" ? (cell?.label ?? "") : typedBars ? barText.trim() : "");
  const result = $derived(check(scope, change, bars));
  const span = (s: readonly [number, number] | undefined) => (!s ? "—" : s[0] === s[1] ? `v${s[0]}` : `v${s[0]}-v${s[1]}`);
  const dbText = (d: number) => (d === -Infinity ? t("ui.volumeSilent") : d === 0 ? "0 dB" : `−${Math.abs(d).toFixed(1)} dB`);

  $effect(() => {
    dialog.showModal();
  });

  function clampInt(value: number, lo: number, hi: number): number | undefined {
    const v = Math.round(value);
    return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined;
  }

  function apply() {
    if (result.changed === 0) return;
    onapply(scope, change, bars);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.volumeBulk")}</h2>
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
      {#if cell}
        <label><input type="radio" name="bars" value="cell" bind:group={barMode} /> {t("ui.volumeBarsCell", { bar: cell.label })}</label>
      {/if}
      {#if barMode === "typed"}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="bars" type="text" inputmode="text" autofocus placeholder={t("ui.volumeBarsPlaceholder")} bind:value={barText} aria-label={t("ui.volumeBarsTyped")} />
      {/if}
    </div>
    {#if barMode === "typed" && barText.trim() !== "" && !typedBars}
      <p class="msg-error">{t("ui.volumeBarsInvalid")}</p>
    {:else if barMode === "cell"}
      <p class="muted small">{t("ui.volumeCellHelp")}</p>
    {:else if barMode !== "all"}
      <p class="muted small">{t("ui.volumeBarsHelp")}</p>
    {/if}
  {/if}
  <div class="row">
    <label><input type="radio" name="mode" value="set" bind:group={mode} /> {t("ui.volumeSet")}</label>
    <label><input type="radio" name="mode" value="shift" bind:group={mode} /> {t("ui.volumeShift")}</label>
    <label><input type="radio" name="mode" value="db" bind:group={mode} /> {t("ui.volumeDb")}</label>
    {#if scatter}
      <label><input type="radio" name="mode" value="scatter" bind:group={mode} /> {t("ui.volumeScatter")}</label>
    {/if}
    {#if held}
      <label><input type="radio" name="mode" value="held" bind:group={mode} /> {t("ui.volumeHeld")} <span class="badge">{t("ui.labBadge")}</span></label>
    {/if}
  </div>
  <div class="row">
    {#if mode === "set"}
      <label>
        v
        <input
          type="number"
          {min}
          {max}
          value={vol}
          oninput={(e) => {
            const v = clampInt(Number(e.currentTarget.value), min, max);
            if (v !== undefined) vol = v;
          }}
        />
      </label>
      <span class="muted">≈ {dbText(dbOfVolume(profile, vol))}</span>
    {:else if mode === "shift"}
      <button onclick={() => (by = Math.max(min - max, by - 1))}>−1</button>
      <label>
        <input
          type="number"
          min={min - max}
          max={max - min}
          value={by}
          oninput={(e) => {
            const v = clampInt(Number(e.currentTarget.value), min - max, max - min);
            if (v !== undefined) by = v;
          }}
        />
        {t("ui.volumeSteps")}
      </label>
      <button onclick={() => (by = Math.min(max - min, by + 1))}>+1</button>
    {:else if mode === "scatter"}
      <label>
        ±
        <select bind:value={range} aria-label={t("ui.volumeScatterRange")}>
          {#each Array.from({ length: SCATTER_MAX }, (_, k) => k + 1) as n (n)}<option value={n}>{n}</option>{/each}
        </select>
        {t("ui.volumeSteps")}
      </label>
      <button onclick={() => (seed = (seed + 0x9e3779b1) >>> 0)}>{t("ui.volumeScatterReroll")}</button>
    {:else if mode === "held"}
      <label>
        {t("ui.volumeHeldMax")}
        <input
          type="number"
          min="1"
          max={max - min}
          value={maxUp}
          oninput={(e) => {
            const v = clampInt(Number(e.currentTarget.value), 1, max - min);
            if (v !== undefined) maxUp = v;
          }}
        />
        {t("ui.volumeSteps")}
      </label>
    {:else}
      <label>
        <input
          type="number"
          min="-48"
          max="0"
          step="0.5"
          value={db}
          oninput={(e) => {
            const v = Number(e.currentTarget.value);
            if (Number.isFinite(v)) db = Math.max(-48, Math.min(0, v));
          }}
        />
        dB
      </label>
      <span class="muted">→ v{volumeForDb(profile, db)} ({dbText(dbOfVolume(profile, volumeForDb(profile, db)))})</span>
    {/if}
  </div>
  {#if mode === "db"}
    <p class="muted small">{t("ui.volumeDbHelp")}</p>
  {:else if mode === "held"}
    <p class="muted small">{t("ui.volumeHeldHelp")}</p>
  {:else if mode === "scatter"}
    <p class="muted small">{t("ui.volumeScatterHelp")}</p>
    {#if result.chars}
      <p class={result.chars.over > 0 ? "warn" : "muted"}>
        {t("ui.volumeScatterChars", { before: result.chars.before, after: result.chars.after })}{#if result.chars.over > 0}
          {" "}{t("ui.volumeScatterOver", { n: result.chars.over })}{/if}
      </p>
    {/if}
  {/if}
  <p class="muted">{t("ui.volumeCount", { count: result.count, changed: result.changed })}</p>
  {#if result.count > 0}
    <p class="muted">{t("ui.volumeSpan", { before: span(result.before), after: span(result.after) })}</p>
  {/if}
  {#if result.clamped > 0}
    <p class="msg-warn">{t("ui.volumeClamped", { count: result.clamped, min, max })}</p>
  {/if}
  {#if result.limited > 0}
    <p class="msg-warn">{t("ui.volumeHeldLimited", { count: result.limited })}</p>
  {/if}
  {#if result.viaTie > 0}
    <p class="muted small">{t("ui.volumeTiedOnly", { count: result.viaTie })}</p>
  {/if}
  <footer class="actions">
    <ApplyScope scope={scopes.find((s) => s.id === scope)?.label} bars={barsLabel} />
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={result.changed === 0} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</dialog>

<style>
  dialog {
    width: min(460px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    flex-wrap: wrap;
    margin: 8px 0;
  }
  input[type="number"] {
    width: 4.5em;
  }
  input.bars {
    width: 9em;
  }
  .muted {
    color: var(--muted);
    margin: 4px 0;
  }
  .small {
    font-size: var(--size-label);
  }
  .warn {
    color: var(--danger);
  }
  .msg-error,
  .msg-warn {
    margin: 4px 0;
  }
  .badge {
    font-size: var(--size-label);
    padding: 0 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    color: var(--muted);
  }
</style>
