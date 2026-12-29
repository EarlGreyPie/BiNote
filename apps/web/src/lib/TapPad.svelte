<script lang="ts">
  import { t } from "./i18n.svelte";
  import type { TapEntry } from "./tapEntryState.svelte";

  /**
   * 두드려 넣기의 두드림 판 (화면 아래). 왼쪽과 오른쪽은 같은 뜻이라 두 엄지로 번갈아 두드린다.
   * 닿는 순간(pointerdown)에 받고, 확대·길게 누르기 메뉴·글자 선택이 일어나지 않게 막는다. 펜도 손가락과 같다
   */
  let { tap, ready }: { tap: TapEntry; ready: boolean } = $props();
  const busy = $derived(tap.run !== undefined || tap.preparing);
  /** 지금 누르고 있는 손가락 → 쪽 */
  let held = $state.raw<ReadonlyMap<number, number>>(new Map());

  function down(e: PointerEvent, side: number) {
    e.preventDefault();
    if (e.pointerType === "mouse" && e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    held = new Map(held).set(e.pointerId, side);
    tap.down(`p${e.pointerId}`, e.timeStamp);
  }
  function up(e: PointerEvent) {
    if (!held.has(e.pointerId)) return;
    const next = new Map(held);
    next.delete(e.pointerId);
    held = next;
    tap.up(`p${e.pointerId}`, e.timeStamp);
  }
  /** iOS는 pointerdown을 막아도 두 번 누르기 확대·길게 누르기가 남아 touchstart도 막는다 */
  function still(node: HTMLElement) {
    const stop = (e: Event) => e.preventDefault();
    node.addEventListener("touchstart", stop, { passive: false });
    node.addEventListener("contextmenu", stop);
    return {
      destroy() {
        node.removeEventListener("touchstart", stop);
        node.removeEventListener("contextmenu", stop);
      },
    };
  }
</script>

<div class="tap-pad" role="group" aria-label={t("ui.tapEntry")}>
  {#if busy}
    {#each [0, 1] as side (side)}
      <div class="half" class:lit={[...held.values()].includes(side)} role="button" tabindex="-1" aria-label={t("ui.tapEntryTap")} use:still onpointerdown={(e) => down(e, side)} onpointerup={up} onpointercancel={up}>
        {t("ui.tapEntryTap")}
      </div>
    {/each}
    <button class="stop" onclick={() => tap.end()}>■ {t("ui.tapEntryStop")}</button>
  {:else}
    <button class="start primary" disabled={!ready} onclick={() => void tap.start()}>● {t("ui.midiRecordStart")}</button>
  {/if}
</div>

<style>
  .tap-pad {
    position: relative;
    display: flex;
    gap: 8px;
    height: var(--tap-pad-h);
    padding: 8px;
    border-top: 1px solid var(--line);
    background: var(--panel);
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .half {
    flex: 1;
    display: grid;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--bg);
    color: var(--muted);
    touch-action: none;
    cursor: pointer;
  }
  .half.lit {
    border-color: var(--danger);
    background: color-mix(in srgb, var(--danger) 25%, var(--bg));
    color: var(--text);
  }
  .stop {
    position: absolute;
    top: 14px;
    right: 14px;
    min-height: 40px;
  }
  .start {
    flex: 1;
    font-size: var(--size-title);
  }
</style>
