<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { Conflict, ConflictChoice } from "./driveSync";
  import { plainDriveName } from "./driveNames";
  import { i18n, t } from "./i18n.svelte";

  /**
   * 드라이브 자동 이어 쓰기가 정할 수 없어 묻는 창: 두 기기에서 따로 고친 곡, 드라이브에서 지워진 파일.
   * 어느 것을 골라도 두 곡이 어딘가에 남는다. 닫으면 아무것도 바꾸지 않고, 상태 표시에서 다시 연다
   */
  interface Props {
    /** 없으면 드라이브에서 파일이 지워진 것 */
    conflict: Conflict | undefined;
    onsettle: (choice: ConflictChoice) => Promise<boolean>;
    onsavenew: () => Promise<boolean>;
    oncut: () => Promise<boolean>;
    onclose: () => void;
  }
  let { conflict: given, onsettle, onsavenew, oncut, onclose }: Props = $props();

  // 고른 뒤 올리는 동안 상태가 바뀌어도 창의 내용은 연 때 그대로 둔다
  const conflict = untrack(() => given);
  let dialog: HTMLDialogElement;
  let busy = $state(false);
  let problem = $state("");
  onMount(() => dialog.showModal());

  async function go(work: () => Promise<boolean>) {
    if (busy) return;
    busy = true;
    problem = "";
    const done = await work().catch(() => false);
    busy = false;
    if (done) dialog?.close();
    else problem = t("ui.driveNotSettled");
  }
  const when = (time: string) => new Date(time).toLocaleString(i18n.locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
</script>

<dialog class="drive-conflict" bind:this={dialog} {onclose} oncancel={(e) => busy && e.preventDefault()}>
  <h2>{t(conflict ? "ui.driveConflictTitle" : "ui.driveStateAttention")}</h2>
  {#if conflict}
    <p class="name">{plainDriveName(conflict.name)}</p>
    <dl>
      <div>
        <dt>{t("ui.driveConflictMine")}</dt>
        <dd>{t("ui.versionCounts", conflict.mine)}</dd>
      </div>
      <div>
        <dt>{t("ui.driveConflictTheirs")}</dt>
        <dd>{[conflict.theirs.device, when(conflict.theirs.at), t("ui.versionCounts", { tracks: conflict.theirs.tracks, notes: conflict.theirs.notes })].filter(Boolean).join(" · ")}</dd>
      </div>
    </dl>
    <p class="muted">{t("ui.driveConflictHelp")}</p>
  {:else}
    <p>{t("ui.driveGoneAuto")}</p>
  {/if}
  {#if problem}<p class="bad" role="alert">{problem}</p>{/if}
  {#if busy}<p role="status">{t("ui.driveWorking")}</p>{/if}
  <div class="ways">
    {#if conflict}
      <button disabled={busy} onclick={() => void go(() => onsettle("mine"))}>{t("ui.driveUseMine")}</button>
      <button disabled={busy} onclick={() => void go(() => onsettle("theirs"))}>{t("ui.driveUseTheirs")}</button>
      <button class="primary" disabled={busy} onclick={() => void go(() => onsettle("both"))}>{t("ui.driveUseBoth")}</button>
    {:else}
      <button class="primary" disabled={busy} onclick={() => void go(onsavenew)}>{t("ui.driveSaveNew")}</button>
      <button disabled={busy} onclick={() => void go(oncut)}>{t("ui.driveCut")}</button>
    {/if}
  </div>
  <div class="actions"><button disabled={busy} onclick={() => dialog.close()}>{t("ui.driveLater")}</button></div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 var(--space-3);
  }
  p,
  dd {
    overflow-wrap: anywhere;
  }
  .name {
    font-weight: 600;
  }
  dl {
    margin: 0;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  dl > div {
    padding: 8px 0;
  }
  dl > div + div {
    border-top: 1px solid var(--line);
  }
  dt {
    font-size: var(--size-label);
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: var(--space-3) 0;
  }
  .bad {
    color: var(--danger);
  }
  /* 폰: 화면 아래에서 올라온다 */
  @media (max-width: 599px) {
    dialog {
      width: 100vw;
      max-width: 100vw;
      margin: auto 0 0;
    }
    .ways > button {
      flex: 1 1 100%;
      min-height: 44px;
    }
    .actions {
      padding-bottom: env(safe-area-inset-bottom);
    }
  }
</style>
