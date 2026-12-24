<script lang="ts">
  import type { Track } from "@mmlce/core";
  import type { Diagnostic } from "@mmlce/mml";
  import { checksInOrder, withGameChars } from "./analysis";
  import { diag } from "./i18n.svelte";
  import type { ListenAll } from "./listenAll";
  import MmlEditor from "./MmlEditor.svelte";
  import TrackHead from "./TrackHead.svelte";

  /** 편집기 하나: 머리 줄(이름·악기·음 수·글자 수·검사)과 고른 트랙의 MML 글 */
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
    reveal: { from: number; to: number; focus: boolean; nonce: number } | undefined;
    playing?: readonly [number, number] | undefined;
    follow?: boolean;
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
    /** 머리 줄을 그리지 않는다 (새 배치: 머리 줄은 아래 칸 탭 줄에 있다) */
    headless?: boolean;
    /** 지금 까닭을 보이는 검사의 차례 (TrackHead의 검사 버튼이 바꾼다) */
    checkAt?: number | undefined;
  }

  let { track, index, text, diagnostics: checks, color, charLimit, exportCount, showListen, reveal, playing, follow = false, onlisten, onlistenall, onedit, onundo, onredo, ongodiag, oncursor, accidental, commentKeys = false, onrename, onclose, locked = false, onlock, hold = false, headless = false, checkAt = $bindable() }: Props = $props();
  const diagnostics = $derived(withGameChars(checks, exportCount));

  const checkList = $derived(checksInOrder(diagnostics));
  const shownCheck = $derived(checkAt === undefined ? undefined : checkList[checkAt]);
  // 글을 고치거나 트랙을 바꾸면 보이던 까닭을 지운다
  $effect(() => {
    void [text, track.id];
    checkAt = undefined;
  });
</script>

<section class="editor" style:--track-color={color}>
  {#if !headless}
    <TrackHead
      {track}
      {index}
      {text}
      {diagnostics}
      {color}
      {charLimit}
      {exportCount}
      {showListen}
      {onlisten}
      {onlistenall}
      {ongodiag}
      {onrename}
      {locked}
      {onlock}
      {onclose}
      bind:checkAt
    />
  {/if}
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
    font-size: var(--size-label);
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
