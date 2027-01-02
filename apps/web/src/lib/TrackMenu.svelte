<script lang="ts">
  import type { Track } from "@mmlce/core";
  import { onMount, tick } from "svelte";
  import { t } from "./i18n.svelte";
  import { menuTips, tipOf } from "./menuTip.svelte";
  import { hexColor, PICK_COLORS } from "./scores";
  import { useInstrumentPick, type InstrumentTarget } from "./instrumentPick";
  import type { TrackActions } from "./trackActions";
  import TrackVolumeStep from "./TrackVolumeStep.svelte";

  /** 트랙 줄·악보 줄을 오른쪽 클릭(터치는 길게 누르기)하면 뜨는 메뉴 */
  interface Props {
    x: number;
    y: number;
    track: Track | undefined;
    playerId: string;
    playerName: string;
    /** 이 줄이 든 악보(게임 악보 하나)의 마지막 트랙. "이 악보에 트랙 더하기"가 그 아래에 더한다 */
    scoreLast?: string | undefined;
    actions: TrackActions;
    /** "tone"이면 악보 색 톤 고르기 판으로 바로 연다 (트랙 목록 악보 줄의 색 점) */
    start?: "tone" | undefined;
    onclose: () => void;
  }

  let { x, y, track, playerId, playerName, scoreLast, actions, start, onclose }: Props = $props();
  /** "target"이면 옮길 악보, "color"면 트랙 색, "clef"면 오선보 음자리표를 고르는 중 */
  // svelte-ignore state_referenced_locally
  let picking = $state<"target" | "color" | "clef" | "tone" | undefined>(start);
  /** 톤 이름 (0 기본, 1 연한, 2 진한, 3 사이 색) */
  const CLEF_NAMES = [["auto", "ui.clefAuto"], ["treble", "ui.clefTreble"], ["bass", "ui.clefBass"], ["alto", "ui.clefAlto"], ["tenor", "ui.clefTenor"]] as const;
  const TONE_NAMES = ["ui.scoreTone0", "ui.scoreTone1", "ui.scoreTone2", "ui.scoreTone3"] as const;
  /** 이름 바꾸는 중이면 어느 쪽 이름인지 (메뉴 안 입력칸, 브라우저 prompt 창은 iPad에서 불편해서 안 쓴다) */
  let renaming = $state<"track" | "score" | undefined>(undefined);
  let draft = $state("");
  let panel: HTMLDivElement;

  /** 화면 위치. 실제 크기를 재서 아래로 넘치면 위로 펴고, 그래도 모자라면 남는 높이만큼 안에서 스크롤 */
  let pos = $state({ left: 0, top: 0, maxHeight: 400 });
  /** 크기를 재기 전에는 숨겨 둔다 (왼쪽 위에 잠깐 번쩍이지 않게) */
  let placed = $state(false);

  async function place() {
    await tick();
    if (!panel) return;
    const margin = 4;
    const w = panel.offsetWidth;
    const full = panel.scrollHeight;
    const below = innerHeight - y - margin;
    const above = y - margin;
    let top: number;
    let maxHeight: number;
    if (full <= below || below >= above) {
      top = y;
      maxHeight = below;
    } else {
      maxHeight = above;
      top = Math.max(margin, y - Math.min(full, above));
    }
    pos = { left: Math.max(margin, Math.min(x, innerWidth - w - margin)), top, maxHeight };
    if (!placed) {
      placed = true;
      await tick();
      // 키보드: 보이게 된 뒤 첫 항목으로. 곡을 바로 바꾸는 볼륨 −/+ 는 건너뛴다 (열자마자 Enter·Space에 눌리지 않게, ↑로 간다)
      panel?.querySelector<HTMLElement>(":scope > button, input")?.focus({ preventScroll: true });
    }
  }

  // 처음 열 때, 옮길 악보·색·이름 입력으로 바뀔 때 다시 잰다
  $effect(() => {
    void picking;
    void renaming;
    void place();
  });

  // 키보드: 닫히면 연 자리로 포커스를 돌려준다
  onMount(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    return () => before?.focus({ preventScroll: true });
  });

  /** ↑↓로 항목 사이를 옮긴다 */
  function moveFocus(step: number) {
    const items = [...panel.querySelectorAll<HTMLButtonElement>("button[role=menuitem]:not(:disabled), button[role=menuitemradio]:not(:disabled)")];
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + step + items.length) % items.length]!.focus();
  }

  function startRename(which: "track" | "score") {
    draft = which === "track" ? (track?.name ?? "") : playerName;
    renaming = which;
  }

  function commitRename() {
    // 닫으면 props가 사라지므로 먼저 값을 잡아 둔다
    const name = draft.trim();
    const which = renaming;
    const target = track;
    const player = { id: playerId, name: playerName };
    onclose();
    if (!name) return;
    if (which === "track" && target && name !== target.name) actions.renameTrack(target.id, name);
    else if (which === "score" && name !== player.name) actions.renamePlayer(player.id, name);
  }

  function focus(node: HTMLInputElement) {
    node.focus();
    node.select();
  }

  /** 먼저 실행하고 닫는다. 닫으면 부모가 메뉴를 지워 track·playerId props를 더 읽을 수 없다 */
  function run(fn: () => void) {
    fn();
    onclose();
  }

  const pick = useInstrumentPick();
  /** 악기 버튼과 같은 "악기와 소리" 창을 메뉴 자리에 연다. 메뉴를 먼저 닫아 초점이 줄로 돌아간 뒤에 연다 */
  function pickInstrument(target: InstrumentTarget) {
    const at = { left: pos.left, right: pos.left, top: y, bottom: y };
    onclose();
    void tick().then(() => pick.open(target, at));
  }

  function onwindowpointerdown(e: PointerEvent) {
    if (!panel.contains(e.target as Node)) onclose();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onclose();
    }
  }

  /** 판 안에서 ↑↓ (창 단축키보다 먼저 받아 막는다) */
  function onpanelkeydown(e: KeyboardEvent) {
    if (!renaming && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      moveFocus(e.key === "ArrowDown" ? 1 : -1);
    }
  }
