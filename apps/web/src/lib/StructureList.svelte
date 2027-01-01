<script lang="ts">
  import type { Song, Track } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { commandHint } from "./activeKeys.svelte";
  import InstrumentButton from "./InstrumentButton.svelte";
  import Icon from "./Icon.svelte";
  import InlineName from "./InlineName.svelte";
  import TrackMenu from "./TrackMenu.svelte";
  import type { PartTag } from "./duoPlay";
  import type { ScoreGroup } from "./scores";
  import { SONG_SCOPE, scopeGroup, scoreScope, type PaneScope } from "./paneScope";
  import type { TrackChecks } from "./analysis";
  import { lastTrackOf } from "./addTrackPlan";
  import { movedTooFar } from "./longPress";
  import type { TrackActions } from "./trackActions";
  import EmptyingMark from "./EmptyingMark.svelte";
  import LooseMark from "./LooseMark.svelte";
  import { dragStarted, dropSpot, dropTargetAt, isDragExempt, scoreRowId, type DropSpot } from "./trackDrag";

  /**
   * 구조 목록: 악보 줄(접기·펼치기) 아래에 트랙 줄. 고른 트랙이 든 악보만 펼친다.
   * 트랙 줄에서 고르기·이름·끄기·솔로·글자 수, 오른쪽 클릭(길게 누르기) 메뉴
   */
  interface Props {
    song: Song;
    groups: readonly ScoreGroup[];
    /** 트랙 id → MML 글자 수 */
    chars: ReadonlyMap<string, number>;
    /** 트랙 id → MML 검사 개수 (0이면 안 보인다) */
    checks?: ReadonlyMap<string, TrackChecks>;
    colors: ReadonlyMap<string, string>;
    activeTrackId: string | undefined;
    /** 트랙마다 글자 수 한도 (게임이 붙여넣는 자리마다 한도가 다를 수 있다) */
    charLimit: (trackId: string) => number;
    /** 트랙 악기 (악보 악기와 다르면 줄에 알약으로 보인다) */
    trackInstrument: (track: Track) => string;
    actions: TrackActions;
    /** 여러 명·여러 대가 나눠 맡는 악보의 이름표 (duoPlay.ts partTags) */
    parts?: ReadonlyMap<string, PartTag> | undefined;
    /**
     * 새 배치의 왼쪽 트랙 목록 칸 (newLayout): 악보를 모두 펼친 채 시작하고, 한 줄에 색 점·이름·M·S·글자 수 막대만 둔다
     * (눈·잠금·악기는 줄 메뉴와 살펴보기 칸). 악보 머리 줄의 +로 그 악보에 트랙을 더한다
     */
    side?: boolean;
    /** 옆 칸: 곡 전체나 악보를 골랐으면 그것 (살펴보기 칸이 따라 바뀐다). 없으면 고른 트랙 */
    scope?: PaneScope | undefined;
    /** 옆 칸: 곡 전체 줄이나 악보 줄을 누르면. 접기·펼치기는 줄 앞 화살표와 ←/→가 맡는다 */
    onscope?: ((scope: PaneScope) => void) | undefined;
    /** 살펴보기 칸이 접혀 있을 때만: 고른 곡 전체 줄이나 악보 줄에 볼륨 버튼을 보이고, 누르면 곡·악보 볼륨 창을 그 범위로 연다 */
    onvolume?: ((scope: PaneScope) => void) | undefined;
  }

  let { song, groups, chars, checks, colors, activeTrackId, charLimit, trackInstrument, actions, parts, side = false, scope, onscope, onvolume }: Props = $props();

  // 접기·펼치기: 기본은 고른 트랙이 든 악보만 펼침. 눌러서 바꾼 것은 고른 트랙이 바뀌면 되돌린다
  let collapsed = $state<ReadonlySet<number>>(new Set());
  let opened = $state<ReadonlySet<number>>(new Set());
  // 옆 칸은 모두 펼친 채로 두고 접은 것만 기억한다 (고른 트랙이 바뀌어도 되돌리지 않는다)
  $effect(() => {
    void activeTrackId;
    if (side) return;
    collapsed = new Set();
    opened = new Set();
  });

  const activeGroup = $derived(groups.find((g) => activeTrackId !== undefined && g.trackIds.includes(activeTrackId))?.number);
  const isOpen = (g: ScoreGroup) => (side || g.number === activeGroup ? !collapsed.has(g.number) : opened.has(g.number));

  function toggle(g: ScoreGroup) {
    const flip = (s: ReadonlySet<number>) => {
      const next = new Set(s);
      if (!next.delete(g.number)) next.add(g.number);
      return next;
    };
    if (side || g.number === activeGroup) collapsed = flip(collapsed);
    else opened = flip(opened);
  }

  /** 옆 칸에서는 줄을 누르면 그 악보를 고른다. 다른 자리(폰, 이전 배치)에는 살펴보기 칸이 없어 접고 펼친다 */
  function activateScore(g: ScoreGroup) {
    const next = onscope && scoreScope(groups, g.number);
    if (next) onscope!(next);
    else toggle(g);
  }
  const scoped = $derived(scopeGroup(groups, scope));

  const trackOf = (id: string) => song.tracks.find((tr) => tr.id === id);
  const playerOf = (id: string) => song.players.find((p) => p.id === id);
  const scoreChars = (g: ScoreGroup) => g.trackIds.reduce((n, id) => n + (chars.get(id) ?? 0), 0);

  /** scoreLast: 메뉴를 연 줄이 든 악보의 마지막 트랙 ("이 악보에 트랙 더하기" 자리) */
  let menu = $state<{ x: number; y: number; track: Track | undefined; playerId: string; scoreLast: string | undefined; start?: "tone" | undefined } | undefined>(undefined);
  /** 악보마다 톤(실험실): 악보 줄의 색 점과 왼쪽 띠. 띠 색은 그 악보 첫 트랙의 화면 색 */
  const banded = $derived(!!actions.scoreTonesShown?.());
  const bandOf = (g: ScoreGroup) => (g.trackIds[0] ? colors.get(g.trackIds[0]) : undefined);
  /** 색 점: 그 악보의 톤 고르기 판을 바로 연다 */
  function toneButton(e: MouseEvent, g: ScoreGroup) {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { x: r.left, y: r.bottom, track: undefined, playerId: g.playerId, scoreLast: lastTrackOf(groups, g.number), start: "tone" };
  }
  let pressTimer: ReturnType<typeof setTimeout> | undefined;

  /** 길게 눌러 메뉴를 연 직후 손을 떼며 들어오는 click은 먹는다 (안 그러면 고르기·접기가 같이 일어나 메뉴·팝오버가 닫힌다) */
  let longPressed = false;
  let pressAt: { clientX: number; clientY: number } | undefined;

  /** 악보 줄은 score(악보 번호)를 주고, 트랙 줄은 그 트랙이 든 악보를 찾는다 */
  function openMenu(e: { clientX: number; clientY: number }, track: Track | undefined, playerId: string, score?: number) {
    const number = score ?? groups.find((g) => track && g.trackIds.includes(track.id))?.number;
    menu = { x: e.clientX, y: e.clientY, track, playerId, scoreLast: number === undefined ? undefined : lastTrackOf(groups, number) };
  }
  /** 터치: 길게 누르면 메뉴 */
  function press(e: PointerEvent, track: Track | undefined, playerId: string, score?: number) {
    longPressed = false;
    if (e.pointerType === "mouse") return;
    const at = { clientX: e.clientX, clientY: e.clientY };
    pressAt = at;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      longPressed = true;
      openMenu(at, track, playerId, score);
    }, 550);
  }
  const release = () => clearTimeout(pressTimer);
  /** 손가락은 가만히 대고 있어도 조금씩 흔들린다. 허용 거리(longPress.ts)를 넘게 움직였을 때만 길게 누르기를 그만둔다 */
  function pressMove(e: PointerEvent) {
    if (movedTooFar(pressAt, e)) release();
  }
  /** 줄 끝 ⋯ 단추: 단추 아래에 메뉴를 연다 */
  function menuButton(e: MouseEvent, track: Track | undefined, playerId: string) {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openMenu({ clientX: r.left, clientY: r.bottom }, track, playerId);
  }
  /** click 처리 앞에 붙인다. 길게 누른 뒤의 click이면 false */
  function takeClick(): boolean {
    if (!longPressed) return true;
    longPressed = false;
    return false;
  }

  /**
   * 끌어 옮기기: 트랙 줄 위쪽 반에 놓으면 그 앞, 아래쪽 반이면 그 뒤, 악보 줄에 놓으면 그 악보 끝으로.
   * 손잡이는 마우스·펜·손가락 모두 누르자마자 끈다 (HTML 끌어 놓기는 iPad에서 길게 누르기와 겹친다).
   * 마우스는 줄 어디든 누른 채 조금 움직이면 끈다. 손가락·펜은 줄을 끌면 목록이 굴러가야 하므로 손잡이로만 끈다
   */
  let drag = $state<{ trackId: string; pointerId: number; over?: DropSpot | undefined } | undefined>(undefined);
  /** 마우스로 줄을 눌렀지만 아직 끌기로 볼 만큼 움직이지 않은 상태 */
  let pending: { trackId: string; pointerId: number; clientX: number; clientY: number } | undefined;
  let listEl: HTMLDivElement;

  function startDrag(e: PointerEvent, trackId: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(pressTimer);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { trackId, pointerId: e.pointerId };
  }

  /** 트랙 줄 누르기: 터치는 길게 누르기 메뉴, 마우스는 끌기 준비 */
  function rowDown(e: PointerEvent, track: Track, playerId: string) {
    press(e, track, playerId);
    pending = undefined;
    if (e.pointerType !== "mouse" || e.button !== 0 || drag || isDragExempt(e.target, e.currentTarget as Element)) return;
    pending = { trackId: track.id, pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY };
  }

  function rowMove(e: PointerEvent) {
    pressMove(e);
    if (pending && e.pointerId === pending.pointerId && !drag) {
      // 단추 밖에서 마우스를 놓으면 pointerup이 여기 오지 않는다. 버튼이 안 눌린 채 돌아오면 남은 누름을 버린다
      if ((e.buttons & 1) === 0) {
        pending = undefined;
        return;
      }
      if (!dragStarted(pending, e)) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      getSelection()?.removeAllRanges();
      drag = { trackId: pending.trackId, pointerId: pending.pointerId };
      pending = undefined;
      // 끌고 나서 손을 떼며 들어오는 click이 트랙을 고르지 않게
      longPressed = true;
    }
    moveDrag(e);
  }

  function rowUp(e: PointerEvent, cancel = false) {
    release();
    pending = undefined;
    endDrag(e, cancel);
  }

  function moveDrag(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const target = dropTargetAt(listEl, e, "y");
    drag = { ...drag, over: target && dropSpot(song.tracks, groups, drag.trackId, target) };
  }

  function endDrag(e: PointerEvent, cancel = false) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { trackId, over } = drag;
    drag = undefined;
    if (!cancel && over) actions.move(trackId, over.playerId, over.index);
  }

  /** 끄는 중 Esc: 옮기지 않고 그만둔다 */
  function onwindowkeydown(e: KeyboardEvent) {
    if (e.key !== "Escape" || !drag) return;
    e.preventDefault();
    e.stopPropagation();
    drag = undefined;
  }

  /** 끄는 동안 놓을 자리 표시와 막힌 자리 */
  const dropBlocked = (playerId: string) => !!drag && actions.moveTargets(drag.trackId).find((x) => x.playerId === playerId)?.reason;

  /** 위·아래 화살표: 곡 전체 줄, 악보 줄과 트랙 줄 사이로 초점만 옮긴다 (고르기는 Enter). 롤의 화살표 편집으로 새지 않게 막는다 */
  function moveFocus(from: HTMLElement, step: 1 | -1) {
    const rows = [...listEl.querySelectorAll<HTMLElement>(".song-row[tabindex], .score-row[tabindex], .track-row[tabindex]")].filter((r) => r.offsetParent !== null);
    const i = rows.indexOf(from);
    rows[i + step]?.focus();
  }

  /** 키보드: Enter·Space는 누르기, 위·아래는 줄 옮기기, 메뉴 키·Shift+F10은 줄 메뉴 (F2 이름 바꾸기는 앱 단축키가 맡는다) */
  function rowKey(e: KeyboardEvent, activate: () => void, track: Track | undefined, playerId: string, score?: number) {
    if (e.target !== e.currentTarget) return;
    const row = onscope && !track ? groups.find((g) => g.number === score) : undefined;
    if (row && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      if (isOpen(row) !== (e.key === "ArrowRight")) toggle(row);
      return;
    }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      moveFocus(e.currentTarget as HTMLElement, e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate();
    } else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      e.preventDefault();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      openMenu({ clientX: r.left + 24, clientY: r.bottom }, track, playerId, score);
    }
  }
