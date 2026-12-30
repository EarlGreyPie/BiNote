<script lang="ts">
  import type { Song } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { pitchName } from "./pitchName";
  import { PLAY_SPEEDS } from "./playSpeed";
  import { TAP_LENGTHS, type TapLength } from "./tapEntry";
  import { TAP_GRIDS, type TapEntry } from "./tapEntryState.svelte";

  /**
   * 두드려 넣기 줄 (실험실 tapEntry). 상태와 동작은 tapEntryState.svelte.ts, 여기는 보이는 것만.
   * 버튼은 눌렀을 때 초점을 가져가지 않고, 목록은 고른 뒤 초점을 놓는다 (F·J와 Space가 계속 먹게)
   */
  interface Props {
    tap: TapEntry;
    song: Song | undefined;
    trackName: string | undefined;
    /** 화면 아래 두드림 판이 보이는지 (터치 기기) */
    touch: boolean;
    /** 반복 구간의 이름 ("5-8마디"). 있으면 그 마디만 녹음한다 */
    bars: string | undefined;
    /** 사운드팩이 없어 곡 소리 없이 메트로놈만 들린다 */
    silent: boolean;
    /** 녹음 키 표기 */
    recordKey: string;
    /** 넣은 트랙의 지금 글자 수와 한도 */
    chars: number | undefined;
    limit: number | undefined;
    onfill: () => void;
    /** 눌러서 맞추기를 연다 */
    onsync: () => void;
    onclose: () => void;
  }

  let { tap, song, trackName, touch, bars, silent, recordKey, chars, limit, onfill, onsync, onclose }: Props = $props();

  const LENGTH_LABELS = { next: "ui.tapEntryLengthNext", held: "ui.tapEntryLengthHeld", cell: "ui.tapEntryLengthCell" } as const satisfies Record<TapLength, string>;
  const gridLabel = (n: number) => (n % 3 === 0 ? t("ui.midiRecordGridTuplet", { n: (n / 3) * 2 }) : t("ui.midiRecordGridNote", { n }));
  const keep = (e: Event) => e.preventDefault();
  const busy = $derived(tap.run !== undefined || tap.preparing);
  const refusal = $derived(tap.refusal(song));
  const pitch = $derived(tap.pitchOf(song));
  const result = $derived(tap.result);
  const alive = $derived(result ? tap.alive(song).length > 0 : false);
  /** 폰에서 자주 안 바꾸는 설정 펼치기 */
  let more = $state(false);
  const check = (e: Event & { currentTarget: HTMLInputElement }, set: (on: boolean) => void) => {
    set(e.currentTarget.checked);
    e.currentTarget.blur();
  };
  const choose = (e: Event & { currentTarget: HTMLSelectElement }, set: (value: string) => void) => {
    set(e.currentTarget.value);
    e.currentTarget.blur();
  };
</script>

