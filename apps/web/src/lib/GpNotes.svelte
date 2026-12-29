<script lang="ts">
  import type { GpReport } from "@mmlce/midi";
  import type { GpCounts } from "./gpImport";
  import { t } from "./i18n.svelte";

  /** 가져오기 창에서 기타 프로 파일을 어떻게 읽었는지 알리는 줄 */
  interface Props {
    gp: GpReport;
    counts: GpCounts;
    /** 튜닝이 다른 트랙을 한 연주자에 모았는지 */
    mixed: boolean;
  }
  let { gp, counts, mixed }: Props = $props();
</script>

<p class="notes" data-testid="gp-notes">
  {#if gp.barsPlayed !== gp.barsWritten}<span class="muted">{t("ui.gpUnrolled", { before: gp.barsWritten, after: gp.barsPlayed })}</span>{/if}
  {#if gp.tooLong !== undefined}<span class="warn">{t("ui.gpTooLong", { bars: gp.tooLong })}</span>{/if}
  {#if gp.unresolved > 0}<span class="warn">{t("ui.gpUnresolved", { count: gp.unresolved })}</span>{/if}
  {#if gp.sections > 0}<span class="muted">{t("ui.gpSections", { count: gp.sections })}</span>{/if}
  {#if gp.linearTempos > 0}<span class="muted">{t("ui.gpLinearTempo", { count: gp.linearTempos })}</span>{/if}
  {#if gp.swing}<span class="muted">{t("ui.gpSwing")}</span>{/if}
  {#if counts.highFret > 0}<span class="muted">{t("ui.gpHighFret", { count: counts.highFret })}</span>{/if}
  {#if counts.overfull > 0}<span class="warn">{t("ui.gpOverfull", { count: counts.overfull })}</span>{/if}
  {#if mixed}<span class="warn">{t("ui.gpMixedTuning")}</span>{/if}
</p>

<style>
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    margin: 8px 0 0;
  }
  .notes:empty {
    display: none;
  }
  .warn {
    color: var(--danger);
  }
</style>
