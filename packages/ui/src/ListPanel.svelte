<!--
  목록 판 (공통 UI 규격 2판 "목록 줄" + "카드"). 템포·메모·마커·버전 목록이 함께 쓴다.
  제목은 판 밖 위에 라벨(12, 600)로, 판은 테두리 대신 옅은 그림자(0.5px 선 + 아래 1px)로 그린다.
  줄은 ListRow로 넣는다. 위아래 화살표·Home·End로 줄 사이를 옮겨 다닌다(옮기기만 하고 고르지는 않는다. 고르기는 Space·Enter·누르기).
  @mmlce/ui · MIT (packages/ui/LICENSE)
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    /** 판 위 라벨. 없으면 화면에는 안 보이고 ariaLabel만 쓴다 */
    title?: string;
    /** 화면 읽기 프로그램용 이름 (title이 없을 때 꼭 준다) */
    ariaLabel?: string;
    /** 줄이 없을 때 */
    empty?: boolean;
    /** 줄이 없을 때 보일 글 (쓰는 쪽이 번역해서 넘긴다) */
    emptyText?: string;
    /** 라벨 오른쪽 단추 자리 (더하기 등) */
    actions?: Snippet;
    /** ListRow들 */
    children: Snippet;
  }

  let { title, ariaLabel, empty = false, emptyText, actions, children }: Props = $props();
  let list = $state<HTMLDivElement>();
  const titleId = $props.id();

  function keydown(e: KeyboardEvent) {
    if (!list || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const rows = [...list.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])')];
    if (rows.length === 0) return;
    const at = rows.findIndex((r) => r === document.activeElement);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : e.key === "ArrowDown" ? Math.min(rows.length - 1, at + 1) : at < 0 ? 0 : Math.max(0, at - 1);
    e.preventDefault();
    rows[next]?.focus();
    rows[next]?.scrollIntoView({ block: "nearest" });
  }
</script>

<section class="ui-list-panel">
  {#if title || actions}
    <header>
      {#if title}<span class="title" id={titleId}>{title}</span>{/if}
      {#if actions}<span class="actions">{@render actions()}</span>{/if}
    </header>
  {/if}
  <div class="box">
    {#if empty}
      {#if emptyText}<p class="empty">{emptyText}</p>{/if}
    {:else}
      <div
        class="rows"
        role="listbox"
        tabindex="-1"
        aria-label={title ? undefined : ariaLabel}
        aria-labelledby={title ? titleId : undefined}
        bind:this={list}
        onkeydown={keydown}
      >
        {@render children()}
      </div>
    {/if}
  </div>
</section>

<style>
  .ui-list-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-height: 0;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: 0 var(--space-2);
  }
  .title {
    font: var(--type-label);
    font-weight: 600;
    color: var(--text-secondary);
  }
  .actions {
    display: flex;
    gap: var(--space-2);
  }
  .box {
    min-height: 0;
    overflow: auto;
    padding: var(--space-2);
    border-radius: var(--radius-card);
    background: var(--bg-panel);
    /* 카드: 테두리 대신 그림자 1단 */
    box-shadow: var(--elevation-1);
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 1px;
    outline: none;
  }
  .empty {
    margin: 0;
    padding: var(--space-5) var(--space-4);
    font: var(--type-caption);
    color: var(--text-tertiary);
    text-align: center;
  }
</style>
