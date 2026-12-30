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
    };
    place();
    // 창이 열리고 닫히는 것(open 속성, 창 넣고 빼기)만 본다
    const watch = new MutationObserver(place);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return {
      destroy() {
        watch.disconnect();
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
    bottom: calc(var(--status-h) + var(--status-panels-h, 0px) + var(--space-5) + env(safe-area-inset-bottom, 0px));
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
