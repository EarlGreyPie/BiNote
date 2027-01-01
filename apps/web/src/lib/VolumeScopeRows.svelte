<script lang="ts">
  import type { Song } from "@mmlce/core";
  import { instrumentLabel, t } from "./i18n.svelte";
  import { instrumentRows, scoreScope, type PaneScope } from "./paneScope";
  import type { ScoreGroup } from "./scores";
  import TrackVolumeStep from "./TrackVolumeStep.svelte";
  import type { VolumeStepper } from "./trackVolumeStep";

  /**
   * 곡 전체나 악보 하나의 MML 볼륨(v) 줄 (1.1.5): 전체 −/+, 그 아래 악기마다(곡) 또는 트랙마다(악보) −/+, 볼륨 일괄 조정 버튼.
   * 살펴보기 칸(InspectorScope)과 곡·악보 볼륨 창(VolumeScopeSheet)이 함께 쓴다. 셈은 모두 volumeStep 하나다
   */
  interface Props {
    song: Song;
    groups: readonly ScoreGroup[];
    /** 고른 악보. 없으면 곡 전체 */
    group: ScoreGroup | undefined;
    colors: ReadonlyMap<string, string>;
    trackName: (trackId: string) => string;
    volumeStep: VolumeStepper;
    onscope: (scope: PaneScope) => void;
    onpicktrack: (trackId: string) => void;
    /** 볼륨 일괄 조정 창을 이 범위로 연다 */
    onbulk: () => void;
  }

  let { song, groups, group, colors, trackName, volumeStep, onscope, onpicktrack, onbulk }: Props = $props();

  const scope = $derived(group ? ("score" as const) : ("song" as const));
  const anchor = $derived(group?.trackIds[0] ?? song.tracks[0]?.id ?? "");
  const rows = $derived(group ? [] : instrumentRows(song, groups));
  const tracks = $derived(group ? song.tracks.filter((tr) => group.trackIds.includes(tr.id)) : []);
  const locked = $derived(volumeStep.lockedNames(scope, anchor));

  function pickScore(number: number | undefined) {
    const next = number === undefined ? undefined : scoreScope(groups, number);
    if (next) onscope(next);
  }
</script>

<div class="row total">
  <span class="name-cell">{t("ui.mmlVolume")}</span>
  <span class="value"><span class="tag">{t("ui.volumeInSong")}</span><TrackVolumeStep stepper={volumeStep} {scope} trackId={anchor} name={t(group ? "ui.scoreVolumeStep" : "ui.songVolumeStep")} /></span>
</div>
{#if locked}<p class="muted note">{t("ui.volumeStepLocked", { names: locked })}</p>{/if}
{#if group}
  <div class="each" role="group" aria-label={t("ui.volumeByTrack")}>
    <span class="head">{t("ui.volumeByTrack")}</span>
    {#each tracks as tr (tr.id)}
      <div class="row">
        <button class="pick" title={trackName(tr.id)} onclick={() => onpicktrack(tr.id)}>
          <span class="dot" style:background={colors.get(tr.id) ?? tr.color}></span><span class="ellipsis">{tr.name}</span>
        </button>
        <TrackVolumeStep stepper={volumeStep} trackId={tr.id} name={`${trackName(tr.id)} ${t("ui.mmlVolume")}`} />
      </div>
    {/each}
  </div>
{:else if rows.length > 0}
  <div class="each" role="group" aria-label={t("ui.volumeByInstrument")}>
    <span class="head" title={t("ui.volumeByInstrumentHelp")}>{t("ui.volumeByInstrument")}</span>
    {#each rows as r (r.key)}
      {@const name = instrumentLabel(r.ref)}
      {@const places = t("ui.instrumentPlaces", { scores: r.scores.join(", "), count: r.trackIds.length })}
      <div class="row">
        <button class="pick two" title={`${name} · ${places}\n${t("ui.instrumentPlacesHelp")}`} onclick={() => pickScore(r.scores[0])}>
          <span class="ellipsis">{name}</span><span class="ellipsis places">{places}</span>
        </button>
        <TrackVolumeStep stepper={volumeStep} scope="instrument" trackId={r.trackIds[0]!} name={`${name} ${t("ui.mmlVolume")}`} />
      </div>
    {/each}
  </div>
{/if}
<button class="small bulk" title={t("ui.volumeBulkHelp")} onclick={onbulk}>{t("ui.volumeBulk")}…</button>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--row-dense);
  }
  .name-cell {
    flex: 0 0 auto;
    color: var(--text-secondary);
  }
  .value {
    flex: 1;
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 2px var(--space-2);
  }
  .tag {
    font-size: var(--size-caption);
    color: var(--text-secondary);
    white-space: nowrap;
  }
  .each {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: var(--space-2) 0;
    padding: var(--space-2);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .head {
    font-size: var(--size-caption);
    color: var(--text-secondary);
  }
  .pick {
    flex: 1;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--row-dense);
    padding: 0 var(--space-1);
    border: 0;
    border-radius: var(--radius-inner);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .pick:hover {
    background: var(--bg-hover);
  }
  /* 좁은 칸에서도 어느 악보의 몇 트랙인지 잘리지 않게 두 줄로 쓴다 */
  .pick.two {
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    padding-block: 2px;
    line-height: 1.3;
  }
  .places {
    font-size: var(--size-caption);
    color: var(--text-secondary);
  }
  .ellipsis {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  .note {
    margin: 0;
    font-size: var(--size-caption);
  }
  .bulk {
    align-self: flex-start;
  }
</style>
