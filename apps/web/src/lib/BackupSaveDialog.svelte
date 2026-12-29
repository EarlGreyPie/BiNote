<script lang="ts">
  import type { BackupSource } from "./Backup.svelte";
  import { setBackupLast } from "./backup.svelte";
  import { deviceKind } from "./deviceKind";
  import { backupFileName, buildBackup } from "./backupFile";
  import { pcEnvironmentNow } from "./basicScriptor";
  import { i18n, t } from "./i18n.svelte";
  import type { StoredPhrase } from "./phrases";
  import { formatBytes } from "./storageSpace";
  import { loadWork, type WorkRecord, type WorkSummary } from "./workStore";

  /**
   * 전체 백업 받기. 창을 열면 바로 파일을 만들고, 다 되면 [파일로 저장]이 켜진다
   * (저장 창·공유 창은 누른 직후에만 떠서, 만든 뒤에 누르게 한다). 고른 곡을 바꾸면 다시 만든다
   */
  interface Props {
    source: BackupSource;
    phrases: readonly StoredPhrase[];
    appVersion: string;
    onsave: (data: Blob, name: string) => Promise<boolean>;
    onflash: (message: string) => void;
    onclose: () => void;
  }

  let { source, phrases, appVersion, onsave, onflash, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // 창을 연 때의 목록으로 만든다
  // svelte-ignore state_referenced_locally
  const current = source.current;
  // svelte-ignore state_referenced_locally
  const rows: readonly WorkSummary[] = [...(current ? [current] : []), ...source.works.filter((w) => w.id !== current?.id)];
  let picked = $state.raw<ReadonlySet<string>>(new Set(rows.map((r) => r.id)));
  let withPhrases = $state(true);
  // 창을 연 때의 보관함
  // svelte-ignore state_referenced_locally
  const kept = phrases;
  /** 저장소에서 읽은 기록. null은 읽지 못한 것 */
  const loaded = new Map<string, WorkRecord | null>(current ? [[current.id, current]] : []);

  type Built = { readonly kind: "making" } | { readonly kind: "failed" } | { readonly kind: "ready"; readonly file: Blob; readonly name: string; readonly songs: number; readonly phrases: number; readonly unread: number };
  let built = $state.raw<Built>({ kind: "making" });
  let saving = $state(false);
  let turn = 0;

  $effect(() => {
    dialog.showModal();
  });
  $effect(() => {
    void make(rows.filter((r) => picked.has(r.id)), withPhrases ? kept : []);
    // 닫은 뒤에 끝난 만들기는 버린다
    return () => void turn++;
  });

  async function make(chosen: readonly WorkSummary[], shelf: readonly StoredPhrase[]) {
    const mine = ++turn;
    built = { kind: "making" };
    try {
      const records: WorkRecord[] = [];
      for (const { id } of chosen) {
        let record = loaded.get(id);
        if (record === undefined) loaded.set(id, (record = (await loadWork(id)) ?? null));
        if (mine !== turn) return;
        if (record) records.push(record);
      }
      const now = new Date();
      const file = await buildBackup(records, {
        app: appVersion,
        now,
        device: deviceKind(pcEnvironmentNow(), navigator.userAgent, Math.min(screen.width, screen.height)),
        untitled: t("ui.recoverUntitled"),
      }, shelf);
      if (mine === turn) built = { kind: "ready", file, name: backupFileName(now), songs: records.length, phrases: shelf.length, unread: chosen.length - records.length };
    } catch {
      if (mine === turn) built = { kind: "failed" };
    }
  }

  function toggle(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    picked = next;
  }

  function when(ms: number): string {
    return new Date(ms).toLocaleString(i18n.locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  async function save() {
    if (built.kind !== "ready" || saving) return;
    const { file, name, songs, unread } = built;
    saving = true;
    try {
      if (!(await onsave(file, name))) return;
      setBackupLast(Date.now());
      onflash(t("ui.backupSaved", { count: songs }) + (unread > 0 ? ` ${t("ui.backupUnread", { count: unread })}` : ""));
      dialog.close();
    } finally {
      saving = false;
    }
  }
</script>

<dialog bind:this={dialog} {onclose} class="backup-dialog">
  <h2>{t("ui.labFullBackup")}</h2>
  <p class="muted">{t("ui.backupIntro")}</p>
  {#if rows.length === 0 && kept.length === 0}
    <p>{t("ui.backupNone")}</p>
  {:else}
    <ul>
      {#each rows as r (r.id)}
        <li>
          <label>
            <input type="checkbox" checked={picked.has(r.id)} disabled={saving} onchange={(e) => toggle(r.id, e.currentTarget.checked)} />
            <span class="info">
              <strong>{r.title || r.fileName || t("ui.recoverUntitled")}</strong>
              <span class="muted">
                {r === current ? t("ui.backupCurrent") : when(r.savedAt)} · {t("ui.versionCounts", { tracks: r.trackCount, notes: r.noteCount })}
              </span>
              {#if source.elsewhere.has(r.id) && r !== current}<span class="muted">{t("ui.recoverOpenElsewhere")}</span>{/if}
            </span>
          </label>
        </li>
      {/each}
    </ul>
    {#if kept.length > 0}<label class="shelf"><input type="checkbox" bind:checked={withPhrases} disabled={saving} /> {t("ui.backupPhrases", { count: kept.length })}</label>{/if}
    <p class="summary" role="status">
      {#if built.kind === "making"}{t("ui.backupMaking")}
      {:else if built.kind === "failed"}{t("ui.backupFailed")}
      {:else if picked.size === 0 && built.phrases === 0}{t("ui.backupPick")}
      {:else}{t("ui.backupSummary", { count: built.songs, size: formatBytes(built.file.size) })}{#if built.phrases > 0}{" · "}{t("ui.backupPhrasesIn", { count: built.phrases })}{/if}{/if}
    </p>
    {#if built.kind === "ready" && built.unread > 0}<p class="warn" role="alert">{t("ui.backupUnread", { count: built.unread })}</p>{/if}
  {/if}
  <p class="muted">{t("ui.backupLeftOut")}</p>
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={built.kind !== "ready" || built.songs + built.phrases === 0 || saving} onclick={save}>{t("ui.backupSaveFile")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
  }
  h2 {
    margin: 0 0 4px;
  }
  p {
    margin: 6px 0;
  }
  ul {
    list-style: none;
    margin: 8px 0;
    padding: 0 12px;
    max-height: 45dvh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  label {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 44px;
    padding: 6px 0;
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
  .info .muted {
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
  }
  .summary {
    font-variant-numeric: tabular-nums;
  }
  .warn {
    color: var(--danger);
  }
</style>
