<script lang="ts" module>
  import type { BarRange } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import type { VolumeStepScope } from "./trackVolumeStep";

  /** 바뀌는 트랙: 범위와 그 트랙, 보여 줄 이름 ("곡 전체", "악보1", "악보1 · 멜로디") */
  export interface BarTarget {
    readonly scope: VolumeStepScope;
    readonly trackId: string;
    readonly name: string;
  }

  /** "3마디", "3-4마디" */
  export const barsText = ([from, to]: BarRange): string => (from === to ? t("ui.recordTakesBar", { n: from }) : t("ui.recordTakesBars", { from, to }));
</script>

<script lang="ts">
  import { barBounds, toFloat, type Song } from "@mmlce/core";
  import { clockText } from "./loopTranscribe";
  import TrackVolumeStep from "./TrackVolumeStep.svelte";
  import type { BarVolumeStepper } from "./trackVolumeStep";
  import { wholeToSecondsFn } from "./waveform";

  /**
   * 선택한 마디(반복 구간이 걸친 마디)의 요약과 MML 볼륨(v) −/+ (1.1.5). 살펴보기 칸과 곡·악보 볼륨 창이 함께 쓴다.
   * 바뀌는 트랙은 왼쪽 목록에서 고른 것(트랙, 악보, 곡 전체)이고, 셈은 볼륨 일괄 조정의 "선택 마디만"과 같다
   */
  interface Props {
    song: Song;
    bars: BarRange;
    stepper: BarVolumeStepper;
    target: BarTarget;
  }

  let { song, bars, stepper, target }: Props = $props();

  const range = $derived(barsText(bars));
  const seconds = $derived.by(() => {
    const at = wholeToSecondsFn(song.tempo);
    return at(toFloat(barBounds(song.timeSig, bars[1])[1])) - at(toFloat(barBounds(song.timeSig, bars[0])[0]));
  });
  const count = $derived(stepper.count(target.scope, target.trackId));
</script>

<section aria-label={t("ui.barsSection")}>
  <h3>{t("ui.barsSection")}<span class="muted target" title={target.name}>{target.name}</span></h3>
  <div class="row">
    <span class="name-cell">{t("ui.barsRange")}</span>
    <span class="value">{range}</span>
  </div>
  <div class="row">
    <span class="name-cell">{t("ui.inspectorSongLength")}</span>
    <span class="value">{t("ui.inspectorSongLengthValue", { time: clockText(seconds), bars: bars[1] - bars[0] + 1 })}</span>
  </div>
  <div class="row" title={t("ui.barsNotesHelp")}>
    <span class="name-cell">{t("ui.barsNotes")}</span>
    <span class="value count">{count.toLocaleString()}</span>
  </div>
  <div class="row">
    <span class="name-cell">{t("ui.mmlVolume")}</span>
    <!-- 끝에 닿아 멈춘 표시는 그 마디에서만 뜻이 있다 -->
    <span class="value">{#key range}<TrackVolumeStep {stepper} scope={target.scope} trackId={target.trackId} name={t("ui.barsVolumeStep")} help={t("ui.barsVolumeStepHelp")} />{/key}</span>
  </div>
</section>

<style>
  section {
    font-size: var(--size-body);
  }
  h3 {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    margin: 0 0 var(--space-2);
    font-size: var(--size-label);
    font-weight: 600;
    color: var(--text-secondary);
    white-space: nowrap;
  }
  .target {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 400;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--row-dense);
  }
  .name-cell {
    flex: 0 1 auto;
    color: var(--text-secondary);
  }
  .value {
    flex: 1;
    min-width: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
