<script lang="ts">
  import type { Song, Track } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import InlineName from "./InlineName.svelte";
  import InstrumentButton from "./InstrumentButton.svelte";
  import type { PaneScope } from "./paneScope";
  import type { ScoreGroup } from "./scores";
  import type { SongSummary } from "./songSummary";
  import { clock } from "./time";
  import type { VolumeStepper } from "./trackVolumeStep";
  import VolumeScopeRows from "./VolumeScopeRows.svelte";

  /**
   * 살펴보기 칸의 맨 위 (1.1.5): 왼쪽 목록에서 곡 전체나 악보를 골랐을 때. 트랙이면 Inspector가 그린다.
   * 새 편집 길을 만들지 않는다. 이름·악기·볼륨은 목록과 메뉴가 쓰는 것과 같은 함수를 부른다
   */
  interface Props {
    song: Song;
    groups: readonly ScoreGroup[];
    /** 고른 악보. 없으면 곡 전체 */
    group: ScoreGroup | undefined;
    summary: SongSummary;
    /** 곡 처음 조 이름 */
    keyLabel: string;
    /** 글자 수 한도를 넘친 트랙 (악보 순) */
    overTracks: readonly Track[];
    /** 트랙 id → 게임에 넣는 글자 수 */
    chars: ReadonlyMap<string, number>;
    colors: ReadonlyMap<string, string>;
    trackName: (trackId: string) => string;
    volumeStep: VolumeStepper;
    onrename: (playerId: string, name: string) => void;
    onsonginfo: () => void;
    /** 합주 안내 창 열기 (실험실 ensembleCard). 없으면 버튼을 두지 않는다 */
    onensemble?: (() => void) | undefined;
    onscope: (scope: PaneScope) => void;
    onpicktrack: (id: string) => void;
    onbulk: () => void;
  }

  let { song, groups, group, summary, keyLabel, overTracks, chars, colors, trackName, volumeStep, onrename, onsonginfo, onensemble, onscope, onpicktrack, onbulk }: Props = $props();

  const player = $derived(group && song.players.find((p) => p.id === group.playerId));
  const scoreChars = $derived(group ? group.trackIds.reduce((n, id) => n + (chars.get(id) ?? 0), 0) : 0);
  const tempoText = $derived(summary.tempoMin === summary.tempoMax ? `t${summary.tempoMin}` : `t${summary.tempoMin} - t${summary.tempoMax}`);
  const changes = $derived(summary.meterChanges + summary.keyChanges);
</script>

<section class="block" aria-label={t(group ? "ui.inspectorScore" : "ui.scopeSong")}>
  <h3>{t(group ? "ui.inspectorScore" : "ui.scopeSong")}</h3>
  {#if group}
    <div class="row">
      <span class="name-cell">{t("ui.inspectorName")}</span>
      <span class="value ellipsis">
        <span class="muted">{t("ui.scoreN", { n: group.number })}{#if player}&nbsp;·&nbsp;{/if}</span>{#if player}<InlineName value={player.name} title={t("ui.renameHelp")} onrename={(name) => onrename(player.id, name)} />{/if}
      </span>
    </div>
    {#if player}
      <div class="row">
        <span class="name-cell">{t("ui.instrument")}</span>
        <span class="value"><InstrumentButton target={{ kind: "score", id: player.id }} label={t("ui.instrument")} look="inspector" /></span>
      </div>
    {/if}
    <div class="row" title={t("ui.exportCharsHelp")}>
      <span class="name-cell">{t("ui.inspectorScoreTracks")}</span>
      <span class="value digits">{t("ui.inspectorScoreTracksValue", { tracks: group.trackIds.length, chars: scoreChars.toLocaleString() })}</span>
    </div>
  {:else}
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongTitle")}</span>
      <span class="value ellipsis" title={song.meta.title}>{song.meta.title || t("ui.recoverUntitled")}</span>
      <button class="small" title={t("ui.songInfoHelp")} onclick={onsonginfo}>{t("ui.songInfo")}</button>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongLength")}</span>
      <span class="value digits">{t("ui.inspectorSongLengthValue", { time: clock(summary.seconds), bars: summary.bars })}</span>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.numTempo")}</span>
      <span class="value digits">{tempoText}</span>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongMeterKey")}</span>
      <span class="value">{summary.meter.beats}/{summary.meter.unit} · {keyLabel}{#if changes > 0}<span class="muted">&nbsp;{t("ui.inspectorSongChanges", { count: changes })}</span>{/if}</span>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongMakeup")}</span>
      <span class="value digits">{t("ui.inspectorSongMakeupValue", { scores: summary.scores, tracks: summary.tracks, notes: summary.notes.toLocaleString() })}</span>
    </div>
    {#if overTracks.length > 0}
      <button class="row link" title={t("ui.inspectorSongOverHelp")} onclick={() => onpicktrack(overTracks[0]!.id)}>
        <span class="name-cell">{t("ui.inspectorChars")}</span>
        <span class="value over">{t("ui.inspectorSongOver", { count: overTracks.length })}</span>
      </button>
    {:else}
      <div class="row">
        <span class="name-cell">{t("ui.inspectorChars")}</span>
        <span class="value muted">{t("ui.inspectorSongCharsOk")}</span>
      </div>
    {/if}
  {/if}
  <VolumeScopeRows {song} {groups} {group} {colors} {trackName} {volumeStep} {onscope} {onpicktrack} {onbulk} />
  {#if onensemble}<button class="small ensemble" title={t("ui.labEnsembleHelp")} onclick={onensemble}>{t("ui.labEnsemble")}…</button>{/if}
</section>

<style>
  .block {
    display: flex;
    flex-direction: column;
    padding: var(--space-3) var(--space-4);
    font-size: var(--size-body);
  }
  h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--size-label);
    font-weight: 600;
    color: var(--text-secondary);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--row-dense);
  }
  button.row {
    width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-inner);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    height: auto;
  }
  button.row:hover {
    background: var(--bg-hover);
  }
  .name-cell {
    flex: 0 1 auto;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-secondary);
  }
  .value {
    flex: 1;
    min-width: 0;
    text-align: right;
  }
  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .digits {
    font-variant-numeric: tabular-nums;
  }
  .over {
    color: var(--danger);
  }
  .ensemble {
    align-self: flex-start;
    margin-top: var(--space-2);
  }
</style>
