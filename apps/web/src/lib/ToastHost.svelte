<script lang="ts">
  /** 토스트 알림 자리 (toast.svelte.ts). 아래 가운데에 하나만 뜬다 */
  import { dismissToast, TOAST_MS, toasts, type Toast } from "./toast.svelte";

  let hover = $state(false);
  let focus = $state(false);

  $effect(() => {
    const now = toasts.now;
    if (!now || hover || focus) return;
    const timer = setTimeout(() => dismissToast(now), TOAST_MS);
    return () => clearTimeout(timer);
  });
  $effect(() => {
    if (toasts.now) return;
    hover = false;
    focus = false;
  });

  function press(now: Toast) {
    dismissToast(now);
    now.run();
  }

  /** 창의 바닥 줄(실행 버튼)과 겹치면 그 위로 올린다. 창은 화면 아래까지 닿을 수 있고 바닥 줄은 늘 보인다 (DialogFrame) */
  const GAP = 8;
  function lift(node: HTMLElement) {
    node.style.setProperty("--toast-lift", "0px");
    const box = node.getBoundingClientRect();
    const height = document.documentElement.clientHeight;
    let bottom = box.bottom;
    // 아래 줄부터 본다. 겹쳐 뜬 창이면 올라간 자리에서 다음 창의 줄과 또 겹칠 수 있다
    const rows = [...document.querySelectorAll("dialog[open] .dialog-frame > footer")].map((f) => f.getBoundingClientRect()).sort((a, b) => b.top - a.top);
    for (const r of rows) {
      if (r.right > box.left && r.left < box.right && r.bottom > bottom - box.height - GAP && r.top < bottom + GAP) bottom = r.top - GAP;
    }
    if (bottom < box.bottom) node.style.setProperty("--toast-lift", `${height - bottom}px`);
  }

  /** 모달 창이 열려 있으면 그 밖은 누를 수 없으므로 맨 위 창 안으로 옮겨 띄운다 (GuideBar와 같은 방식) */
  function follow(node: HTMLElement) {
    const home = document.createComment("toast");
    node.before(home);
    const place = () => {
      const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].filter((d) => d.matches(":modal"));
      const host = toasts.now?.behind ? undefined : open[open.length - 1];
      if (host) {
        if (node.parentNode !== host) host.appendChild(node);
      } else if (node.parentNode !== home.parentNode) home.after(node);
      // 창은 내용에 따라 커지고 줄어든다
      sizes.disconnect();
      sizes.observe(node);
      for (const d of document.querySelectorAll("dialog[open]")) sizes.observe(d);
    };
    // 지켜보기 시작할 때도 한 번 불린다
    const sizes = new ResizeObserver(() => lift(node));
    const resized = () => lift(node);
    window.addEventListener("resize", resized);
    place();
    // 창이 열리고 닫히는 것(open 속성, 창 넣고 빼기)만 본다
    const watch = new MutationObserver(place);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return {
      destroy() {
        watch.disconnect();
        sizes.disconnect();
        window.removeEventListener("resize", resized);
        home.remove();
        node.remove();
      },
    };
  }
</script>

{#if toasts.now}
  {@const now = toasts.now}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="toast"
    class:behind={now.behind}
    use:follow
    onpointerenter={(e) => (hover = e.pointerType === "mouse")}
    onpointerleave={() => (hover = false)}
    onfocusin={() => (focus = true)}
    onfocusout={() => (focus = false)}
  >
    <span class="msg-done msg-plain" role="status">{now.text}</span>
    <button onclick={() => press(now)}>{now.action}</button>
  </div>
{/if}

<style>
  .toast {
    position: fixed;
    left: 50%;
    bottom: max(calc(var(--status-h) + var(--status-panels-h, 0px) + var(--space-5) + env(safe-area-inset-bottom, 0px)), var(--toast-lift, 0px));
    transform: translateX(-50%);
    z-index: var(--layer-toast);
    display: flex;
    align-items: center;
    gap: var(--space-5);
    width: max-content;
    max-width: min(var(--toast-max-width), calc(100vw - 2 * var(--space-6)));
    padding: var(--toast-padding-y) var(--toast-padding-x);
    border-radius: var(--radius-card);
    background: var(--bg-panel);
    color: var(--text-primary);
    box-shadow: var(--elevation-3);
    font-size: var(--size-body);
    line-height: 1.5;
  }
  /* 알려 주기만 하는 알림은 곡을 보며 쓰는 창(floatWindow.ts, 40부터)보다 뒤, 서랍(36)보다 앞에 둔다. 창의 버튼을 가리지 않는다 */
  .toast.behind {
    z-index: 39;
  }
  span {
    min-width: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
    word-break: keep-all;
  }
  button {
    flex: none;
  }
</style>
