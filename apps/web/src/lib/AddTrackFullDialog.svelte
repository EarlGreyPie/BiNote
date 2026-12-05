<script lang="ts">
  import { t } from "./i18n.svelte";

  /**
   * 트랙을 더하려는 악보(게임 악보 하나)가 이미 한도만큼 찼을 때 묻는 창.
   * 막지 않는다: 새 악보(같은 악기)를 더하거나, 그대로 더해 넘친 트랙을 다음 악보로 보낼 수 있다
   */
  interface Props {
    /** 악보 번호 (1부터) */
    score: number;
    /** 악보 하나에 담는 트랙 수 (GameProfile) */
    limit: number;
    /** 새 악보에 쓸 악기 이름 (지금 악보 악기) */
    instrument: string;
    onnewscore: () => void;
    onanyway: () => void;
    onclose: () => void;
  }

  let { score, limit, instrument, onnewscore, onanyway, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  /** 먼저 실행하고 닫는다 (닫으면 부모가 창을 지운다) */
  function pick(fn: () => void) {
    fn();
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="add-track-full-title">
  <h2 id="add-track-full-title">{t("ui.addTrackFullTitle")}</h2>
  <p>{t("ui.addTrackFullAsk", { n: score, limit })}</p>
  <p class="muted">{t("ui.addTrackFullHelp", { instrument })}</p>
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button onclick={() => pick(onanyway)}>{t("ui.addTrackFullAnyway")}</button>
    <!-- svelte-ignore a11y_autofocus -->
    <button class="primary" autofocus onclick={() => pick(onnewscore)}>{t("ui.addTrackFullNewScore")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(400px, calc(100vw - 32px));
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px 16px;
  }
  dialog::backdrop {
    background: color-mix(in srgb, black 40%, transparent);
  }
  h2 {
    margin: 0 0 4px;
    font-size: 1.05rem;
  }
  p {
    margin: 6px 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }
</style>
