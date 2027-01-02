<script lang="ts">
  import { setContext, type Snippet } from "svelte";
  import DialogFrame from "./DialogFrame.svelte";

  /**
   * 글자 수 맞추기 창 다섯 칸이 함께 쓰는 틀: 본문만 스크롤하고, 바닥 줄(왼쪽 결과 한 줄, 오른쪽 실행 버튼)은 늘 보인다 (DialogFrame).
   * 본문은 설명 → 정하기 → 결과 → 들어 보기 → 자세히 순서로 채운다 (FitPart). 해당 없는 부분은 건너뛴다.
   * framed가 아니면(화음 병합·분산을 따로 여는 창) 틀 없이 이어 놓고 버튼 줄만 창 아래에 붙인다
   */
  interface Props {
    framed?: boolean;
    /** 바닥 줄 왼쪽: 결과 한 줄이나 계산 진행 */
    note?: Snippet | undefined;
    /** 바닥 줄 오른쪽: 실행 버튼. 곡을 바꾸지 않는 칸이면 없다 */
    action?: Snippet | undefined;
    children: Snippet;
  }
  let { framed = true, note, action, children }: Props = $props();
  // svelte-ignore state_referenced_locally
  setContext("fit-framed", framed);
</script>

{#if framed}
  <DialogFrame bare note={note ?? empty} foot={action}>
    <div class="stack">{@render children()}</div>
  </DialogFrame>
{:else}
  {@render children()}
  <footer>{@render action?.()}</footer>
{/if}
{#snippet empty()}{/snippet}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .stack > :global(p) {
    margin: 0;
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin: 12px -16px -16px;
    position: sticky;
    bottom: -16px;
    padding: 8px 16px 16px;
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
</style>
