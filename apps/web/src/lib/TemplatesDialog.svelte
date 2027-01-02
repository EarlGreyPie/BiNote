<script lang="ts">
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import { t } from "./i18n.svelte";
  import { SNAPSHOT_NAME_MAX } from "./snapshots";
  import type { Template, TemplateKind } from "./templates";

  /**
   * 템플릿 창 (실험실 → 버전·템플릿 ▸). 곡 템플릿: 고른 템플릿으로 새 곡, 지금 곡을 템플릿으로 남기기.
   * 트랙 템플릿: 고른 악보에 그 트랙 더하기, 고른 트랙을 템플릿으로 남기기. 템플릿은 이 브라우저에 남고, 파일로 내보내고 가져온다.
   * 새 곡 첫 화면 꾸미기는 공통 UI 작업에 맡기고 여기서는 목록 창 하나로만 둔다
   */
  interface Props {
    kind: TemplateKind;
    templates: readonly Template[];
    /** 곡이 열려 있는지 (남기기·트랙 더하기에 필요) */
    hasSong: boolean;
    /** 트랙 템플릿을 더할 악보 이름 (없으면 더할 수 없다) */
    playerName: string | undefined;
    /** 트랙 템플릿으로 남길 고른 트랙 이름 */
    trackName: string | undefined;
    onkind: (kind: TemplateKind) => void;
    onuse: (id: string) => void;
    onsavesong: (name: string, markers: boolean) => void;
    onsavetrack: (name: string) => void;
    onrename: (id: string, name: string) => void;
    onremove: (id: string) => void;
    onexport: (id: string) => void;
    onimport: (file: File) => void;
    onclose: () => void;
  }

  let { kind, templates, hasSong, playerName, trackName, onkind, onuse, onsavesong, onsavetrack, onrename, onremove, onexport, onimport, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let fileInput: HTMLInputElement;
  $effect(() => {
    dialog.showModal();
  });

  const shown = $derived(templates.filter((x) => x.kind === kind));
  let picked = $state<string | undefined>(undefined);
  const pickedTpl = $derived(shown.find((x) => x.id === picked));
  let name = $state("");
  let markers = $state(false);
  let editing = $state<string | undefined>(undefined);
  let editName = $state("");

  $effect(() => {
    if (picked !== undefined && !shown.some((x) => x.id === picked)) picked = undefined;
  });

  /** 이 템플릿을 지금 쓸 수 있는지 (곡 템플릿은 늘, 트랙 템플릿은 더할 악보가 있을 때) */
  const usable = (x: Template) => x.kind === "song" || (hasSong && playerName !== undefined);
  const canUse = $derived(!!pickedTpl && usable(pickedTpl));
  const canSave = $derived(hasSong && (kind === "song" || trackName !== undefined));

  function save() {
    if (!canSave) return;
    if (kind === "song") onsavesong(name, markers);
    else onsavetrack(name);
    name = "";
  }

  function commitRename() {
    if (editing !== undefined && editName.trim()) onrename(editing, editName);
    editing = undefined;
  }

  function counts(x: Template): string {
    return t("ui.templateCounts", { players: x.song.players.length, tracks: x.song.tracks.length });
  }
</script>

<dialog bind:this={dialog} {onclose} aria-label={t("ui.templatesTitle")}>
  <h3>{t("ui.templatesTitle")}</h3>
  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={kind === "song"} class:on={kind === "song"} onclick={() => onkind("song")}>{t("ui.templateSongTab")}</button>
    <button role="tab" aria-selected={kind === "track"} class:on={kind === "track"} onclick={() => onkind("track")}>{t("ui.templateTrackTab")}</button>
  </div>
  <p class="muted small">{kind === "song" ? t("ui.templateSongIntro") : t("ui.templateTrackIntro")}</p>
  <ListPanel ariaLabel={t("ui.templatesTitle")} empty={shown.length === 0} emptyText={t("ui.templatesEmpty")}>
    {#each shown as x, k (x.id)}
      <ListRow size="twoLine" selected={picked === x.id} focusable={picked === x.id || (picked === undefined && k === 0)} title={x.name} onselect={() => (picked = x.id)} onactivate={() => {
          // Enter·두 번 누르기는 고르지 않은 줄에서도 그 줄을 쓴다 (목록 판은 화살표로 옮기기만 하고 고르지 않는다)
          picked = x.id;
          if (usable(x)) onuse(x.id);
        }}>
        {#if editing === x.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input
            class="rename"
            type="text"
            bind:value={editName}
            maxlength={SNAPSHOT_NAME_MAX}
            autofocus
            aria-label={t("ui.templateName")}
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
          {x.name}
        {/if}
        {#snippet sub()}
          {counts(x)}{x.builtIn ? ` · ${t("ui.templateBuiltIn")}` : ""}
        {/snippet}
      </ListRow>
    {/each}
  </ListPanel>
  <div class="actions">
    <button class="primary" disabled={!canUse} onclick={() => pickedTpl && onuse(pickedTpl.id)}>
      {kind === "song" ? t("ui.templateUseSong") : t("ui.templateUseTrack", { name: playerName ?? "" })}
    </button>
    <button disabled={!pickedTpl || pickedTpl.builtIn} onclick={() => pickedTpl && ((editing = pickedTpl.id), (editName = pickedTpl.name))}>{t("ui.versionRename")}</button>
    <button disabled={!pickedTpl || pickedTpl.builtIn} onclick={() => pickedTpl && onremove(pickedTpl.id)}>{t("ui.versionRemove")}</button>
    <button disabled={!pickedTpl} onclick={() => pickedTpl && onexport(pickedTpl.id)}>{t("ui.templateExport")}</button>
    <button onclick={() => fileInput.click()}>{t("ui.templateImport")}</button>
    <input
      bind:this={fileInput}
      type="file"
      accept=".mme,.mmlce"
      hidden
      onchange={(e) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        input.value = "";
        if (file) onimport(file);
      }}
    />
  </div>
  <form
    class="save"
    onsubmit={(e) => {
      e.preventDefault();
      save();
    }}
  >
    <strong class="small">{kind === "song" ? t("ui.templateSaveSong") : t("ui.templateSaveTrack", { name: trackName ?? "" })}</strong>
    <div class="row">
      <input type="text" bind:value={name} maxlength={SNAPSHOT_NAME_MAX} disabled={!canSave} aria-label={t("ui.templateName")} />
      <button type="submit" disabled={!canSave}>{t("ui.templateSave")}</button>
    </div>
    {#if kind === "song"}
      <label class="small"><input type="checkbox" bind:checked={markers} disabled={!canSave} /> {t("ui.templateMarkers")}</label>
    {/if}
  </form>
  <div class="actions">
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
  h3,
  p {
    margin: 0;
  }
  .tabs {
    display: flex;
    gap: 4px;
  }
  .tabs .on {
    font-weight: 600;
    border-color: var(--accent-focus);
  }
  .save {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .row {
    display: flex;
    gap: 8px;
  }
  .row input {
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
