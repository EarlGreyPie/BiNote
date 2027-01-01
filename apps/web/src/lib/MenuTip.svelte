<script lang="ts">
  import { menuTip, menuTipPlace } from "./menuTip.svelte";

  /** 메뉴 줄의 툴팁 하나 (menuTip.svelte.ts). 앱의 테마 색을 쓴다 */
  const tip = $derived(menuTip.now);
  let width = $state(0);
  let height = $state(0);
  const pos = $derived(tip && menuTipPlace(tip, { width, height }, { width: innerWidth, height: innerHeight }));
</script>

{#if tip && pos}
  <div class="menu-tip" role="tooltip" bind:offsetWidth={width} bind:offsetHeight={height} style:left="{pos.left}px" style:top="{pos.top}px" style:visibility={width ? undefined : "hidden"}>{tip.text}</div>
{/if}

<style>
  /* 공통 UI 규격 툴팁: 모서리 6, 안쪽 여백 8·5, 글자 라벨, 그림자 2단계, 표시 순서 4000 */
  .menu-tip {
    position: fixed;
    z-index: 4000;
    width: max-content;
    max-width: min(320px, calc(100vw - 8px));
    padding: 5px 8px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    box-shadow: var(--elevation-2);
    font-size: var(--size-label);
    line-height: 1.5;
    white-space: pre-line;
    pointer-events: none;
  }
  /* 한국어는 낱말 가운데서 줄을 바꾸지 않는다 */
  .menu-tip:lang(ko) {
    word-break: keep-all;
    overflow-wrap: anywhere;
  }
</style>
