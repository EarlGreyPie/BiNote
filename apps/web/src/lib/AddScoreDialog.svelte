<script lang="ts">
  import type { InstrumentInfo } from "@mmlce/core";
  import { instrumentName, t } from "./i18n.svelte";

  /** 악보 더하기: 악기를 고르면 그 악기 연주자와 빈 트랙 하나가 생긴다 */
  interface Props {
    initial: string;
    /** 이 곡의 게임에 있는 악기 */
    instruments: readonly InstrumentInfo[];
    onadd: (canonical: string) => void;
    onclose: () => void;
  }

  let { initial, instruments, onadd, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let instrument = $state(initial);
  $effect(() => {
    dialog.showModal();
  });

  function add() {
    onadd(instrument);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.addScoreTitle")}</h2>
  <p class="muted">{t("ui.addScoreHelp")}</p>
  <label>
    {t("ui.newScore")}
    <select bind:value={instrument}>
      {#each instruments as inst (inst.id)}<option value={inst.id}>{instrumentName(inst.id)}</option>{/each}
    </select>
  </label>
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" onclick={add}>{t("ui.add")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(360px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 4px;
  }
</style>
