<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import type { Song, Track } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { commandHint } from "./activeKeys.svelte";
  import TrackVolumeStep from "./TrackVolumeStep.svelte";
  import type { VolumeStepper } from "./trackVolumeStep";
  import { LISTEN_DB_MAX, LISTEN_DB_MIN, LISTEN_DB_STEP, listenDbText } from "./listenMix";

  /**
   * 새 배치 아래 칸의 믹서 탭 (newLayout, 1.1.0-beta.7, 설계_창배치_새로짜기.md 조각 5).
   * 새 편집 길을 만들지 않는다: 손잡이·게임처럼 듣기·v로 옮기기는 재생 볼륨 패널(ListenMixPanel)과 같은 App 함수를,
   * 끄기·솔로는 트랙 띠와 같은 함수를 부른다. 손잡이는 듣기 층이라 곡·MML·곡 검사·WAV에 닿지 않는다.
   * 볼륨 v −/+ 는 곡을 바꾼다. 두 층이 한 줄에 있으므로 모양(버튼과 v, 손잡이와 dB)과 머리 글로 가른다.
   * 줄 모양은 공통 UI 규격의 살펴보기 줄(이름 왼쪽, 손잡이 오른쪽)을 따른다. 세로 음량 줄·레벨 막대는 규격 3판으로 미뤘다
   */
  interface Props {
    song: Song;
    /** 트랙 id → 더할 dB (0이면 없음) */
    values: Readonly<Record<string, number>>;
    gameLike: boolean;
    activeTrackId: string | undefined;
    trackName: (trackId: string) => string;
    trackColor: (track: Track) => string;
    locked: ReadonlySet<string>;
    pendingNote?: string | undefined;
    onchange: (trackId: string, db: number) => void;
    onresetall: () => void;
    ongamelike: (on: boolean) => void;
    onmove: (trackId: string) => void;
    onlisten: (trackId: string, change: { mute?: boolean; solo?: boolean }) => void;
    onpick: (trackId: string) => void;
    volumeStep: VolumeStepper;
    /** 트랙별 WAV로 저장 창 열기. blocked: 지금 할 수 없는 까닭 */
    stems?: { open(): void; blocked: string | undefined } | undefined;
  }

  let { song, values, gameLike, activeTrackId, trackName, trackColor, locked, pendingNote, onchange, onresetall, ongamelike, onmove, onlisten, onpick, volumeStep, stems }: Props = $props();

  const anyOn = $derived(song.tracks.some((tr) => (values[tr.id] ?? 0) !== 0));
</script>

