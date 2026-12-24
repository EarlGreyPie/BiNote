<script lang="ts">
  import { emptyingTracks } from "./emptyingTracks.svelte";
  import { t } from "./i18n.svelte";

  /** 트랙 이름 옆 표시: 화음 병합 칸에서 비우기로 한 트랙 (실험실 mergeTarget). 아니면 아무것도 그리지 않는다 */
  interface Props {
    trackId: string;
  }
  let { trackId }: Props = $props();
</script>

{#if emptyingTracks.ids.has(trackId)}<span class="emptying">{t("ui.mergeTargetEmptying")}</span>{/if}

<style>
  .emptying {
    flex: none;
    padding: 0 6px;
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--danger) 15%, transparent);
    color: var(--danger);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
</style>
