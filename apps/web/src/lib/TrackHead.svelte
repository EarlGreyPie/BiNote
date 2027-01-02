<script lang="ts">
  import type { Track } from "@mmlce/core";
  import type { Diagnostic } from "@mmlce/mml";
  import { checksInOrder, heaviestLevel } from "./analysis";
  import { t } from "./i18n.svelte";
  import { commandHint } from "./activeKeys.svelte";
  import Icon from "./Icon.svelte";
  import InlineName from "./InlineName.svelte";
  import type { ListenAll } from "./listenAll";
  import InstrumentButton from "./InstrumentButton.svelte";
  import LooseMark from "./LooseMark.svelte";

  /**
   * 편집기 머리 줄: 이름·악기와 소리·음 수·글자 수·끄기·솔로·잠금·검사.
   * 보통은 편집기(TrackEditor) 위에 있고, 새 배치 아래 칸에서는 탭 줄 안에 끼운다 (inline, 설계_낮은화면_배치 3장)
   */
  interface Props {
    track: Track;
    index: number;
    text: string;
    diagnostics: readonly Diagnostic[];
    color: string;
    charLimit: number;
    /** 내보낼 때 글자 수 (게임에 넣는 글). 한도는 이 수로 견주고, 원문과 다르면 원문 글자 수도 곁에 보인다 */
    exportCount?: number | undefined;
    /** 머리 줄에 끄기·솔로를 둔다 (구조 목록이 안 보이는 아래 배치) */
    showListen: boolean;
    onlisten: (change: { mute?: boolean; solo?: boolean }) => void;
    /** M을 Shift+클릭하면 모든 트랙을 함께 끄거나 켠다 (없으면 이 트랙만) */
    /** 지금 트랙의 머리인지 (음소거·솔로 툴팁에 지금 트랙 단축키를 붙인다) */
    current?: boolean;
    onlistenall?: ((how: ListenAll) => void) | undefined;
    /** 검사 자리로 */
    ongodiag: (from: number, to: number) => void;
    /** 머리 줄 이름을 두 번 눌러 바꾸기 */
    onrename: (name: string) => void;
    /** 잠근 트랙이면 글을 고칠 수 없다. 머리 줄 자물쇠로 풀고 잠근다 */
    locked?: boolean;
    onlock?: ((locked: boolean) => void) | undefined;
    /** 아래 편집기(편집기 둘 나란히)면 닫기 단추를 단다 */
    onclose?: (() => void) | undefined;
    /** 지금 까닭을 보이는 검사의 차례 (글 차례로 센다). 까닭 줄은 편집기가 그린다 */
    checkAt?: number | undefined;
    /** 탭 줄 안에 끼운다: 한 줄로만 두고, 좁으면 덜 급한 것부터 뺀다 */
    inline?: boolean;
    /** 튜토리얼이 글자 수를 짚는 자리로 쓴다 */
    guide?: boolean;
  }

  let { track, index, text, diagnostics, color, charLimit, exportCount, showListen, onlisten, current = false, onlistenall, ongodiag, onrename, onclose, locked = false, onlock, checkAt = $bindable(), inline = false, guide = false }: Props = $props();

  const count = $derived(exportCount ?? text.length);
  const over = $derived(count > charLimit);
  /** 검사 단추가 차례로 갈 검사 (글 차례) */
  const checkList = $derived(checksInOrder(diagnostics));
  const checkLevel = $derived(heaviestLevel(diagnostics));
  function nextCheck() {
    if (checkList.length === 0) return;
    checkAt = checkAt === undefined ? 0 : (checkAt + 1) % checkList.length;
    const [from, to] = checkList[checkAt]!.span;
    ongodiag(from, to);
  }
</script>

