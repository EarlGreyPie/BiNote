import { chordName, chordTones, toFloat, type AccompChord, type NamedChord, type Tension } from "@mmlce/core";

/**
 * 화음 이름 줄 (실험실 chordRow, 설계_화음이름_줄.md 6절)의 순수 셈: 적을 이름 고르기, 자리가 모자랄 때 줄이기, 캔버스 그리기.
 * 피아노롤·타브·오선보가 같은 목록(ChordLabel)을 쓰므로 이름과 애매 표시가 세 보기에서 같다. 알아맞히는 셈은 @mmlce/core chord-name.ts
 */

/** 줄에 적을 이름 하나 */
export interface ChordLabel {
  /** 곡 위치 (온음표 단위, 자리 잡기용) */
  readonly at: number;
  readonly end: number;
  readonly bar: number;
  /** 적는 글 ("G7", 애매하면 "A ?") */
  readonly text: string;
  readonly weak: boolean;
  /** 화음 음 이름 (근음부터) */
  readonly tones: readonly string[];
  /** 화음 반주 넣기의 기록에서 읽은 화음 */
  readonly made?: true | undefined;
  /** 화음 바꾸기로 바꾼 자리면 원래 화음 이름 */
  readonly was?: string | undefined;
  /** 애매할 때 다음 후보 이름 */
  readonly other?: string | undefined;
  /** 자리가 모자랄 때 남길 순서 (작을수록 먼저): 마디 첫 화음(16·8·4·2마디마다, 나머지), 반 마디, 그 밖의 박 */
  readonly rank: number;
}

export interface ChordRowOptions {
  /** 7화음까지 적는다. 끄면 G7을 G로 */
  readonly sevenths: boolean;
  /** 애매한 화음도 흐리게 적는다 */
  readonly weak: boolean;
}

const BAR_STEPS = [16, 8, 4, 2, 1];
const HALF_RANK = BAR_STEPS.length;

const TRIAD_OF: Partial<Readonly<Record<AccompChord["kind"], AccompChord["kind"]>>> = { "7": "major", M7: "major", "6": "major", add9: "major", m7: "minor", m6: "minor", m7b5: "dim", dim7: "dim", "7sus4": "sus4" };
const triadOf = (c: AccompChord): AccompChord => ({ root: c.root, kind: TRIAD_OF[c.kind] ?? c.kind });
const tensionText = (c: AccompChord) => String(c.tensions ?? "");

/** 설정에 맞춰 적을 이름 목록. 3화음만 적으면 같은 이름이 이어질 수 있어 다시 합친다 */
export function chordLabels(chords: readonly NamedChord[], options: ChordRowOptions): ChordLabel[] {
  const out: ChordLabel[] = [];
  let before: { readonly chord: AccompChord; readonly weak: boolean; readonly made: true | undefined; readonly was: string | undefined } | undefined;
  for (const c of chords) {
    const weak = c.sure === "weak";
    if (weak && !options.weak) {
      before = undefined;
      continue;
    }
    const simple = (x: AccompChord) => (options.sevenths ? x : triadOf(x));
    const chord = simple(c.chord);
    const was = c.changed ? chordName(simple(c.changed.before), c.changed.beforeFlat) : undefined;
    const at = toFloat(c.start);
    const end = toFloat(c.end);
    const last = out[out.length - 1];
    if (last && before && Math.abs(last.end - at) < 1e-9 && before.chord.root === chord.root && before.chord.kind === chord.kind && tensionText(before.chord) === tensionText(chord) && before.weak === weak && before.made === c.made && before.was === was) {
      out[out.length - 1] = { ...last, end };
      continue;
    }
    before = { chord, weak, made: c.made, was };
    const name = chordName(chord, c.flat);
    const other = weak && c.other ? chordName(simple(c.other), c.flat) : undefined;
    out.push({
      at,
      end,
      bar: c.bar,
      text: weak ? `${name} ?` : name,
      weak,
      tones: chordTones(chord, Array.isArray(chord.tensions) ? (chord.tensions as readonly Tension[]) : []).map((x) => x.pc).map((root) => chordName({ root, kind: "major" }, c.flat)),
      ...(c.made ? { made: c.made } : {}),
      ...(was !== undefined ? { was } : {}),
      other,
      rank: c.place === "bar" ? BAR_STEPS.findIndex((n) => (c.bar - 1) % n === 0) : c.place === "half" ? HALF_RANK : HALF_RANK + 1,
    });
  }
  return out;
}

