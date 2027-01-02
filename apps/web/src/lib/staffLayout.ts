import { drumSeat, drumSeatStep, spellingStep, spellOf, staffSpell, toFloat, type DrumSeat, type StaffBar, type StaffClef, type StaffItem, type StaffOctave, type StaffSymbols, type StaffTrack } from "@mmlce/core";

/**
 * 오선보 보기 자리 잡기 (그리기 전 계산, VexFlow 없이). 마디 폭은 음표 수·모양으로 어림해 미리 정해 두고,
 * 화면에 보이는 마디만 그린다. 그래서 스크롤 막대 길이와 마디 자리는 그리기 전에도 안다
 */

/** 맨 앞 음자리표·트랙 이름 칸 폭 (스크롤해도 왼쪽에 붙어 있다) */
export const STAFF_GUTTER = 84;
/** 맨 위 템포 표시 자리 (템포 글자 바닥선은 STAFF_TOP - 6) */
export const STAFF_TOP = 26;
/** 화음 이름 줄(실험실 chordRow) 두께: 템포 글자 아래, 맨 위 단의 여백 위 */
export const STAFF_CHORD_ROW = 20;
/** 확대 배율 범위 */
export const STAFF_ZOOM = { min: 0.6, max: 2.5, step: 1.2 } as const;

/** VexFlow 단(Stave) y에서 첫 줄(맨 위 줄)까지 (기본 여백 4칸 × 10px) */
export const STAVE_LINE0 = 40;
/** 맨 앞 칸 이름: 맨 위 줄에서 가장 아래 이름 바닥선까지, 이름 한 줄 높이 (글자 11px. 한글은 글자 높이가 11px 가까이라 줄 사이를 4px 넘게 띄워야 겹치지 않는다) */
const LABEL_GAP = 14;
/** 높은음자리표 위에 8·15가 붙으면 이름을 그 위로 올린다 */
const CLEF_MARK_ROOM = 12;
export const LABEL_LINE = 16;

/** 맨 위 줄에서 가장 아래 이름 바닥선까지 */
export function labelGapOf(row: { readonly clef: StaffClef; readonly octave?: StaffOctave["mark"] }): number {
  return LABEL_GAP + (row.clef !== "bass" && row.clef !== "percussion" && (row.octave === "8va" || row.octave === "15ma") ? CLEF_MARK_ROOM : 0) + (row.clef === "tenor" ? 10 : 0);
}

/** 맨 앞 칸에 이름을 적는 단 (StaffRow의 이름 부분) */
export interface StaffLabelRow {
  readonly trackId: string;
  readonly name: string;
  readonly legend?: readonly { readonly trackId: string; readonly name: string; readonly tag?: string }[];
  /** 이 단의 트랙을 맡은 연주자 이름표 (트랙 색을 켠 큰보표는 legend의 tag를 쓴다) */
  readonly tags?: readonly string[];
}

/**
 * 맨 앞 칸에서 단 위에 적을 이름들 (위에서 아래 순서). trackId가 없으면 악보 이름(흐린 글자), tag면 연주자 이름표(더 작은 글자).
 * 트랙 색을 켜면 큰보표는 악보 이름 밑에 그 단에 그린 트랙 이름을 쌓는다 (트랙대로 나눴으면 아래 단 트랙은 아래 단 위에)
 */
export function staffRowLabels(row: StaffLabelRow, trackColors: boolean): { readonly name: string; readonly trackId?: string; readonly tag?: true }[] {
  const legendMode = trackColors && row.legend !== undefined;
  const out: { name: string; trackId?: string; tag?: true }[] = [];
  if (!legendMode) for (const name of row.tags ?? []) out.push({ name, tag: true });
  if (row.name) out.push(legendMode ? { name: row.name } : { name: row.name, trackId: row.trackId });
  if (legendMode) for (const t of row.legend!) out.push(...(t.tag ? [{ name: t.tag, tag: true as const }] : []), { name: t.name, trackId: t.trackId });
  return out;
}
/** 오선 다섯 줄의 높이 */
export const STAFF_LINES = 40;
/** 음 높이 한 칸(줄↔칸)의 px */
const STEP = 5;
/** 기둥 길이 + 묶음 줄 */
const STEM = 38;
/** 단 위·아래 최소 여백 (첫 줄 위, 끝 줄 아래) */
const MIN_ABOVE = 34;
const MIN_BELOW = 28;
/** 셈여림 줄: 가장 낮은 음(기둥) 밑으로 띄울 거리와 그 아래 여백 */
const DYNAMIC_DROP = 14;
const DYNAMIC_PAD = 8;
/** 페달 줄: 위 칸(셈여림 줄·음) 아래로 내리는 만큼과 그 아래 여백 */
const PEDAL_DROP = 10;
const PEDAL_PAD = 8;
/** 옥타브 꺾쇠 줄 (단 위 8va, 단 아래 8vb): 음 바깥으로 띄우는 거리, 줄 두께 */
const OTTAVA_GAP = 6;
const OTTAVA_ROW = 14;