<div class="editor-head" class:inline style:--track-color={color}>
  <span class="dot"></span>
  <span class="title">{index} <InlineName value={track.name} title={t("ui.renameHelp")} {onrename} trackId={track.id} /></span>
  <InstrumentButton target={{ kind: "track", id: track.id }} label={t("ui.trackInstrument")} title={t("ui.trackInstrumentHelp")} look="head" own={!!track.instrument} />
  <span class="muted h-notes">{t("ui.notes", { count: track.notes.length })}</span>
  {#if exportCount !== undefined && exportCount !== text.length}
    <span class="muted h-source" title={t("ui.sourceCharsHelp")}>{t("ui.sourceChars", { count: text.length })}</span>
  {/if}
  <span class={over ? "over" : "muted"} data-guide={guide ? "status.chars" : undefined} title={t("ui.exportCharsHelp")}>{count} / {charLimit}<LooseMark trackId={track.id} /></span>
  <span class="spacer"></span>
  {#if showListen}
    <button
      class="ms"
      class:lit={track.mute}
      title={(onlistenall ? t("ui.muteAllHelp") : t("ui.mute")) + (current ? commandHint("track.mute") : "")}
      onclick={(e) => (e.shiftKey && onlistenall ? onlistenall({ kind: track.mute ? "unmute" : "mute" }) : onlisten({ mute: !track.mute }))}>{t("ui.muteShort")}</button
    >
    <button class="ms" class:lit={track.solo} title={t("ui.solo") + (current ? commandHint("track.solo") : "")} onclick={() => onlisten({ solo: !track.solo })}>{t("ui.soloShort")}</button>
  {/if}
  {#if onlock}
    <button
      class="ms lock"
      class:lit={locked}
      title={locked ? t("ui.unlockTrack") : t("ui.lockTrack")}
      aria-label={locked ? t("ui.unlockTrack") : t("ui.lockTrack")}
      aria-pressed={locked}
      onclick={() => onlock(!locked)}><Icon name={locked ? "lock" : "lock-open"} size={14} /></button
    >
  {/if}
  {#if checkLevel}
    <button class="small checks lv-{checkLevel}" title={t("ui.editorChecksHelp")} onclick={nextCheck}>
      <span class="alert-dot"></span>{t("ui.editorChecks", { count: diagnostics.length })}
    </button>
  {/if}
  {#if onclose}
    <button class="icon close" title={t("ui.closeSecond")} aria-label={t("ui.closeSecond")} onclick={onclose}><Icon name="x" /></button>
  {/if}
</div>

<style>
  .editor-head {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    padding: 4px 8px;
    border-bottom: 1px solid var(--line);
    border-left: 4px solid var(--track-color);
    white-space: nowrap;
    /* 폰처럼 좁으면 단추가 잘리지 않게 다음 줄로 */
    flex-wrap: wrap;
    row-gap: 4px;
  }
  /* 새 배치 아래 칸(TrackPane의 .bottom-track 안): 늘 한 줄. 좁으면 줄을 늘리지 않고 음 수·원문 글자 수를 뺀다 */
  .editor-head.inline {
    flex-wrap: nowrap;
    padding: 0 0 0 8px;
    border-bottom: none;
  }
  .inline .title {
    flex: 0 1 auto;
    min-width: 3em;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .inline > :not(.title, .spacer, :global(.inst-button)) {
    flex: none;
  }
  .inline :global(.inst-button) {
    flex: 0 1 auto;
    min-width: 5em;
  }
  @container bottom-track (max-width: 36rem) {
    .inline .h-notes,
    .inline .h-source {
      display: none;
    }
  }
  .dot {
    display: none;
  }
  .title {
    font-weight: 600;
  }
  .close {
    min-height: 0;
    height: 24px;
    width: 24px;
    padding: 0;
  }
  .ms {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    min-height: 0;
    height: 24px;
    padding: 0;
    font-size: var(--size-caption);
    font-weight: 600;
  }
  .ms.lit {
    background: var(--ms-lit-bg);
    border-color: var(--ms-lit-line);
    color: var(--ms-lit-text);
  }
  .checks {
    min-height: 0;
    height: 24px;
    gap: 5px;
  }
</style>
