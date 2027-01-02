<script lang="ts">
  import { t } from "./i18n.svelte";

  /** 만든 &가 음색 경계를 넘는 곳의 알림 (슬라이드·벤딩·꾸밈음·기타 프로 가져오기 창이 함께 쓴다). 잰 자리와 실측 전 자리를 나눠 적는다 */
  interface Props {
    /** zoneWrong은 zoneCrossings에 들어 있다 */
    result: { readonly zoneCrossings: number; readonly zoneWrong: number };
    /** 미리 보기의 세로 점선 표시를 앞에 단다 */
    dashed?: boolean;
  }

  let { result, dashed = false }: Props = $props();
  const maybe = $derived(result.zoneCrossings - result.zoneWrong);
</script>

{#if result.zoneWrong > 0}<p class="msg-warn">{#if dashed}<span class="zone-key"></span>{/if}{t("ui.tieCrossWrong", { n: result.zoneWrong })}</p>{/if}
{#if maybe > 0}<p class="msg-warn" title={t("ui.tieCrossPendingHelp")}>{#if dashed}<span class="zone-key"></span>{/if}{t("ui.tieCrossMaybe", { n: maybe })}</p>{/if}

<style>
  .msg-warn {
    margin: 4px 0;
  }
  .zone-key {
    display: inline-block;
    width: 0;
    height: 0.9em;
    margin-right: 6px;
    vertical-align: -0.1em;
    border-left: 2px dashed var(--danger);
  }
</style>