/** 타브 단 (악보 인쇄): 줄 사이, 오선 단 아래로 띄우는 거리, 맨 아랫줄 밑 여백과 리듬 기둥 자리, 타브만 있을 때 맨 윗줄 위 여백 */
export const TAB_LINE_GAP = 13;
const TAB_DROP = 14;
const TAB_PAD = 12;
const TAB_STEM_ROOM = 48;
const TAB_ABOVE = 14;

/** 접힘 화살표: 음 머리 가운데에서 화살표 가운데까지, 화살표 높이, 머리 밖으로 드는 자리 */
export const STAFF_FOLD_DROP = 14;
export const STAFF_FOLD_SIZE = 10;
const STAFF_FOLD_ROOM = STAFF_FOLD_DROP + STAFF_FOLD_SIZE / 2 + 2;

/** 음자리표마다 맨 위 줄·맨 아래 줄의 온음 자리 (옥타브 × 7 + 글자 순서. 높은음자리표 F5·E4, 낮은음자리표 A3·G2, 알토 G4·F3, 테너 E4·D3) */
const LINES: Readonly<Record<StaffClef, { readonly top: number; readonly bottom: number }>> = {
  treble: { top: 38, bottom: 30 },
  bass: { top: 26, bottom: 18 },
  alto: { top: 32, bottom: 24 },
  tenor: { top: 30, bottom: 22 },
  percussion: { top: 38, bottom: 30 },
};

/** 조표 없이 적은 온음 자리. 곡의 모든 음에 묻는 값이라 높이마다 한 번만 센다 */
const plainSteps = new Map<number, number>();
function plainStep(pitch: number): number {
  let step = plainSteps.get(pitch);
  if (step === undefined) {
    plainSteps.set(pitch, (step = spellingStep(staffSpell(pitch, 0))));
  }
  return step;
}
/** 음의 온음 자리. 이름을 따로 정한 음은 그 이름대로 */
const stepOf = (x: { readonly pitch: number; readonly name?: string }): number => (x.name === undefined ? plainStep(x.pitch) : spellingStep(spellOf(x, 0)));

/** 오선 단 하나의 그리기 자리 */
export interface StaffGeom {
  /** 단마다 VexFlow Stave y (맨 위 줄은 y + 40) */
  readonly staveY: readonly number[];
  /** 단마다 셈여림 줄의 글자 바닥선 (셈여림이 없는 단은 undefined) */
  readonly dynamicY: readonly (number | undefined)[];
  /** 단마다 페달 줄(Ped. 글자 바닥선). 페달 표시가 없는 단은 undefined (페달 넣기 G-2) */
  readonly pedalY: readonly (number | undefined)[];
  /** 단마다 옥타브 꺾쇠 글자 바닥선: 8va(above)·8vb(below). 꺾쇠가 하나도 없으면 없다 */
  readonly ottavaY?: { readonly above: readonly (number | undefined)[]; readonly below: readonly (number | undefined)[] };
  /** 단마다 아래에 붙는 타브 단의 맨 윗줄 (악보 인쇄에서만. 타브가 없는 단은 undefined) */
  readonly tabY?: readonly (number | undefined)[];
  /** 줄 하나의 높이 (템포 줄 + 모든 단, 줄 사이 여백 빼고) */
  readonly height: number;
}

