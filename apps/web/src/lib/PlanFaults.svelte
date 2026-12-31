<script lang="ts">
  import { faultRules, faultText, type PlanFault } from "@mmlce/mml";
  import { t } from "./i18n.svelte";

  /** 끝 확인(plan-verify.ts)에서 어긋난 계획이라 적용할 수 없다는 안내. 연주 누락음 고치기 창과 곡 전체 계획이 함께 쓴다 */
  let { faults }: { faults: readonly PlanFault[] | undefined } = $props();
</script>

{#if faults}<p class="msg-error" role="alert" title={faultText(faults)}>{t("ui.planFault", { rules: faultRules(faults) })}</p>{/if}
