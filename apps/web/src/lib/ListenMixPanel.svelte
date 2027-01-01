<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import type { Song } from "@mmlce/core";
  import { floatWindow } from "./floatWindow";
  import { t } from "./i18n.svelte";
  import TrackVolumeStep from "./TrackVolumeStep.svelte";
  import type { VolumeStepper } from "./trackVolumeStep";
  import { LISTEN_DB_MAX, LISTEN_DB_MIN, LISTEN_DB_STEP, listenDbText as dbText } from "./listenMix";

  /**
   * 트랙별 볼륨 패널 (실험실 → 녹음·녹화 ▸, 1.1.0-beta.6). 띄운 채로 들으며 트랙 균형을 귀로 맞춘다 (모달 아님).
   * 손잡이는 듣기 층이라 곡·MML·곡 검사·WAV에 닿지 않는다. 볼륨 v −/+ 와 "v로 옮기기"만 곡을 바꾼다 (실행 취소 한 칸)
   */
  interface Props {
    song: Song;
    /** 트랙 id → 더할 dB (0이면 없음) */
    values: Readonly<Record<string, number>>;
    /** 게임처럼 듣기 (손잡이를 잠시 모두 끔) */
    gameLike: boolean;
    trackName: (trackId: string) => string;
    /** 잠근 트랙 (v로 옮기기를 막는다) */
    locked: ReadonlySet<string>;
    /** 음량 법칙이 실측 전인 게임이면 단추에 붙일 글 */
    pendingNote?: string | undefined;
    onchange: (trackId: string, db: number) => void;
    ongamelike: (on: boolean) => void;
    onmove: (trackId: string) => void;
    onclose: () => void;
    volumeStep: VolumeStepper;
  }

  let { song, values, gameLike, trackName, locked, pendingNote, onchange, ongamelike, onmove, onclose, volumeStep }: Props = $props();

  let panel: HTMLDialogElement;
</script>

<dialog class="panel" bind:this={panel} use:floatWindow={{ id: "listenMix" }} {onclose} aria-label={t("ui.listenMix")}>
  <header>
    <strong>{t("ui.listenMix")}</strong>
    <span class="grow"></span>
    <label class="small" title={t("ui.listenMixGameLikeHelp")}><input type="checkbox" checked={gameLike} onchange={(e) => ongamelike(e.currentTarget.checked)} /> {t("ui.listenMixGameLike")}</label>
    <button class="small" onclick={() => panel.close()} aria-label={t("ui.close")}>✕</button>
  </header>
  <div class="rows" role="group" aria-label={t("ui.listenMix")}>
    <div class="row cols" aria-hidden="true">
      <span class="col-song">{t("ui.mixerColSong")}</span>
      <span class="col-listen">{t("ui.mixerColListen")}</span>
    </div>
    {#each song.tracks as tr (tr.id)}
      {@const db = values[tr.id] ?? 0}
      <div class="row">
        <span class="name" title={trackName(tr.id)}>{trackName(tr.id)}</span>
        <TrackVolumeStep stepper={volumeStep} trackId={tr.id} name={`${trackName(tr.id)} ${t("ui.mmlVolume")}`} />
        <input
          type="range" use:rangeFill
          min={LISTEN_DB_MIN}
          max={LISTEN_DB_MAX}
          step={LISTEN_DB_STEP}
          value={db}
          disabled={gameLike}
          aria-label={t("ui.listenMixTrack", { name: trackName(tr.id) })}
          oninput={(e) => onchange(tr.id, Number(e.currentTarget.value))}
        />
        <span class="db" class:off={gameLike}>{dbText(db)}</span>
        <button class="small" disabled={db === 0} title={t("ui.listenMixResetHelp")} onclick={() => onchange(tr.id, 0)}>0</button>
        <button class="small" disabled={db === 0 || locked.has(tr.id)} title={locked.has(tr.id) ? t("ui.trackLockedFlash") : t("ui.listenMixMoveHelp")} onclick={() => onmove(tr.id)}>
          {t("ui.listenMixMove")}{pendingNote ? ` (${pendingNote})` : ""}
        </button>
      </div>
    {/each}
  </div>
  <p class="muted small">{t("ui.listenMixHelp")}</p>
</dialog>

<style>
  .panel {
    position: fixed;
    inset: auto 16px 40px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    width: min(620px, calc(100vw - 32px));
    max-height: min(60vh, calc(100vh - 80px));
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    padding: 0 10px 8px;
    overflow-y: auto;
  }
  .panel:not([open]) {
    display: none;
  }
  header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 0 2px;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: var(--size-label);
  }
  p {
    margin: 0;
  }
  .rows {
    display: grid;
    grid-template-columns: minmax(6em, 1fr) auto minmax(8em, 1.4fr) 5em auto auto;
    gap: 4px 6px;
  }
  .row {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: center;
  }
  .cols {
    color: var(--text-secondary);
    font-size: var(--size-caption);
  }
  .col-song {
    grid-column: 1 / 3;
    text-align: right;
  }
  .col-listen {
    grid-column: 3 / -1;
  }
  /* 폰: 줄을 둘로. 위는 이름과 볼륨 v, 아래는 트랙별 볼륨 */
  @media (max-width: 599px) {
    .rows {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 6px;
    }
    .row .name {
      flex: 1 1 calc(100% - 12em);
    }
    .row input {
      flex: 1 1 6em;
      min-width: 0;
    }
    .cols {
      justify-content: space-between;
    }
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
