<script lang="ts">
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import type { ProjectSnapshot } from "@mmlce/fileio";
  import type { Snippet } from "svelte";
  import { t } from "./i18n.svelte";
  import { SNAPSHOT_AUTO_MAX, SNAPSHOT_NAME_MAX, SNAPSHOT_NAMED_MAX, snapshotCounts } from "./snapshots";
  import type { TrackDiff, VersionDiff } from "./versionCompare";

  /**
   * 버전 목록 창 (실험실 → 버전·템플릿 ▸). 지금 판 남기기, 고른 판 되살리기·이름 바꾸기·지우기.
   * 목록은 곡 밖에 있어 실행 취소와 상관없고 .mme 파일에 함께 저장된다. 되살리기만 곡을 바꾸며 앱이 실행 취소 한 칸으로 넣는다.
   * 2단계(beta.6): 고른 판과 지금 곡 견주기(트랙마다 음 수·글자 수·달라진 마디), 옛 판 들어 보기(창이 열린 동안만, 편집은 창이 막는다),
   * 롤에 옛 판 겹쳐 보기, 이 트랙만 가져오기(실행 취소 한 칸), 아래 칸의 되돌리기 기록 목록(눌러서 그 시점으로)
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
    /** 저절로 남은 버전 모두 지우기 (앱이 먼저 묻는다) */
    onremoveautos: () => void;
    /** 설정에서 "큰 작업 전에 버전 남기기"를 껐는지, 그 설정으로 가기 (창을 닫는다) */
    autoOff: boolean;
    onsettings: () => void;
    onclose: () => void;
    /** 고른 판과 지금 곡 견주기 (곡을 바꾸지 않는다) */
    compare: (id: string) => VersionDiff | undefined;
    /** 옛 판 들어 보기 / 멈추기. listening = 듣고 있는 판 id */
    listening: string | undefined;
    onlisten: (id: string) => void;
    onstoplisten: () => void;
    /** 롤에 옛 판을 겹쳐 보기 (창을 닫는다) */
    onoverlay: (id: string) => void;
    /** 그 트랙의 그 자리로 가기 (창을 닫는다) */
    ongo: (trackId: string, bar: number) => void;
    /** 옛 판의 트랙 하나만 지금 곡으로 */
    ontake: (id: string, trackId: string) => void;
    /** 되돌리기 기록: 실행 취소할 수 있는 단계(오래된 것부터)와 다시 실행할 수 있는 단계(다음 것부터) */
    undoLabels: readonly string[];
    redoLabels: readonly string[];
    /** steps < 0: 그만큼 실행 취소, > 0: 그만큼 다시 실행 */
    onstep: (steps: number) => void;
    /** 버전 목록 아래에 더할 묶음 (이어 쓰기 백업) */
    extra?: Snippet | undefined;
  }

  let {
    snapshots,
    profileId,
    profileName,
    defaultName,
    onsave,
    onrestore,
    onrename,
    onremove,
    onremoveautos,
    autoOff,
    onsettings,
    onclose,
    compare,
    listening,
    onlisten,
    onstoplisten,
    onoverlay,
    ongo,
    ontake,
    undoLabels,
    redoLabels,
    onstep,
    extra,
  }: Props = $props();

  /** 견주기 칸을 연 판 */
  let comparing = $state<string | undefined>(undefined);
  const diff = $derived(comparing !== undefined ? compare(comparing) : undefined);
  $effect(() => {
    if (comparing !== undefined && !snapshots.some((s) => s.id === comparing)) comparing = undefined;
  });
  const statusText = (d: TrackDiff) =>
    d.status === "same" ? t("ui.versionDiffSame") : d.status === "added" ? t("ui.versionDiffAdded") : d.status === "removed" ? t("ui.versionDiffRemoved") : t("ui.versionDiffChanged");
  const num = (v: number | undefined) => (v === undefined ? "-" : String(v));
  const BAR_SHOW = 12;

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
  {#if autoOff}
    <p class="muted small auto-off">
      {t("ui.versionsAutoOff")}
      <button class="small" onclick={onsettings}>{t("ui.versionsAutoSettings")}</button>
    </p>
  {/if}
  <div class="tools">
    <button disabled={!pickedSnap} onclick={() => pickedSnap && onrestore(pickedSnap.id)}>{t("ui.versionRestore")}</button>
    <button disabled={!pickedSnap} onclick={() => pickedSnap && startRename(pickedSnap)}>{t("ui.versionRename")}</button>
    <button disabled={!pickedSnap} onclick={() => pickedSnap && onremove(pickedSnap.id)}>{t("ui.versionRemove")}</button>
    {#if snapshots.some((s) => s.auto)}<button onclick={onremoveautos}>{t("ui.versionsRemoveAuto")}</button>{/if}
  </div>
  <div class="tools">
    <button disabled={!pickedSnap} aria-pressed={!!pickedSnap && comparing === pickedSnap.id} onclick={() => pickedSnap && (comparing = comparing === pickedSnap.id ? undefined : pickedSnap.id)}>{t("ui.versionCompare")}</button>
    {#if pickedSnap && listening === pickedSnap.id}
      <button onclick={onstoplisten}>{t("ui.versionListenStop")}</button>
    {:else}
      <button disabled={!pickedSnap} title={t("ui.versionListenHelp")} onclick={() => pickedSnap && onlisten(pickedSnap.id)}>{t("ui.versionListen")}</button>
    {/if}
    <button disabled={!pickedSnap} title={t("ui.versionOverlayHelp")} onclick={() => pickedSnap && onoverlay(pickedSnap.id)}>{t("ui.versionOverlay")}</button>
  </div>
  {#if diff && comparing !== undefined}
    {@const snapName = snapshots.find((s) => s.id === comparing)?.name ?? ""}
    <ListPanel title={t("ui.versionCompareTitle", { name: snapName })} ariaLabel={t("ui.versionCompare")}>
      {#each diff.tracks as d, k (d.id)}
        <ListRow size="twoLine" focusable={k === 0} title={d.name} onselect={() => d.bars.length > 0 && d.status !== "removed" && ongo(d.id, d.bars[0]!)}>
          {d.name}
          {#snippet sub()}
            {[
              statusText(d),
              t("ui.versionDiffNotes", { old: d.notesOld, now: d.notesNow }),
              t("ui.versionDiffChars", { old: num(d.charsOld), now: num(d.charsNow) }),
              d.bars.length > 0 && d.status === "changed" ? t("ui.versionDiffBars", { bars: d.bars.slice(0, BAR_SHOW).join(", ") + (d.bars.length > BAR_SHOW ? " …" : "") }) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          {/snippet}
          {#snippet trail()}
            {#if d.status === "changed"}
              <button class="small" title={t("ui.versionTakeHelp")} onclick={(e) => (e.stopPropagation(), ontake(comparing!, d.id))}>{t("ui.versionTake")}</button>
            {/if}
          {/snippet}
        </ListRow>
      {/each}
    </ListPanel>
    {#if diff.meterDiffers || diff.tempoDiffers || diff.gameDiffers}
      <p class="muted small">{[diff.meterDiffers ? t("ui.versionDiffMeter") : "", diff.tempoDiffers ? t("ui.versionDiffTempo") : "", diff.gameDiffers ? t("ui.versionDiffGame") : ""].filter(Boolean).join(" ")}</p>
    {/if}
  {/if}
  {@render extra?.()}
  <ListPanel title={t("ui.undoHistoryTitle")} empty={undoLabels.length + redoLabels.length === 0} emptyText={t("ui.undoHistoryEmpty")}>
    <ListRow size="dense" selected={undoLabels.length === 0} focusable={undoLabels.length === 0} onselect={() => undoLabels.length > 0 && onstep(-undoLabels.length)}>
      <span class="muted">{t("ui.undoHistoryStart")}</span>
    </ListRow>
    {#each undoLabels as label, k (k)}
      <ListRow size="dense" selected={k === undoLabels.length - 1} focusable={k === undoLabels.length - 1} onselect={() => k < undoLabels.length - 1 && onstep(k + 1 - undoLabels.length)}>
        {label}
      </ListRow>
    {/each}
    {#each redoLabels as label, k (`r${k}`)}
      <ListRow size="dense" onselect={() => onstep(k + 1)}>
        <span class="muted redo">{label}</span>
      </ListRow>
    {/each}
  </ListPanel>
  <p class="muted small">{t("ui.undoHistoryHelp")}</p>
  <div class="actions">
    <span class="grow"></span>
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100vh - 48px);
    overflow-y: auto;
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
  .redo {
    font-style: italic;
  }
  button.small {
    min-width: 0;
    padding: 2px 8px;
  }
  .tools {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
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
