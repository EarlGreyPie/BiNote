<script lang="ts">
  import { onMount, tick } from "svelte";
  import { menuTips, tipOf } from "./menuTip.svelte";

  /** 롤 마디 번호 줄을 오른쪽 클릭(터치·펜은 길게 누르기)하면 뜨는 작은 메뉴 */
  interface Props {
    x: number;
    y: number;
    /** 메뉴 머리 (누른 마디) */
    title: string;
    items: readonly { readonly label: string; readonly title?: string | undefined; readonly run: () => void }[];
    onclose: () => void;
  }

  let { x, y, title, items, onclose }: Props = $props();
  let panel: HTMLDivElement;
  let pos = $state({ left: 0, top: 0 });
  let placed = $state(false);

  onMount(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    void tick().then(() => {
      const margin = 4;
      pos = {
        left: Math.max(margin, Math.min(x, innerWidth - panel.offsetWidth - margin)),
        top: Math.max(margin, Math.min(y, innerHeight - panel.offsetHeight - margin)),
      };
      placed = true;
      panel.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    });
    return () => before?.focus({ preventScroll: true });
  });

  /** 메뉴를 연 누르기(마디 번호 줄 오른쪽 누르기)가 창까지 올라와 바로 닫지 않게, 연 뒤의 누르기만 본다 */
  const openedAt = performance.now();
  function onwindowpointerdown(e: PointerEvent) {
    if (e.timeStamp <= openedAt) return;
    if (!panel.contains(e.target as Node)) onclose();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
  }
</script>

<svelte:window onpointerdown={onwindowpointerdown} {onkeydown} onresize={onclose} />

<div class="bar-menu" role="menu" tabindex="-1" bind:this={panel} use:menuTips style:left="{pos.left}px" style:top="{pos.top}px" style:visibility={placed ? "visible" : "hidden"}>
  <p class="muted">{title}</p>
  {#each items as item (item.label)}
    <button role="menuitem" {...tipOf(item.title)} onclick={() => (item.run(), onclose())}>{item.label}</button>
  {/each}
</div>

<style>
  .bar-menu {
    position: fixed;
    z-index: 60;
    min-width: 200px;
    padding: 4px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  }
  p {
    margin: 2px 8px 4px;
    font-size: var(--size-label);
  }
  .muted {
    color: var(--muted);
  }
  button {
    display: block;
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    padding: 5px 8px;
  }
  button:hover {
    background: var(--bg-hover);
  }
</style>