/**
 * 단마다 높이: 곡 전체에서 그 단의 가장 높은·낮은 음(기둥 쪽이면 기둥 끝까지)을 보고 위아래 여백을 정한다.
 * 줄(조각)마다 다르게 하지 않고 곡 전체에 한 값이라, 스크롤·줄 자리 셈이 그리기 전에 정해진다.
 * 템포 줄은 맨 위 단 위 STAFF_TOP 안에 있고, 맨 위 단의 높은 음은 그 아래 여백 안에 든다
 */
export function staffGeom(
  rows: readonly ({ readonly clef: StaffClef; readonly voices: readonly StaffTrack[]; readonly pedal?: readonly unknown[]; readonly ottava?: readonly { readonly mark: "8va" | "8vb" }[]; readonly tab?: { readonly lines: number }; readonly tabOnly?: boolean; readonly octave?: StaffOctave["mark"] } & Partial<StaffLabelRow>)[],
  /** 트랙 색을 켰나 (켜면 큰보표 단 위에 트랙 이름을 쌓으므로 그만큼 비운다) */
  trackColors = false,
  /** 화음 이름 줄을 두나 */
  chordRow = false,
  /** 접혀 나는 음 (foldView.ts). 화살표가 들어갈 자리를 낸다 */
  folds?: ReadonlyMap<string, number>,
): StaffGeom {
  const staveY: number[] = [];
  const dynamicY: (number | undefined)[] = [];
  const pedalY: (number | undefined)[] = [];
  const tabY: (number | undefined)[] = [];
  const overY: (number | undefined)[] = [];
  const underY: (number | undefined)[] = [];
  let y = STAFF_TOP + (chordRow ? STAFF_CHORD_ROW : 0);
  /** 맨 앞 칸 이름이 위 단에 겹치지 않게 비울 높이: 이름 줄 수만큼 */
  const labelRoomOf = (row: (typeof rows)[number]) => {
    const labels = row.trackId === undefined ? 0 : staffRowLabels({ trackId: row.trackId, name: row.name ?? "", ...(row.legend ? { legend: row.legend } : {}), ...(row.tags ? { tags: row.tags } : {}) }, trackColors).length;
    return labels === 0 ? 0 : labelGapOf(row) + (labels - 1) * LABEL_LINE + 12;
  };
  for (const row of rows) {
    if (row.tabOnly && row.tab) {
      const line0 = y + Math.max(TAB_ABOVE, labelRoomOf(row));
      staveY.push(line0 - STAVE_LINE0);
      dynamicY.push(undefined);
      pedalY.push(undefined);
      overY.push(undefined);
      underY.push(undefined);
      tabY.push(line0);
      y = line0 + (row.tab.lines - 1) * TAB_LINE_GAP + TAB_STEM_ROOM;
      continue;
    }
    const { top, bottom } = LINES[row.clef];
    const middle = (top + bottom) / 2;
    let above = 0;
    let below = 0;
    let dynamics = false;
    const count = row.voices.length;
    row.voices.forEach((view, v) => {
      for (const m of view.measures) {
        for (const it of m.items) {
          if (it.dynamic) dynamics = true;
          if (it.pitch === undefined || (row.clef === "percussion" && it.drum === undefined)) continue;
          const seats = it.drum === undefined ? undefined : [drumSeat(it.drum, it.pitch)!, ...(it.chord ?? []).map((c) => drumSeat(c.drum, c.pitch)!)];
          const steps = seats?.map(drumSeatStep) ?? [{ ...it, pitch: it.pitch }, ...(it.chord ?? [])].map(stepOf);
          const hi = Math.max(...steps);
          const lo = Math.min(...steps);
          // 기둥 방향: 두 성부면 첫째 위·둘째 아래, 한 성부면 가운데 줄보다 낮으면 위로 (어느 쪽이든 넉넉히)
          const up = count > 1 ? v === 0 : (hi + lo) / 2 < middle;
          const down = count > 1 ? v > 0 : !up;
          above = Math.max(above, (hi - top) * STEP + (up ? STEM : STEP * 2));
          below = Math.max(below, (bottom - lo) * STEP + (down ? STEM : STEP * 2));
          // 열린 하이햇 ○, 초크 표시는 기둥 위에
          if (seats?.some((s) => s.mark)) above = Math.max(above, (hi - top) * STEP + STEM + 14);
          if (folds && folds.size > 0) {
            for (const id of [it.noteId, ...(it.chord ?? []).map((c) => c.noteId)]) {
              const shift = id === undefined ? 0 : (folds.get(id) ?? 0);
              if (shift < 0) above = Math.max(above, (hi - top) * STEP + STAFF_FOLD_ROOM);
              else if (shift > 0) below = Math.max(below, (bottom - lo) * STEP + STAFF_FOLD_ROOM);
            }
          }
          if (it.symbols) {
            const room = symbolRoom(it.drum === undefined ? it.symbols : { ...it.symbols, graces: [] }, (hi - top) * STEP + (up ? STEM : STEP * 2), (bottom - lo) * STEP + (down ? STEM : STEP * 2), top, bottom);
            above = Math.max(above, room.above);
            below = Math.max(below, room.below);
          }
        }
      }
    });
    // 8va 꺾쇠: 가장 높은 음 위에 한 줄
    const over = row.ottava?.some((o) => o.mark === "8va") ? Math.max(above, 8) + OTTAVA_GAP : undefined;
    if (over !== undefined) above = over + OTTAVA_ROW;
    above = Math.max(MIN_ABOVE, above + 4, labelRoomOf(row));
    let under = Math.max(MIN_BELOW, below + 4);
    const line0 = y + above;
    staveY.push(line0 - STAVE_LINE0);
    if (dynamics) {
      const base = line0 + STAFF_LINES + Math.max(DYNAMIC_DROP + 4, below + DYNAMIC_DROP);
      dynamicY.push(base);
      under = Math.max(under, base - line0 - STAFF_LINES + DYNAMIC_PAD);
    } else dynamicY.push(undefined);
    overY.push(over === undefined ? undefined : line0 - over);
    // 8vb 꺾쇠: 셈여림 줄 아래 (없으면 음 밑), 페달 줄 위
    if (row.ottava?.some((o) => o.mark === "8vb")) {
      under = (dynamics ? under : Math.max(8, below)) + OTTAVA_GAP + OTTAVA_ROW;
      underY.push(line0 + STAFF_LINES + under - 4);
      under = Math.max(MIN_BELOW, under);
    } else underY.push(undefined);
    // 페달 줄: 셈여림 줄 아래 (없으면 단 아래 음 밑). 페달 표시가 있는 단만 자리를 낸다
    if (row.pedal && row.pedal.length > 0) {
      const base = line0 + STAFF_LINES + under + PEDAL_DROP;
      pedalY.push(base);
      under = base - line0 - STAFF_LINES + PEDAL_PAD;
    } else pedalY.push(undefined);
    y = line0 + STAFF_LINES + under;
    if (row.tab) {
      y += TAB_DROP;
      tabY.push(y);
      y += (row.tab.lines - 1) * TAB_LINE_GAP + TAB_PAD;
    } else tabY.push(undefined);
  }
  const ottavas = [...overY, ...underY].some((o) => o !== undefined);
  return { staveY, dynamicY, pedalY, ...(ottavas ? { ottavaY: { above: overY, below: underY } } : {}), ...(tabY.some((t) => t !== undefined) ? { tabY } : {}), height: y + 8 };
}

