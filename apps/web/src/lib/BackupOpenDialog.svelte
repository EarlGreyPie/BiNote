<script lang="ts">
  import type { BackupContent, BackupSong } from "./backupFile";
  import { i18n, t } from "./i18n.svelte";
  import type { StoredPhrase } from "./phrases";
  import type { WorkSummary } from "./workStore";

  /** 백업에서 곡 열기: 백업에 든 곡을 하나씩 연다. 열면 창이 닫히고, 다시 부르면 같은 목록이 뜬다 */
  interface Props {
    fileName: string;
    content: BackupContent;
    /** 이 기기의 지난 작업 (같은 작업의 새것과 옛것을 견준다) */
    works: readonly WorkSummary[];
    opened: ReadonlySet<BackupSong>;
    /** 연다. 못 열었으면 까닭 */
    onopen: (song: BackupSong) => Promise<string | undefined>;
    onphrases: ((items: readonly StoredPhrase[]) => string) | undefined;
    onclose: () => void;
  }

  let { fileName, content, works, opened, onopen, onphrases, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let problem = $state("");
  let busy = $state(false);
  let shelved = $state("");
  const DEVICE = { pc: "ui.backupDevicePc", tablet: "ui.backupDeviceTablet", phone: "ui.backupDevicePhone" } as const;
  const from = $derived([fileName, content.app, content.device && t(DEVICE[content.device])].filter(Boolean).join(" · "));

  $effect(() => {
    dialog.showModal();
  });

  function facts(song: BackupSong): string {
    return [
      song.savedAt === undefined ? "" : new Date(song.savedAt).toLocaleString(i18n.locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }),
      song.tracks === undefined || song.notes === undefined ? "" : t("ui.versionCounts", { tracks: song.tracks, notes: song.notes }),
      song.versions ? t("ui.backupVersions", { count: song.versions }) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  /** 이 기기에 같은 작업이 남아 있으면 어느 쪽이 새것인지 (알려 주기만 한다) */
  function against(song: BackupSong): string {
    const mine = works.find((w) => w.id === song.workId);
    if (!mine || song.savedAt === undefined || mine.savedAt === song.savedAt) return "";
    return t(mine.savedAt > song.savedAt ? "ui.backupOlder" : "ui.backupNewer");
  }

  async function open(song: BackupSong) {
    if (busy) return;
    busy = true;
    problem = "";
    try {
      problem = (await onopen(song)) ?? "";
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} {onclose} class="backup-dialog">
  <h2>{t("ui.backupOpen")}</h2>
  <p class="muted from">{from}</p>
  <ul>
    {#each content.songs as song (song.item)}
      <li>
        <div class="info">
          <strong>{song.name || t("ui.recoverUntitled")}</strong>
          {#if facts(song)}<span class="muted">{facts(song)}</span>{/if}
          {#if against(song)}<span class="muted">{against(song)}</span>{/if}
        </div>
        {#if opened.has(song)}<span class="muted done">{t("ui.backupOpened")}</span>{/if}
        <button class="small" disabled={busy} aria-label={t("ui.backupOpenSong", { name: song.name || t("ui.recoverUntitled") })} onclick={() => void open(song)}>{t("ui.askOpenAction")}</button>
      </li>
    {/each}
  </ul>
  {#if content.phrases.length > 0 && onphrases}
    <div class="shelf">
      <span>{t("ui.backupPhrasesIn", { count: content.phrases.length })}</span>
      <button class="small" onclick={() => (shelved = onphrases(content.phrases))}>{t("ui.phraseToBank")}</button>
    </div>
    {#if shelved}<p role="status">{shelved}</p>{/if}
  {/if}
  {#if content.missing > 0}<p class="warn">{t("ui.backupMissing", { count: content.missing })}</p>{/if}
  {#if problem}<p class="warn" role="alert">{problem}</p>{/if}
  <p class="muted">{t("ui.backupOpenHelp")}</p>
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
  }
  h2 {
    margin: 0 0 4px;
  }
  p {
    margin: 6px 0;
  }
  .from {
    overflow-wrap: anywhere;
  }
  ul {
    list-style: none;
    margin: 8px 0;
    padding: 0 12px;
    max-height: 50dvh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  li {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 44px;
    padding: 6px 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .info > * {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .info .muted,
  .done {
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
  }
  .done {
    white-space: nowrap;
  }
  .shelf {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
  }
  .warn {
    color: var(--danger);
  }
</style>
