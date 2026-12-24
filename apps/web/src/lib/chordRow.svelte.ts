import { songChordNames, toFloat, type NamedChord, type Song } from "@mmlce/core";
import { chordLabels, chordRowSparse, type ChordLabel } from "./chordRow";
import { labs } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";

/**
 * 화음 이름 줄(실험실 chordRow)의 설정, 다시 계산하기, 도움말 풍선. 이 기기에만 남기고 곡에는 아무것도 적지 않는다.
 * 세 보기(PianoRoll·TabView·StaffView)는 chords(ChordRowView)만 받아 그리고, 누르기는 아래 chordHover·chordDown으로 넘긴다
 */

// ── 처음 값 (설계 11장, EarlGreyPie가 정할 것을 추천대로 둔 값. 바꾸려면 여기만 고친다. 줄 이름은 i18n ui.labChordRow) ──
const DEFAULTS = {
  /** 실험실을 켜면 처음부터 보인다 */
  on: true,
  /** 7화음까지 적는다 (false = 3화음만) */
  sevenths: true,
  /** 애매한 화음도 흐리게 ?를 붙여 적는다 (false = 숨긴다) */
  weak: true,
};

type Pref = keyof typeof DEFAULTS;
const KEYS: Readonly<Record<Pref, string>> = { on: "mmlce.chordRow", sevenths: "mmlce.chordRow.sevenths", weak: "mmlce.chordRow.weak" };
const load = (pref: Pref) => loadStored(KEYS[pref], (raw) => (raw === null ? DEFAULTS[pref] : raw === "1"));

export const chordRowPrefs = $state({ on: load("on"), sevenths: load("sevenths"), weak: load("weak") });

export function setChordRow(pref: Pref, value: boolean): void {
  chordRowPrefs[pref] = value;
  saveStored(KEYS[pref], value ? "1" : "0");
  chordTip.now = undefined;
}

export function chordRowOn(): boolean {
  return labs.on && chordRowPrefs.on;
}

/** 보기가 받는 값. 줄을 끄면 undefined */
export interface ChordRowView {
  readonly labels: readonly ChordLabel[];
  /** 이름이 거의 없는 곡: 줄 앞에 안내 단추를 둔다 */
  readonly sparse: boolean;
}

/** 편집이 잇따를 때 묶어 셈하는 시간 */
const SETTLE_MS = 150;

/**
 * 곡이 바뀔 때만 화음을 다시 짚는다 (재생·화면 넘기기에는 셈하지 않는다). 처음 켤 때와 다른 곡을 열 때는 바로, 편집은 150ms 묶어서.
 * 컴포넌트를 만드는 동안 불러야 한다 ($effect를 쓴다)
 */
export function createChordRow(song: () => Song | undefined, work: () => unknown): { readonly view: ChordRowView | undefined } {
  let named = $state.raw<{ readonly chords: readonly NamedChord[]; readonly end: number } | undefined>(undefined);
  let from: { readonly song: Song; readonly work: unknown } | undefined;
  const name = (s: Song, w: unknown) => {
    from = { song: s, work: w };
    named = { chords: songChordNames(s), end: s.tracks.reduce((end, t) => t.notes.reduce((m, n) => Math.max(m, toFloat(n.start) + toFloat(n.dur)), end), 0) };
  };
  $effect(() => {
    const s = song();
    const w = work();
    if (!s || !chordRowOn()) {
      from = undefined;
      named = undefined;
      return;
    }
    const f = from?.song;
    if (f && f.tracks === s.tracks && f.timeSig === s.timeSig && f.keys === s.keys && f.players === s.players) return;
    if (!from || from.work !== w) {
      name(s, w);
      return;
    }
    const timer = setTimeout(() => name(s, w), SETTLE_MS);
    return () => clearTimeout(timer);
  });
  const labels = $derived(named ? chordLabels(named.chords, chordRowPrefs) : []);
  const view = $derived<ChordRowView | undefined>(named && chordRowOn() ? { labels, sparse: chordRowSparse(labels, named.end) } : undefined);
  return {
    get view() {
      return view;
    },
  };
}

// ── 이름 위에 마우스를 올리거나 길게 누르면 화음 음 풍선, 오른쪽 누르기는 작은 메뉴. 세 보기가 같이 쓰고 ChordRowPopups.svelte가 그린다 ──

export const chordTip = $state<{ now: { readonly label: ChordLabel; readonly x: number; readonly y: number } | undefined }>({ now: undefined });
/** hint = 이름이 거의 없는 곡의 안내에서 열었다 */
export const chordMenu = $state<{ now: { readonly x: number; readonly y: number; readonly hint: boolean } | undefined }>({ now: undefined });

const LONG_PRESS_MS = 500;
const PRESS_SLOP = 8;

/** 마우스가 이름 위에 있다 (없으면 풍선을 닫는다) */
export function chordHover(label: ChordLabel | undefined, e?: PointerEvent): void {
  if (e && e.pointerType !== "mouse") return;
  if (label === chordTip.now?.label) return;
  chordTip.now = label && e ? { label, x: e.clientX, y: e.clientY } : undefined;
}

/** 줄 안을 눌렀다. 오른쪽 누르기는 메뉴, 손가락·펜으로 이름을 길게 누르면 풍선. 그 밖에는 아무 일도 하지 않는다 */
export function chordDown(label: ChordLabel | undefined, e: PointerEvent): void {
  if (e.button === 2) {
    chordTip.now = undefined;
    chordMenu.now = { x: e.clientX, y: e.clientY, hint: false };
    return;
  }
  if (!label || e.pointerType === "mouse") return;
  const { clientX: x, clientY: y } = e;
  const timer = setTimeout(() => {
    stop();
    chordTip.now = { label, x, y };
  }, LONG_PRESS_MS);
  const moved = (m: PointerEvent) => {
    if (Math.hypot(m.clientX - x, m.clientY - y) > PRESS_SLOP) stop();
  };
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener("pointermove", moved, true);
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
    window.removeEventListener("pointerdown", stop, true);
  };
  window.addEventListener("pointermove", moved, true);
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
  // 둘째 손가락이 닿으면(집기) 그만둔다. 지금 누르기는 이미 지나갔다
  setTimeout(() => window.addEventListener("pointerdown", stop, true));
}