<div class="mixer" role="group" aria-label={t("ui.bottomTabMixer")}>
  <div class="mx-head">
    <label class="small" title={t("ui.listenMixGameLikeHelp")}><input type="checkbox" checked={gameLike} onchange={(e) => ongamelike(e.currentTarget.checked)} /> {t("ui.listenMixGameLike")}</label>
    <button class="small" disabled={!anyOn} title={t("ui.mixerResetAllHelp")} onclick={onresetall}>{t("ui.mixerResetAll")}</button>
    {#if stems}
      <button class="small" disabled={stems.blocked !== undefined} title={stems.blocked ?? t("ui.labStemWavHelp")} onclick={() => stems.open()}>{t("ui.labStemWav")}…</button>
    {/if}
    <span class="grow"></span>
    <span class="muted small hint">{t("ui.mixerHelp")}</span>
  </div>
  <div class="rows">
    <div class="row cols" aria-hidden="true">
      <span class="col-song">{t("ui.mixerColSong")}</span>
      <span class="col-listen">{t("ui.mixerColListen")}</span>
    </div>
    {#each song.tracks as tr (tr.id)}
      {@const db = values[tr.id] ?? 0}
      {@const name = trackName(tr.id)}
      <div class="row" class:active={tr.id === activeTrackId} class:silent={tr.mute}>
        <button class="name" title={name} aria-current={tr.id === activeTrackId ? "true" : undefined} onclick={() => onpick(tr.id)}>
          <span class="dot" style:--track-color={trackColor(tr)}></span><span class="label">{name}</span>
        </button>
        <button class="ms" class:lit={tr.mute} title={t("ui.mute") + (tr.id === activeTrackId ? commandHint("track.mute") : "")} aria-label={`${name} ${t("ui.mute")}`} aria-pressed={tr.mute} onclick={() => onlisten(tr.id, { mute: !tr.mute })}>{t("ui.muteShort")}</button>
        <button class="ms" class:lit={tr.solo} title={t("ui.solo") + (tr.id === activeTrackId ? commandHint("track.solo") : "")} aria-label={`${name} ${t("ui.solo")}`} aria-pressed={tr.solo} onclick={() => onlisten(tr.id, { solo: !tr.solo })}>{t("ui.soloShort")}</button>
        <TrackVolumeStep stepper={volumeStep} trackId={tr.id} name={`${name} ${t("ui.inspectorVolume")}`} />
        <input
          type="range" use:rangeFill
          min={LISTEN_DB_MIN}
          max={LISTEN_DB_MAX}
          step={LISTEN_DB_STEP}
          value={db}
          disabled={gameLike}
          aria-label={t("ui.listenMixTrack", { name })}
          oninput={(e) => onchange(tr.id, Number(e.currentTarget.value))}
        />
        <span class="db" class:off={gameLike}>{listenDbText(db)}</span>
        <button class="small" disabled={db === 0} title={t("ui.listenMixResetHelp")} aria-label={`${name} ${t("ui.listenMixResetHelp")}`} onclick={() => onchange(tr.id, 0)}>0</button>
        <button class="small" disabled={db === 0 || locked.has(tr.id)} title={locked.has(tr.id) ? t("ui.trackLockedFlash") : t("ui.listenMixMoveHelp")} onclick={() => onmove(tr.id)}>
          {t("ui.listenMixMove")}{pendingNote ? ` (${pendingNote})` : ""}
        </button>
      </div>
    {/each}
  </div>
</div>

<style>
  .mixer {
    container: mixer / inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .mx-head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: var(--size-label);
  }
  .hint {
    min-width: 0;
  }
  .rows {
    display: grid;
    /* 이름은 칸 폭의 45%까지 (규격 살펴보기 줄과 같은 규칙), 넘치면 말줄임 + 풍선. 줄마다 이 칸을 같이 써 머리 글과 맞는다 */
    grid-template-columns: minmax(6em, min(45%, 16em)) auto auto auto minmax(8em, 1fr) 5em auto auto;
    gap: 2px var(--space-2);
    /* 아주 넓은 화면에서 손잡이가 너무 길어지지 않게 */
    max-width: 64rem;
  }
  .row {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: center;
    padding: 1px var(--space-2);
    border-radius: var(--radius-control);
  }
  .cols {
    color: var(--text-secondary);
    font-size: var(--size-caption);
  }
  .col-song {
    grid-column: 2 / 5;
    text-align: right;
  }
  .col-listen {
    grid-column: 5 / -1;
    padding-left: var(--space-3);
  }
  /* 좁은 칸: 줄을 둘로. 위는 이름·M·S·볼륨 v, 아래는 재생 볼륨 */
  @container mixer (max-width: 40rem) {
    .rows {
      display: flex;
      flex-direction: column;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 2px var(--space-2);
    }
    .row .name {
      flex: 1 1 calc(100% - 16em);
    }
    .row input[type="range"] {
      flex: 1 1 6em;
      width: auto;
    }
    .cols {
      justify-content: space-between;
    }
  }
  .row.active {
    background: var(--bg);
  }
  .row.silent .label {
    opacity: 0.55;
  }
  .name {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    min-height: 0;
    padding: 2px 4px;
    border: none;
    background: none;
    color: inherit;
    text-align: left;
    font: inherit;
  }
  .row.active .name {
    font-weight: 600;
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--track-color);
  }
  .ms {
    min-width: 24px;
    min-height: 0;
    height: 22px;
    padding: 0;
    font-size: var(--size-caption);
    font-weight: 600;
  }
  .ms.lit {
    background: var(--ms-lit-bg);
    border-color: var(--ms-lit-line);
    color: var(--ms-lit-text);
  }
  :global([data-density="roomy"]) .ms {
    min-width: 32px;
    height: 30px;
  }
  input[type="range"] {
    /* 왼쪽 볼륨 v 버튼과 손잡이 사이를 띄운다 */
    width: calc(100% - var(--space-3));
    margin-left: var(--space-3);
    min-width: 0;
  }
  .db {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .db.off {
    opacity: 0.6;
  }
  button.small {
    min-width: 0;
    padding: 2px 8px;
  }
</style>
