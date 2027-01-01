<script lang="ts">
  import Icon from "./Icon.svelte";
  import { t } from "./i18n.svelte";
  import { tipOf } from "./menuTip.svelte";
  import { volumeSpanText, type VolumeStepper, type VolumeStepScope } from "./trackVolumeStep";

  /**
   * 트랙 볼륨 v 묶음: [−] v5-v12 [+]. 한 번 누름 = ±1 = 실행 취소 한 칸 (꾹 눌러 잇달아 바꾸지 않는다: 곡을 바꾸는 버튼이라 잘못 눌렀을 때 값이 크다).
   * 끝에 닿아 멈춘 소리가 있으면 범위 글에 색을 넣는다. 메뉴에서는 개수도 붙인다 (다른 자리는 칸이 밀리지 않게 상태줄 알림만)
   */
  interface Props {
    stepper: VolumeStepper;
    scope?: VolumeStepScope;
    trackId: string;
    /** 버튼 이름에 붙일 대상 ("연주자 1-2", "악보 볼륨 v" 등) */
    name: string;
    /** 트랙 메뉴 안: ↑↓로 지나가는 메뉴 항목이 된다 */
    menuitem?: boolean;
    /** 도움말. 없으면 범위마다 정한 글 */
    help?: string | undefined;
  }

  let { stepper, scope = "track", trackId, name, menuitem = false, help }: Props = $props();

  const HELP = { track: "ui.trackVolumeStepHelp", score: "ui.scoreVolumeStepHelp", instrument: "ui.instrumentVolumeStepHelp", song: "ui.songVolumeStepHelp", together: "ui.togetherVolumeStepHelp" } as const;
  const tracks = $derived(stepper.tracks(scope, trackId));
  const span = $derived(stepper.span(scope, trackId));
  const locked = $derived(stepper.lockedNames(scope, trackId));
  // 음이 없거나 모두 v0이면 바꿀 것이 없다
  const disabled = $derived(!!locked || !span || span[1] < stepper.quietest());
  const title = $derived(locked ? (scope === "track" ? t("ui.trackLockedFlash") : t("ui.volumeStepLocked", { names: locked })) : (help ?? t(HELP[scope])));

  /** 마지막으로 눌러 끝에 닿은 결과. 그 뒤 곡이 바뀌면(실행 취소 등) 보이지 않는다 */
  let stopped = $state.raw<{ clamped: number; edge: number; notes: readonly unknown[] } | undefined>(undefined);
  const shownStop = $derived(stopped && stopped.notes.length === tracks.length && tracks.every((tr, i) => tr.notes === stopped!.notes[i]) ? stopped : undefined);

  function step(e: MouseEvent, by: number) {
    e.preventDefault();
    e.stopPropagation();
    const r = stepper.step(scope, trackId, by);
    stopped = r && r.clamped > 0 ? { ...r, notes: stepper.tracks(scope, trackId).map((tr) => tr.notes) } : undefined;
  }
</script>

<span class="tv" role="group" aria-label={name} {...menuitem ? tipOf(title) : { title }}>
  <button class="small" role={menuitem ? "menuitem" : undefined} {disabled} aria-label={t("ui.trackVolumeStepDown", { name })} onclick={(e) => step(e, -1)}><Icon name="minus" size={12} /></button>
  <span class="range" class:stop={shownStop} aria-live="polite">{volumeSpanText(span)}</span>
  <button class="small" role={menuitem ? "menuitem" : undefined} {disabled} aria-label={t("ui.trackVolumeStepUp", { name })} onclick={(e) => step(e, 1)}><Icon name="plus" size={12} /></button>
  {#if menuitem && shownStop}<span class="note">{t("ui.trackVolumeStopped", { count: shownStop.clamped, edge: shownStop.edge })}</span>{/if}
</span>

<style>
  .tv {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    white-space: nowrap;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 24px;
    min-height: 0;
    height: 22px;
    padding: 0;
  }
  :global([data-density="roomy"]) button {
    min-width: 40px;
    height: 36px;
  }
  /* "v10-v15"가 들어가는 폭을 늘 잡아 두어, 누르는 동안 + 버튼이 움직이지 않는다 */
  .range {
    min-width: 4.6em;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .range.stop {
    color: var(--danger);
  }
  .note {
    font-size: var(--size-caption);
    color: var(--danger);
  }
</style>