/** 이름이 적힌 시간이 곡의 이만큼이 안 되면 "화음을 알아볼 음이 적다"고 알린다 (멜로디 한 줄뿐인 곡) */
const SPARSE = 0.2;
export function chordRowSparse(labels: readonly ChordLabel[], songEnd: number): boolean {
  return songEnd > 0 && labels.reduce((sum, l) => sum + l.end - l.at, 0) < SPARSE * songEnd;
}

/** 놓은 이름: left·right는 곡 처음부터 잰 px */
export interface ChordSpot {
  readonly label: ChordLabel;
  readonly left: number;
  readonly right: number;
}

export interface ChordFit {
  readonly spots: readonly ChordSpot[];
  /** 자리가 모자라 숨긴 이름의 곡 위치 (시간 순) */
  readonly hidden: readonly number[];
}

/** 이름 사이 최소 틈 (px) */
export const CHORD_GAP = 5;

/**
 * 겹치지 않게 놓는다. 모자라면 박 중간 화음부터 숨기고, 그다음 마디 첫 화음도 몇 마디에 하나만 남긴다 (rank 순서).
 * 이름은 바뀌는 자리에 그대로 두고 밀지 않는다. 곡 전체를 배율만으로 셈하므로 화면을 넘겨도 보이는 이름이 바뀌지 않는다
 */
export function fitChordRow(labels: readonly ChordLabel[], pxPerWhole: number, widthOf: (text: string) => number, gap = CHORD_GAP): ChordFit {
  const left = labels.map((l) => l.at * pxPerWhole);
  const right = labels.map((l, i) => left[i]! + widthOf(l.text));
  const kept = new Array<boolean>(labels.length).fill(false);
  for (let rank = 0; rank <= HALF_RANK + 1; rank++) {
    /** i 뒤에 이미 놓은 이름의 왼쪽 끝 */
    const next = new Array<number>(labels.length);
    let edge = Infinity;
    for (let i = labels.length - 1; i >= 0; i--) {
      next[i] = edge;
      if (kept[i]) edge = left[i]!;
    }
    let end = -Infinity;
    for (let i = 0; i < labels.length; i++) {
      if (!kept[i] && labels[i]!.rank === rank && left[i]! >= end + gap && right[i]! + gap <= next[i]!) kept[i] = true;
      if (kept[i]) end = right[i]!;
    }
  }
  return {
    spots: labels.flatMap((label, i) => (kept[i] ? [{ label, left: left[i]!, right: right[i]! }] : [])),
    hidden: labels.filter((_, i) => !kept[i]).map((l) => l.at),
  };
}

/** 곡 처음부터 잰 px 자리에 걸린 이름 */
export function chordSpotAt(fit: ChordFit, along: number, pad = 2): ChordSpot | undefined {
  return fit.spots.find((s) => along >= s.left - pad && along <= s.right + pad);
}

/** 이름 글꼴 (롤·타브 캔버스) */
export const chordFont = (px: number) => `bold ${px}px "D2Coding", ui-monospace, Consolas, monospace`;

