<script lang="ts">
  import { getContext, type Snippet } from "svelte";
  import { t } from "./i18n.svelte";

  /** 글자 수 맞추기 창 본문의 한 부분 (정하기, 결과, 자세히). 틀이 없는 창에서는 안의 것만 보인다 */
  interface Props {
    kind: "choose" | "result" | "detail";
    children: Snippet;
  }
  let { kind, children }: Props = $props();
  const TITLE = { choose: "ui.fitPartChoose", result: "ui.fitPartResult", detail: "ui.fitPartDetail" } as const;
  const framed = getContext<boolean | undefined>("fit-framed") ?? false;
</script>

{#if framed}
  <div class="part-box {kind}">
    <h3>{t(TITLE[kind])}</h3>
    {@render children()}
  </div>
{:else}
  {@render children()}
{/if}

<style>
  .part-box {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  .part-box.result {
    background: color-mix(in srgb, var(--muted) 8%, var(--panel));
  }
  .part-box > :global(p),
  .part-box > :global(fieldset) {
    margin: 0;
  }
  h3 {
    margin: 0;
    font-size: var(--size-body);
    font-weight: 600;
  }
</style>
