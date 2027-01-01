<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * 화면보다 길어질 수 있는 창의 공통 틀: 머리와 바닥 줄은 늘 보이고 본문만 스크롤한다.
   * dialog 바로 안에 두면 창의 안 여백까지 넓혀 그린다. 창의 폭과 최대 높이는 창이 정한다.
   * 이미 여백 없는 세로 칸 안에 두면(FitPane) bare를 준다
   */
  interface Props {
    bare?: boolean;
    head?: Snippet | undefined;
    /** 바닥 줄 왼쪽: 결과 한 줄이나 계산 진행. 길어지면 이 칸 안에서 스크롤한다 */
    note?: Snippet | undefined;
    /** 바닥 줄 오른쪽: 실행 버튼 */
    foot?: Snippet | undefined;
    children: Snippet;
  }
  let { bare = false, head, note, foot, children }: Props = $props();

  let frame: HTMLElement;
  let body: HTMLElement;
  // 창을 열면 브라우저가 스크롤 칸 자체에 초점을 준다 (Chromium). 전처럼 첫 조작 칸으로 보낸다.
  // 창을 띄우는 것(showModal)은 이 부품보다 늦게 도는 창의 effect라, 그 뒤에 본다
  $effect(() => {
    queueMicrotask(() => {
      if (document.activeElement !== body) return;
      const first = [...frame.querySelectorAll<HTMLElement>("button, input, select, textarea, summary, a[href]")].find((e) => !e.matches(":disabled") && e.getClientRects().length > 0);
      first?.focus({ preventScroll: true });
    });
  });
</script>

<div class="dialog-frame" class:bare bind:this={frame}>
  {#if head}<div class="frame-head">{@render head()}</div>{/if}
  <div class="body" bind:this={body}>{@render children()}</div>
  <footer>
    {#if note}<div class="note" role="status">{@render note()}</div>{/if}
    {@render foot?.()}
  </footer>
</div>

<style>
  /* 창(또는 .pane)이 세로 칸이고, 머리·본문·바닥 줄이 그 칸의 줄이다 */
  .dialog-frame {
    display: contents;
  }
  :global(dialog[open]:has(> .dialog-frame)) {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .frame-head,
  footer {
    flex: none;
  }
  /* 공통 header의 sticky는 스크롤하지 않는 머리에서 자리를 어긋나게 한다 */
  .frame-head > :global(header) {
    position: static;
  }
  .body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    margin: 0 calc(-1 * var(--space-6));
    padding: 2px var(--space-6) 10px;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 6px 12px;
    min-height: 48px;
    margin: 0 calc(-1 * var(--space-6)) calc(-1 * var(--space-6));
    padding: 8px var(--space-6);
    box-sizing: border-box;
    border-top: 1px solid var(--line);
    background: var(--panel);
  }
  .bare .body {
    margin: 0;
    padding: 10px 16px;
  }
  .bare footer {
    margin: 0;
  }
  .note {
    display: flex;
    /* 버튼 옆에 한 줄로 놓기 좁으면 윗줄로 올라간다 */
    flex: 1 1 18em;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 10px;
    min-width: min(100%, 9em);
    max-height: 24dvh;
    overflow-y: auto;
    font-variant-numeric: tabular-nums;
  }
  .bare .note {
    flex-basis: 0;
  }
  .note :global(progress) {
    width: 8em;
    max-width: 100%;
  }
</style>
