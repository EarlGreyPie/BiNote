<script lang="ts">
  import { songProfile, type Song } from "@mmlce/core";
  import { PROJECT_EXTENSION } from "@mmlce/fileio";
  import type { EnsembleSummary } from "@mmlce/mml";
  import EnsembleCard from "./EnsembleCard.svelte";
  import { t } from "./i18n.svelte";
  import type { SharedLink } from "./shareLink";

  /**
   * 공유 링크로 들어온 첫 화면 (1.1.5, 설계_합주안내_카드와_공유링크.md 6-6). [열기]를 누르기 전에는 지금 곡을 바꾸지 않는다.
   * 받는 쪽은 실험실을 끈 정식판일 수 있으므로 실험실 스위치와 상관없이 뜬다
   */
  interface Props {
    link: SharedLink;
    /** 받은 곡의 합주 안내 값 (곡이 들어 있을 때) */
    summary: EnsembleSummary | undefined;
    listening: string | undefined;
    onlisten: (song: Song, key: string, trackIds: readonly string[] | undefined) => void;
    /** 소리가 하나도 없을 때 기본 소리 받기 */
    sound: { readonly label: string; readonly busy: boolean; readonly failed: boolean; readonly get: () => void } | undefined;
    /** 홈 화면에 설치한 앱과 저장 공간이 다른 브라우저(아이패드·아이폰 사파리)인지 */
    apart: boolean;
    /** 곡을 연다. 지금 곡을 그대로 두기로 했으면 false (창은 열린 채 둔다) */
    onopen: (song: Song) => Promise<boolean>;
    onclose: () => void;
  }
  let { link, summary, listening, onlisten, sound, apart, onopen, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });
  async function open(song: Song) {
    if (await onopen(song)) dialog.close();
  }
</script>

<dialog class="shared-dialog" bind:this={dialog} {onclose}>
  <h2>{t(link.kind === "test" ? "ui.shareTest" : "ui.sharedTitle")}</h2>
  {#if link.kind === "test"}
    <p class:bad={!link.whole} role="status">{t(link.whole ? "ui.sharedTestWhole" : "ui.sharedTestCut", { got: link.got, full: link.full })}</p>
  {:else if link.kind === "problem"}
    <p class="bad" role="status">{t(link.problem === "newer" ? "ui.sharedNewer" : link.problem === "unsupported" ? "ui.shareUnsupported" : "ui.sharedBroken", { ext: PROJECT_EXTENSION })}</p>
  {:else if summary}
    {@const song = link.song}
    <p class="name">
      <strong>{song.meta.title || t("ui.recoverUntitled")}</strong>
      {#if song.meta.author}<span class="muted"> · {t("ui.songInfoAuthor")} {song.meta.author}</span>{/if}
    </p>
    <EnsembleCard {song} {summary} profile={songProfile(song)} {listening} onlisten={(key, ids) => onlisten(song, key, ids)} />
    {#if sound}
      <p class="muted">
        {t("ui.sharedNoSound")}
        <button class="small" disabled={sound.busy} onclick={sound.get}>{sound.label}</button>
        {#if sound.failed}<span class="bad">{t("ui.basicSoundFailed")}</span>{/if}
      </p>
    {/if}
    <p class="muted">{t("ui.sharedHelp")}{#if apart}&nbsp;{t("ui.sharedApart", { ext: PROJECT_EXTENSION })}{/if}</p>
  {/if}
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    {#if link.kind === "song"}
      {@const song = link.song}
      <button class="primary" onclick={() => open(song)}>{t("ui.askOpenAction")}</button>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(640px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 var(--space-3);
  }
  .name {
    overflow-wrap: anywhere;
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
