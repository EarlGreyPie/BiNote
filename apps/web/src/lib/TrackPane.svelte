<script lang="ts">
  import type { Song, Track } from "@mmlce/core";
  import type { Diagnostic } from "@mmlce/mml";
  import { trackChecks, withGameChars } from "./analysis";
  import type { Snippet } from "svelte";
  import { t } from "./i18n.svelte";
  import Menu, { type MenuItem } from "./Menu.svelte";
  import MmlKeyPad from "./MmlKeyPad.svelte";
  import StructureList from "./StructureList.svelte";
  import TrackEditor from "./TrackEditor.svelte";
  import TrackHead from "./TrackHead.svelte";
  import TrackStrip from "./TrackStrip.svelte";
  import { EDITOR_SLOT_MIN_EM } from "./paneSplit";
  import { mmlPad } from "./mmlPad.svelte";
  import type { PartTag } from "./duoPlay";
  import type { ScoreGroup } from "./scores";
  import type { TrackActions } from "./trackActions";

  /**
   * 트랙 패널. 옆 배치: 머리 · 구조 목록 · 편집기들. 아래 배치: 트랙 띠 · 편집기들 (편집기 수는 보기 메뉴).
   * 세로 화면에서는 머리의 [구조 | MML]로 목록과 편집기 중 하나만 보인다. MML 쪽에서는 편집기 위에 트랙 띠를 둬서
   * 구조로 돌아가지 않고도 트랙을 바꿀 수 있다.
   */
  interface Props {
    song: Song;
    groups: readonly ScoreGroup[];
    /** 트랙 → 글·검사 */
    tracks: readonly { track: Track; text: string; diagnostics: readonly Diagnostic[] }[];
    colors: ReadonlyMap<string, string>;
    activeTrackId: string | undefined;
    fileName: string;
    /** 트랙마다 글자 수 한도 (게임이 붙여넣는 자리마다 한도가 다를 수 있다) */
    charLimit: (trackId: string) => number;
    /** 트랙마다 내보낼 때 글자 수 (없거나 아직 안 셌으면 원문 글자 수를 보인다) */
    exportChars?: ReadonlyMap<string, number> | undefined;
    dock: "right" | "bottom";
    portrait: boolean;
    trackInstrument: (track: Track) => string;
    actions: TrackActions;
    /** 여러 명·여러 대가 나눠 맡는 악보의 이름표 (duoPlay.ts partTags) */
    parts?: ReadonlyMap<string, PartTag> | undefined;
    reveal: { trackId: string; from: number; to: number; focus: boolean; nonce: number } | undefined;
    /** 재생 중 지금 울리는 음의 글 자리 (고른 트랙) */
    playing?: readonly [number, number] | undefined;
    follow?: boolean;
    moreItems: readonly MenuItem[];
    onedit: (trackId: string, text: string) => void;
    onundo: () => void;
    onredo: () => void;
    ongodiag: (trackId: string, from: number, to: number) => void;
    /** 편집기 글 커서를 옮겼다 (그 트랙과 글 자리) */
    oncursor?: ((trackId: string, pos: number) => void) | undefined;
    /** 조표 맞춤 글 입력: 트랙 편집기에서 음 글자를 칠 때 붙일 올림·내림 (조표 맞춤을 켰을 때만) */
    accidental?: ((trackId: string, before: string, letter: string) => string) | undefined;
    /** 주석 입력 돕기 (작업 메모) */
    commentKeys?: boolean;
    /** 편집기 여러 개: 아래 편집기들에 연 트랙 (칸 순서대로, 비면 편집기 하나) */
    extraTrackIds?: readonly string[];
    /** 아래 편집기 트랙의 지금 울리는 음 글 자리 */
    playingOf?: (trackId: string) => readonly [number, number] | undefined;
    /** 아래 편집기 index번째 칸 닫기 */
    oncloseextra?: (index: number) => void;
    /** 머리 위에 끼우는 것 (악보책 나누기 결과 등) */
    top?: Snippet | undefined;
    /** 잠시 모든 편집기 글을 고칠 수 없게 (영상 속도를 직접 재는 동안) */
    hold?: boolean;
    /** 아래 배치의 트랙 띠를 보일지 (새 배치에서 왼쪽 트랙 목록 칸이 붙어 있으면 같은 목록이 둘 보이지 않게 숨긴다) */
    strip?: boolean;
    /** 편집기들을 숨긴다 (새 배치 아래 칸을 접었거나 목록 탭일 때. 편집기는 다시 만들지 않고 숨기기만 한다) */
    hideEditors?: boolean;
    /**
     * 새 배치 아래 칸의 탭과 접기 버튼. 있으면 머리를 탭 줄 하나로 모은다: 왼쪽 트랙 목록이 붙어 있으면 탭 오른쪽에 선택한 트랙의 줄,
     * 없으면 트랙 띠를 두고 선택한 트랙의 줄은 편집기 위 둘째 줄로 (설계_낮은화면_배치 3장)
     */
    bottomTabs?: Snippet | undefined;
    bottomEnd?: Snippet | undefined;
    /** 곡 이름 옆의 게임 표시 (폰 폭에서 위 띠 대신) */
    game?: Snippet | undefined;
  }

  let { song, groups, tracks, colors, activeTrackId, fileName, charLimit, exportChars, dock, portrait, trackInstrument, actions, parts, reveal, playing, follow = false, moreItems, onedit, onundo, onredo, ongodiag, oncursor, accidental, commentKeys = false, extraTrackIds = [], playingOf, oncloseextra, top, hold = false, strip = true, hideEditors = false, bottomTabs, bottomEnd, game }: Props = $props();

  let portraitView = $state<"structure" | "mml">("structure");
  // 세로 화면에서 롤의 음을 두 번 눌러(또는 검사로) 글 자리로 가라고 하면 편집기 쪽을 보여 준다
  $effect(() => {
    if (portrait && reveal?.focus) portraitView = "mml";
  });
  const chars = $derived(new Map(tracks.map((a) => [a.track.id, exportChars?.get(a.track.id) ?? a.text.length])));
  const checks = $derived(trackChecks(tracks));
  const active = $derived(tracks.find((a) => a.track.id === activeTrackId));
  /** 악보 안에서 몇 번째 트랙인지 (1부터) */
  function indexOf(id: string | undefined): number {
    const g = groups.find((x) => id !== undefined && x.trackIds.includes(id));
    return (g?.trackIds.indexOf(id!) ?? 0) + 1;
  }
  const activeIndex = $derived(indexOf(activeTrackId));
  const extras = $derived(extraTrackIds.map((id) => tracks.find((a) => a.track.id === id)).filter((a) => a !== undefined));
  /** 선택한 트랙의 검사 버튼이 보이는 까닭의 차례 (탭 줄의 버튼과 편집기의 까닭 줄이 함께 쓴다) */
  let checkAt = $state<number | undefined>(undefined);
  const showStructure = $derived(!portrait || portraitView === "structure");
  const showEditor = $derived(!portrait || portraitView === "mml");