/**
 * 단 위 음 하나의 머리 자리 (줄 안 y)와 덧줄 y들. pitch는 적는 높이(옥타브 표시를 더한 것), fifths는 그 마디의 조표, name은 따로 정한 이름.
 * 타악기 단은 가운데 줄, 드럼보로 모은 단은 seat 자리
 */
export function staffHead(staveY: number, clef: StaffClef, pitch: number, fifths: number, seat?: DrumSeat, name?: string): { readonly y: number; readonly ledgers: readonly number[] } {
  const line0 = staveY + STAVE_LINE0;
  if (clef === "percussion" && !seat) return { y: line0 + STAFF_LINES / 2, ledgers: [] };
  const { top, bottom } = LINES[clef];
  const step = seat ? drumSeatStep(seat) : spellingStep(spellOf({ pitch, ...(name === undefined ? {} : { name }) }, fifths));
  return headAt(line0, top, bottom, step);
}

/** 온음 자리 하나의 머리 y와 덧줄 y들 (top·bottom = 맨 위·아래 줄의 온음 자리) */
function headAt(line0: number, top: number, bottom: number, step: number): { readonly y: number; readonly ledgers: readonly number[] } {
  const yOf = (s: number) => line0 + (top - s) * STEP;
  const ledgers: number[] = [];
  for (let s = top + 2; s <= step; s += 2) ledgers.push(yOf(s));
  for (let s = bottom - 2; s >= step; s -= 2) ledgers.push(yOf(s));
  return { y: yOf(step), ledgers };
}

