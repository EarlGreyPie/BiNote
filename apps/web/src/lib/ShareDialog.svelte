<script lang="ts">
  import type { Song } from "@mmlce/core";
  import { PROJECT_EXTENSION, type ShareText } from "@mmlce/fileio";
  import type { EnsembleSummary } from "@mmlce/mml";
  import { ensembleLine } from "./ensembleText";
  import { instrumentName, t } from "./i18n.svelte";
  import { SHARE_LINK_LIMIT, SHARE_TEST_LENGTHS } from "./shareLimits";
  import { canShareLink, shareLink, testLink } from "./shareLink";

  /**
   * 공유 창 (실험실 shareLink, 1.1.5, 설계_합주안내_카드와_공유링크.md 6-5): 짧은 곡은 주소 하나로, 긴 곡은 .mme 파일로 보낸다.
   * 곡은 링크 안에만 들어가고 서버에 올리지 않는다. 곡 전체를 다루는 창이라 세 보기에서 같다
   */
  interface Props {
    song: Song;
    summary: EnsembleSummary;
    /** 링크에 담을 글, 또는 담을 수 없는 트랙 */
    text: ShareText;
    /** 앱 주소 (# 앞) */
    base: string;
    /** 파일을 공유 창으로 보내는 기기인지 (아니면 저장이라고 적는다) */
    sendsFile: boolean;
    /** 시험 링크 버튼을 보일지 */
    testing: boolean;
    /** .mme로 보내기·저장. 누른 직후에 불러야 저장 창이나 공유 창이 뜬다 */
    onfile: () => void;
    /** 게임 밖 길이 고치기 (창을 닫는다) */
    onfix: (trackIds: readonly string[]) => void;
    onclose: () => void;
  }
  let { song, summary, text, base, sendsFile, testing, onfile, onfix, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  const empty = $derived(summary.seats.length === 0);
  const blocked = $derived("blocked" in text ? text.blocked : undefined);
  /** 만든 링크. 만드는 중이면 undefined, 만들지 못했으면 "" */
  let link = $state<string | undefined>(undefined);
  $effect(() => {
    link = undefined;
    if (!("text" in text) || empty || !canShareLink()) return;
    let stale = false;
    shareLink(text.text, base).then(
      (made) => stale || (link = made),
      () => stale || (link = ""),
    );
    return () => void (stale = true);
  });
  const long = $derived(!!link && link.length > SHARE_LINK_LIMIT);
  const usable = $derived(!!link && !long);
  /** 손가락으로 쓰는 기기는 공유 시트로도 보낸다 (PC의 공유 창은 메신저가 거의 없어 두지 않는다) */
  const sheet = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

  let note = $state<{ readonly text: string; readonly bad: boolean } | undefined>(undefined);
  async function copy(what: string) {
    try {
      await navigator.clipboard.writeText(what);
      note = { text: t("ui.shareCopied", { count: what.length }), bad: false };
    } catch {
      note = { text: t("ui.shareCopyFailed"), bad: true };
    }
  }
  async function send(what: string) {
    try {
      // 제목을 함께 주면 메신저가 글 앞에 붙여 한도를 넘길 수 있어 주소만 준다
      await navigator.share({ url: what });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy(what);
    }
  }
  function closeThen(run: () => void) {
    dialog.close();
    run();
  }
</script>

<dialog class="share-dialog" bind:this={dialog} {onclose}>
  <h2>{t("ui.share")}</h2>
  <p class="line">{[song.meta.title.trim(), empty ? "" : ensembleLine(summary, { say: t, instrument: instrumentName }, false)].filter(Boolean).join(" · ")}</p>

  {#if empty}
    <p class="muted">{t("ui.ensembleEmpty")}</p>
  {:else if blocked}
    <p class="bad">{t("ui.shareBlocked", { count: blocked.length })} <button class="small" onclick={() => closeThen(() => onfix(blocked))}>{t("ui.looseFix")}</button></p>
  {:else if !canShareLink() || link === ""}
    <p class="bad">{t("ui.shareUnsupported", { ext: PROJECT_EXTENSION })}</p>
  {:else if long}
    <p class="bad">{t("ui.shareTooLong", { count: link!.length, limit: SHARE_LINK_LIMIT, ext: PROJECT_EXTENSION })}</p>
  {/if}

  <div class="ways">
    <button class:primary={!long && !blocked && link !== ""} disabled={!usable} onclick={() => copy(link!)}>{t("ui.shareLinkCopy")}</button>
    {#if sheet}<button disabled={!usable} onclick={() => send(link!)}>{t("ui.shareLinkSend")}…</button>{/if}
    <button class:primary={long || !!blocked || link === ""} disabled={empty} onclick={() => closeThen(onfile)}>{t(sendsFile ? "ui.shareFileSend" : "ui.shareFileSave", { ext: PROJECT_EXTENSION })}</button>
    {#if usable}<span class="muted size">{t("ui.shareLinkSize", { count: link!.length })}</span>{/if}
  </div>
  {#if note}<p class:bad={note.bad} role="status">{note.text}</p>{/if}

  <p class="muted">{t("ui.shareWhat", { ext: PROJECT_EXTENSION })}</p>

  {#if testing}
    <section aria-label={t("ui.shareTest")}>
      <h3>{t("ui.shareTest")}</h3>
      <p class="muted">{t("ui.shareTestHelp")}</p>
      <div class="ways">
        {#each SHARE_TEST_LENGTHS as n (n)}
          <button class="small" onclick={() => copy(testLink(n, base))}>{t("ui.shareTestCopy", { count: n })}</button>
        {/each}
      </div>
    </section>
  {/if}
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
  </div>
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
  h3 {
    margin: var(--space-3) 0 0;
    font-size: var(--size-label);
    font-weight: 600;
  }
  .line {
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .ways {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: var(--space-3) 0;
  }
  .size {
    font-variant-numeric: tabular-nums;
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
    .actions {
      padding-bottom: env(safe-area-inset-bottom);
    }
  }
</style>