</script>

<svelte:window onkeydowncapture={onwindowkeydown} />

{#snippet volumeButton(of: PaneScope)}
  <button class="ms volume" title={`${t("ui.volumeSheet")}…`} aria-label={`${t("ui.volumeSheet")}…`} onclick={(e) => (e.stopPropagation(), takeClick() && onvolume?.(of))}><Icon name="volume" size={13} />{t("ui.scopeVolumeButton")}</button>
{/snippet}

<div class="structure-list" class:side class:dragging={!!drag} bind:this={listEl}>
  {#if onscope}
    <!-- 곡 전체 줄: 굴려도 위에 붙어 있다 -->
    <div
      class="song-row"
      class:on={scope?.kind === "song"}
      role="button"
      tabindex="0"
      aria-pressed={scope?.kind === "song"}
      title={t(onvolume ? "ui.scopeRowHelpFolded" : "ui.songRowHelp")}
      onclick={() => onscope(SONG_SCOPE)}
      onkeydown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") rowKey(e, () => onscope(SONG_SCOPE), undefined, "");
      }}
    >
      <span aria-hidden="true">♪</span>
      <strong>{t("ui.scopeSong")}</strong>
      <span class="spacer"></span>
      <span class="muted ellipsis">{t("ui.songRowCount", { scores: groups.length, tracks: song.tracks.length })}</span>
      {#if onvolume && scope?.kind === "song"}{@render volumeButton(SONG_SCOPE)}{/if}
    </div>
  {/if}
  {#each groups as g (g.number)}
    {@const player = playerOf(g.playerId)}
    {@const open = isOpen(g)}
    <div
      class="score-row"
      class:dim={!open}
      class:on={scoped === g}
      class:banded
      style:--score-color={banded ? bandOf(g) : undefined}
      data-drop="score"
      data-player={g.playerId}
      data-score={g.number}
            class:drop-after={drag?.over?.rowId === scoreRowId(g.number)}
      class:drop-blocked={drag?.over?.rowId === scoreRowId(g.number) && !!dropBlocked(g.playerId)}
      role="button"
      tabindex="0"
      aria-expanded={open}
      aria-pressed={onscope ? scoped === g : undefined}
      title={onscope ? t(onvolume ? "ui.scopeRowHelpFolded" : "ui.scoreRowHelp") : undefined}
      onclick={() => takeClick() && activateScore(g)}
      onkeydown={(e) => rowKey(e, () => activateScore(g), undefined, g.playerId, g.number)}
      oncontextmenu={(e) => (e.preventDefault(), openMenu(e, undefined, g.playerId, g.number))}
      onpointerdown={(e) => press(e, undefined, g.playerId, g.number)}
      onpointerup={release}
      onpointercancel={release}
      onpointermove={pressMove}
    >
      {#if onscope}
        <button
          class="twist fold"
          tabindex="-1"
          aria-expanded={open}
          title={t(open ? "ui.scoreFold" : "ui.scoreUnfold")}
          aria-label={t(open ? "ui.scoreFold" : "ui.scoreUnfold")}
          onclick={(e) => (e.stopPropagation(), takeClick() && toggle(g))}><Icon name={open ? "chevron-down" : "chevron-right"} size={14} /></button
        >
      {:else}
        <span class="twist"><Icon name={open ? "chevron-down" : "chevron-right"} size={14} /></span>
      {/if}
      {#if banded}
        <button class="score-dot" title={t("ui.scoreToneMenu")} aria-label={t("ui.scoreToneMenu")} onclick={(e) => toneButton(e, g)}></button>
      {/if}
      <strong>{t("ui.scoreN", { n: g.number })}</strong>
      {#if player && side}
        <!-- 악보 악기는 우클릭 메뉴 없이도 바로 고른다 (글처럼 보인다) -->
        <InstrumentButton target={{ kind: "score", id: player.id }} label={t("ui.instrument")} look="plain" />
        <span class="spacer"></span>
        <span class="muted count">{t("ui.scoreTrackCount", { count: g.trackIds.length })}</span>
        {#if onvolume && scope && scoped === g}{@render volumeButton(scope)}{/if}
        <!-- 그 악보 끝에 트랙 더하기 (다 찬 악보면 새 악보를 더할지 묻는다). 마우스는 줄에 올리면 보이고 터치는 늘 보인다 -->
        <button
          class="ms add-here"
          title={t("ui.addTrackToScore")}
          aria-label={t("ui.addTrackToScore")}
          onclick={(e) => (e.stopPropagation(), actions.addTrack(g.playerId, lastTrackOf(groups, g.number)))}><Icon name="plus" size={13} /></button
        >
      {:else if player}
        <InstrumentButton target={{ kind: "score", id: player.id }} label={t("ui.instrument")} look="pill" />
        <span class="muted name"><InlineName value={player.name} title={t("ui.renameHelp")} onrename={(name) => actions.renamePlayer(player.id, name)} /></span>
      {/if}
      {#if !side}
        <span class="spacer"></span>
        <span class="muted">{t("ui.scoreSummary", { tracks: g.trackIds.length, chars: scoreChars(g) })}</span>
      {/if}
    </div>
    {#if open}
      {#each g.trackIds as id, k (id)}
        {@const track = trackOf(id)}
        {#if track}
          {@const count = chars.get(id) ?? 0}
          {@const own = trackInstrument(track)}
          {@const view = actions.viewOf(id)}
          {@const part = parts?.get(id)}
          {#if part?.first}<div class="part" class:next={k > 0}>{part.text}</div>{/if}
          <div
            class="track-row"
            class:on={id === activeTrackId && !scope}
            class:near={id === activeTrackId && !!scope}
            class:lane={!!actions.inLane?.(id)}
            class:lifted={drag?.trackId === id}
            class:drop-before={drag?.over?.rowId === id && !drag.over.after}
            class:drop-after={drag?.over?.rowId === id && drag.over.after}
            class:drop-blocked={drag?.over?.rowId === id && !!dropBlocked(g.playerId)}
            data-drop="track"
            data-player={g.playerId}
            data-track={id}
            style:--track-color={colors.get(id) ?? track.color}
            class:banded
            style:--score-color={banded ? bandOf(g) : undefined}
            role="button"
            tabindex="0"
            aria-pressed={id === activeTrackId && !scope}
            aria-current={id === activeTrackId ? "true" : undefined}
            title={actions.toggleLane ? t("ui.laneTrackToggle") : undefined}
            onclick={(e) => takeClick() && ((e.ctrlKey || e.metaKey) && actions.toggleLane ? actions.toggleLane(id) : e.altKey && actions.openSecond ? actions.openSecond(id) : actions.select(id))}
            onkeydown={(e) => rowKey(e, () => (e.altKey && actions.openSecond ? actions.openSecond(id) : actions.select(id)), track, g.playerId)}
            oncontextmenu={(e) => (e.preventDefault(), openMenu(e, track, g.playerId))}
            onpointerdown={(e) => rowDown(e, track, g.playerId)}
            onpointerup={(e) => rowUp(e)}
            onpointercancel={(e) => rowUp(e, true)}
            onpointermove={rowMove}
          >
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <span
              class="grip"
              title={t("ui.trackGrip")}
              onpointerdown={(e) => startDrag(e, id)}
              onpointermove={moveDrag}
              onpointerup={(e) => endDrag(e)}
              onpointercancel={(e) => endDrag(e, true)}
              onclick={(e) => e.stopPropagation()}
            ><Icon name="grip" size={14} /></span>
            <span class="dot"></span>
            <span class="idx">{k + 1}</span>
            {#if actions.isMelody(id)}<span class="melody" title={t("ui.melodyTrack")}>♪</span>{/if}
            <span class="tname"><InlineName value={track.name} title={t("ui.renameHelp")} onrename={(name) => actions.renameTrack(id, name)} trackId={id} /></span>
            <EmptyingMark trackId={id} />
            <!-- 트랙 악기는 늘 보인다. 악보 악기와 다른 트랙만 강조색 테두리로 (악보 악기를 바꿔도 줄마다 무엇이 나는지 바로 보이게) -->
            {#if !side}
              <!-- 트랙 악기도 우클릭 메뉴 없이 바로 고른다. 악보 악기와 같게 고르면 악보 악기를 따른다 -->
              <InstrumentButton target={{ kind: "track", id }} label={t("ui.trackInstrument")} title={t("ui.trackInstrumentHelp")} look="pill" own={!!player && own !== player.instrument.canonical} />
            {/if}
            {#if checks?.has(id)}
              {@const check = checks.get(id)!}
              <span class="checks lv-{check.level}" title={t("ui.editorChecks", { count: check.count })}><span class="alert-dot"></span>{check.count}</span>
            {/if}
            <span class="spacer"></span>
            {#if !side}
            <button
              class="ms eye"
              class:off={view.hidden}
              title={view.hidden ? t("ui.showTrack") : t("ui.hideTrack")}
              aria-label={view.hidden ? t("ui.showTrack") : t("ui.hideTrack")}
              aria-pressed={!!view.hidden}
              onclick={(e) => (e.stopPropagation(), actions.view(id, { hidden: !view.hidden }))}><Icon name={view.hidden ? "eye-off" : "eye"} size={13} /></button
            >
            <button
              class="ms lock"
              class:lit={view.locked}
              title={view.locked ? t("ui.unlockTrack") : t("ui.lockTrack")}
              aria-label={view.locked ? t("ui.unlockTrack") : t("ui.lockTrack")}
              aria-pressed={!!view.locked}
              onclick={(e) => (e.stopPropagation(), actions.view(id, { locked: !view.locked }))}><Icon name={view.locked ? "lock" : "lock-open"} size={13} /></button
            >
            {:else if view.locked}
              <span class="side-lock" title={t("ui.unlockTrack")}><Icon name="lock" size={12} /></span>
            {/if}
            <button
              class="ms"
              class:lit={track.mute}
              title={t("ui.muteAllHelp") + (id === activeTrackId ? commandHint("track.mute") : "")}
              onclick={(e) => (e.stopPropagation(), e.shiftKey ? actions.listenAll({ kind: track.mute ? "unmute" : "mute" }) : actions.listen(id, { mute: !track.mute }))}>{t("ui.muteShort")}</button
            >
            <button class="ms" class:lit={track.solo} title={t("ui.solo") + (id === activeTrackId ? commandHint("track.solo") : "")} onclick={(e) => (e.stopPropagation(), actions.listen(id, { solo: !track.solo }))}>{t("ui.soloShort")}</button>
            <span class="bar" class:over={count > charLimit(id)} title={`${count} / ${charLimit(id)}`} role="img" aria-label={`${t("ui.inspectorChars")} ${count} / ${charLimit(id)}`}>
              <span style:width="{Math.min(100, (count / charLimit(id)) * 100)}%"></span>
            </span>
            {#if side}
              <!-- 넘침은 색만으로 알리지 않는다 -->
              {#if count > charLimit(id)}<span class="over-mark" title={`${count} / ${charLimit(id)}`}><Icon name="circle-alert" size={13} /></span>{:else}<LooseMark trackId={id} />{/if}
            {:else}
              <span class="count" class:over={count > charLimit(id)}>{count}</span><LooseMark trackId={id} />
            {/if}
            <button class="ms more" title={t("ui.trackMenu")} aria-label={t("ui.trackMenu")} onclick={(e) => menuButton(e, track, g.playerId)}
              ><Icon name="ellipsis" size={14} /></button
            >
          </div>
        {/if}
      {/each}
      <!-- 펼친 악보마다 그 악보 마지막 트랙 아래에 더한다 (다 찬 악보면 새 악보를 더할지 묻는다). 옆 칸은 악보 머리 줄의 + -->
      {#if !side}
      <div class="add">
        <button class="add-btn" data-guide="track.add" title={t("ui.addTrackHelp")} onclick={() => actions.addTrack(g.playerId, lastTrackOf(groups, g.number))}>{t("ui.addTrack")}</button>
      </div>
      {/if}
    {/if}
  {/each}
  <div class="add end">
    {#if side}<button class="add-btn" data-guide="track.add" title={t("ui.addTrackHelp")} onclick={() => actions.addTrack()}>{t("ui.addTrack")}</button>{/if}
    <button class="add-btn" data-guide="score.add" title={t("ui.addPlayerHelp")} onclick={() => actions.addScore()}>{t("ui.addPlayer")}</button>
  </div>
</div>

{#if menu}
  <TrackMenu
    x={menu.x}
    y={menu.y}
    track={menu.track}
    playerId={menu.playerId}
    playerName={playerOf(menu.playerId)?.name ?? ""}
    scoreLast={menu.scoreLast}
    start={menu.start}
    {actions}
    onclose={() => (menu = undefined)}
  />
{/if}

<style>
  .structure-list {
    font-size: var(--size-body);
    container-type: inline-size;
  }
  .song-row:focus-visible,
  .score-row:focus-visible,
  .track-row:focus-visible {
    outline: 2px solid var(--accent-focus);
    outline-offset: -2px;
  }
  .song-row,
  .score-row,
  .track-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: var(--ctl-h);
    padding: 0 8px;
    cursor: pointer;
    white-space: nowrap;
  }
  .score-row {
    border-top: 1px solid var(--line);
  }
  /* 악보마다 톤(실험실): 악보 줄과 그 트랙 줄 왼쪽에 악보 색 띠 (색만으로 악보를 가르지 않게 악보 줄은 그대로 둔다) */
  .score-row.banded,
  .track-row.banded {
    border-left: 3px solid var(--score-color, transparent);
  }
  .score-dot {
    flex: none;
    width: 12px;
    height: 12px;
    min-height: 0;
    padding: 0;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--text) 25%, transparent);
    background: var(--score-color);
    cursor: pointer;
  }
  .score-dot:hover,
  .score-dot:focus-visible {
    outline: 2px solid var(--accent-focus);
    outline-offset: 1px;
  }
  .score-row:first-child {
    border-top: none;
  }
  .score-row.dim {
    opacity: 0.65;
  }
  .twist {
    display: inline-flex;
    width: 14px;
    color: var(--muted);
  }
  .track-row {
    padding-left: 4px;
  }
  .grip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    align-self: stretch;
    color: var(--muted);
    cursor: grab;
    touch-action: none;
    flex: none;
  }
  :global([data-density="roomy"]) .grip {
    width: 28px;
  }
  .dragging,
  .dragging .grip,
  .dragging .track-row,
  .dragging .score-row {
    cursor: grabbing;
    user-select: none;
    -webkit-user-select: none;
  }
  .lifted {
    opacity: 0.5;
  }
  .drop-before {
    box-shadow: inset 0 2px 0 var(--accent-focus);
  }
  .drop-after {
    box-shadow: inset 0 -2px 0 var(--accent-focus);
  }
  .drop-blocked {
    box-shadow: inset 0 0 0 2px var(--danger);
    cursor: not-allowed;
  }
  /* 여기부터 다음 연주자 몫 (둘이 나눠 연주) */
  .part {
    padding: 4px 8px 0;
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .part.next {
    margin-top: 3px;
    border-top: 1px dashed var(--muted);
  }
  .track-row.on,
  .score-row.on {
    background: var(--accent-soft);
  }
  /* 곡 전체나 악보를 고른 동안 편집 중인 트랙: 고른 줄보다 옅게 남긴다 */
  .track-row.near {
    background: color-mix(in srgb, var(--accent-soft) 40%, transparent);
  }
  /* 트랙 줄이 아래로 지나가므로 바탕을 칸 색으로 채운다 */
  .song-row {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }
  .song-row.on {
    background: linear-gradient(var(--accent-soft), var(--accent-soft)), var(--panel);
  }
  .twist.fold {
    flex: none;
    align-items: center;
    justify-content: center;
    width: 22px;
    min-width: 0;
    min-height: 0;
    height: 22px;
    padding: 0;
    border-color: transparent;
    background: none;
  }
  .twist.fold:hover {
    background: var(--bg-hover);
  }
  :global([data-density="roomy"]) .twist.fold {
    width: 32px;
    height: 32px;
  }
  /* 음량 레인에 같이 그리는 트랙 */
  .track-row.lane {
    box-shadow: inset 0 0 0 1.5px var(--track-color);
  }
  .checks {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: var(--size-caption);
    color: var(--muted);
    flex-shrink: 0;
  }
  .checks.lv-error {
    color: var(--danger);
  }
  .melody {
    color: var(--track-color);
    font-weight: 600;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--track-color);
    flex: none;
  }
  .idx {
    color: var(--muted);
  }
  .tname,
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* 좁은 옆 칸: 펼친 악보는 트랙이 바로 아래 보이므로 트랙 수를 빼서 악기 이름 자리를 만든다 (접은 악보는 그대로 보인다) */
  @container (max-width: 300px) {
    .score-row:not(.dim) .count {
      display: none;
    }
  }
  .ms {
    min-width: 24px;
    min-height: 0;
    height: 22px;
    padding: 0;
    font-size: var(--size-caption);
    font-weight: 600;
  }
  :global([data-density="roomy"]) .ms {
    min-width: 32px;
    height: 30px;
  }
  .ms.volume {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 3px;
    padding: 0 6px;
    font-weight: normal;
  }
  .ellipsis {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ms.eye,
  .ms.lock {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
  }
  .ms.eye.off {
    opacity: 0.55;
  }
  .ms.lit {
    background: var(--ms-lit-bg);
    border-color: var(--ms-lit-line);
    color: var(--ms-lit-text);
  }
  .bar {
    width: 56px;
    height: 6px;
    border-radius: var(--radius-check);
    background: var(--line);
    overflow: hidden;
    flex: none;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .bar.over span {
    background: var(--danger);
  }
  .count {
    min-width: 3.2em;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .ms.more {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
  }
  /* 폰처럼 좁은 칸: 글자 수 막대를 빼서 ⋯ 단추까지 한 줄에 들어가게 */
  @container (max-width: 480px) {
    .bar {
      display: none;
    }
    /* 아이패드 가로 오른쪽 칸 등: 눈·자물쇠·M·S 단추에 밀려 트랙 이름이 사라지지 않게 사이를 좁히고 악기 칸을 줄인다 */
    .track-row {
      gap: 4px;
    }
    .count {
      min-width: 2.2em;
    }
  }
  /* 트랙 이름은 단추보다 먼저 줄지 않는다 ("연주자 1-2"쯤은 보이게) */
  .track-row .tname {
    flex: 0 1 auto;
    min-width: min(4.5em, 35%);
  }
  /* 옆 칸 (새 배치): 줄 높이를 밀도 단계로, 막대는 48, 머리 줄의 +는 올리면 보인다 (터치는 늘) */
  .side .track-row,
  .side .song-row,
  .side .score-row {
    min-height: var(--row-regular);
  }
  .side .bar {
    display: block;
    width: 48px;
  }
  /* 옆 칸 터치 (아이패드 가로): 손잡이·M·S·막대를 조금 줄여 트랙 이름 자리를 낸다 */
  :global([data-density="roomy"]) .side .grip {
    width: 20px;
  }
  :global([data-density="roomy"]) .side .ms {
    min-width: 28px;
  }
  :global([data-density="roomy"]) .side .bar {
    width: 28px;
  }
  .side .track-row {
    gap: var(--space-2);
  }
  /* 옆 칸은 좁아서 번호·⋯ 단추를 빼고(오른쪽 클릭·길게 눌러 메뉴), 마우스는 줄을 끌어 옮기므로 손잡이도 터치에서만 */
  .side .idx,
  .side .ms.more {
    display: none;
  }
  @media (pointer: fine) {
    .side .grip {
      display: none;
    }
  }
  .side .add-here {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    visibility: hidden;
  }
  .side .score-row:hover .add-here,
  .side .score-row:focus-within .add-here {
    visibility: visible;
  }
  @media (pointer: coarse) {
    .side .add-here {
      visibility: visible;
    }
  }
  .side .over-mark,
  .side .side-lock {
    display: inline-flex;
    color: var(--danger);
    flex: none;
  }
  .side .side-lock {
    color: var(--muted);
  }
  .side .add.end {
    display: flex;
    gap: var(--space-2);
  }
  .count.over {
    color: var(--danger);
    font-weight: 600;
  }
  /* 더하기 단추: 글자 링크가 아니라 테두리 있는 단추, 본문 크기·본문 색 (손가락 화면은 44px) */
  .add {
    padding: 2px 8px 4px 26px;
  }
  .add.end {
    padding: 6px 8px 8px;
    border-top: 1px solid var(--line);
  }
  .add-btn {
    font-size: inherit;
    color: var(--text);
    min-height: var(--ctl-h);
    padding: 0 12px;
  }
  :global([data-density="roomy"]) .add-btn {
    min-height: 44px;
    min-width: 44px;
  }
</style>