/** 줄 안 y → 그 단의 가장 가까운 줄이나 칸 (staffHead를 거꾸로). far = 다섯 줄에서 떨어진 거리 */
export function staffLineAt(staveY: number, clef: StaffClef, y: number): { readonly step: number; readonly y: number; readonly ledgers: readonly number[]; readonly far: number } {
  const line0 = staveY + STAVE_LINE0;
  const { top, bottom } = LINES[clef];
  const step = top - Math.round((y - line0) / STEP);
  return { step, ...headAt(line0, top, bottom, step), far: Math.max(0, line0 - y, y - line0 - STAFF_LINES) };
}

/** 기호가 붙은 음이 단 위·아래로 더 차지하는 높이 (맨 위·아래 줄에서). above·below는 그 음과 기둥만의 높이 */
function symbolRoom(symbols: StaffSymbols, above: number, below: number, top: number, bottom: number): { above: number; below: number } {
  let up = above;
  let down = below;
  // 점은 기둥 반대쪽에 붙지만 어느 쪽이든 넉넉히
  if (symbols.staccato) {
    up += 10;
    down += 10;
  }
  if (symbols.trill) up = Math.max(up, 0) + 26;
  for (const g of (symbols.graces ?? []).flat()) {
    const step = stepOf(g);
    // 꾸밈음은 기둥이 늘 위다 (작은 음표라 기둥도 짧다)
    up = Math.max(up, (step - top) * STEP + 28);
    down = Math.max(down, (bottom - step) * STEP + 8);
  }
  return { above: up, below: down };
}

/** 칸 하나(같은 자리에서 시작하는 음들)의 음표 모양 폭 (px, 배율 1). 앞에 붙는 꾸밈음과 물결선 자리도 든다 */
function shapeWidth(item: StaffItem): number {
  const base = item.base <= 1 ? 34 : item.base <= 2 ? 30 : item.base <= 4 ? 26 : 22;
  const graces = item.symbols?.graces?.length ?? 0;
  return base + item.dots * 6 + (graces > 0 ? 10 + graces * 17 : 0) + (item.symbols?.arpeggio ? 14 : 0);
}

/**
 * 임시표 하나가 차지하는 폭 (화음 머리마다 붙으면 옆으로 엇갈려 늘어선다).
 * 칸 폭 = 모양 폭 × COLUMN_SCALE + COLUMN_PAD. 셋 다 무작위 곡 수백 마디를 VexFlow로 그려 잰 최소 폭(칸마다 음·임시표·점 폭의 합,
 * getMinTotalWidth)보다 넓게, 가운데값으로 1.4배쯤 되게 맞춘 값이다 (화음 임시표는 엇갈려 늘어서 하나에 20px 넘게 먹는다)
 */
const ACCIDENTAL_WIDTH = 22;
const COLUMN_SCALE = 1.1;
const COLUMN_PAD = 6;

const accidentalCount = (item: StaffItem): number => (item.accidental ? 1 : 0) + (item.chord ?? []).filter((c) => c.accidental).length;

/**
 * 조표 자리 (px, 배율 1이 아니어도 같다). shown이 아니면 0.
 * 조표 하나에 올림·내림표 하나씩, 바뀐 마디는 지우는 제자리표도 (새 조표에 없는 앞 조표의 글자 수)
 */
/** 줄바꿈 배치에서 마디 i가 줄 첫 마디가 될 때 더 드는 조표 자리 (조표가 바뀐 마디는 이미 자리가 있다) */
export function keyLead(bars: readonly Pick<StaffBar, "fifths" | "showKey" | "cancelKey">[]): (i: number) => number {
  return (i) => {
    const bar = bars[i];
    return bar && !bar.showKey && bar.fifths !== 0 ? keyWidth(bar, true) : 0;
  };
}

