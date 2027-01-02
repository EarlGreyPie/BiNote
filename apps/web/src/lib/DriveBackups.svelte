<script lang="ts">
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import { BACKUP_DAYS, BACKUPS_PER_SONG, driveBackups, type DriveBackup } from "./driveBackups";
  import { plainDriveName } from "./driveNames";
  import { t } from "./i18n.svelte";

  /** 버전 목록 창의 "이어 쓰기 백업" 묶음 (드라이브 자동 이어 쓰기). 이 기기에만 있고 곡 파일에는 들어가지 않는다 */
  interface Props {
    /** 지금 곡이 이어진 드라이브 파일. 없으면 다른 곡의 백업만 있다 */
    fileId: () => Promise<string | undefined>;
    onrestore: (id: string) => Promise<void>;
    onopen: (backup: DriveBackup) => Promise<void>;
    /** 물어본 뒤 지운다 */
    onremove: (backup: DriveBackup) => Promise<void>;
  }
  let { fileId, onrestore, onopen, onremove }: Props = $props();

  let all = $state.raw<readonly DriveBackup[]>([]);
  let own = $state<string | undefined>(undefined);
  let others = $state(false);
  let picked = $state<string | undefined>(undefined);
  const shown = $derived(others ? all : all.filter((b) => b.fileId === own));
  const chosen = $derived(shown.find((b) => b.id === picked));

  async function read() {
    [all, own] = await Promise.all([driveBackups().catch(() => []), fileId()]);
  }
  void read();

  const reason = (b: DriveBackup) => t(b.reason === "received" ? "ui.driveBackupReceived" : b.reason === "mine" ? "ui.driveBackupMine" : "ui.driveBackupTheirs");
</script>

<ListPanel title={t("ui.driveBackups")} empty={shown.length === 0} emptyText={t("ui.driveBackupsEmpty")}>
  {#each shown as b, k (b.id)}
    <ListRow size="twoLine" selected={picked === b.id} focusable={picked === b.id || (chosen === undefined && k === 0)} title={reason(b)} onselect={() => (picked = b.id)}>
      {others ? `${plainDriveName(b.name)} · ${reason(b)}` : reason(b)}
      {#snippet sub()}{new Date(b.at).toLocaleString()} · {t("ui.versionCounts", { tracks: b.tracks, notes: b.notes })}{/snippet}
    </ListRow>
  {/each}
</ListPanel>
<p class="muted small">{t("ui.driveBackupsHelp", { max: BACKUPS_PER_SONG, days: BACKUP_DAYS })}</p>
<div class="tools">
  <button disabled={!chosen} onclick={() => chosen && void onrestore(chosen.id)}>{t("ui.driveBackupRestore")}</button>
  <button disabled={!chosen} onclick={() => chosen && void onopen(chosen)}>{t("ui.driveBackupOpen")}</button>
  <button disabled={!chosen} onclick={() => chosen && void onremove(chosen).then(read)}>{t("ui.versionRemove")}</button>
  {#if all.some((b) => b.fileId !== own)}
    <label><input type="checkbox" bind:checked={others} /> {t("ui.driveBackupsOthers")}</label>
  {/if}
</div>

<style>
  p {
    margin: 0;
  }
  .tools {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
</style>
