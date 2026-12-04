<!--
  목록 줄 (공통 UI 규격 2판 "목록 줄"). 템포·메모·마커·버전 목록이 함께 쓴다.
  줄 높이는 밀도 토큰을 따른다: dense 28 · regular 32 · twoLine 44 (터치 넉넉 밀도에서는 36 · 42 · 56).
  모양: [자리] 이름 [값]. 자리와 값은 고정폭 숫자. 고른 줄은 강조색 옅은 바탕.
  키보드: 줄에서 Enter = 여는 동작(없으면 고르기), Space = 고르기. 위아래 옮겨 다니기는 ListPanel이 맡는다.
  @mmlce/ui · MIT (packages/ui/LICENSE)
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    /** 고른 줄 */
    selected?: boolean;
    /** 줄 높이 단계 */
    size?: "dense" | "regular" | "twoLine";
    /** Tab으로 들어올 줄. 처음 값은 고른 줄. 고른 줄이 없는 목록에서는 쓰는 쪽이 첫 줄에 true를 준다 */
    focusable?: boolean;
    disabled?: boolean;
    /** 줄 위에 올리면 뜨는 글 (이름이 잘릴 때 전체 이름 등) */
    title?: string;
    /** 왼쪽 자리 (마디 번호, 시각 등). 고정폭 숫자로 그린다 */
    lead?: Snippet;
    /** 이름 */
    children: Snippet;
    /** 둘째 줄 (twoLine에서 날짜·설명 등) */
    sub?: Snippet;
    /** 오른쪽 값 (템포 값, 단추 등) */
    trail?: Snippet;
    onselect?: () => void;
    /** 두 번 누르기 또는 Enter (여는 동작). 없으면 Enter도 고르기 */
    onactivate?: () => void;
  }

  let { selected = false, size = "regular", focusable, disabled = false, title, lead, children, sub, trail, onselect, onactivate }: Props = $props();

  function keydown(e: KeyboardEvent) {
    if (disabled || e.target !== e.currentTarget) return;
    if (e.key === "Enter") {
      e.preventDefault();
      (onactivate ?? onselect)?.();
    } else if (e.key === " ") {
      e.preventDefault();
      onselect?.();
    }
  }
</script>

<div
  class="ui-list-row"
  class:dense={size === "dense"}
  class:two-line={size === "twoLine"}
  class:selected
  class:disabled
  role="option"
  aria-selected={selected}
  aria-disabled={disabled || undefined}
  tabindex={(focusable ?? selected) ? 0 : -1}
  {title}
  onclick={() => !disabled && onselect?.()}
  ondblclick={() => !disabled && onactivate?.()}
  onkeydown={keydown}
>
  {#if lead}<span class="lead">{@render lead()}</span>{/if}
  <span class="name">
    <span class="main">{@render children()}</span>
    {#if sub}<span class="sub">{@render sub()}</span>{/if}
  </span>
  {#if trail}<span class="trail">{@render trail()}</span>{/if}
</div>

<style>
  .ui-list-row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-height: var(--row-regular);
    padding: 0 var(--space-4);
    border-radius: var(--radius-inner);
    color: var(--text-primary);
    font-size: var(--body-size);
    line-height: 1.3;
    cursor: default;
    user-select: none;
    transition: background-color var(--motion-fast) var(--motion-easing);
  }
  .ui-list-row.dense {
    min-height: var(--row-dense);
  }
  .ui-list-row.two-line {
    min-height: var(--row-two-line);
  }
  .ui-list-row:hover {
    background: var(--bg-hover);
  }
  .ui-list-row.selected {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  /* 초점 고리: 목록 판이 넘침을 자르므로 바깥 대신 안쪽에 그린다 */
  .ui-list-row:focus-visible {
    outline: var(--focus-ring-width) solid var(--accent);
    outline-offset: -2px;
  }
  .ui-list-row.disabled {
    opacity: var(--disabled-opacity);
  }
  .lead,
  .trail {
    flex: none;
    font-variant-numeric: tabular-nums;
    color: var(--text-secondary);
  }
  .trail {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .name {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .main,
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font: var(--type-caption);
    color: var(--text-secondary);
  }
</style>
