<script lang="ts">
  import { findGuideTarget } from "./find";

  /**
   * 짚어 주기 테두리: 눌러야 할 곳에 강조색 테두리 하나. 누르기는 그대로 통과하고(pointer-events: none) 초점을 갖지 않는다.
   * 화면을 어둡게 덮지 않는다. 요소가 움직이거나 사라져도 따라가도록 그릴 때마다 다시 찾는다.
   * 대상이 창(dialog) 안에 있으면 테두리를 그 창 안에 둔다: 열린 창은 맨 위 층이라 바깥에 그린 테두리는 창에 가린다
   */
  interface Props {
    target: string | readonly string[] | undefined;
  }
  let { target }: Props = $props();

  $effect(() => {
    const want = target;
    const frame = document.createElement("div");
    frame.className = "guide-frame";
    frame.setAttribute("aria-hidden", "true");
    let raf = 0;
    let last = "";
    const tick = () => {
      const el = findGuideTarget(document, want);
      if (!el) {
        if (frame.isConnected) frame.remove();
        last = "";
      } else {
        const host = el.closest("dialog") ?? document.body;
        if (frame.parentNode !== host) host.appendChild(frame);
        const r = el.getBoundingClientRect();
        // 보이는 칸 안으로 자른다: 창은 넘친 부분을 감추므로(목록처럼 창 끝까지 닿는 대상) 테두리가 잘리지 않게
        const inDialog = host !== document.body;
        const d = inDialog ? host.getBoundingClientRect() : undefined;
        const boxLeft = d ? d.left + host.clientLeft : 0;
        const boxTop = d ? d.top + host.clientTop : 0;
        const boxRight = d ? boxLeft + host.clientWidth : window.innerWidth;
        const boxBottom = d ? boxTop + host.clientHeight : window.innerHeight;
        const left = Math.max(r.left - 3, boxLeft + 1);
        const top = Math.max(r.top - 3, boxTop + 1);
        const width = Math.max(0, Math.min(r.right + 3, boxRight - 1) - left);
        const height = Math.max(0, Math.min(r.bottom + 3, boxBottom - 1) - top);
        // 창 안에서는 창 기준 자리 (창은 position: fixed라 테두리는 창에 붙는 absolute)
        const x = inDialog ? left - boxLeft + host.scrollLeft : left;
        const y = inDialog ? top - boxTop + host.scrollTop : top;
        const key = `${inDialog ? "a" : "f"} ${x} ${y} ${width} ${height}`;
        if (key !== last) {
          last = key;
          frame.style.position = inDialog ? "absolute" : "fixed";
          frame.style.left = `${x}px`;
          frame.style.top = `${y}px`;
          frame.style.width = `${width}px`;
          frame.style.height = `${height}px`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      frame.remove();
    };
  });
</script>

<style>
  :global(.guide-frame) {
    z-index: 1000;
    pointer-events: none;
    box-sizing: border-box;
    border: 2px solid var(--accent-focus);
    border-radius: var(--radius-control);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
  }
</style>
