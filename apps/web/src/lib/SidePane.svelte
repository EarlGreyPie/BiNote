<script lang="ts">
  import type { Snippet } from "svelte";
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";

  /**
   * 새 배치(newLayout)의 옆 칸 틀: 머리(제목 · 단추 · 닫기), 내용, 폭 손잡이.
   * 붙은 칸은 격자 자리에 들어가고, 서랍은 가운데 위에 겹쳐 뜬다 (바깥을 누르거나 Esc로 닫힌다. Esc는 App의 창 키 처리가 받는다. 안에서 골라도 닫히지 않는다).
   * 모양은 @mmlce/ui shell.css, 자리·쌓임은 app.css
   */
  interface Props {
    side: "left" | "right";
    title: string;
    mode: "dock" | "drawer";
    /** 칸 폭 (px, 화면 배율 1 기준) */
    width: number;
    onclose: () => void;
    /** 손잡이로 끈 폭 (px). 범위는 부르는 쪽이 맞춘다 */
    onresize: (width: number) => void;
    /** 손잡이를 두 번 누르면 처음 폭 */
    onreset: () => void;
    /** 제목 바로 뒤 (게임 표시) */
    titleEnd?: Snippet | undefined;
    actions?: Snippet | undefined;
    /** 접기 단추 설명 (단축키 붙임) */
    closeTitle?: string | undefined;
    children: Snippet;
  }

  let { side, title, mode, width, onclose, onresize, onreset, titleEnd, actions, closeTitle, children }: Props = $props();

  let from: { x: number; width: number; scale: number } | undefined;
  /** 화면 배율: 칸 폭은 rem으로 그리므로 끈 거리(px)를 배율로 나눠 배율 1 기준 px로 센다 */
  const remScale = () => (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    from = { x: e.clientX, width, scale: remScale() };
  }
  function move(e: PointerEvent) {
    if (!from) return;
    const dx = (e.clientX - from.x) / from.scale;
    onresize(from.width + (side === "left" ? dx : -dx));
  }
  function up() {
    from = undefined;
  }

</script>

{#if mode === "drawer"}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="side-scrim" onclick={onclose}></div>
{/if}
<aside class="side-pane {side}" class:drawer={mode === "drawer"} style:--side-w="{width / 16}rem" aria-label={title}>
  <div class="side-pane-head">
    <span class="side-title">{title}</span>
    {@render titleEnd?.()}
    <span class="spacer"></span>
    {@render actions?.()}
    <!-- 접기: 화살표는 칸이 들어가는 쪽. 다시 펴기는 위 띠 양 끝의 화살표 단추 -->
    <button class="icon" title={closeTitle ?? t("ui.paneClose")} aria-label={t("ui.paneClose")} aria-expanded="true" onclick={onclose}><Icon name={side === "left" ? "chevron-left" : "chevron-right"} size={14} /></button>
  </div>
  <div class="side-pane-body">
    {@render children()}
  </div>
  {#if mode === "dock"}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="side-pane-grip" title={t("ui.paneResize")} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={onreset}></div>
  {/if}
</aside>

<style>
  .side-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
