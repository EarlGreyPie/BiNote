<script lang="ts">
  import {
    autoTensions,
    candidateOf,
    chordName,
    diatonic,
    TENSION_NAMES,
    tensionBlock,
    tensionPitchClass,
    TENSIONS,
    type AccompCellResult,
    type AccompChord,
    type CellChoice,
    type CellSuggestion,
    type ChordCandidate,
    type ChordKind,
    type Note,
    type Tension,
    type TensionDefault,
    type TimeSigEvent,
  } from "@mmlce/core";
  import { ACCOMP_KINDS } from "./accompOptions";
  import { accompClashText, pitchName, roleName } from "./accompText";
  import { t } from "./i18n.svelte";

  /** 칸 하나의 화음을 정하는 자리 (화음 반주 넣기와 화음으로 시작이 같이 쓴다). 여는 칸마다 새로 만든다 */
  interface Props {
    cell: CellSuggestion;
    /** 지금 반주에서 이 칸의 결과 */
    now: AccompCellResult | undefined;
    /** 이 칸을 그 화음으로 고정했을 때의 결과 */
    preview: (chord: AccompChord) => AccompCellResult | undefined;
    melody: readonly Note[];
    timeSig: readonly TimeSigEvent[];
    /** 텐션 기본값 */
    tension: TensionDefault;
    /** 음 이름과 화음 이름을 내림표로 */
    flat: boolean;
    cellFlat: boolean;
    /** 직접 선택한 것을 풀 수 있는지와 그 버튼 이름 */
    releasable: boolean;
    releaseLabel?: string | undefined;
    /** 멜로디가 없는 칸의 설명을 적지 않는다 (화음을 멜로디로 추천하지 않는 창) */
    hideNoMelody?: boolean;
    onset: (value: CellChoice | "auto") => void;
  }
  let { cell, now, preview, melody, timeSig, tension, flat, cellFlat, releasable, releaseLabel, hideNoMelody = false, onset }: Props = $props();

  // svelte-ignore state_referenced_locally
  let directRoot = $state(cell.choice?.root ?? cell.key.tonic);
  // svelte-ignore state_referenced_locally
  let directKind = $state<ChordKind>(cell.choice?.kind ?? "major");
  /** 직접 선택의 텐션. undefined면 창의 기본값을 따른다 */
  // svelte-ignore state_referenced_locally
  let directTensions = $state.raw<AccompChord["tensions"]>(cell.choice?.tensions);
  /** 이유를 보여 줄 흐린 텐션 버튼 (마우스를 올리거나 누른 것) */
  let hinted = $state<Tension | undefined>(undefined);

  const direct = $derived<AccompChord>({ root: directRoot, kind: directKind, ...(directTensions !== undefined ? { tensions: directTensions } : {}) });
  /** 텐션을 고르지 않은 것(창의 기본값)과 "없음"으로 고른 것([])은 다르다 */
  const tensionKey = (x: AccompChord["tensions"]) => (Array.isArray(x) ? `[${x.join()}]` : String(x));
  const sameAsNow = $derived.by(() => {
    const was = cell.choice;
    return !!was && was.root === direct.root && was.kind === direct.kind && tensionKey(was.tensions) === tensionKey(direct.tensions);
  });
  /** 여는 칸의 결과. 직접 선택을 바꾸는 중이면 정했을 때의 결과를 미리 보여 준다 */
  const result = $derived(sameAsNow || !cell.choice ? now : preview(direct));
  /** 켜져 있는 텐션 (자동이면 자동이 고른 것) */
  const wantedTensions = $derived(directTensions ?? tension);
  const shownTensions = $derived.by((): readonly Tension[] => {
    if (wantedTensions === "none") return [];
    if (wantedTensions === "auto") return autoTensions(direct, cell.key);
    return wantedTensions;
  });
  function toggleTension(x: Tension) {
    hinted = undefined;
    if (tensionBlock(direct, x)) {
      hinted = x;
      return;
    }
    // 자동이 고른 텐션도 켜진 것으로 보이므로, 보이는 그대로에서 켜고 끈다
    const list = shownTensions;
    directTensions = list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
  }
  /** 근음이나 종류를 바꾸면 그 화음에 넣을 수 없는 텐션은 끈다 */
  function setDirect(change: { root?: number; kind?: ChordKind }) {
    directRoot = change.root ?? directRoot;
    directKind = change.kind ?? directKind;
    const next = { root: directRoot, kind: directKind };
    if (Array.isArray(directTensions)) directTensions = (directTensions as readonly Tension[]).filter((x) => !tensionBlock(next, x));
  }
  const noteName = (pc: number) => pitchName(pc, flat);
  const blockHint = $derived.by(() => {
    const x = hinted ?? TENSIONS.find((y) => tensionBlock(direct, y)?.reason === "clash");
    const block = x && tensionBlock(direct, x);
    if (!x || !block) return undefined;
    const chord = chordName({ root: directRoot, kind: directKind }, flat);
    const name = TENSION_NAMES[x];
    if (block.reason === "has") return t("ui.accompBlockHas", { tension: name, chord });
    const why = t("ui.accompBlockClash", { tension: name, note: noteName(tensionPitchClass(direct, x)), chord, role: roleName(directRoot, directKind, block.pc), tone: noteName(block.pc) });
    if (block.kind) return `${why} ${t("ui.accompBlockKind", { kind: block.kind })}`;
    return block.tension ? `${why} ${t("ui.accompBlockTension", { tension: TENSION_NAMES[block.tension] })}` : why;
  });
  /** 고르는 칸의 후보 3개 (지금 고른 화음이 후보 밖이면 그것도) */
  const candidates = $derived.by((): ChordCandidate[] => {
    const c = cell;
    const top = c.candidates.slice(0, 3);
    if (c.choice && !top.some((x) => x.chord.root === c.choice!.root && x.chord.kind === c.choice!.kind)) top.push(candidateOf(c.choice, melody, c.cell, c.key, timeSig));
    return top;
  });
  const pct = (share: number | undefined) => (share === undefined ? undefined : Math.round(share * 100));
  const ROOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
