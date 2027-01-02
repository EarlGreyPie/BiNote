<script lang="ts">
  import { PROJECT_EXTENSION } from "@mmlce/fileio";
  import type Backup from "./Backup.svelte";
  import { backupDay, backupLast } from "./backup.svelte";
  import GameTag from "./GameTag.svelte";
  import { i18n, t } from "./i18n.svelte";
  import { gameChoiceOn } from "./labs.svelte";
  import { mayClearUnused } from "./storageSpace";
  import { KEEP_WORKS, type WorkSummary } from "./workStore";

  /** 자동 보존해 둔 지난 작업 목록. 곡이 없는 첫 화면과 "지난 작업 되살리기" 창에서 쓴다 */
  interface Props {
    works: readonly WorkSummary[];
    /** 다른 탭에서 열려 있는 작업 id. 되살리면 사본으로 연다 */
    elsewhere?: ReadonlySet<string> | undefined;
    /** 전체 백업. 없으면 버튼을 두지 않는다 */
    backup?: ReturnType<typeof Backup> | undefined;
    onrestore: (id: string) => void;
    onforget: (id: string) => void;
  }

  let { works, elsewhere, backup, onrestore, onforget }: Props = $props();

  function when(ms: number): string {
    return new Date(ms).toLocaleString(i18n.locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  /** Safari 탭에서만: 며칠 쓰지 않으면 저장 자료가 지워질 수 있다는 안내 */
  const clearsUnused =
    typeof navigator !== "undefined" &&
    mayClearUnused(navigator.userAgent, navigator.maxTouchPoints ?? 0, typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches);
</script>

<section class="recover">
  <h2>{t("ui.recoverTitle")}</h2>
  {#if works.length === 0}
    <p class="muted">{t("ui.recoverEmpty")}</p>
  {:else}
    <ul>
      {#each works as w (w.id)}
        <li>
          <div class="info">
            <span class="name"><strong>{w.title || w.fileName || t("ui.recoverUntitled")}</strong>{#if gameChoiceOn() && w.profileId}<GameTag profileId={w.profileId} />{/if}</span>
            {#if w.title && w.fileName}<span class="muted">{w.fileName}</span>{/if}
            <span class="muted small">{t("ui.recoverMeta", { tracks: w.trackCount, notes: w.noteCount, time: when(w.savedAt) })}</span>
            {#if elsewhere?.has(w.id)}<span class="muted small" title={t("ui.recoverOpenElsewhereHelp")}>{t("ui.recoverOpenElsewhere")}</span>{/if}
          </div>
          <button class="small" title={elsewhere?.has(w.id) ? t("ui.recoverOpenElsewhereHelp") : undefined} onclick={() => onrestore(w.id)}>{t("ui.recoverRestore")}</button>
          <button class="small text" onclick={() => onforget(w.id)}>{t("ui.recoverForget")}</button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if backup}
    <div class="backup">
      {#if works.length > 0}<button class="small" onclick={() => void backup.openSave()}>{t("ui.backupSaveAll")}…</button>{/if}
      <button class="small" onclick={() => void backup.openList()}>{t("ui.backupOpen")}…</button>
      {#if backupLast.at}<span class="muted small">{t("ui.backupLast", { date: backupDay(backupLast.at) })}</span>{/if}
    </div>
  {/if}
  <p class="muted small">{t("ui.recoverHelp", { count: KEEP_WORKS, ext: PROJECT_EXTENSION })}</p>
  {#if clearsUnused}<p class="muted small">{t("ui.recoverSafariHelp", { ext: PROJECT_EXTENSION })}</p>{/if}
</section>

<style>
  /* 공통 UI 규격 2판: 제목은 카드 밖 라벨, 목록은 카드(모서리 12·옅은 그림자), 줄은 두 줄 높이 44 이상.
     주 동작 색은 쓰지 않는다(시작 화면의 주 동작은 "새 악보" 하나) */
  .recover {
    width: min(520px, 100%);
  }
  h2 {
    margin: 0 0 8px;
    color: var(--muted);
    font-size: var(--size-label);
    font-weight: 600;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 4px 12px;
    border-radius: var(--radius-card);
    background: var(--panel);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--text) 12%, transparent);
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 8px 0;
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
  .info strong,
  .info span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* 이름이 길면 이름만 줄고 게임 이름표는 그대로 남는다 */
  .info .name {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .name strong {
    min-width: 0;
  }
  .backup {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
  }
  .small {
    font-size: var(--size-label);
  }
  .text {
    border-color: transparent;
    background: none;
    color: var(--muted);
  }
  p {
    margin: 8px 0 0;
  }
</style>