export function keyWidth(bar: Pick<StaffBar, "fifths" | "cancelKey">, shown: boolean): number {
  if (!shown) return 0;
  const cancel = bar.cancelKey === undefined ? 0 : Math.sign(bar.cancelKey) !== Math.sign(bar.fifths) ? Math.abs(bar.cancelKey) : Math.max(0, Math.abs(bar.cancelKey) - Math.abs(bar.fifths));
  return 8 + (Math.abs(bar.fifths) + cancel) * 10;
}

/**
 * 마디마다 폭 (px). 모든 단·성부의 음 시작 자리를 합친 "칸"마다 폭을 센다: 칸 폭 = 그 칸에서 가장 넓은 음표 모양 +
 * 한 단에서 그 칸에 붙는 임시표 수(화음의 모든 머리, 성부 합)가 가장 많은 단의 임시표 자리. 둘째 성부 쉼표도 자리는 차지한다.
 * 여기에 박자표·조표 자리, 그리고 템포 글자 자리(tempo: 마디마다 그 마디에 적을 글자 폭 합)를 견준다
 */
export function barWidths(bars: readonly StaffBar[], rows: readonly (readonly StaffTrack[])[], zoom: number, tempo: readonly number[] = []): number[] {
  return bars.map((bar, i) => {
    const notes = barColumns(rows, i).reduce((sum, c) => sum + c.shape * COLUMN_SCALE + COLUMN_PAD + c.acc * ACCIDENTAL_WIDTH, 0) + 7;
    const fixed = 24 + (bar.showSig ? 26 : 0) + keyWidth(bar, bar.showKey);
    return Math.round(Math.max(64 * zoom, notes * zoom, tempo[i] ?? 0) + fixed);
  });
}

/** 마디 i의 칸들 (시간 순): 칸마다 가장 넓은 음표 모양 폭과, 임시표가 가장 많은 단의 임시표 수 */
export function barColumns(rows: readonly (readonly StaffTrack[])[], i: number): { at: number; shape: number; acc: number }[] {
  const cols = new Map<number, { shape: number; acc: number[] }>();
  rows.forEach((voices, r) => {
    for (const t of voices) {
      const m = t.measures[i];
      if (!m || m.fullRest) continue;
      for (const it of m.items) {
        const at = toFloat(it.start);
        let col = cols.get(at);
        if (!col) cols.set(at, (col = { shape: 0, acc: [] }));
        col.shape = Math.max(col.shape, shapeWidth(it));
        col.acc[r] = (col.acc[r] ?? 0) + accidentalCount(it);
      }
    }
  });
  return [...cols.entries()].sort((a, b) => a[0] - b[0]).map(([at, c]) => ({ at, shape: c.shape, acc: c.acc.reduce((m, a) => Math.max(m, a ?? 0), 0) }));
}

/** 마디 왼쪽 끝 자리 (px, 그림 칸 기준. 길이 = 마디 수 + 1, 마지막은 전체 폭) */
export function barOffsets(widths: readonly number[]): number[] {
  const out = [0];
  for (const w of widths) out.push(out[out.length - 1]! + w);
  return out;
}

/**
 * 마디마다 그릴 자리: 그림 칸 안 왼쪽 끝과 폭 (px). 한 줄로 이어 그리면 left = 마디 왼쪽 끝 자리(barOffsets),
 * 줄바꿈 배치면 그 마디가 든 줄 안의 자리다
 */
export interface BarPlace {
  readonly left: readonly number[];
  readonly width: readonly number[];
}

/** 한 줄로 이어 그리는 자리 (가로 스크롤) */
export function linePlace(widths: readonly number[]): BarPlace {
  return { left: barOffsets(widths).slice(0, widths.length), width: widths };
}

/** 줄바꿈 배치의 한 줄: 마디 [first, last] */
export interface StaffSystem {
  readonly first: number;
  readonly last: number;
}