<div class="video-bar tap-entry-bar" class:more>
  <strong>{t("ui.tapEntry")}</strong>
  {#if busy}
    <span class="rec" role="status">
      {#if tap.beats > 0}
        {t("ui.tapEntryCountIn", { count: tap.beats })}
      {:else}
        ● {tap.lap === undefined ? t("ui.tapEntryCount", { count: tap.count }) : t("ui.recordTakesLap", { lap: tap.lap, n: tap.count })}
      {/if}
    </span>
    <button class="small primary" onpointerdown={keep} onclick={() => tap.end()}>■ {t("ui.tapEntryStop")}{recordKey ? ` (${recordKey})` : ""}</button>
  {:else}
    <button class="small primary" disabled={!!refusal} onpointerdown={keep} onclick={() => void tap.start()}>● {t("ui.midiRecordStart")}{recordKey ? ` (${recordKey})` : ""}</button>
  {/if}
  <button class="small more-button" aria-expanded={more} aria-label={t("ui.tapEntryMore")} title={t("ui.tapEntryMore")} onpointerdown={keep} onclick={() => (more = !more)}>…</button>
  {#if trackName}<span class="extra">{t("ui.tapEntryTrack")} <b>{trackName}</b></span>{/if}
  {#if refusal}<span class="msg-error msg-plain">{refusal}</span>{/if}
  {#if pitch !== undefined}
    <span class="pitch extra" title={t("ui.tapEntryPitchHelp")}>
      {t("ui.tapEntryPitch")}
      <button class="small" disabled={busy} aria-label={t("ui.tapEntryPitchDown")} onpointerdown={keep} onclick={() => tap.choosePitch(pitch - 1)}>−</button>
      <output>{pitchName(pitch)}</output>
      <button class="small" disabled={busy} aria-label={t("ui.tapEntryPitchUp")} onpointerdown={keep} onclick={() => tap.choosePitch(pitch + 1)}>＋</button>
    </span>
  {/if}
  <label title={t("ui.midiRecordGridHelp")}>
    <span class="name">{t("ui.midiRecordGrid")}</span>
    <select value={tap.prefs.grid} disabled={busy} aria-label={t("ui.midiRecordGrid")} onchange={(e) => choose(e, (v) => tap.set({ grid: Number(v) }))}>
      {#each TAP_GRIDS as n (n)}<option value={n}>{gridLabel(n)}</option>{/each}
    </select>
  </label>
  <label title={t("ui.tapEntryLengthHelp")}>
    <span class="name">{t("ui.tapEntryLength")}</span>
    <select value={tap.lengthOf(song)} disabled={busy} aria-label={t("ui.tapEntryLength")} onchange={(e) => choose(e, (v) => tap.setLength(song, v as TapLength))}>
      {#each TAP_LENGTHS as length (length)}<option value={length}>{t(LENGTH_LABELS[length])}</option>{/each}
    </select>
  </label>
  <label>
    <span class="name">{t("ui.tapSpeed")}</span>
    <select value={tap.prefs.speed} disabled={busy} aria-label={t("ui.tapSpeed")} onchange={(e) => choose(e, (v) => tap.set({ speed: Number(v) }))}>
      {#each PLAY_SPEEDS as rate (rate)}<option value={rate}>{Math.round(rate * 100)}%</option>{/each}
    </select>
  </label>
  <label class="extra">
    <input type="checkbox" checked={tap.prefs.metronome} disabled={busy} onchange={(e) => check(e, (metronome) => tap.set({ metronome }))} />
    {t("ui.midiRecordMetronome")}
  </label>
  <label class="extra" title={t("ui.tapEntryExistingHelp")}>
    {t("ui.tapEntryExisting")}
    <select value={tap.prefs.existing} disabled={busy} onchange={(e) => choose(e, (v) => tap.set({ existing: v === "replace" ? "replace" : "skip" }))}>
      <option value="skip">{t("ui.tapEntryExistingSkip")}</option>
      <option value="replace">{t("ui.tapEntryExistingReplace")}</option>
    </select>
  </label>
  {#if bars}
    <label class="extra" title={t("ui.recordTakesLoopHelp")}>
      <input type="checkbox" checked={tap.prefs.loop} disabled={busy} onchange={(e) => check(e, (loop) => tap.set({ loop }))} />
      {t("ui.recordTakesLoop")}
    </label>
  {/if}
  <label class="extra" title={t("ui.tapEntrySoundHelp")}>
    <input type="checkbox" checked={tap.prefs.sound} disabled={busy} onchange={(e) => check(e, (sound) => tap.set({ sound }))} />
    {t("ui.tapEntrySound")}
  </label>
  {#if !touch}
    <label class="extra">
      <input type="checkbox" checked={tap.prefs.pad} onchange={(e) => check(e, (pad) => tap.set({ pad }))} />
      {t("ui.tapEntryPad")}
    </label>
  {/if}
  <span class="muted guide">
    {bars ? t("ui.recordTakesPunch", { bars }) + " · " : ""}{t(touch ? "ui.tapEntryTouch" : "ui.tapEntryKeys")}{silent ? " · " + t("ui.midiRecordSilent") : ""}
  </span>
  {#if tap.note}<span class="muted" role="status">{tap.note}</span>{/if}
  <button class="small" onpointerdown={keep} onclick={onclose}>{t("ui.close")}</button>
  {#if result && !busy}
    <div class="result" role="status">
      <strong>{result.count > 0 ? t("ui.tapEntryDone", { count: result.count }) : t("ui.tapEntryNone")}</strong>
      {#if result.merged > 0}<span>{t("ui.tapEntryMerged", { count: result.merged })}</span>{/if}
      {#if result.dropped > 0}<span>{t("ui.tapEntryDropped", { count: result.dropped })}</span>{/if}
      {#if result.count > 0 && result.before !== undefined && chars !== undefined && limit !== undefined}
        <span class:over={chars > limit}>{t("ui.tapEntryChars", { before: result.before, after: chars, limit })}</span>
      {/if}
      {#if result.count > 0}
        {#if !result.percussion}<button class="small primary" disabled={!alive} onpointerdown={keep} onclick={onfill}>{t("ui.tapEntryFill")}</button>{/if}
        <button class="small" disabled={!tap.canShift(song, -1)} onpointerdown={keep} onclick={() => tap.shift(-1)}>{t("ui.tapEntryEarlier")}</button>
        <button class="small" disabled={!tap.canShift(song, 1)} onpointerdown={keep} onclick={() => tap.shift(1)}>{t("ui.tapEntryLater")}</button>
      {/if}
      <button class="small" disabled={!tap.canAgain(song)} title={t("ui.tapEntryAgainHelp")} onpointerdown={keep} onclick={() => tap.again()}>{t("ui.tapEntryAgain")}</button>
      {#if result.drift !== undefined}
        <span class="muted">{t("ui.tapEntryLatency")}</span>
        <button class="small" onpointerdown={keep} onclick={onsync}>{t("ui.syncTap")}…</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .rec {
    color: var(--danger);
    font-variant-numeric: tabular-nums;
  }
  .pitch {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .pitch output {
    min-width: 3.6em;
    text-align: center;
    font-weight: 600;
  }
  .over {
    color: var(--danger);
  }
  .result {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }
  .more-button {
    display: none;
  }
  /* 폰: 자주 바꾸는 격자·길이·속도만 두고 나머지는 … 로 접는다 */
  @media (max-width: 599px) {
    .tap-entry-bar {
      gap: 6px 8px;
    }
    .more-button {
      display: inline-flex;
    }
    .tap-entry-bar:not(.more) .extra,
    .tap-entry-bar:not(.more) .guide,
    .name {
      display: none;
    }
  }
</style>
