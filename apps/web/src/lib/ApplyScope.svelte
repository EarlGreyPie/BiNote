<script lang="ts">
  import { t } from "./i18n.svelte";

  /**
   * 적용 버튼 옆의 바뀔 범위 한 줄 (조옮김, 볼륨 일괄 조정, 화음 감쇠, 장조·단조 바꾸기).
   * 반복 구간이 있으면 이 창들은 그 마디로 시작하므로, 어디가 바뀌는지 적용하기 바로 전에 보인다
   */
  interface Props {
    /** 범위 이름 (이 트랙, 곡 전체, 선택한 음 (3)) */
    scope: string | undefined;
    /** 바꿀 마디. all: 모든 마디, undefined: 마디를 가리지 않음(선택한 음), 빈 글: 아직 읽을 수 없음 */
    bars: "all" | (string & {}) | undefined;
  }
  let { scope = "", bars }: Props = $props();
</script>

<span class="apply-scope" data-apply-scope>
  {#if bars === undefined}{t("ui.applyScope", { scope })}
  {:else if bars === "all"}{t("ui.applyScopeAll", { scope })}
  {:else if bars !== ""}{t("ui.applyScopeBars", { scope, bars })}{/if}
</span>

<style>
  .apply-scope {
    flex: 1 1 10em;
    min-width: 0;
    align-self: center;
    color: var(--text-secondary);
    font-size: var(--size-label);
    overflow-wrap: anywhere;
    word-break: keep-all;
  }
</style>