/** 글자 폭. 글꼴이 늦게 도착하면 폭이 달라지므로 fonts.loaded를 version으로 넘긴다 */
let ruler: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();
export function chordTextWidth(text: string, px: number, version = 0): number {
  const key = `${version}|${px}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    ruler ??= document.createElement("canvas").getContext("2d");
    if (ruler) ruler.font = chordFont(px);
    w = ruler ? ruler.measureText(text).width : text.length * px * 0.6;
    if (widths.size > 2000) widths.clear();
    widths.set(key, w);
  }
  return w;
}

/** 자리가 모자라 숨긴 이름이 있다는 표시 */
export const CHORD_MORE = "…";
/** 애매한 이름의 진하기 */
const WEAK_ALPHA = 0.5;

export interface ChordRowDraw {
  readonly fit: ChordFit;
  readonly horizontal: boolean;
  /** 시간 축에서 줄이 보이는 곳 [처음, 끝] (화면 px. 가로는 왼쪽·오른쪽, 세로 롤은 위·아래) */
  readonly axis: readonly [number, number];
  /** 줄이 놓인 자리와 두께 (가로는 y, 세로 롤은 x) */
  readonly at: number;
  readonly size: number;
  /** 글자 칸 높이 (세로 롤에서 이름 하나의 두께) */
  readonly font: number;
  /** 곡 위치 → 화면 px */
  readonly screenOf: (at: number) => number;
  readonly css: (name: string) => string;
}

/** 피아노롤·타브 캔버스에 줄을 그린다. 바탕은 부르는 쪽이 칠한다 (세로 롤에서 마커 글자가 줄을 지나가므로 이름 뒤만 다시 칠한다) */
export function drawChordRow(g: CanvasRenderingContext2D, o: ChordRowDraw): void {
  const [lo, hi] = o.axis;
  const bg = o.css("--bg");
  const ink = o.css("--text");
  g.save();
  g.beginPath();
  if (o.horizontal) g.rect(lo, o.at, hi - lo, o.size);
  else g.rect(o.at, lo, o.size, hi - lo);
  g.clip();
  g.font = chordFont(o.font);
  const put = (text: string, x: number, y: number, w: number, alpha: number) => {
    g.fillStyle = bg;
    g.fillRect(x - 1, y - o.font, w + 2, o.font + 2);
    g.globalAlpha = alpha;
    g.fillStyle = ink;
    g.fillText(text, x, y);
    g.globalAlpha = 1;
  };
  const base = o.at + Math.round((o.size + o.font) / 2) - 1;
  for (const { label } of o.fit.spots) {
    const p = o.screenOf(label.at);
    // 가로는 바뀌는 자리 오른쪽에, 세로 롤은 시간이 위로 가므로 바로 위에.
    // 재생하는 동안 프레임마다 그리므로, 화면 밖이 뻔한 이름은 글자 폭을 재기 전에 거른다 (한 글자는 글자 높이의 두 배보다 넓지 않다)
    if (o.horizontal ? p > hi || p + label.text.length * o.font * 2 < lo - 4 : p < lo || p - o.font > hi) continue;
    const w = g.measureText(label.text).width;
    if (o.horizontal && p + w < lo - 4) continue;
    if (o.horizontal) put(label.text, p + 3, base, w, label.weak ? WEAK_ALPHA : 1);
    else put(label.text, o.at + 2, p - 3, w, label.weak ? WEAK_ALPHA : 1);
  }
  const seen = (at: number) => {
    const p = o.screenOf(at);
    return p >= lo && p <= hi;
  };
  if (o.fit.hidden.some(seen)) {
    const w = g.measureText(CHORD_MORE).width;
    if (o.horizontal) put(CHORD_MORE, hi - w - 2, base, w, 0.7);
    else put(CHORD_MORE, o.at + 2, lo + o.font, w, 0.7);
  }
  g.restore();
}

/** 오선보: 이름과 든 마디 순서 */
export interface StaffChord {
  readonly bar: number;
  readonly label: ChordLabel;
}

/** 오선보 이름 사이 틈 (px) */
export const STAFF_CHORD_GAP = 8;

/**
 * 오선보에 적을 이름 고르기: 마디 폭 안에 다 들어가지 않으면 rank가 낮은(마디 첫 화음) 것부터 들어가는 만큼 남긴다.
 * 오선보는 마디 폭이 음표에 따라 달라 시간 배율로 셈할 수 없으므로 마디마다 따로 본다. 남은 이름은 placeTexts가 마디 안에서 민다
 */
export function pickStaffChords(chords: readonly StaffChord[], widthOf: (c: StaffChord) => number, room: (bar: number) => number): { readonly shown: StaffChord[]; readonly hidden: number } {
  const used = new Map<number, number>();
  const kept = new Set<StaffChord>();
  for (const c of [...chords].sort((a, b) => a.label.rank - b.label.rank)) {
    const next = (used.get(c.bar) ?? 2) + widthOf(c) + STAFF_CHORD_GAP;
    if (next - STAFF_CHORD_GAP > room(c.bar)) continue;
    used.set(c.bar, next);
    kept.add(c);
  }
  return { shown: chords.filter((c) => kept.has(c)), hidden: chords.length - kept.size };
}
