<script lang="ts" module>
  /** 누른 자리 옆에 뜨는 작은 메뉴의 줄. 글만 있으면 묶음 제목 */
  export type PopItem = "-" | { readonly heading: string } | { readonly label: string; readonly checked?: boolean; readonly disabled?: boolean; readonly run: () => void };
</script>

<script lang="ts">
  import { onMount } from "svelte";

  interface Props {
    label: string;
    items: readonly PopItem[];
    /** 붙일 자리 (화면 좌표) */
    anchor: { readonly left: number; readonly top: number; readonly bottom: number };
    onclose: (refocus: boolean) => void;
  }
  let { label, items, anchor, onclose }: Props = $props();

  let panel: HTMLElement;
  let place = $state({ left: 0, top: 0 });
  const rows = () => Array.from(panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));

  onMount(() => {
    const { width, height } = panel.getBoundingClientRect();
    const below = anchor.bottom + 4;
    place = {
      left: Math.max(4, Math.min(anchor.left, window.innerWidth - width - 4)),
      top: below + height <= window.innerHeight - 4 ? below : Math.max(4, anchor.top - 4 - height),
    };
    (panel.querySelector<HTMLButtonElement>("[aria-checked=true]") ?? rows()[0])?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (!panel.contains(e.target as Node)) onclose(false);
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  });
  function keydown(e: KeyboardEvent) {
    // 앱 단축키(재생, 커서 옮기기)로 새지 않게 여기서 멈춘다
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      return onclose(true);
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const list = rows();
    const now = list.indexOf(document.activeElement as HTMLButtonElement);
    list[(now + step + list.length) % list.length]?.focus();
  }
</script>

<div class="pop" role="menu" tabindex="-1" aria-label={label} bind:this={panel} style:left="{place.left}px" style:top="{place.top}px" onkeydown={keydown}>
  {#each items as item, k (k)}
    {#if item === "-"}<hr />
    {:else if "heading" in item}<small>{item.heading}</small>
    {:else}
      <button
        role={item.checked === undefined ? "menuitem" : "menuitemradio"}
        aria-checked={item.checked}
        disabled={item.disabled}
        onclick={() => {
          onclose(true);
          item.run();
        }}>{#if item.checked !== undefined}<i>{item.checked ? "✓" : ""}</i>{/if}{item.label}</button>
    {/if}
  {/each}
</div>

<style>
  .pop {
    position: fixed;
    z-index: var(--layer-menu);
    min-width: 9rem;
    max-height: calc(100dvh - 8px);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 4px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
    font-size: var(--size-body);
  }
  button {
    display: flex;
    gap: 4px;
    min-height: var(--ctl-h);
    align-items: center;
    padding: 4px 10px;
    border: 0;
    background: none;
    text-align: left;
    white-space: nowrap;
  }
  button:focus-visible,
  button:hover:not(:disabled) {
    background: var(--bg-hover);
  }
  i {
    width: 1.1em;
    font-style: normal;
    color: var(--accent-text);
  }
  hr {
    width: 100%;
    margin: 4px 0;
    border: 0;
    border-top: 1px solid var(--line);
  }
  small {
    padding: 4px 10px 2px;
    color: var(--muted);
    font-size: var(--size-label);
  }
</style>
