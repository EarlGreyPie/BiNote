<script lang="ts">
  /** 주법·꾸밈 창 위쪽의 대상 줄 (pickedText.ts의 targetLines) */
  let { lines }: { lines: readonly string[] } = $props();
</script>

{#each lines as line, i (i)}<p data-tool-target>{line}</p>{/each}

<style>
  p {
    margin: 0 0 6px;
    color: var(--muted);
  }
</style>