export interface WrappedLayout extends BarPlace {
  readonly systems: readonly StaffSystem[];
  /** 마디 순서 → 줄 번호 */
  readonly systemOf: readonly number[];
  /** 가장 넓은 줄의 폭 (마디 하나가 줄 폭보다 넓으면 줄 폭보다 넓다) */
  readonly lineWidth: number;
}

/** 줄 끝을 맞추려고 마디를 늘리는 최대 배율. 이보다 더 늘려야 하면(마디가 적은 줄) 늘리지 않는다 */
const MAX_STRETCH = 1.8;

/**
 * 악보처럼 줄바꿈: 마디를 차례로 줄 폭(lineWidth)에 들어가는 만큼 한 줄에 넣는다. 한 마디가 줄 폭보다 넓으면 그 마디만 한 줄.
 * 마지막 줄이 아닌 줄은 마디 폭을 같은 비율로 늘려 줄 끝을 맞춘다 (MAX_STRETCH까지). breaks = 반드시 새 줄에서 시작할 마디 (인쇄 줄바꿈)
 */
export function wrapBars(rawWidths: readonly number[], lineWidth: number, lead: (i: number) => number = () => 0, breaks?: { has(i: number): boolean }): WrappedLayout {
  const systems: StaffSystem[] = [];
  let first = 0;
  let sum = 0;
  rawWidths.forEach((w, i) => {
    // 줄 첫 마디가 되면 조표를 다시 그릴 자리(lead)가 붙는다
    if (i > first && (sum + w > lineWidth || breaks?.has(i))) {
      systems.push({ first, last: i - 1 });
      first = i;
      sum = lead(i);
    }
    sum += w;
  });
  if (rawWidths.length > 0) systems.push({ first, last: rawWidths.length - 1 });
  const starts = new Set(systems.map((sys) => sys.first));
  const widths = rawWidths.map((w, i) => (starts.has(i) ? w + lead(i) : w));
  const left: number[] = [];
  const width: number[] = [];
  const systemOf: number[] = [];
  let widest = 0;
  systems.forEach((sys, k) => {
    const natural = widths.slice(sys.first, sys.last + 1);
    const total = natural.reduce((a, b) => a + b, 0);
    const lastLine = k === systems.length - 1;
    const scale = !lastLine && total > 0 && total < lineWidth && lineWidth / total <= MAX_STRETCH ? lineWidth / total : 1;
    let x = 0;
    natural.forEach((w, j) => {
      const i = sys.first + j;
      // 늘린 폭은 정수로, 반올림 오차는 줄 끝 마디가 받는다
      const end = j === natural.length - 1 && scale !== 1 ? lineWidth : Math.round(x + w * scale);
      left[i] = x;
      width[i] = end - x;
      systemOf[i] = k;
      x = end;
    });
    widest = Math.max(widest, x);
  });
  return { systems, left, width, systemOf, lineWidth: widest };
}

/**
 * 줄바꿈 배치에서 재생선을 따라 넘길 세로 자리 (안 넘기면 undefined).
 * 재생선이 다른 줄로 넘어가면(followed와 다르면) 그 줄이 (칸에 들어가면 다) 보이게, 같은 줄에 있는 동안은
 * 그 줄이 화면에서 완전히 사라졌을 때만 넘긴다. 줄이 칸보다 높을 때 아래 단을 보려고 내린 스크롤을 되돌리지 않게
 */
export function followSystem(spot: { readonly system: number; readonly top: number }, height: number, scrollTop: number, viewHeight: number, followed: number): number | undefined {
  const offscreen = spot.top + height <= scrollTop || spot.top >= scrollTop + viewHeight;
  const partly = spot.top < scrollTop || spot.top + Math.min(height, viewHeight) > scrollTop + viewHeight;
  return offscreen || (spot.system !== followed && partly) ? Math.max(0, spot.top - 4) : undefined;
}

/** 보이는 [left, left + width) 에 걸친 마디 [첫, 끝] (번호가 아니라 순서, 앞뒤 margin 마디 더). 마디가 없으면 undefined */
export function visibleBars(offsets: readonly number[], left: number, width: number, margin = 1): readonly [number, number] | undefined {
  const n = offsets.length - 1;
  if (n <= 0) return undefined;
  let first = 0;
  while (first < n - 1 && offsets[first + 1]! <= left) first++;
  let last = first;
  while (last < n - 1 && offsets[last + 1]! < left + width) last++;
  return [Math.max(0, first - margin), Math.min(n - 1, last + margin)];
}

