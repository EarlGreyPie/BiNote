<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import { measureChanges } from "@mmlce/mml";
  import { planPedal, songChordNames, type GameProfile, type PedalKeep, type PedalLimit, type PedalRelease, type PedalResult, type Rat, type Song } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import LinePicker from "./LinePicker.svelte";
  import { parsePedalChoice, PEDAL_KEEPS, PEDAL_LIMITS, PEDAL_RELEASES, PEDAL_SCOPES, type PedalChoice, type PedalScope, type PedalTarget } from "./pedalOptions";
  import { loadStored, parseJson, saveStored } from "./persist";

  /**
   * 실험실 페달 넣기 (타브에서는 울리게 두기, let ring): 이미 있는 음에 나중에 서스테인을 건다 (악상기호 설계 4.8·7.1).
   * 범위·떼는 자리·늘일 음·트랙을 고를 때마다 결과를 다시 계산해 늘일 음 수, 옮길 음 수, 트랙별 글자 수 전후를 보여 준다.
   * 만든 기록(tool "pedal")으로 넣어 원래대로 되돌리기·다시 고치기가 된다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    locked: ReadonlySet<string>;
    /** 범위마다 음과 구간. 쓸 수 없는 범위는 undefined */
    targets: Readonly<Record<PedalScope, PedalTarget | undefined>>;
    /** 타브 보기에서 열었는지 (이름 "울리게 두기", 떼는 자리 처음 값 "같은 줄") */
    tab?: boolean | undefined;
    /** 다시 고치기: 만들 때 고른 것 */
    initial?: PedalChoice | undefined;
    initialExcluded?: readonly string[] | undefined;
    title?: string | undefined;
    onrestore?: (() => void) | undefined;
    colors?: ReadonlyMap<string, string> | undefined;
    /** 이 음이 거의 들리지 않게 되는 자리 (sampleDecay). 모르면 undefined */
    fadeEnd: (trackId: string, pitch: number, start: Rat) => Rat | undefined;
    canWrite: (dur: Rat) => boolean;
    /** 타브 화면이 음에 놓은 줄 (줄 모드 판정용) */
    strings?: ReadonlyMap<string, number> | undefined;
    /** "다음 음까지 늘이기" 창으로 (고른 범위 그대로). 다시 고치기에는 없다 */
    onlegato?: ((scope: PedalScope) => void) | undefined;
    /** 듣기: after면 늘인 뒤, 아니면 원래. 구간은 둘이 같다 */
    onlisten: (scope: PedalScope, result: PedalResult, after: boolean) => void;
    onapply: (result: PedalResult, choice: PedalChoice, excluded: readonly string[], range: readonly [Rat, Rat]) => void;
    onclose: () => void;
  }
  let { song, profile, locked, targets, tab = false, initial, initialExcluded, title, onrestore, colors, fadeEnd, canWrite, strings, onlegato, onlisten, onapply, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  const KEY = tab ? "mmlce.pedal.tab" : "mmlce.pedal";
  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  const stored = initial ?? loadStored(KEY, (raw) => parsePedalChoice(parseJson(raw), tab));
  // 저장한 범위를 지금 쓸 수 없으면 쓸 수 있는 첫 범위
  // svelte-ignore state_referenced_locally
  let choice = $state<PedalChoice>(targets[stored.scope] ? stored : { ...stored, scope: PEDAL_SCOPES.find((s) => targets[s]) ?? "picked" });
  // svelte-ignore state_referenced_locally
  let excluded = $state<ReadonlySet<string>>(new Set(initialExcluded ?? []));
  function set(change: Partial<PedalChoice>) {
    choice = { ...choice, ...change };
    if (!initial) saveStored(KEY, JSON.stringify(choice));
  }
  $effect(() => {
    dialog.showModal();
    // 맨 위 안내 버튼이 아니라 범위에서 시작한다 (Enter로 다른 창이 열리지 않게)
    dialog.querySelector<HTMLInputElement>('input[name="pedal-scope"]:checked')?.focus();
  });

  const target = $derived(targets[choice.scope]);
  /** 범위에 음이 있는 트랙 (둘 이상이면 고르기 줄을 보인다) */
  const lines = $derived.by(() => {
    const ids = new Set(target?.notes.map((n) => n.id));
    return song.tracks.filter((tr) => tr.notes.some((n) => ids.has(n.id)));
  });
  const byChord = $derived(choice.release === "chord");
  /** 화음 이름 줄과 같은 계산 (줄을 꺼도, 표시 설정을 바꿔도 같다). 다른 떼는 자리에서는 셈하지 않는다 */
  const chords = $derived(byChord ? songChordNames(song) : undefined);
  const result = $derived(
    target
      ? planPedal(song, target.notes, { release: choice.release, chords, keep: choice.keep, range: target.range, excluded, locked, canWrite, fadeEnd, strings, limit: choice.limit, skipFast: choice.skipFast })
      : undefined,
  );

  // 글자 수: 게임에 넣는 글(내보내기와 같은 글)로 적용 전후를 잰 값
  const chars = $derived(
    measureChanges(song, result?.changes ?? [], profile).tracks.map((c) => ({ ...c, name: song.tracks.find((tr) => tr.id === c.trackId)?.name ?? "" })),
  );

  const ok = $derived(!!result && result.made > 0);
  function apply() {
    if (!result || !target || !ok) return;
    onapply(result, choice, [...excluded], target.range);
    dialog.close();
  }
  const s = $derived(result?.skipped);
  const SCOPE_LABEL = { picked: "ui.pedalScopePicked", bars: "ui.pedalScopeBars", track: "ui.pedalScopeTrack", song: "ui.pedalScopeSong" } as const;
  const RELEASE_LABEL = { bar: "ui.pedalReleaseBar", half: "ui.pedalReleaseHalf", chord: "ui.pedalReleaseChord", end: "ui.pedalReleaseEnd", string: "ui.pedalReleaseString" } as const;
  const KEEP_LABEL = { lowest: "ui.pedalKeepLowest", outer: "ui.pedalKeepOuter", all: "ui.pedalKeepAll" } as const;
  const LIMIT_LABEL = { beat: "ui.pedalLimitBeat", half: "ui.pedalLimitHalf", none: "ui.pedalLimitNone" } as const;
  /** 가장 낮은 음만 늘일 때는 한도를 쓰지 않는다 (베이스는 길게 울리라고 거는 것) */
  const limitOff = $derived(choice.keep === "lowest");
</script>

<dialog bind:this={dialog} {onclose}>
<DialogFrame>
{#snippet head()}
  <h2>{title ?? t(tab ? "ui.labLetRing" : "ui.labPedal")}</h2>
{/snippet}
  <p class="muted">{t(tab ? "ui.letRingIntro" : "ui.pedalIntro")}</p>
  {#if onlegato}
    <p class="hint">
      <span>{t("ui.pedalLegatoHint", { tool: t("ui.labLegato") })}</span>
      <button
        class="small"
        onclick={() => {
          onlegato(choice.scope);
          dialog.close();
        }}>{t("ui.labLegato")}…</button
      >
    </p>
  {/if}
  <div class="grid">
    <span>{t("ui.pedalScope")}</span>
    <span class="row">
      {#each PEDAL_SCOPES as sc (sc)}
        <label><input type="radio" name="pedal-scope" checked={choice.scope === sc} disabled={!targets[sc]} onchange={() => set({ scope: sc })} /> {t(SCOPE_LABEL[sc])}</label>
      {/each}
    </span>
    <span>{t("ui.pedalRelease")}</span>
    <span class="row">
      <select value={choice.release} aria-label={t("ui.pedalRelease")} onchange={(e) => set({ release: e.currentTarget.value as PedalRelease })}>
        {#each PEDAL_RELEASES as r (r)}<option value={r}>{t(RELEASE_LABEL[r])}</option>{/each}
      </select>
      {#if result?.chordSpans}
        <span class="muted" data-pedal-chords title={t("ui.pedalChordHelp")}>{t("ui.pedalChordCount", { chord: result.chordSpans.matched, half: result.chordSpans.half })}</span>
      {/if}
    </span>
    <span>{t("ui.pedalKeep")}</span>
    <span class="row">
      {#each PEDAL_KEEPS as k (k)}
        <label><input type="radio" name="pedal-keep" checked={choice.keep === k} onchange={() => set({ keep: k })} /> {t(KEEP_LABEL[k])}</label>
      {/each}
    </span>
    <span class:muted={limitOff}>{t("ui.pedalLimit")}</span>
    <span class="row">
      <select value={choice.limit} disabled={limitOff} aria-label={t("ui.pedalLimit")} onchange={(e) => set({ limit: e.currentTarget.value as PedalLimit })}>
        {#each PEDAL_LIMITS as l (l)}<option value={l}>{t(LIMIT_LABEL[l])}</option>{/each}
      </select>
      {#if limitOff}<span class="muted">{t("ui.pedalLimitLowest")}</span>{/if}
    </span>
    <span>{t("ui.pedalFast")}</span>
    <span class="row">
      <label><input type="checkbox" checked={choice.skipFast} onchange={(e) => set({ skipFast: e.currentTarget.checked })} /> {t("ui.pedalFastSkip")}</label>
      {#if choice.skipFast && s}<span class="muted" data-pedal-fast>{t("ui.pedalFastCount", { n: s.fast })}</span>{/if}
    </span>
  </div>
  {#if lines.length > 1}
    <LinePicker tracks={lines} {excluded} {colors} label={t("ui.pedalLines")} help={t("ui.pedalLinesHelp")} onchange={(next) => (excluded = next)} />
  {/if}
  {#if result && result.made > 0}
    <p class="muted">{t("ui.pedalMade", { n: result.made, moved: result.moved, partial: result.partial })}</p>
    {#each chars as c (c.trackId)}
      <p class="muted" class:warn={c.over}>{t("ui.gateChars", { name: c.name, before: c.before, after: c.after })}{#if c.over}{` · ${t("ui.slideCharsOver", { limit: c.limit })}`}{/if}</p>
    {/each}
  {:else}
    <p class="msg-warn">{t("ui.pedalNone")}</p>
  {/if}
  {#if s && s.faded > 0}<p class="muted">{t("ui.pedalFaded", { n: s.faded })}</p>{/if}
  {#if s && s.long + s.unwritable + s.locked > 0}
    <p class="muted">{t("ui.pedalSkipped", { long: s.long, unwritable: s.unwritable, locked: s.locked })}</p>
  {/if}
  <div class="row listen">
    <button class="small" disabled={!ok} onclick={() => result && onlisten(choice.scope, result, false)}>{t("ui.offgridListenBefore")}</button>
    <button class="small" disabled={!ok} onclick={() => result && onlisten(choice.scope, result, true)}>{t("ui.pedalListenAfter")}</button>
  </div>
{#snippet foot()}
    {#if onrestore}
      <button
        title={t("ui.madeRestoreHelp")}
        onclick={() => {
          onrestore?.();
          dialog.close();
        }}>{t("ui.madeRestoreButton")}</button
      >
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!ok} onclick={apply}>{t("ui.apply")}</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(560px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .grid {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px 12px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  .hint {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    margin: 8px 0 12px;
  }
  .listen {
    margin: 8px 0;
  }
  .muted {
    color: var(--muted);
    margin: 4px 0;
  }
  .warn {
    color: var(--danger);
  }
  .msg-warn {
    margin: 4px 0;
  }
</style>