</script>

{#snippet activeHead()}
  {#if active}
    <div class="bottom-track">
      <TrackHead
        track={active.track}
        index={activeIndex}
        text={active.text}
        exportCount={exportChars?.get(active.track.id)}
        diagnostics={withGameChars(active.diagnostics, exportChars?.get(active.track.id))}
        color={colors.get(active.track.id) ?? active.track.color}
        charLimit={charLimit(active.track.id)}
        showListen={true}
        onlisten={(change) => actions.listen(active.track.id, change)}
        current
        onlistenall={actions.listenAll}
        ongodiag={(from, to) => ongodiag(active.track.id, from, to)}
        onrename={(name) => actions.renameTrack(active.track.id, name)}
        locked={actions.viewOf(active.track.id).locked === true}
        onlock={(on) => actions.view(active.track.id, { locked: on })}
        inline
        guide
        bind:checkAt
      />
    </div>
  {/if}
{/snippet}

<div class="track-pane" class:bottom={dock === "bottom" && !portrait}>
  {#if bottomTabs}
    <div class="bottom-head">
      {@render bottomTabs()}
      {#if strip}
        <TrackStrip {song} {groups} {chars} {colors} {activeTrackId} {charLimit} {trackInstrument} {actions} {parts} inline guide={hideEditors} />
      {:else}
        {@render activeHead()}
        {#if !active}<span class="spacer"></span>{/if}
      {/if}
      {@render bottomEnd?.()}
    </div>
    {#if strip && active && !hideEditors}
      <div class="bottom-second">{@render activeHead()}</div>
    {/if}
  {/if}
  {@render top?.()}
  {#if bottomTabs}
    <!-- 새 배치: 머리와 트랙 띠를 위에서 이미 그렸다 -->
  {:else if dock === "bottom" && !portrait}
    {#if strip}<TrackStrip {song} {groups} {chars} {colors} {activeTrackId} {charLimit} {trackInstrument} {actions} {parts} />{/if}
  {:else}
    <div class="pane-head">
      {#if portrait}
        <span class="seg">
          <button class:on={portraitView === "structure"} onclick={() => (portraitView = "structure")}>{t("ui.paneStructure")}</button>
          <button class:on={portraitView === "mml"} onclick={() => (portraitView = "mml")}>{t("ui.paneMml")}</button>
        </span>
      {/if}
      <strong class="file" title={fileName}>{fileName || t("ui.tracks")}</strong>
      {@render game?.()}
      <span class="muted">{t("ui.paneCounts", { scores: groups.length, tracks: song.tracks.length })}</span>
      <span class="spacer"></span>
      <Menu icon="ellipsis" title={t("ui.more")} align="right" items={moreItems} />
    </div>
    {#if showStructure}
      <div class="structure" class:full={portrait}>
        <StructureList {song} {groups} {chars} {checks} {colors} {activeTrackId} {charLimit} {trackInstrument} {actions} {parts} />
      </div>
    {:else if portrait}
      <TrackStrip {song} {groups} {chars} {colors} {activeTrackId} {charLimit} {trackInstrument} {actions} {parts} />
    {/if}
  {/if}
  {#if showEditor || (dock === "bottom" && !portrait)}
    {#if active}
      <!-- 편집기 여러 개: 위(고른 트랙)와 아래 칸들이 높이를 똑같이 나눈다. 칸이 너무 낮아지면 최소 높이를 두고 이 칸 안에서 굴린다 -->
      <div class="editors" class:multi={extras.length > 0} class:hidden={hideEditors} style:--slot-min="{EDITOR_SLOT_MIN_EM}em">
        <div class="slot">
          <TrackEditor
            track={active.track}
            index={activeIndex}
            text={active.text}
            exportCount={exportChars?.get(active.track.id)}
            diagnostics={active.diagnostics}
            color={colors.get(active.track.id) ?? active.track.color}
            charLimit={charLimit(active.track.id)}
            showListen={dock === "bottom" && !portrait}
            reveal={reveal?.trackId === active.track.id ? reveal : undefined}
            {playing}
            {follow}
            onlisten={(change) => actions.listen(active.track.id, change)}
            onlistenall={actions.listenAll}
            {onedit}
            {onundo}
            {onredo}
            ongodiag={(from, to) => ongodiag(active.track.id, from, to)}
            oncursor={oncursor ? (pos) => oncursor(active.track.id, pos) : undefined}
            accidental={accidental ? (before, letter) => accidental(active.track.id, before, letter) : undefined}
            {commentKeys}
            onrename={(name) => actions.renameTrack(active.track.id, name)}
            locked={actions.viewOf(active.track.id).locked === true}
            onlock={(on) => actions.view(active.track.id, { locked: on })}
            {hold}
            headless={!!bottomTabs}
            bind:checkAt
          />
        </div>
        {#each extras as extra, i (extra.track.id)}
          <div class="slot extra">
            <TrackEditor
              track={extra.track}
              index={indexOf(extra.track.id)}
              text={extra.text}
              exportCount={exportChars?.get(extra.track.id)}
              diagnostics={extra.diagnostics}
              color={colors.get(extra.track.id) ?? extra.track.color}
              charLimit={charLimit(extra.track.id)}
              showListen={true}
              reveal={reveal?.trackId === extra.track.id ? reveal : undefined}
              playing={playingOf?.(extra.track.id)}
              {follow}
              onlisten={(change) => actions.listen(extra.track.id, change)}
              onlistenall={actions.listenAll}
              {onedit}
              {onundo}
              {onredo}
              ongodiag={(from, to) => ongodiag(extra.track.id, from, to)}
              oncursor={oncursor ? (pos) => oncursor(extra.track.id, pos) : undefined}
              accidental={accidental ? (before, letter) => accidental(extra.track.id, before, letter) : undefined}
              {commentKeys}
              onrename={(name) => actions.renameTrack(extra.track.id, name)}
              locked={actions.viewOf(extra.track.id).locked === true}
              onlock={(on) => actions.view(extra.track.id, { locked: on })}
              {hold}
              onclose={() => oncloseextra?.(i)}
            />
          </div>
        {/each}
      </div>
    {:else if !hideEditors}
      <p class="muted none">{t("ui.noTrackSelected")}</p>
    {/if}
  {/if}
  {#if mmlPad.enabled}<MmlKeyPad />{/if}
</div>

<style>
  /* 선택한 트랙의 줄이 쓰는 자리. TrackHead가 이 폭을 재어 덜 급한 것부터 뺀다 */
  .bottom-track {
    flex: 1 1 0;
    min-width: 0;
    container: bottom-track / inline-size;
  }
  /* 편집기들: 남는 높이를 쓰고, 칸이 최소 높이보다 낮아지면 이 안에서 세로로 굴린다 */
  .editors {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
  }
  .editors.hidden {
    display: none;
  }
  /* 칸마다 높이를 똑같이 나눈다 */
  .slot {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
  }
  /* 여럿이면 칸마다 머리 줄 + 글 세 줄쯤은 보이게 (세로 화면 분할선 한도와 같은 기준: paneSplit.ts) */
  .editors.multi .slot {
    min-height: var(--slot-min, 8.5em);
  }
  .slot.extra {
    border-top: 2px solid var(--line);
  }
  .track-pane {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    overflow: hidden;
    /* 글은 골라서 복사할 수 있게 */
    user-select: text;
    -webkit-user-select: text;
  }
  .pane-head {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 36px;
    /* 머리 줄(구조·MML 단추, 파일 이름)은 펜으로 길게 누르거나 그어도 글자가 골라져 복사 메뉴가 뜨지 않게 (아이패드 펜) */
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    padding: 0 8px;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  /* 좁으면 수 설명부터 줄고 곡 이름은 그다음이다 (게임 표시는 줄지 않는다) */
  .pane-head .muted {
    flex-shrink: 100;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .file {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .structure {
    flex: none;
    max-height: 45%;
    overflow: auto;
    border-bottom: 1px solid var(--line);
  }
  .structure.full {
    flex: 1 1 0;
    max-height: none;
    min-height: 0;
    border-bottom: none;
  }
  .none {
    padding: 8px 12px;
  }
</style>
