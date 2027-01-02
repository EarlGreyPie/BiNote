<script lang="ts">
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { looseView } from "./looseView.svelte";

  /** 글자 수 옆 표시: 게임 밖 길이가 있어 고친 뒤 글자 수가 달라질 수 있는 트랙 (세는 것은 막지 않는다). 없는 트랙이면 아무것도 그리지 않는다 */
  interface Props {
    trackId: string | undefined;
  }
  let { trackId }: Props = $props();
</script>

{#if trackId !== undefined && looseView.counts.has(trackId)}
  <span class="loose-mark" role="img" title={t("ui.looseChars")} aria-label={t("ui.looseChars")}><Icon name="alert-triangle" size={12} /></span>
{/if}

<style>
  .loose-mark {
    display: inline-flex;
    margin-left: 3px;
    vertical-align: -1px;
    color: var(--state-stale-icon);
    cursor: help;
  }
</style>
