<script lang="ts">
  import Icon from "./Icon.svelte";
  import { levelIcon } from "./levelClass";

  /** 글 앞에 두는 상태 아이콘 (오류, 경고, 안내). 뜻은 옆의 글이 전하므로 화면 낭독기는 읽지 않는다 */
  let { level }: { level: string } = $props();
</script>

<span class="status-icon {level}" aria-hidden="true"><Icon name={levelIcon(level)} status /></span>

<style>
  .status-icon {
    display: inline-flex;
    flex: none;
    color: var(--text-secondary);
  }
  .status-icon.warning {
    color: var(--state-stale-icon);
  }
  .status-icon.error {
    color: var(--state-error);
  }
</style>