</script>

<svelte:window onpointerdown={onwindowpointerdown} {onkeydown} onresize={onclose} />

<div class="track-menu" use:menuTips role="menu" tabindex="-1" onkeydown={onpanelkeydown} bind:this={panel} style:left="{pos.left}px" style:top="{pos.top}px" style:max-height="{pos.maxHeight}px" style:visibility={placed ? "visible" : "hidden"}>
  {#if renaming}
    <form class="rename" onsubmit={(e) => (e.preventDefault(), commitRename())}>
      <label class="muted" for="track-menu-rename">{renaming === "track" ? t("ui.renameTrack") : t("ui.renameScore")}</label>
      <input id="track-menu-rename" bind:value={draft} use:focus enterkeyhint="done" />
      <div class="rename-buttons">
        <button type="button" class="small" onclick={onclose}>{t("ui.cancel")}</button>
        <button type="submit" class="small primary">{t("ui.renameApply")}</button>
      </div>
    </form>
  {:else if picking === "target" && track}
    {@const id = track.id}
    {#each actions.moveTargets(id) as target (target.playerId)}
      <button role="menuitem" disabled={!!target.reason} {...tipOf(target.reason)} onclick={() => run(() => actions.move(id, target.playerId, Infinity))}>{target.label}</button>
    {/each}
    <hr />
    <button role="menuitem" {...tipOf(t("ui.moveTrackToNewHelp"))} onclick={() => run(() => actions.toNewScore(id))}>{t("ui.moveTrackToNew")}</button>
    <button role="menuitem" {...tipOf(t("ui.copyTrackToNewHelp"))} onclick={() => run(() => actions.copyToNewScore(id))}>{t("ui.copyTrackToNew")}</button>
  {:else if picking === "color" && track}
    {@const id = track.id}
    {@const now = hexColor(actions.colorOf(id))}
    {@const pinned = actions.isColorPinned(id)}
    <div class="colors" role="group" aria-label={t("ui.trackColor")}>
      <p class="muted">{t("ui.trackColorHelp")}</p>
      <div class="swatches">
        {#each PICK_COLORS as c (c)}
          <button
            role="menuitemradio"
            class="swatch"
            class:on={pinned && now === c}
            aria-checked={pinned && now === c}
            style:background={c}
            aria-label={c}
            title={c}
            onclick={() => run(() => actions.setColor(id, c))}
          ></button>
        {/each}
      </div>
      <label class="custom">
        <span>{t("ui.trackColorCustom")}</span>
        <input type="color" value={now ?? "#808080"} onchange={(e) => run(() => actions.setColor(id, e.currentTarget.value))} />
      </label>
    </div>
    <hr />
    {#if pinned}
      <button role="menuitem" {...tipOf(t("ui.trackColorUnpinHelp"))} onclick={() => run(() => actions.setColor(id, undefined))}>{t("ui.trackColorUnpin")}</button>
    {:else}
      <button role="menuitem" {...tipOf(t("ui.trackColorPinHelp"))} disabled={!now} onclick={() => run(() => now && actions.setColor(id, now))}>{t("ui.trackColorPin")}</button>
    {/if}
  {:else if picking === "clef" && track}
    {@const id = track.id}
    {@const now = actions.clefOf?.(id)}
    <p class="muted clef-help">{t("ui.trackClefHelp")}</p>
    {#each CLEF_NAMES as [clef, key] (clef)}
      <button role="menuitemradio" class="tone" aria-checked={now === clef} class:on={now === clef} onclick={() => run(() => actions.setClef?.(id, clef))}>{t(key)}</button>
    {/each}
  {:else if picking === "tone"}
    {@const now = actions.scoreTone?.(playerId)}
    <div class="colors" role="group" aria-label={t("ui.scoreToneMenu")}>
      <p class="muted">{t("ui.scoreToneHelp")}</p>
    </div>
    {#each TONE_NAMES.slice(0, actions.toneCount ?? 4) as key, tone (key)}
      <button role="menuitemradio" class="tone" aria-checked={now === tone} class:on={now === tone} onclick={() => run(() => actions.setScoreTone?.(playerId, tone))}>
        <span class="tone-name">{t(key)}</span>
        <span class="tone-swatches">{#each actions.toneSwatches?.(tone) ?? [] as c, i (i)}<span style:background={c}></span>{/each}</span>
      </button>
    {/each}
    <hr />
    <button role="menuitem" {...tipOf(t("ui.paintScoreColorsHelp"))} onclick={() => run(() => actions.paintScoreColors?.())}>{t("ui.paintScoreColors")}</button>
    <button role="menuitem" {...tipOf(t("ui.paintSixColorsHelp"))} onclick={() => run(() => actions.paintSixColors?.())}>{t("ui.paintSixColors")}</button>
  {:else}
    <!-- 볼륨 −/+ : 눌러도 메뉴를 닫지 않아 여러 번 맞출 수 있다 -->
    {#if actions.volumeStep && (track || scoreLast)}
      {@const name = t("ui.mmlVolume")}
      {@const together = track ? (actions.togetherCount?.(track.id) ?? 1) : 1}
      <div class="volume-step">
        <span>{name}{#if together > 1}<span class="muted together">{t("ui.laneTracks", { n: together })}</span>{/if}</span>
        <TrackVolumeStep stepper={actions.volumeStep} scope={together > 1 ? "together" : track ? "track" : "score"} trackId={track?.id ?? scoreLast ?? ""} {name} menuitem />
      </div>
      <hr />
    {/if}
    {#if track}
      <button role="menuitem" onclick={() => startRename("track")}>{t("ui.renameTrack")}</button>
      <button role="menuitem" onclick={() => pickInstrument({ kind: "track", id: track.id })}>{t("ui.trackInstrumentMenu")}</button>
      <button role="menuitem" onclick={() => (picking = "color")}>
        <span class="dot" style:background={actions.colorOf(track.id)}></span>{t("ui.trackColorMenu")}…{#if actions.isColorPinned(track.id)}<span class="muted pinned">({t("ui.trackColorPinned")})</span>{/if}
      </button>
      {#if actions.clefOf?.(track.id)}
        <button role="menuitem" {...tipOf(t("ui.trackClefHelp"))} onclick={() => (picking = "clef")}>{t("ui.trackClef")}…</button>
      {/if}
      {#if actions.isMelody(track.id)}
        <button role="menuitem" {...tipOf(t("ui.melodyHelp"))} onclick={() => run(() => actions.setMelody(track.id, false))}>{t("ui.unmarkMelody")}</button>
      {:else}
        <button role="menuitem" {...tipOf(t("ui.melodyHelp"))} onclick={() => run(() => actions.setMelody(track.id, true))}>{t("ui.markMelody")}</button>
      {/if}
      <!-- 소리에 관한 것끼리: 멜로디 다음. 범위 "이 트랙", 방식 "올리고 내리기"로 연다 -->
      {#if actions.openVolume}
        {@const openVolume = actions.openVolume}
        <button role="menuitem" {...tipOf(t("ui.volumeBulkHelp"))} onclick={() => run(() => openVolume("track", track.id))}>{t("ui.volumeBulk")}…</button>
      {/if}
      {#if actions.toggleLane && actions.inLane && !actions.isActive?.(track.id)}
        {@const toggleLane = actions.toggleLane}
        <button role="menuitem" {...tipOf(t("ui.laneMenuHelp"))} onclick={() => run(() => toggleLane(track.id))}>{actions.inLane(track.id) ? t("ui.laneMenuOff") : t("ui.laneMenuOn")}</button>
      {/if}
      {#if actions.openSecond}
        {@const openSecond = actions.openSecond}
        <button role="menuitem" {...tipOf(t("ui.openSecondHelp"))} onclick={() => run(() => openSecond(track.id))}>{t("ui.openSecond")}</button>
      {/if}
      <button role="menuitem" {...tipOf(t("ui.trackMoveHelp"))} disabled={!actions.canShift(track.id, -1)} onclick={() => run(() => actions.shift(track.id, -1))}>{t("ui.trackUp")}</button>
      <button role="menuitem" {...tipOf(t("ui.trackMoveHelp"))} disabled={!actions.canShift(track.id, 1)} onclick={() => run(() => actions.shift(track.id, 1))}>{t("ui.trackDown")}</button>
      <button role="menuitem" onclick={() => (picking = "target")}>{t("ui.moveTrackTo")}…</button>
      <button role="menuitem" onclick={() => run(() => actions.duplicate(track.id))}>{t("ui.duplicateTrack")}</button>
      <button role="menuitem" {...tipOf(t("ui.addTrackHelp"))} onclick={() => run(() => actions.addTrack(playerId, track.id))}>{t("ui.addTrackBelow")}</button>
      {#if actions.viewOf(track.id).hidden}
        <button role="menuitem" onclick={() => run(() => actions.view(track.id, { hidden: false }))}>{t("ui.showTrack")}</button>
      {:else}
        <button role="menuitem" {...tipOf(t("ui.hideTrackHelp"))} onclick={() => run(() => actions.view(track.id, { hidden: true }))}>{t("ui.hideTrack")}</button>
      {/if}
      {#if actions.viewOf(track.id).locked}
        <button role="menuitem" onclick={() => run(() => actions.view(track.id, { locked: false }))}>{t("ui.unlockTrack")}</button>
      {:else}
        <button role="menuitem" {...tipOf(t("ui.lockTrackHelp"))} onclick={() => run(() => actions.view(track.id, { locked: true }))}>{t("ui.lockTrack")}</button>
      {/if}
      {#if actions.saveStem}
        {@const saveStem = actions.saveStem}
        {@const blocked = saveStem.blocked(track.id)}
        <button role="menuitem" {...tipOf(blocked)} disabled={blocked !== undefined} onclick={() => run(() => saveStem.run(track.id))}>{t("ui.stemOne")}</button>
      {/if}
      <button role="menuitem" onclick={() => run(() => actions.remove(track))}>{t("ui.removeTrack")}</button>
      <hr />
    {/if}
    <button role="menuitem" onclick={() => startRename("score")}>{t("ui.renameScore")}</button>
    <button role="menuitem" onclick={() => pickInstrument({ kind: "score", id: playerId })}>{t("ui.scoreInstrumentMenu")}</button>
    {#if actions.scoreTonesShown?.()}
      <button role="menuitem" {...tipOf(t("ui.scoreToneHelp"))} onclick={() => (picking = "tone")}>{t("ui.scoreToneMenu")}…</button>
    {/if}
    {#if !track && actions.openVolumeSheet && scoreLast}
      {@const openVolumeSheet = actions.openVolumeSheet}
      {@const anchor = scoreLast}
      <button role="menuitem" {...tipOf(t("ui.volumeSheetHelp"))} onclick={() => run(() => openVolumeSheet(anchor))}>{t("ui.volumeSheet")}…</button>
    {/if}
    <!-- 악보 줄 메뉴: 범위 "이 악보" (트랙 줄 메뉴는 위의 "이 트랙" 한 줄만) -->
    {#if !track && actions.openVolume && scoreLast}
      {@const openVolume = actions.openVolume}
      {@const anchor = scoreLast}
      <button role="menuitem" {...tipOf(t("ui.volumeBulkHelp"))} onclick={() => run(() => openVolume("score", anchor))}>{t("ui.volumeBulk")}…</button>
    {/if}
    <button role="menuitem" {...tipOf(t("ui.addTrackHelp"))} onclick={() => run(() => actions.addTrack(playerId, scoreLast))}>{t("ui.addTrackToScore")}</button>
    <button role="menuitem" {...tipOf(t("ui.addPlayerHelp"))} onclick={() => run(() => actions.addScore())}>{t("ui.addScoreMenu")}</button>
    <!-- 여러 트랙을 하나씩 M으로 끄지 않게 (끄기·솔로라 실행 취소에 안 들어간다) -->
    <hr />
    {#if track}
      {@const only = { kind: "only", trackId: track.id } as const}
      <button role="menuitem" {...tipOf(t("ui.onlyThisTrackHelp"))} disabled={!actions.canListenAll(only)} onclick={() => run(() => actions.listenAll(only))}>{t("ui.onlyThisTrack")}</button>
    {/if}
    <button role="menuitem" disabled={!actions.canListenAll({ kind: "mute" })} onclick={() => run(() => actions.listenAll({ kind: "mute" }))}>{t("ui.muteAllTracks")}</button>
    <button role="menuitem" {...tipOf(t("ui.unmuteAllTracksHelp"))} disabled={!actions.canListenAll({ kind: "unmute" })} onclick={() => run(() => actions.listenAll({ kind: "unmute" }))}>{t("ui.unmuteAllTracks")}</button>
  {/if}
</div>

<style>
  .track-menu {
    position: fixed;
    z-index: 60;
    min-width: 200px;
    overflow: auto;
    padding: 4px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  }
  .rename {
    display: grid;
    gap: 6px;
    padding: 6px;
  }
  .rename input {
    font: inherit;
    width: 100%;
    box-sizing: border-box;
  }
  .rename-buttons {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }
  .rename-buttons button {
    display: inline-flex;
    width: auto;
    border: 1px solid var(--line);
    padding: 0 10px;
  }
  .rename-buttons .primary {
    background: var(--accent-fill);
    border-color: var(--accent-fill);
    color: var(--on-accent);
  }
  button {
    display: block;
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    padding: 5px 8px;
  }
  button:hover:not(:disabled) {
    background: var(--bg-hover);
  }
  button:disabled {
    opacity: 0.45;
  }
  .volume-step {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 2px 12px;
    padding: 3px 4px 3px 8px;
  }
  .tone {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .tone.on {
    font-weight: 600;
    background: var(--accent-soft);
  }
  .clef-help {
    max-width: 240px;
    margin: 0;
    padding: 6px 8px;
    font-size: var(--size-label);
  }
  .tone-name {
    min-width: 4.5em;
  }
  .tone-swatches {
    display: inline-flex;
    gap: 2px;
  }
  .tone-swatches span {
    width: 12px;
    height: 10px;
    border-radius: var(--radius-check);
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    margin-right: 6px;
    vertical-align: middle;
  }
  .pinned {
    margin-left: 4px;
  }
  .colors {
    display: grid;
    gap: 6px;
    padding: 6px;
    max-width: 220px;
  }
  .colors p {
    margin: 0;
    font-size: var(--size-label);
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(6, 28px);
    gap: 6px;
  }
  .swatch {
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: var(--radius-inner);
    border: 2px solid transparent;
  }
  .swatch:hover:not(:disabled) {
    border-color: var(--text);
  }
  .swatch.on {
    border-color: var(--text);
    box-shadow: inset 0 0 0 2px var(--panel);
  }
  .custom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .custom input {
    width: 44px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--line-control);
    border-radius: var(--radius-inner);
    background: none;
  }
  hr {
    border: none;
    border-top: 1px solid var(--line);
    margin: 4px 2px;
  }
  .together {
    margin-left: var(--space-2);
  }
</style>
