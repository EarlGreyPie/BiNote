<script lang="ts">
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { PINS_SHOWN, spotHint, type PlacedPin } from "./looseLength";
  import { looseView } from "./looseView.svelte";

  /**
   * 게임 밖 길이 표시: 피아노롤·타브·오선보가 같은 모양으로 겹쳐 그린다. 음은 빗금 테두리, 빈틈은 빗금 띠이고 위에 작은 세모를 둔다.
   * 세모에 올리거나 초점을 두면(터치는 누르면) 풍선에 까닭과 [고치기…]가 나온다. 빗금은 눌림을 받지 않아 아래 음을 그대로 고칠 수 있다
   */
  interface Props {
    pins: readonly PlacedPin[];
    /** 표시가 들어갈 칸 (풍선이 오른쪽 밖으로 나가지 않게) */
    width: number;
  }
  let { pins, width }: Props = $props();

  const SIZE = 14;
  const BALLOON = 240;
  const shown = $derived(pins.slice(0, PINS_SHOWN));
  /** 세모를 둘 자리: 가까이 붙은 것은 앞의 하나만 */
  const flags = $derived.by(() => {
    const out: PlacedPin[] = [];
    for (const p of shown) if (!out.some((q) => Math.abs(q.x - p.x) < SIZE && Math.abs(q.y - p.y) < SIZE)) out.push(p);
    return out;
  });

  let open = $state<string | undefined>(undefined);
  const opened = $derived(flags.find((p) => p.key === open));
  let timer: ReturnType<typeof setTimeout> | undefined;
  function show(key: string) {
    clearTimeout(timer);
    open = key;
  }
  /** 세모에서 풍선의 단추로 옮겨 갈 틈을 준다 */
  function hideSoon() {
    clearTimeout(timer);
    timer = setTimeout(() => (open = undefined), 250);
  }
  $effect(() => () => clearTimeout(timer));
</script>

{#each shown as p (p.key)}
  <div class="loose-box {p.spot.kind}" data-loose={p.spot.kind} style:left="{p.x}px" style:top="{p.y}px" style:width="{Math.max(4, p.w)}px" style:height="{p.h}px"></div>
{/each}
{#each flags as p (p.key)}
  <button
    class="loose-flag"
    aria-label={spotHint(p.spot, t)}
    style:left="{p.x + Math.max(4, p.w) / 2 - SIZE / 2}px"
    style:top="{p.y - SIZE}px"
    onpointerenter={(e) => e.pointerType === "mouse" && show(p.key)}
    onpointerleave={(e) => e.pointerType === "mouse" && hideSoon()}
    onpointerdown={(e) => e.stopPropagation()}
    onfocus={() => show(p.key)}
    onblur={hideSoon}
    onclick={(e) => (e.stopPropagation(), show(p.key))}
  ><Icon name="alert-triangle" size={12} fixed /></button>
{/each}
{#if opened}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="loose-balloon"
    style:left="{Math.max(4, Math.min(opened.x, width - BALLOON - 4))}px"
    style:top="{opened.y + opened.h + 4}px"
    style:width="{BALLOON}px"
    onpointerenter={() => show(opened.key)}
    onpointerleave={hideSoon}
    onpointerdown={(e) => e.stopPropagation()}
  >
    <span>{spotHint(opened.spot, t)}</span>
    <button
      class="small"
      onfocus={() => show(opened.key)}
      onblur={hideSoon}
      onclick={(e) => {
        e.stopPropagation();
        open = undefined;
        looseView.open();
      }}>{t("ui.looseFix")}</button>
  </div>
{/if}

<style>
  .loose-box {
    position: absolute;
    box-sizing: border-box;
    pointer-events: none;
    border: 1.5px dashed var(--loose);
    background: repeating-linear-gradient(135deg, transparent 0 3px, color-mix(in srgb, var(--loose) 45%, transparent) 3px 5px);
  }
  .loose-box.r {
    border-width: 0 1.5px;
  }
  .loose-flag {
    position: absolute;
    z-index: 3;
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    min-width: 0;
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--state-stale-icon);
    cursor: help;
  }
  /* 손가락으로 누르기 쉽게 눌리는 자리만 넓힌다 */
  .loose-flag::after {
    content: "";
    position: absolute;
    inset: -5px;
  }
  .loose-balloon {
    position: absolute;
    z-index: 4;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: var(--panel);
    color: var(--text);
    font-size: var(--size-label);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
  }
</style>
