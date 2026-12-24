<script lang="ts">
  import { BASIC_SOUND_LABEL } from "./basicSound";
  import { INSTRUMENTS, type Track } from "@mmlce/core";
  import type { Diagnostic } from "@mmlce/mml";
  import { heaviestLevel, withGameChars } from "./analysis";
  import { diag, instrumentName, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import InlineName from "./InlineName.svelte";
  import type { ListenAll } from "./listenAll";
  import MmlEditor from "./MmlEditor.svelte";
  import VoiceOptions from "./VoiceOptions.svelte";
  import LooseMark from "./LooseMark.svelte";
  import { applyVoicePick, showVoiceOptions, type ListenVoiceField } from "./listenVoice";

  /** 편집기 하나: 머리 줄(이름·악기·음 수·글자 수·검사)과 고른 트랙의 MML 글 */
  interface Props {
    track: Track;
    index: number;
    text: string;
    diagnostics: readonly Diagnostic[];
    color: string;
    /** 이 트랙이 실제로 쓰는 악기 */
    instrument: string;
    /** 지금 악기의 화면 글 (.2·.3 팩 악기는 하프(24.2)처럼). 없으면 이름만 */
    instrumentLabel?: string | undefined;
    /** 이 트랙이 들을 사운드팩 파일 이름 (없으면 자동) */
    pack?: string | undefined;
    /** 지금 올린 사운드팩 파일 이름들. 둘 이상일 때만 팩 고르기를 보인다 */
    packLabels?: readonly string[];
    charLimit: number;
    /** 내보낼 때 글자 수 (게임에 넣는 글). 한도는 이 수로 견주고, 원문과 다르면 원문 글자 수도 곁에 보인다 */
    exportCount?: number | undefined;
    /** 머리 줄에 끄기·솔로를 둔다 (구조 목록이 안 보이는 아래 배치) */
    showListen: boolean;
    reveal: { from: number; to: number; focus: boolean; nonce: number } | undefined;
    playing?: readonly [number, number] | undefined;
    follow?: boolean;
    oninstrument: (canonical: string) => void;
    /** 실험실 듣기 소리 (실험실이 꺼져 있으면 없음). 악기 고르기 목록 아래 묶음으로 보인다 */
    voice?: ListenVoiceField | undefined;
    /** 팩 고르기 (undefined면 자동) */
    onpack?: ((pack: string | undefined) => void) | undefined;
    onlisten: (change: { mute?: boolean; solo?: boolean }) => void;
    /** M을 Shift+클릭하면 모든 트랙을 함께 끄거나 켠다 (없으면 이 트랙만) */
    onlistenall?: ((how: ListenAll) => void) | undefined;
    /** 글 저장. trackId는 그 편집기를 연 트랙 (트랙을 바꾸는 순간 남은 입력이 새 트랙에 들어가지 않게) */
    onedit: (trackId: string, text: string) => void;
    onundo: () => void;
    onredo: () => void;
    /** 검사 자리로 */
    ongodiag: (from: number, to: number) => void;
    /** 글 커서를 옮겼다 (그 글 자리). 롤·재생 커서·상태줄이 따라간다 */
    oncursor?: ((pos: number) => void) | undefined;
    /** 조표 맞춤 글 입력 (MmlEditor accidental) */
    accidental?: ((before: string, letter: string) => string) | undefined;
    /** 주석 입력 돕기 (MmlEditor commentKeys, 작업 메모) */
    commentKeys?: boolean;
    /** 머리 줄 이름을 두 번 눌러 바꾸기 */
    onrename: (name: string) => void;
    /** 잠근 트랙이면 글을 고칠 수 없다. 머리 줄 자물쇠로 풀고 잠근다 */
    locked?: boolean;
    onlock?: ((locked: boolean) => void) | undefined;
    /** 잠시 글을 고칠 수 없게 (영상 속도를 직접 재는 동안). 자물쇠와 달리 트랙에 남지 않는다 */
    hold?: boolean;
    /** 아래 편집기(편집기 둘 나란히)면 닫기 단추를 단다 */
    onclose?: (() => void) | undefined;
  }

  let { track, index, text, diagnostics: checks, color, instrument, instrumentLabel, pack, packLabels = [], voice, charLimit, exportCount, showListen, reveal, playing, follow = false, oninstrument, onpack, onlisten, onlistenall, onedit, onundo, onredo, ongodiag, oncursor, accidental, commentKeys = false, onrename, onclose, locked = false, onlock, hold = false }: Props = $props();
  const diagnostics = $derived(withGameChars(checks, exportCount));

  const count = $derived(exportCount ?? text.length);
  const over = $derived(count > charLimit);
  /** 검사 단추가 차례로 갈 검사 (글 차례) */
  const checkList = $derived([...diagnostics].sort((a, b) => a.span[0] - b.span[0]));
  const checkLevel = $derived(heaviestLevel(diagnostics));
  /** 지금 까닭을 보이는 검사의 차례. 글을 고치거나 트랙을 바꾸면 지운다 */
  let checkAt = $state<number | undefined>(undefined);
  const shownCheck = $derived(checkAt === undefined ? undefined : checkList[checkAt]);
  $effect(() => {
    void [text, track.id];
    checkAt = undefined;
  });
  function nextCheck() {
    if (checkList.length === 0) return;
    checkAt = checkAt === undefined ? 0 : (checkAt + 1) % checkList.length;
    const [from, to] = checkList[checkAt]!.span;
    ongodiag(from, to);
  }
  // 고른 팩이 지금 없어도 항목에 남겨 "(없음)"을 붙인다 (곡의 값은 지우지 않는다)
  const packMissing = $derived(pack !== undefined && !packLabels.includes(pack));
  const showPack = $derived(!!onpack && (packLabels.length > 1 || packMissing));
  // 지금 악기에 팩 번호가 붙으면 맨 위에 따로 두고 고르게 한다. 같은 악기의 기본 항목(이름만)을 고르면 번호 없는 악기로 바뀌고,
  // 이 항목을 다시 골라도 바뀌지 않는다
  const current = $derived(instrumentLabel !== undefined && instrumentLabel !== instrumentName(instrument) ? instrumentLabel : undefined);
  /** 지금 악기 항목의 값 (공통 ID와 겹치지 않게) */
  const CURRENT = "@current";
  /** 자동은 빈 값 */
  const AUTO = "";
</script>

<section class="editor" style:--track-color={color}>
  <div class="editor-head">
    <span class="dot"></span>
    <span class="title">{index} <InlineName value={track.name} title={t("ui.renameHelp")} {onrename} trackId={track.id} /></span>
    <select class="track-instrument" class:own={!!track.instrument} title={t("ui.trackInstrumentHelp")} value={current !== undefined ? CURRENT : instrument} onchange={(e) => {
      const raw = e.currentTarget.value;
      // 듣기 소리 항목이면 게임 악기는 그대로 두고 듣기 소리만 바꾼다 (목록은 지금 악기로 되돌린다)
      if (applyVoicePick(raw, voice)) e.currentTarget.value = current !== undefined ? CURRENT : instrument;
      else if (raw !== CURRENT) oninstrument(raw);
    }}>
      {#if current !== undefined}<option value={CURRENT}>{current}</option>
      {:else if !INSTRUMENTS.some((i) => i.id === instrument)}<option value={instrument}>{instrumentName(instrument)}</option>{/if}
      {#each INSTRUMENTS as inst (inst.id)}<option value={inst.id}>{instrumentName(inst.id)}</option>{/each}
      {#if showVoiceOptions(voice)}<VoiceOptions field={voice} />{/if}
    </select>
    {#if showPack}
      <select
        class="track-instrument track-pack"
        class:own={pack !== undefined}
        class:missing={packMissing}
        title={t("ui.trackPackHelp")}
        aria-label={t("ui.trackPack")}
        value={pack ?? AUTO}
        onchange={(e) => onpack?.(e.currentTarget.value === AUTO ? undefined : e.currentTarget.value)}
      >
        <option value={AUTO}>{t("ui.trackPackAuto")}</option>
        {#if packMissing && pack !== undefined}<option value={pack}>{pack} {t("ui.trackPackMissing")}</option>{/if}
        {#each packLabels as label (label)}<option value={label}>{label === BASIC_SOUND_LABEL ? t("ui.basicSoundName") : label}</option>{/each}
      </select>
    {/if}
    <span class="muted">{t("ui.notes", { count: track.notes.length })}</span>
    {#if exportCount !== undefined && exportCount !== text.length}
      <span class="muted" title={t("ui.sourceCharsHelp")}>{t("ui.sourceChars", { count: text.length })}</span>
    {/if}
    <span class={over ? "over" : "muted"} title={t("ui.exportCharsHelp")}>{count} / {charLimit}<LooseMark trackId={track.id} /></span>
    <span class="spacer"></span>
    {#if showListen}
      <button
        class="ms"
        class:lit={track.mute}
        title={onlistenall ? t("ui.muteAllHelp") : t("ui.mute")}
        onclick={(e) => (e.shiftKey && onlistenall ? onlistenall({ kind: track.mute ? "unmute" : "mute" }) : onlisten({ mute: !track.mute }))}>{t("ui.muteShort")}</button
      >
      <button class="ms" class:lit={track.solo} title={t("ui.solo")} onclick={() => onlisten({ solo: !track.solo })}>{t("ui.soloShort")}</button>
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
  {#if shownCheck}
    <!-- 지금 간 검사의 까닭 한 줄. 몇째인지와 함께 (터치에서는 풍선말을 볼 수 없다) -->
    <p class="check-reason lv-{shownCheck.level}" role="status" title={diag(shownCheck)}>
      <span class="alert-dot"></span><span class="muted">{checkAt! + 1}/{checkList.length}</span><span class="reason">{diag(shownCheck)}</span>
    </p>
  {/if}
  {#key track.id}
    <div class="editor-body">
      <MmlEditor
        {text}
        diagnostics={diagnostics.map((d) => ({ from: d.span[0], to: d.span[1], severity: d.level, message: diag(d), ...(d.code === "unknown-char" ? { markClass: "mml-unknown" } : {}) }))}
        owner={track.id}
        onedit={(value, owner) => onedit(owner ?? track.id, value)}
        {onundo}
        {onredo}
        {reveal}
        {playing}
        {follow}
        readonly={locked || hold}
        oncursor={oncursor ? (pos) => oncursor(pos) : undefined}
        {accidental}
        {commentKeys}
      />
    </div>
  {/key}
</section>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
  }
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
  .track-instrument {
    font-size: var(--size-label);
    min-height: 0;
    height: 24px;
    padding: 0 4px;
    color: var(--muted);
  }
  .track-instrument.own {
    color: var(--text);
    border-color: var(--accent);
  }
  .track-pack {
    max-width: 160px;
    text-overflow: ellipsis;
  }
  .track-pack.missing {
    border-color: var(--danger);
  }
  .ms {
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
  .check-reason {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    padding: 2px var(--space-3);
    font-size: var(--size-caption);
    border-bottom: 1px solid var(--line);
  }
  .check-reason .reason {
    min-width: 0;
  }
  /* 편집 글은 남는 높이를 다 쓰고 안에서 스크롤 */
  .editor-body {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .editor-body :global(.mml-editor) {
    flex: 1 1 0;
    min-height: 0;
    margin: 0;
  }
  .editor-body :global(.cm-editor) {
    height: 100%;
  }
  .editor-body :global(.cm-scroller) {
    max-height: none !important;
    overflow: auto;
  }
</style>
