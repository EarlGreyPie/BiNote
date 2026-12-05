<script lang="ts">
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import type { ProjectSnapshot } from "@mmlce/fileio";
  import { t } from "./i18n.svelte";
  import { SNAPSHOT_AUTO_MAX, SNAPSHOT_NAME_MAX, SNAPSHOT_NAMED_MAX, snapshotCounts } from "./snapshots";

  /**
   * 버전 목록 창 (실험실 → 버전·서식 ▸). 지금 판 남기기, 고른 판 되살리기·이름 바꾸기·지우기.
   * 목록은 곡 밖에 있어 실행 취소와 상관없고 .mme 파일에 함께 저장된다. 되살리기만 곡을 바꾸며 앱이 실행 취소 한 칸으로 넣는다
   */
  interface Props {
    snapshots: readonly ProjectSnapshot[];
    /** 지금 곡의 게임 (판의 게임이 다르면 줄에 표시) */
    profileId: string;
    profileName: (id: string) => string;
    /** 이름 칸 처음 값 (날짜·시각) */
    defaultName: string;
    onsave: (name: string) => void;
    onrestore: (id: string) => void;
    onrename: (id: string, name: string) => void;
    onremove: (id: string) => void;
    onclose: () => void;
  }

  let { snapshots, profileId, profileName, defaultName, onsave, onrestore, onrename, onremove, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  let name = $state("");
  let picked = $state<string | undefined>(undefined);
  /** 이름을 고치는 줄 */
  let editing = $state<string | undefined>(undefined);
  let editName = $state("");

  const pickedSnap = $derived(snapshots.find((s) => s.id === picked));
  const named = $derived(snapshots.filter((s) => !s.auto).length);
  const full = $derived(named >= SNAPSHOT_NAMED_MAX);

  $effect(() => {
    // 지워진 줄의 고름은 푼다
    if (picked !== undefined && !snapshots.some((s) => s.id === picked)) picked = undefined;
  });

  function save() {
    onsave(name);
    name = "";
  }

  function startRename(s: ProjectSnapshot) {
    editing = s.id;
    editName = s.name;
  }

  function commitRename() {
    if (editing !== undefined && editName.trim()) onrename(editing, editName);
    editing = undefined;
  }

  const when = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
  };
</script>

<dialog bind:this={dialog} {onclose} aria-label={t("ui.versionsTitle")}>
  <h3>{t("ui.versionsTitle")}</h3>
  <p class="muted small">{t("ui.versionsIntro")}</p>
  <form
    class="save"
    onsubmit={(e) => {
      e.preventDefault();
      save();
    }}
  >
    <input type="text" bind:value={name} maxlength={SNAPSHOT_NAME_MAX} placeholder={defaultName} aria-label={t("ui.versionName")} />
    <button type="submit" disabled={full} title={full ? t("ui.versionFull", { max: SNAPSHOT_NAMED_MAX }) : undefined}>{t("ui.versionSave")}</button>
  </form>
  <ListPanel
    title={t("ui.versionsCount", { n: named, max: SNAPSHOT_NAMED_MAX })}
    empty={snapshots.length === 0}
    emptyText={t("ui.versionsEmpty")}
  >
    {#each snapshots as s, k (s.id)}
      {@const c = snapshotCounts(s.song)}
      <ListRow size="twoLine" selected={picked === s.id} focusable={picked === s.id || (picked === undefined && k === 0)} title={s.name} onselect={() => (picked = s.id)} onactivate={() => onrestore(s.id)}>
        {#if editing === s.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input
            class="rename"
            type="text"
            bind:value={editName}
            maxlength={SNAPSHOT_NAME_MAX}
            autofocus
            aria-label={t("ui.versionName")}
            onkeydown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") {
                e.preventDefault();
                editing = undefined;
              }
            }}
            onblur={commitRename}
          />
        {:else}
          {s.name}
        {/if}
        {#snippet sub()}
          {[when(s.savedAt), t("ui.versionCounts", { tracks: c.tracks, notes: c.notes }), s.auto ? t("ui.versionAuto") : "", s.song.meta.profileId !== profileId ? t("ui.versionOtherGame", { game: profileName(s.song.meta.profileId) }) : ""].filter(Boolean).join(" · ")}
        {/snippet}
      </ListRow>
    {/each}
  </ListPanel>
  <p class="muted small">{t("ui.versionsLimits", { named: SNAPSHOT_NAMED_MAX, auto: SNAPSHOT_AUTO_MAX })}</p>
  <div class="actions">
    <button disabled={!pickedSnap} onclick={() => pickedSnap && onrestore(pickedSnap.id)}>{t("ui.versionRestore")}</button>
    <button disabled={!pickedSnap} onclick={() => pickedSnap && startRename(pickedSnap)}>{t("ui.versionRename")}</button>
    <button disabled={!pickedSnap} onclick={() => pickedSnap && onremove(pickedSnap.id)}>{t("ui.versionRemove")}</button>
    <span class="grow"></span>
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100vh - 48px);
    flex-direction: column;
    gap: 10px;
  }
  dialog[open] {
    display: flex;
  }
  h3 {
    margin: 0;
  }
  p {
    margin: 0;
  }
  .save {
    display: flex;
    gap: 8px;
  }
  .save input {
    flex: 1;
    min-width: 0;
  }
  .rename {
    width: 100%;
  }
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
</style>
