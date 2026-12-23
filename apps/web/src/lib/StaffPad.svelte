<script lang="ts">
  import { untrack } from "svelte";
  import { t } from "./i18n.svelte";
  import { padLengths, padPressed } from "./lengthPad";
  import { padKeys, padOctaveFor } from "./staffPad";
  import { pencilTaps } from "./pencilTaps";
  import { looseView } from "./looseView.svelte";
  import { lengthLabel } from "./Toolbar.svelte";
  import type { NoteLength } from "./roll";

  /**
   * 오선보 화면 입력판 (입력 4단계). 음 넣기·높이만 다시 넣기가 켜져 있을 때 오선보 아래에 띄운다.
   * 곡을 바꾸는 새 길은 없다: 단추마다 글쇠와 같은 오선보 함수를 부르고, 건반은 MIDI 건반 한 음과 같은 길로 보낸다.
   * 글 칸은 두지 않는다 (애플펜슬 손글씨가 글 칸을 잡지 않게)
   */
  interface Props {
    /** entry = 음 넣기(길이 줄·쉼표·+ 보임), repitch = 높이만 다시 넣기 */
    mode: "entry" | "repitch";
    noteLengths: readonly NoteLength[];
    noteLength: NoteLength;
    triplets: boolean;
    onnotelength: (l: NoteLength) => void;
    ondot: () => void;
    onrest: () => void;
    onextend: () => void;
    onback: () => void;
    onmove: (dir: 1 | -1) => void;
    onshift: (semitones: number) => void;
    onkey: (pitch: number) => void;
    /** 건반을 맞출 높이 (방금 넣은·바꾼 음 둘레). 바뀌면 건반 옥타브를 저절로 옮긴다 */
    around: number;
    /** 화음 토글 (음 넣기만): 켜면 건반이 Shift+A-G처럼 방금 넣은 음에 쌓는다. undefined면 단추를 그리지 않는다 */
    chord?: boolean | undefined;
    onchord?: (() => void) | undefined;
  }
  let { mode, noteLengths, noteLength, triplets, onnotelength, ondot, onrest, onextend, onback, onmove, onshift, onkey, around, chord, onchord }: Props = $props();

  /** 건반 아래 옥타브의 도 (MIDI 높이) */
  let base = $state(48);
  // 방금 넣은 음이 건반 밖으로 나가면 그 둘레로 옮긴다 (안에 있으면 그대로 두어 누르는 자리가 흔들리지 않게).
  // around가 바뀔 때만 본다: ◀▶로 옮긴 옥타브(base)를 다시 around 둘레로 되돌리지 않게 base는 untrack으로 읽는다
  $effect(() => {
    const at = around;
    untrack(() => {
      base = padOctaveFor(at, base);
    });
  });
  const keys = $derived(padKeys(base));
  const lengthList = $derived(padLengths(noteLengths, triplets));
  /** 누르고 있는 건반 (높이). 펜 터치를 막으면(pencilTaps) :active가 켜지지 않을 수 있어 따로 표시한다 */
  let held = $state<number | undefined>(undefined);
  const release = () => (held = undefined);
  /** 누르는 동안 펜·손가락이 화면을 스크롤하거나 글을 고르지 않게 */
  function press(event: PointerEvent, run: () => void) {
    event.preventDefault();
    run();
  }
</script>