</script>

<div class="picker">
  {#if now?.clash}
    <p class="why">
      <span aria-hidden="true">{now.clash.fix === "none" ? "◇" : "◆"}</span>
      <span>{accompClashText(now, timeSig, flat, cellFlat)}</span>
      {#if now.clash.fix !== "none" && cell.choice}
        {@const keep = cell.choice}
        <button class="small" onclick={() => onset(keep)}>{t("ui.accompClashKeep", { chord: chordName(now.from ?? { root: keep.root, kind: keep.kind }, cellFlat) })}</button>
      {/if}
    </p>
  {/if}
  <span class="row">
  {#each candidates as cand (`${cand.chord.root}:${cand.chord.kind}`)}
    <button class="small cand" onclick={() => onset(cand.chord)}>
      <span class="chord">{chordName(cand.chord, cellFlat)}</span>
      <span class="roman">{cand.roman}</span>
      {#if pct(cand.share) !== undefined}<span class="muted">{t("ui.accompShare", { pct: pct(cand.share)! })}</span>{/if}
    </button>
  {/each}
  </span>
  {#if !hideNoMelody && !cell.hasMelody && !cell.found}<p class="muted fine">{t("ui.accompNoMelody")}</p>{/if}
  <span class="row">
    <span>{t("ui.accompDirect")}</span>
    <select value={directRoot} onchange={(e) => setDirect({ root: Number(e.currentTarget.value) })} aria-label={t("ui.accompRoot")}>
      {#each ROOTS as r (r)}<option value={r}>{chordName({ root: r, kind: "major" }, flat)}</option>{/each}
    </select>
    <select value={directKind} onchange={(e) => setDirect({ kind: e.currentTarget.value as ChordKind })} aria-label={t("ui.accompKind")}>
      {#each ACCOMP_KINDS as kd (kd)}<option value={kd}>{chordName({ root: directRoot, kind: kd }, flat)}</option>{/each}
    </select>
  </span>
  <div class="row" role="group" aria-label={t("ui.accompTension")}>
    <span>{t("ui.accompTension")}</span>
    <button class="small tension" class:on={wantedTensions === "auto"} aria-pressed={wantedTensions === "auto"} onclick={() => (directTensions = "auto")}>{t("ui.accompTensionAuto")}</button>
    <button class="small tension" class:on={shownTensions.length === 0 && wantedTensions !== "auto"} aria-pressed={shownTensions.length === 0 && wantedTensions !== "auto"} onclick={() => (directTensions = [])}>{t("ui.accompTensionCellNone")}</button>
    {#each TENSIONS as x (x)}
      {@const blocked = tensionBlock(direct, x) !== undefined}
      {@const outside = !blocked && !diatonic(cell.key).has(tensionPitchClass(direct, x))}
      <button
        class="small tension"
        class:on={shownTensions.includes(x)}
        class:blocked
        aria-pressed={shownTensions.includes(x)}
        aria-disabled={blocked || undefined}
        title={outside ? t("ui.accompOutOfKey") : undefined}
        onpointerenter={() => (hinted = blocked ? x : undefined)}
        onfocus={() => (hinted = blocked ? x : undefined)}
        onclick={() => toggleTension(x)}>{TENSION_NAMES[x]}{#if outside}<span class="dot" aria-hidden="true">·</span>{/if}</button
      >
    {/each}
  </div>
  {#if blockHint}<p class="hint fine" aria-live="polite">{blockHint}</p>{/if}
  {#if shownTensions.length > 0 && result?.chord && !result.chord.tensions && !result.clash}<p class="muted fine">{t("ui.accompTensionSilent")}</p>{/if}
  <span class="row now">
    {#if result?.chord}
      <span class="muted">{t("ui.accompNow")}</span>
      <strong>{chordName(result.chord, cellFlat)}</strong>
      <span class="muted fine">
        {result.bass !== undefined ? t("ui.accompHeardBass", { bass: noteName(result.bass), tones: result.tones.map(noteName).join(" ") }) : t("ui.accompHeard", { tones: result.tones.map(noteName).join(" ") })}
      </span>
    {/if}
    <span class="spacer"></span>
    <button class="small" onclick={() => onset(direct)}>{t("ui.accompSet")}</button>
    <button class="small" onclick={() => onset(null)}>{t("ui.accompRest")}</button>
    {#if releasable}<button class="small" onclick={() => onset("auto")}>{releaseLabel ?? t("ui.accompAuto")}</button>{/if}
  </span>
</div>

<style>
  .why {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin: 0;
    padding: 4px 8px;
    border-radius: var(--radius-inner);
    background: color-mix(in srgb, var(--warn) 12%, transparent);
  }
  .tension.on {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
  }
  .tension.blocked {
    border-style: dashed;
    opacity: var(--disabled-opacity);
  }
  .hint {
    margin: 0;
    color: var(--warn);
  }
  .now {
    align-self: stretch;
  }
  .cand {
    gap: 6px;
  }
  .chord {
    font-weight: 600;
  }
  .picker {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    margin: 6px 0;
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  .roman {
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .spacer {
    flex: 1;
  }
  .muted {
    color: var(--muted);
    margin: 4px 0;
  }
  .fine {
    font-size: var(--size-label);
  }
</style>
