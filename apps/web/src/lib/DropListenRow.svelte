<script lang="ts">
  import type { MessageKey } from "@mmlce/i18n";
  import type { Snippet } from "svelte";
  import type { MergeListenMode } from "./chordTools";
  import type { DropListen } from "./dropListen.svelte";
  import { t } from "./i18n.svelte";

  /** 음을 빼는 창(화음 병합, 글자 수 조정하기)의 "들어 보기" 줄: 소리 버튼, 빠지는 음이 있는 마디 앞뒤로 가기 */
  interface Props {
    ear: DropListen;
    modes: readonly { readonly id: MergeListenMode; readonly label: MessageKey; readonly disabled?: boolean }[];
    listening: boolean;
    /** 빠지는 음이 모두 소리 없는 음인지 */
    silent: boolean;
    /** 소리 버튼 옆에 더할 것 */
    extra?: Snippet;
    /** 줄 아래에 더할 것 (마디 그림) */
    children?: Snippet;
  }
  let { ear, modes, listening, silent, extra, children }: Props = $props();
</script>

<div class="listen" role="group" aria-label={t("ui.mergeListen")}>
  <div class="row">
    <strong>{t("ui.mergeListen")}</strong>
    {#each modes as m (m.id)}
      {@const on = listening && ear.mode === m.id}
      <button class="small" class:on aria-pressed={on} disabled={m.disabled ?? false} onclick={() => ear.listen(m.id)}>{on ? `■ ${t("ui.mergeListenStop")}` : `▶ ${t(m.label)}`}</button>
    {/each}
    {@render extra?.()}
  </div>
  <div class="row small">
    <button class="small" onclick={() => ear.stepBar(-1)} title={t("ui.mergeListenPrev")} aria-label={t("ui.mergeListenPrev")}>◀</button>
    <button class="small" onclick={() => ear.stepBar(1)} title={t("ui.mergeListenNext")} aria-label={t("ui.mergeListenNext")}>▶</button>
    {#if ear.barListening && ear.barIndex !== undefined}
      <span>{t("ui.mergeListenBar", { bar: ear.barLabel(ear.barIndex), n: ear.barIndex + 1, count: ear.bars.length })}</span>
    {:else}
      <span class="muted">{t("ui.mergeListenBars", { count: ear.bars.length })}</span>
    {/if}
  </div>
  <p class="muted small">{t("ui.mergeListenHelp")}</p>
  {#if silent}<p class="muted small">{t("ui.mergeListenSilent")}</p>{/if}
  {@render children?.()}
</div>

<style>
  .listen {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 6px 10px;
    margin: 6px 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  p {
    margin: 0;
  }
  button.on {
    font-weight: 600;
  }
  .small {
    font-size: var(--size-label);
  }
</style>