<div class="staff-pad" role="group" aria-label={t("ui.staffPad")}>
  {#if mode === "entry"}
    <div class="row lengths" data-guide="staff.padLengths" role="group" aria-label={t("ui.lengthPad")}>
      {#each lengthList as l (l)}
        {@const on = padPressed(l, noteLength)}
        <button class:on class:loose={looseView.outside(l)} aria-pressed={on} title={lengthLabel(l)} onpointerdown={(e) => press(e, () => onnotelength(l))}>{l === "grid" ? t("ui.lengthPadGrid") : on && noteLength.endsWith(".") ? `${l}.` : l}</button>
      {/each}
      <button title={t("ui.dotToggleHelp")} aria-label={t("ui.dotToggle")} onpointerdown={(e) => press(e, ondot)}>.</button>
    </div>
  {/if}
  <div class="row edit" use:pencilTaps role="group" aria-label={t("ui.staffPadEdit")}>
    {#if mode === "entry"}
      <button title={t("ui.staffPadRest")} onpointerdown={(e) => press(e, onrest)}>{t("ui.staffPadRest")}</button>
      <button title={t("ui.staffPadExtendHelp")} aria-label={t("ui.staffPadExtendHelp")} onpointerdown={(e) => press(e, onextend)}>+</button>
      <button title={t("ui.staffPadBack")} aria-label={t("ui.staffPadBack")} onpointerdown={(e) => press(e, onback)}>⌫</button>
      {#if chord !== undefined && onchord}
        <span class="seg flow" role="group" aria-label={t("ui.inputFlow")}>
          <button class:on={!chord} aria-pressed={!chord} title={t("ui.inputNextHelp")} onpointerdown={(e) => press(e, () => chord && onchord?.())}>{t("ui.inputNext")}</button>
          <button class:on={chord} aria-pressed={chord} title={t("ui.staffPadChordHelp")} onpointerdown={(e) => press(e, () => !chord && onchord?.())}>{t("ui.fretPadChord")}</button>
        </span>
      {/if}
    {/if}
    <button title={t("ui.staffPadLeft")} aria-label={t("ui.staffPadLeft")} onpointerdown={(e) => press(e, () => onmove(-1))}>←</button>
    <button title={t("ui.staffPadRight")} aria-label={t("ui.staffPadRight")} onpointerdown={(e) => press(e, () => onmove(1))}>→</button>
    <span class="gap"></span>
    <button title={t("ui.staffPadSharp")} aria-label={t("ui.staffPadSharp")} onpointerdown={(e) => press(e, () => onshift(1))}>♯</button>
    <button title={t("ui.staffPadFlat")} aria-label={t("ui.staffPadFlat")} onpointerdown={(e) => press(e, () => onshift(-1))}>♭</button>
    <button title={t("ui.staffPadOctaveUp")} aria-label={t("ui.staffPadOctaveUp")} onpointerdown={(e) => press(e, () => onshift(12))}>8va</button>
    <button title={t("ui.staffPadOctaveDown")} aria-label={t("ui.staffPadOctaveDown")} onpointerdown={(e) => press(e, () => onshift(-12))}>8vb</button>
  </div>
  <div class="row keys-row" use:pencilTaps>
    <button class="oct" title={t("ui.staffPadKeysDown")} aria-label={t("ui.staffPadKeysDown")} disabled={base <= 0} onpointerdown={(e) => press(e, () => (base = Math.max(0, base - 12)))}>◀</button>
    <div class="keys" data-guide="staff.padKeys" role="group" aria-label={t("ui.staffPadKeys")} onpointerup={release} onpointercancel={release} onpointerleave={release}>
      {#each keys as k (k.pitch)}
        <button
          class="key"
          class:black={k.black}
          class:held={held === k.pitch}
          style:--x={k.x}
          data-pitch={k.pitch}
          aria-label={k.name}
          title={k.name}
          onpointerdown={(e) => press(e, () => ((held = k.pitch), onkey(k.pitch)))}
        >{k.black ? "" : k.name}</button>
      {/each}
    </div>
    <button class="oct" title={t("ui.staffPadKeysUp")} aria-label={t("ui.staffPadKeysUp")} disabled={base >= 96} onpointerdown={(e) => press(e, () => (base = Math.min(96, base + 12)))}>▶</button>
  </div>
</div>

<style>
  .staff-pad {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 8px;
    border-top: 1px solid var(--line);
    background: var(--panel);
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: stretch;
  }
  /* 세로 화면 폰: 길이 줄은 옆으로 밀어 본다 */
  .lengths {
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .row > button {
    min-width: 44px;
    min-height: 44px;
    flex: 0 0 auto;
  }
  .gap {
    flex: 1;
  }
  .keys-row {
    height: 96px;
  }
  .oct {
    min-width: 36px;
  }
  .keys {
    position: relative;
    flex: 1;
    min-width: 0;
  }
  /* 흰 건반 15개(두 옥타브 + 위 도)를 고르게, 검은 건반은 그 사이에 겹쳐 둔다. --x = 흰 건반 칸 자리 */
  .key {
    position: absolute;
    top: 0;
    bottom: 0;
    left: calc(var(--x) * 100% / 15);
    width: calc(100% / 15);
    min-width: 0;
    padding: 0 0 4px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    border: 1px solid var(--line);
    border-radius: 0 0 var(--radius-inner) var(--radius-inner);
    background: var(--bg-panel);
    color: var(--text);
    font-size: var(--size-caption);
  }
  .key.black {
    bottom: 40%;
    width: calc(100% / 15 * 0.6);
    left: calc(var(--x) * 100% / 15 - 100% / 15 * 0.3);
    background: var(--text);
    z-index: 1;
  }
  .key.held,
  .key:active {
    background: var(--accent);
  }
</style>
