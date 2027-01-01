<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import type { ComponentProps } from "svelte";
  import type { EnsembleNotice } from "@mmlce/mml";
  import EnsembleCard from "./EnsembleCard.svelte";
  import { t } from "./i18n.svelte";

  /** 합주 안내 창 (실험실 → 합주 안내…, 살펴보기 칸, 명령 찾기). 카드만 들고, 세 보기에서 같다 */
  interface Props extends Omit<ComponentProps<typeof EnsembleCard>, "brief" | "onfix" | "ontrack"> {
    ontrack: (trackId: string) => void;
    onfix: (notice: EnsembleNotice) => void;
    onexport: () => void;
    onclose: () => void;
  }
  let { ontrack, onfix, onexport, onclose, ...card }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });
  /** 창을 닫고 할 일 (트랙으로 가기, 고치는 창 열기) */
  function closeThen(run: () => void) {
    dialog.close();
    run();
  }
</script>

<dialog class="ensemble-dialog" bind:this={dialog} {onclose}>
<DialogFrame>
{#snippet head()}
  <h2>{t("ui.labEnsemble")}</h2>
{/snippet}
  <EnsembleCard {...card} ontrack={(id) => closeThen(() => ontrack(id))} onfix={(n) => closeThen(() => onfix(n))} />
{#snippet foot()}
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    <button class="primary" onclick={() => closeThen(onexport)}>{t("ui.exportMml")}…</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(640px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
  }
  h2 {
    margin: 0 0 var(--space-3);
  }
  /* 폰: 화면 아래에서 올라온다 */
  @media (max-width: 599px) {
    dialog {
      width: 100vw;
      max-width: 100vw;
      margin: auto 0 0;
      padding-bottom: max(16px, env(safe-area-inset-bottom));
    }
  }
</style>