/** 곡 시간(온음표 단위) → 마디 순서. 곡 밖이면 앞·뒤 끝 마디 */
export function barIndexAt(bars: readonly StaffBar[], at: number): number {
  let lo = 0;
  let hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (toFloat(bars[mid]!.start) <= at + 1e-9) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

/** 그린 마디 안의 시간 → x 자리 (그린 음표 자리). 시간 순 */
export type TimeAnchors = readonly { readonly at: number; readonly x: number }[];

/**
 * 마디 i 안의 (시간, x) 점들: 마디 시작(첫 음이 마디 시작에 있으면 그 음 자리)·그린 음 자리·마디 끝.
 * x는 시간 순으로 줄지 않고 마디 안에 머물게 맞춘다. 박자 밖이라 그리기용으로 맞춘 음이나 여러 단·성부가 섞이면
 * 늦은 음이 앞 음보다 왼쪽에 그려질 수 있어, 그대로 이으면 재생선이 뒤로 가고 누른 자리의 시간이 거꾸로 된다
 */
export function anchorLine(bars: readonly StaffBar[], place: BarPlace, anchors: ReadonlyMap<number, TimeAnchors>, i: number): { at: number; x: number }[] {
  const s = toFloat(bars[i]!.start);
  const x0 = place.left[i]!;
  const x1 = x0 + place.width[i]!;
  const inner = anchors.get(i) ?? [];
  const head = inner[0] && Math.abs(inner[0].at - s) < 1e-9 ? [] : [{ at: s, x: x0 }];
  const pts = [...head, ...inner, { at: toFloat(bars[i]!.end), x: x1 }];
  let prev = x0;
  return pts.map((p) => {
    const x = Math.min(x1, Math.max(prev, p.x));
    prev = x;
    return x === p.x ? p : { at: p.at, x };
  });
}

/**
 * 곡 시간 → x (px, 그림 칸 기준. 줄바꿈 배치면 그 마디가 든 줄 안의 x). 그린 마디면 음표 자리 사이를 잇고, 아직 안 그린 마디면 마디 폭 안에서 고르게 나눈다
 */
export function timeToX(bars: readonly StaffBar[], place: BarPlace, anchors: ReadonlyMap<number, TimeAnchors>, at: number): number {
  if (bars.length === 0) return 0;
  const i = barIndexAt(bars, at);
  const bar = bars[i]!;
  const s = toFloat(bar.start);
  const e = toFloat(bar.end);
  const right = place.left[i]! + place.width[i]!;
  const pts = anchorLine(bars, place, anchors, i);
  const t = Math.min(Math.max(at, s), e);
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]!;
    const b = pts[k + 1]!;
    if (t <= b.at + 1e-12) return b.at - a.at <= 1e-12 ? a.x : a.x + ((t - a.at) / (b.at - a.at)) * (b.x - a.x);
  }
  return right;
}

/**
 * x (px, 그림 칸 기준) → 곡 시간. timeToX를 거꾸로 (빈 곳을 누르면 그 자리로 커서).
 * range: 찾을 마디 [첫, 끝] (줄바꿈 배치에서 누른 줄의 마디). 없으면 모든 마디
 */
export function xToTime(bars: readonly StaffBar[], place: BarPlace, anchors: ReadonlyMap<number, TimeAnchors>, x: number, range?: readonly [number, number]): number {
  if (bars.length === 0) return 0;
  const [from, to] = range ?? [0, bars.length - 1];
  let i = from;
  while (i < to && place.left[i]! + place.width[i]! <= x) i++;
  const bar = bars[i]!;
  const pts = anchorLine(bars, place, anchors, i);
  const cx = Math.min(Math.max(x, pts[0]!.x), pts[pts.length - 1]!.x);
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]!;
    const b = pts[k + 1]!;
    if (cx <= b.x + 1e-9) return b.x - a.x <= 1e-9 ? a.at : a.at + ((cx - a.x) / (b.x - a.x)) * (b.at - a.at);
  }
  return toFloat(bar.end);
}
