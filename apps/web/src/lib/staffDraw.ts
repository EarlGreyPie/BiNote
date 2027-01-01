import { drumSeat, drumSeatKey, drumSeatStep, plainAccidental, spellingName, spellingStep, spellOf, staffTempoRuns, toFloat, trillAccidental, type DrumHead, type DrumSeat, type StaffAccidental, type StaffBar, type StaffClef, type StaffItem, type StaffTempoRun, type StaffTrack } from "@mmlce/core";
import { strokeFoldArrow } from "./foldView";
import type { StaffTab, StaffTabItem } from "./staffTab";
import { TAB_LINE_GAP, LABEL_LINE, labelGapOf, STAFF_CHORD_ROW, STAFF_FOLD_DROP, STAFF_FOLD_SIZE, STAFF_TOP, STAVE_LINE0, staffGeom, staffRowLabels, type BarPlace, type StaffGeom, type TimeAnchors } from "./staffLayout";
import { BAR_NUMBER_FONT, estimateTextWidth, placeTexts, runContinued, TEMPO_FONT, tempoTexts, TEXT_GAP, type StaffTempoMode, type TempoText } from "./staffTempo";
import { dimColor } from "./staffColor";
import { CHORD_MORE, pickStaffChords, STAFF_CHORD_GAP, type ChordLabel, type StaffChord } from "./chordRow";

/**
 * 오선보 그리기 (VexFlow, MIT). VexFlow는 오선보 보기를 처음 켤 때만 불러온다 (번들 따로, 꺼 두면 받지 않는다).
 * 보이는 마디만 SVG 하나에 그리고, 그린 음표 자리(시간 → x)와 누를 자리를 돌려준다
 */
export type VexFlowModule = typeof import("vexflow/bravura");

let loading: Promise<VexFlowModule> | undefined;

/** VexFlow와 악보 글꼴(Bravura·Academico, 둘 다 SIL OFL) 불러오기. 한 번만 받는다 */
export function loadVexFlow(): Promise<VexFlowModule> {
  loading ??= (async () => {
    const vf = await import("vexflow/bravura");
    // 글꼴이 다 오기 전에 그리면 음표 머리 자리가 틀어진다
    await Promise.allSettled([document.fonts.load("30px Bravura"), document.fonts.load("12px Academico")]);
    return vf;
  })();
  loading.catch(() => (loading = undefined));
  return loading;
}

/** 오선 한 단 (트랙 하나, 또는 큰보표의 위·아래 단) */
export interface StaffRow {
  /** 이름·색을 가져온 트랙 (큰보표는 악보의 첫 트랙) */
  readonly trackId: string;
  /** 단 이름 (큰보표 아래 단은 비운다) */
  readonly name: string;
  readonly color: string;
  readonly clef: StaffClef;
  /** 성부 (둘이면 첫째는 기둥 위, 둘째는 아래) */
  readonly voices: readonly StaffTrack[];
  /** 드럼보로 모은 단: 성부는 늘 둘이고(위·아래), 기둥 방향은 성부대로, 자리와 머리는 음마다 악기로 정한다 (drumSeat) */
  readonly drum?: true;
  /** 큰보표 위 단: 다음 단과 중괄호로 묶는다 */
  readonly braceDown?: boolean;
  /**
   * 음자리표 옥타브 표시. "8vb": 적은 음보다 한 옥타브 낮게 소리 난다 (기타는 음을 한 옥타브 높여 적었고, 모바일 샬루모는 MML 높이 그대로),
   * "8va": 한 옥타브 높게 소리 난다 (실로폰·오르골. 음은 MML 높이 그대로), "15ma": 두 옥타브 높게 (PC 바이올린)
   */
  readonly octave?: "8va" | "8vb" | "15ma";
  /** 큰보표: 이 단에 그린 트랙들 (트랙 색을 켜면 맨 앞 칸에 이름을 각자 색으로 적는다. 가온 도로 나눴으면 모두 위 단에) */
  readonly legend?: readonly { readonly trackId: string; readonly name: string; readonly color: string; readonly tag?: string }[];
  /** 이 단의 트랙을 맡은 연주자 이름표 (duoPlay.ts partTags). 단 이름 위에 적는다 */
  readonly tags?: readonly string[];
  /** 큰보표 위 단: 단을 트랙마다 정했는지(track), 가온 도로 나눴는지(pitch). 음 넣기가 커서를 그릴 단을 고를 때 쓴다 */
  readonly split?: "track" | "pitch";
  /** 현악기 트랙을 모은 단: MML 높이보다 올려 적은 반음 수 (첫 트랙을 따르므로 트랙마다 다시 세지 않는다) */
  readonly shift?: number;
  /** 페달 넣기로 밟은 구간 (곡 시간, 온음표 단위). 이 단 아래에 Ped.와 뗌 꺾쇠를 그린다. dim이면 손댄 기록이라 흐리게 */
  readonly pedal?: readonly StaffPedal[];
  /** 구간 8va·8vb (시작 순, 곡 시간). 8va는 단 위에, 8vb는 단 아래에 꺾쇠로 그린다. 음은 이미 옮겨 적었다 */
  readonly ottava?: readonly StaffOttavaMark[];
  /** 옥타브 표시를 그리지 못한 음 수 (함께 울리는 다른 음에 같은 표시가 없다) */
  /** 보기 정리로 실제와 다른 길이로 그린 음 수 (틈을 메운 음, 겹침을 정리한 음) */
  readonly tidied?: { readonly gaps: number; readonly overlaps: number };
  readonly ottavaMissed?: number;
  /** 이 단 아래에 붙이는 타브 단 (악보 인쇄에서만) */
  readonly tab?: StaffTab;
  /** 오선 없이 타브만 (tab이 있어야 한다). voices는 마디 폭을 셀 때만 쓴다 */
  readonly tabOnly?: boolean;
}

/** 옥타브 꺾쇠 하나 [from, to) */
export interface StaffOttavaMark {
  readonly mark: "8va" | "8vb";
  readonly from: number;
  readonly to: number;
}

/** 오선보 페달 구간 하나 [from, to) */
export interface StaffPedal {
  readonly from: number;
  readonly to: number;
  readonly dim: boolean;
  /** 타브에서 넣은 울리게 두기: Ped. 대신 "let ring" */
  readonly ring?: boolean;
}

export interface StaffInk {
  readonly text: string;
  readonly muted: string;
  /** 박자 밖이라 그리기용으로 맞춘 음 */
  readonly approx: string;
  /** 오선·마디선. 음표보다 옅게 그려 어두운 화면에서도 음표가 줄에 묻히지 않게 */
  readonly line: string;
  /** 바탕 (흐린 음은 이 색 쪽으로 섞는다) */
  readonly bg: string;
}

/** 글자(마디 번호·템포·화음 이름·단 이름) 글꼴. 화면은 기기 글꼴, 인쇄는 앱 글꼴을 넘겨 PDF에 같은 글꼴이 들어가게 한다 */
const TEXT_FONT = "sans-serif";

/** 그리기 선택 */
export interface StaffDrawOptions {
  /** 글자 글꼴 (없으면 sans-serif) */
  readonly font?: string;
  /** 줄바꿈 배치: 줄 첫 마디에 조표를 다시 그린다 (다장조가 아니면) */
  readonly repeatKey?: boolean;
  /** 음 id → 트랙 id (누른 음의 트랙. 큰보표는 트랙을 합쳐 그린다) */
  readonly trackOf?: ReadonlyMap<string, string>;
  /**
   * 트랙 색: 음 id → 그 음을 그릴 색 (바탕에서 보이게 다듬은 트랙 색). 있으면 음 머리마다 트랙 색으로 그리고,
   * 박자 밖 음은 다른 색 대신 흐리게 그린다. 없으면 모두 글자색
   */
  readonly noteColor?: (noteId: string) => string | undefined;
  /**
   * 다른 트랙 흐리게: 트랙 id와 그릴 색 → 실제 색 (고른 트랙은 그대로). 트랙 색을 꺼도 쓴다.
   * 음표 머리·기둥·꼬리·덧줄·빔·붙임줄·이음줄·쉼표(트랙 하나인 단)에 걸린다
   */
  readonly fade?: ((trackId: string, color: string) => string) | undefined;
  /** 경고 색으로 그릴 음 머리 (화음 병합에서 빠질 음). 트랙 색·흐리게보다 먼저다. 기둥·꼬리는 그대로 */
  readonly alert?: ((noteId: string) => string | undefined) | undefined;
  /** 접혀 나는 음 → 옮기는 반음 수 (foldView.ts). 음 머리 바깥쪽에 옮겨 나는 쪽을 가리키는 화살표를 그린다. geom도 같은 값으로 센 것이어야 자리가 있다 */
  readonly folds?: ReadonlyMap<string, number> | undefined;
  /** 단마다 자리 (staffGeom(rows)). 없으면 여기서 센다 */
  readonly geom?: StaffGeom;
  /** 화음 이름 줄: 이름 (곡 순서). geom도 chordRow로 센 것이어야 자리가 있다 */
  readonly chords?: readonly StaffChord[] | undefined;
  /**
   * 템포 보기: mode(처음 값 all), runs(곡 전체 묶음, 없으면 여기서 센다), texts(곡 전체 템포 글자, 없으면 여기서 센다).
   * 조각마다 다시 세지 않게 StaffView가 한 번 세어 넘긴다
   */
  readonly tempo?: { readonly mode: StaffTempoMode; readonly runs?: readonly StaffTempoRun[]; readonly texts?: readonly TempoText[] };
  /** 단은 자리만 잡고 그리지 않는다 (템포 줄은 그린다). 보이는 단부터 StaffDrawn.paintRow로 그린다. 음의 가로 자리는 모든 단을 함께 맞춘 것이라 언제 그려도 같다 */
  readonly lazy?: boolean;
}

/**
 * 음표 하나의 모든 부분(머리·기둥·꼬리·덧줄)에 같은 색을 준다.
 * VexFlow는 기둥·덧줄을 따로 그리며 기본색(검정)을 써서, 어두운 화면에서 기둥이 사라지고 덧줄이 안 보였다
 */
function inkNote(note: { setStyle(s: object): unknown; setStemStyle(s: object): unknown; setFlagStyle(s: object): unknown; setLedgerLineStyle(s: object): unknown }, color: string): void {
  const style = { fillStyle: color, strokeStyle: color };
  note.setStyle(style);
  note.setStemStyle(style);
  note.setFlagStyle(style);
  note.setLedgerLineStyle(style);
}

/**
 * 음에 붙은 기호 그리기 (기호로 묶어 보기): 스타카토 점·쐐기, 앞에 작게 쓰는 꾸밈음, tr, 트레몰로 빗금, 아르페지오 물결선.
 * 모두 음표에 딸린 부분이라 VexFlow가 임시표·점과 함께 자리를 잡는다. 색은 음표 기둥과 같게
 */
function addSymbols(vf: VexFlowModule, note: InstanceType<VexFlowModule["StaveNote"]>, item: StaffItem, clef: StaffClef, fifths: number, stemUp: boolean | undefined, color: string): void {
  const symbols = item.symbols;
  if (!symbols) return;
  const style = { fillStyle: color, strokeStyle: color };
  const { Articulation, GraceNote, GraceNoteGroup, ModifierPosition, Ornament, Stroke, Tremolo } = vf;
  if (symbols.graces) {
    const bars = Math.min(3, Math.max(1, symbols.graces.length));
    const graces = symbols.graces.map((column) => {
      const g = new GraceNote({
        keys: clef === "percussion" ? drumKeys(column.map((x) => drumSeat(item.drum, x.pitch))) : column.map((x) => pitchKey(x, clef, fifths)),
        duration: DURATION[bars === 1 ? 8 : bars === 2 ? 16 : 32]!,
        clef,
        // 하나뿐인 꾸밈음은 빗금 친 8분음표로 (짧은앞꾸밈음)
        slash: symbols.graces!.length === 1,
        stemDirection: 1,
      });
      if (clef !== "percussion")
        column.forEach((x, k) => {
          const acc = plainAccidental(spellOf(x, fifths), fifths);
          if (acc) g.addModifier(new vf.Accidental(acc).setStyle(style), k);
        });
      inkNote(g, color);
      return g;
    });
    const group = new GraceNoteGroup(graces, symbols.graceTied === true);
    if (graces.length > 1) group.beamNotes();
    group.setStyle(style);
    note.addModifier(group, 0);
  }
  if (symbols.arpeggio) {
    // 위로 치는 것은 물결선만, 아래로 치는 것은 아래 화살표 (악보 관례). VexFlow의 ROLL_UP이 화살표를 아래에 그린다
    const stroke = new Stroke(symbols.arpeggio === "down" ? Stroke.Type.ROLL_UP : Stroke.Type.ARPEGGIO_DIRECTIONLESS, { allVoices: true });
    // 음이 하나뿐인 단(트랙마다 따로 그릴 때)에서는 물결이 한 칸이라 알아보기 어렵다: 머리 위아래로 늘려 그린다
    if ((item.chord?.length ?? 0) === 0) {
      const draw = stroke.draw.bind(stroke);
      stroke.draw = () => {
        const ys = note.getYs();
        note.setYs([ys[0]! - 8, ys[0]! + 8]);
        draw();
        note.setYs(ys);
      };
    }
    note.addModifier(stroke.setStyle(style), 0);
  }
  if (symbols.staccato) {
    const dot = new Articulation(symbols.staccato === "wedge" ? "av" : "a.");
    // 기둥 반대쪽 (머리 쪽)
    const up = stemUp ?? note.getStemDirection() === 1;
    dot.setPosition(up ? ModifierPosition.BELOW : ModifierPosition.ABOVE);
    note.addModifier(dot.setStyle(style), 0);
  }
  if (symbols.trill && symbols.trillOn !== undefined) {
    const tr = new Ornament("tr");
    const acc = clef === "percussion" ? undefined : trillAccidental(symbols.trillOn, symbols.trill, fifths, symbols.trillName);
    if (acc) tr.setUpperAccidental(acc);
    note.addModifier(tr.setStyle(style), 0);
  }
  if (symbols.tremolo) {
    // 음표 꼬리가 이미 나타내는 만큼은 뺀다 (8분음표에 16분 트레몰로 = 빗금 하나)
    const flags = item.base >= 8 ? Math.log2(item.base) - 2 : 0;
    note.addModifier(new Tremolo(Math.max(1, symbols.tremolo - flags)).setStyle(style), 0);
  }
}

/** SMuFL pictChokeCymbal (VexFlow가 이름을 내보내지 않아 글자로 적는다) */
const CHOKE = "\uE805";

/** 드럼보에서 머리 모양만으로 모자란 표시: 스네어 고스트의 괄호, 열린 하이햇의 ○, 크래시 초크 */
function addDrumMarks(vf: VexFlowModule, note: InstanceType<VexFlowModule["StaveNote"]>, item: StaffItem, color: string): void {
  const style = { fillStyle: color, strokeStyle: color };
  const { Articulation, ModifierPosition, Parenthesis } = vf;
  drumHeads(item)?.forEach(({ seat }, k) => {
    if (seat.head === "ghost") for (const side of [ModifierPosition.LEFT, ModifierPosition.RIGHT]) note.addModifier(new Parenthesis(side).setStyle(style), k);
    // 붙임줄로 이어 받은 조각에는 다시 적지 않는다
    if (seat.mark && !item.tiedIn) note.addModifier(new Articulation(seat.mark === "open" ? "ah" : CHOKE).setPosition(ModifierPosition.ABOVE).setStyle(style), k);
  });
}

/** 누를 자리. 화음은 머리마다 하나씩 (겹치면 가운데가 가장 가까운 것) */
export interface StaffHit {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  /** 음표 머리의 왼쪽 끝. x0은 꾸밈음과 아르페지오 물결선까지 들어 머리보다 한참 앞일 수 있다 */
  readonly headX?: number;
  /** 머리 가운데 높이. 기둥과 꼬리까지 든 자리(화음의 대표 자리)에는 없다 */
  readonly headY?: number;
  readonly trackId: string;
  readonly noteId: string;
}

/** 그린 글자 상자 (그림 칸 자리) */
export interface StaffTextBox {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** 그린 화음 이름의 자리 (올려 두면 화음 음) */
export interface StaffChordHit extends StaffTextBox {
  readonly label: ChordLabel;
}

/** 템포 묶음 표시를 누를 자리 (그림 칸 자리). run = 곡 전체 묶음 순서 */
export interface StaffRunHit extends StaffTextBox {
  readonly run: number;
}

export interface StaffDrawn {
  /** 마디 순서 → 그 마디 음표 자리 (그림 칸 x) */
  readonly anchors: Map<number, TimeAnchors>;
  readonly hits: readonly StaffHit[];
  /** 템포 묶음 표시 (누르면 템포 목록) */
  readonly runHits: StaffRunHit[];
  /** 그린 화음 이름 */
  readonly chordHits: StaffChordHit[];
  /** 그린 템포·마디 번호·셈여림 글자 상자 (겹침 검사용). line = 같은 줄끼리 (템포 줄은 -1, 셈여림은 단 순서) */
  readonly texts: (StaffTextBox & { readonly line: number; readonly text: string })[];
  /** 어림한 폭이 VexFlow 최소 폭보다 좁았던 마디 순서 (점검용) */
  readonly tight: number[];
  /** 아직 그리지 않은 단 순서 (lazy일 때만. 그동안 hits는 머리 자리로 어림한 것이고, 그리면 정확한 것으로 바뀐다) */
  readonly rest: ReadonlySet<number>;
  /** rest에 있는 단 하나를 그린다. yield마다 멈출 수 있지만, 시작했으면 끝까지 돌려야 한다 */
  readonly paintRow: (row: number) => Generator<void, void>;
}

let measurer: CanvasRenderingContext2D | null | undefined;
/** 글자 폭 (px). size는 VexFlow setFont처럼 pt 단위. 캔버스로 잰다 (없으면 어림) */
export function textWidth(text: string, size: number, weight = "bold", style = "normal", family = "sans-serif"): number {
  if (measurer === undefined) measurer = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!measurer) return estimateTextWidth(text, size);
  measurer.font = `${style} ${weight} ${size}pt ${family}`;
  return Math.ceil(measurer.measureText(text).width);
}

/** 템포 글자 바닥선 (맨 위 단 위) */
const TEMPO_BASE = STAFF_TOP - 6;

const DURATION: Record<number, string> = { 1: "w", 2: "h", 4: "q", 8: "8", 16: "16", 32: "32", 64: "64" };

/** 음자리표마다 쉼표 자리: 가운데 줄, 첫째 성부, 둘째 성부 */
const REST_KEYS: Readonly<Record<StaffClef, readonly [string, string, string]>> = {
  treble: ["b/4", "d/5", "f/4"],
  percussion: ["b/4", "d/5", "f/4"],
  bass: ["d/3", "f/3", "a/2"],
  alto: ["c/4", "e/4", "g/3"],
  tenor: ["a/3", "c/4", "e/3"],
};

/** 쉼표를 둘 줄: 오선 가운데, 성부가 둘이면 첫째는 위·둘째는 아래로 비켜 둔다 */
function restKey(clef: StaffClef, voice = 0, count = 1): string {
  const [middle, up, down] = REST_KEYS[clef];
  return count > 1 ? (voice === 0 ? up : down) : middle;
}

function pitchKey(note: { readonly pitch: number; readonly name?: string }, clef: StaffClef, fifths: number): string {
  // 타악기 단은 음높이 없이 가운데 줄에
  if (clef === "percussion") return "b/4";
  const p = spellOf(note, fifths);
  return `${spellingName(p)}/${p.octave}`;
}

/** 조표 → VexFlow 조 이름 (장조) */
const KEY_NAMES: Readonly<Record<number, string>> = { [-7]: "Cb", [-6]: "Gb", [-5]: "Db", [-4]: "Ab", [-3]: "Eb", [-2]: "Bb", [-1]: "F", 0: "C", 1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#" };

export function keyName(fifths: number): string {
  return KEY_NAMES[fifths] ?? "C";
}

/** 드럼보 머리 → VexFlow 머리 종류 (괄호는 따로 붙인다) */
const DRUM_HEADS: Readonly<Record<DrumHead, string>> = { normal: "", ghost: "", x: "/X", slash: "/SF", diamond: "/H" };

/** 드럼보 자리 → VexFlow 음 이름. 드럼보가 아닌 타악기 단은 가운데 줄 하나 */
function drumKeys(seats: readonly (DrumSeat | undefined)[]): string[] {
  const keys = seats.map((s) => (s ? `${s.step}/${s.octave}${DRUM_HEADS[s.head]}` : "b/4"));
  return [...new Set(keys)];
}

/** 드럼보 음표의 머리들 (낮은 자리부터). 같은 자리·같은 모양으로 겹친 음은 머리 하나에 모으고 앞 음이 그 머리의 주인이다. 드럼보가 아니면 undefined */
export function drumHeads(item: StaffItem): { readonly seat: DrumSeat; readonly ids: readonly string[] }[] | undefined {
  if (item.drum === undefined || item.pitch === undefined || item.noteId === undefined) return undefined;
  const out = new Map<string, { seat: DrumSeat; ids: string[] }>();
  for (const n of [{ pitch: item.pitch, noteId: item.noteId, drum: item.drum }, ...(item.chord ?? [])]) {
    const seat = drumSeat(n.drum, n.pitch);
    if (!seat) continue;
    const was = out.get(drumSeatKey(seat));
    if (was) was.ids.push(n.noteId);
    else out.set(drumSeatKey(seat), { seat, ids: [n.noteId] });
  }
  return [...out.values()].sort((a, b) => drumSeatStep(a.seat) - drumSeatStep(b.seat));
}

interface PitchHead {
  readonly pitch: number;
  readonly name?: string;
  readonly accidental?: StaffAccidental;
  readonly noteId?: string;
}
/** 화음 머리의 차례: 낮은 음부터. 이름을 따로 정한 음이 있으면 오선 자리 차례로 (낮은 파𝄪과 솔♭은 높이와 자리가 엇갈린다) */
function pitchHeads(item: StaffItem): PitchHead[] {
  const heads: PitchHead[] = [{ ...item, pitch: item.pitch! }, ...(item.chord ?? [])];
  const named = heads.length > 1 && heads.some((h) => h.name !== undefined);
  return heads.sort((a, b) => (named ? spellingStep(spellOf(a, 0)) - spellingStep(spellOf(b, 0)) : 0) || a.pitch - b.pitch);
}

/** 음표 머리들 (낮은 음부터). 화음이면 여러 개, 임시표·음 id는 같은 순서로. 머리 자리는 정한 이름, 없으면 마디의 조표로 적은 글자 */
function headsOf(item: StaffItem, clef: StaffClef, voice: number, count: number, fifths: number): { keys: string[]; accidentals: (StaffAccidental | undefined)[]; ids: (string | undefined)[] } {
  if (item.pitch === undefined) return { keys: [restKey(clef, voice, count)], accidentals: [undefined], ids: [undefined] };
  const drums = drumHeads(item);
  if (drums) return { keys: drums.map((h) => `${h.seat.step}/${h.seat.octave}${DRUM_HEADS[h.seat.head]}`), accidentals: drums.map(() => undefined), ids: drums.map((h) => h.ids[0]) };
  if (clef === "percussion") return { keys: ["b/4"], accidentals: [undefined], ids: [item.noteId] };
  const heads = pitchHeads(item);
  return { keys: heads.map((h) => pitchKey(h, clef, fifths)), accidentals: heads.map((h) => h.accidental), ids: heads.map((h) => h.noteId) };
}

/** 모두 같은 색이면 그 색, 섞이면 undefined */
const sameColor = (colors: readonly string[]): string | undefined => (colors.length > 0 && colors.every((c) => c === colors[0]) ? colors[0] : undefined);

/** VexFlow 음표 중 이음줄 끝 자리를 셀 때 쓰는 부분 */
interface SlurNote {
  getStemDirection(): number;
  getStemExtents(): { topY: number; baseY: number };
  getNoteHeadBeginX(): number;
  getNoteHeadEndX(): number;
  checkStave(): { getTieStartX(): number; getTieEndX(): number };
}

/**
 * 이음줄 곡선 하나 (first 음부터 last 음까지). side 1 = 음 아래, -1 = 음 위.
 * 한쪽이 이어지면(fromX·toX) 그 x까지 반쪽으로 늘인다 (그린 범위·줄 끝, 또는 다른 단·성부로 넘어가는 곳)
 */
function drawSlur(
  ctx: { beginPath(): unknown; moveTo(x: number, y: number): unknown; bezierCurveTo(a: number, b: number, c: number, d: number, e: number, f: number): unknown; closePath(): unknown; fill(): unknown; save(): unknown; restore(): unknown; setFillStyle(s: string): unknown; setStrokeStyle(s: string): unknown },
  first: SlurNote,
  last: SlurNote,
  ends: { readonly fromX: number | undefined; readonly toX: number | undefined },
  side: 1 | -1,
  color: string,
): void {
  // 끝마다 y: 기둥 반대쪽(머리 쪽)이면 머리 바로 밖, 기둥 쪽이면 기둥 끝 밖
  const end = (n: SlurNote) => {
    const ext = n.getStemExtents();
    const headSide = n.getStemDirection() === side;
    return { x: (n.getNoteHeadBeginX() + n.getNoteHeadEndX()) / 2, y: headSide ? ext.baseY + side * 7 : ext.topY + side * 4 };
  };
  const a = end(first);
  const b = end(last);
  const x0 = ends.fromX ?? a.x;
  const x1 = ends.toX ?? b.x;
  if (x1 - x0 < 4) return;
  const y0 = a.y;
  const y1 = b.y;
  // 길수록 조금 더 휘게 (끝없이 높아지지 않게)
  const h = Math.min(22, 6 + (x1 - x0) * 0.08);
  const dx = (x1 - x0) / 4;
  ctx.save();
  ctx.setFillStyle(color);
  ctx.setStrokeStyle(color);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.bezierCurveTo(x0 + dx, y0 + side * h, x1 - dx, y1 + side * h, x1, y1);
  // 가운데가 두툼한 초승달 모양으로 되돌아온다
  ctx.bezierCurveTo(x1 - dx, y1 + side * (h - 2), x0 + dx, y0 + side * (h - 2), x0, y0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 계속 울리는 음 뒤의 짧은 곡선 (붙임줄처럼 생겼지만 다음 음에 닿지 않는다). side 1 = 아래로 휨, -1 = 위로 휨 */
function drawRing(ctx: Parameters<typeof drawSlur>[0], x: number, y: number, side: 1 | -1, color: string): void {
  const w = 13;
  ctx.save();
  ctx.setFillStyle(color);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + w / 4, y + side * 5, x + (w * 3) / 4, y + side * 5, x + w, y);
  ctx.bezierCurveTo(x + (w * 3) / 4, y + side * 3.2, x + w / 4, y + side * 3.2, x, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 음표 머리마다 견줄 값 (headsOf와 같은 차례: 낮은 음부터). 음 높이, 드럼보는 자리와 모양. 타악기 단은 머리 하나 */
function headPitches(item: StaffItem, clef: StaffClef): (number | string)[] {
  if (item.pitch === undefined) return [];
  const drums = drumHeads(item);
  if (drums) return drums.map((h) => drumSeatKey(h.seat));
  if (clef === "percussion") return [item.pitch];
  return pitchHeads(item).map((h) => h.pitch);
}

/**
 * 붙임줄로 이을 머리 번호 (앞 음표·뒤 음표, 같은 수). 같은 높이 머리끼리만 잇는다.
 * 드럼보가 아닌 타악기 단은 머리가 하나씩이라 그대로 잇는다. 같은 높이가 하나도 없으면 undefined (반쪽만 그린다)
 */
export function tieIndexes(a: StaffItem, b: StaffItem, clef: StaffClef): { first: number[]; last: number[] } | undefined {
  const pa = headPitches(a, clef);
  const pb = headPitches(b, clef);
  if (clef === "percussion" && a.drum === undefined) return pa.length > 0 && pb.length > 0 ? { first: [0], last: [0] } : undefined;
  const first: number[] = [];
  const last: number[] = [];
  pa.forEach((p, k) => {
    const j = pb.indexOf(p);
    if (j >= 0 && !last.includes(j)) {
      first.push(k);
      last.push(j);
    }
  });
  return first.length > 0 ? { first, last } : undefined;
}

/**
 * 이 마디 앞에 조표를 그리는가. 조표가 바뀐 마디(다장조로 바뀌면 제자리표만), 곡 첫 마디(다장조가 아니면),
 * 줄바꿈 배치의 줄 첫 마디(다장조가 아니면)
 */
export function keyShown(bar: Pick<StaffBar, "fifths" | "showKey">, lineStart: boolean): boolean {
  return bar.showKey || (lineStart && bar.fifths !== 0);
}

/** 타브 숫자 글자 크기 (pt). VexFlow 기본 9pt는 줄여 인쇄하면 작다 */
const TAB_FONT = 11;
/** 음표 머리 가운데 (4분음표 머리 폭의 반). 숫자와 기둥을 위 오선의 머리와 맞춘다 */
const TAB_HEAD = 6;

/** 2분음표의 기둥 길이 (다른 음은 VexFlow 기본 35) */
const TAB_HALF_STEM = 17;

/** 맨 윗줄이 line0에 오는 타브 단 */
function tabStave(vf: VexFlowModule, x: number, line0: number, width: number, lines: number): InstanceType<VexFlowModule["TabStave"]> {
  // Stave는 맨 윗줄 위로 네 칸을 띄운다
  return new vf.TabStave(x, line0 - TAB_LINE_GAP * 4, width, { numLines: lines, spacingBetweenLinesPx: TAB_LINE_GAP });
}

/** 줄 수에 맞춰 타브 단 가운데에 놓이는 쉼표 자리 (VexFlow 음 이름. 높은음자리표 맨 아랫줄 e/4 = 1번 줄) */
function tabRestKey(lines: number): string {
  const step = Math.round((5 - (lines - 1) / 2 - 1) * 2) + 2;
  return `${"cdefgab"[((step % 7) + 7) % 7]}/${4 + Math.floor(step / 7)}`;
}

/**
 * 타브 단 한 마디의 성부. 쉼표와 이어 받은 조각은 자리만 차지한다 (위 오선에 리듬이 있다).
 * 기둥을 그리는 마디(타브만 인쇄)는 숫자 아래에 기둥·꼬리·묶음 줄을 그리고 쉼표도 적는다
 */
function tabVoices(
  vf: VexFlowModule,
  stave: InstanceType<VexFlowModule["Stave"]>,
  measure: StaffTab["measures"][number],
  bar: StaffBar,
  look: { readonly ink: StaffInk; readonly font: string; readonly color: (id: string | undefined) => string; readonly beat: InstanceType<VexFlowModule["Fraction"]> },
): { readonly voices: InstanceType<VexFlowModule["Voice"]>[]; readonly times: () => [number, number][]; readonly draw: (ctx: ReturnType<InstanceType<VexFlowModule["Renderer"]>["getContext"]>) => void } {
  const { ink } = look;
  const lines = stave.getNumLines();
  const made = measure.voices.map((items) => {
    const notes = items.map(({ item, marks }: StaffTabItem) => {
      const shape = { duration: DURATION[item.base]!, dots: item.dots };
      const color = item.approx ? ink.approx : ink.text;
      const style = { fillStyle: color, strokeStyle: color };
      if (item.rest) {
        if (!measure.stems) return new vf.GhostNote(shape).setStave(stave);
        const rest = new vf.StaveNote({ ...shape, keys: [tabRestKey(lines)], duration: shape.duration + "r" });
        for (let d = 0; d < item.dots; d++) vf.Dot.buildAndAttach([rest], { all: true });
        rest.setStyle(style);
        rest.setStave(stave);
        return rest;
      }
      if (marks.length === 0 && !measure.stems) return new vf.GhostNote(shape).setStave(stave);
      // 이어 받은 조각은 숫자 없이 기둥만: 자리가 하나도 없으면 VexFlow가 그리지 못해 맨 아랫줄에 빈 글자를 둔다
      const positions = marks.length > 0 ? marks.map((m) => ({ str: m.string, fret: m.text })) : [{ str: lines, fret: "" }];
      const note = new vf.TabNote({ ...shape, positions, stemDirection: -1 }, measure.stems && item.base > 1);
      note.renderOptions.drawDots = false;
      // 음 머리가 없어 2분음표와 4분음표가 같아 보인다: 2분음표는 기둥을 반만
      if (item.base === 2) note.setStemLength(TAB_HALF_STEM);
      note.setWidth(Math.max(TAB_HEAD * 2, ...marks.map((m) => textWidth(m.text, TAB_FONT, "600", "normal", look.font))));
      note.setStyle(style);
      const cx = () => note.getAbsoluteX() + TAB_HEAD;
      note.getStemX = cx;
      // 숫자는 직접 쓴다: 줄을 지운 자리에, 트랙 색을 켜면 음마다 제 색으로
      (note as unknown as { drawPositions(): void }).drawPositions = () => {
        const ctx = note.checkContext();
        ctx.save();
        ctx.setFont(look.font, TAB_FONT, "600");
        for (const m of marks) {
          const w = textWidth(m.text, TAB_FONT, "600", "normal", look.font);
          const y = stave.getYForLine(m.string - 1);
          // 긴 글자("3<15>")가 마디 첫 음이면 마디선을 덮지 않게 오른쪽으로 민다
          const x = Math.max(cx() - w / 2, stave.getX() + 4);
          ctx.setFillStyle(ink.bg);
          ctx.fillRect(x - 1.5, y - 5, w + 3, 10);
          ctx.setFillStyle(item.approx ? ink.approx : look.color(m.noteId));
          ctx.fillText(m.text, x, y + TAB_FONT * 0.48);
        }
        // 점은 기둥 옆에
        if (measure.stems && item.dots > 0) {
          ctx.setFillStyle(color);
          for (let d = 0; d < item.dots; d++) ctx.fillText(".", cx() + 4 + d * 5, stave.getYForLine(lines - 1) + (item.base > 1 ? 24 : 16));
        }
        ctx.restore();
      };
      note.setStave(stave);
      return note;
    });
    const groups = new Map<number, { notes: (typeof notes)[number][]; num: number; occupied: number }>();
    items.forEach(({ item }, k) => {
      if (!item.tuplet) return;
      const g = groups.get(item.tuplet.group) ?? { notes: [], num: item.tuplet.num, occupied: item.tuplet.occupied };
      g.notes.push(notes[k]!);
      groups.set(item.tuplet.group, g);
    });
    const tuplets = [...groups.values()].map((g) => new vf.Tuplet(g.notes, { numNotes: g.num, notesOccupied: g.occupied, bracketed: true, ratioed: false, location: -1 }));
    const voice = new vf.Voice({ numBeats: bar.beats, beatValue: bar.unit }).setMode(vf.Voice.Mode.SOFT);
    voice.addTickables(notes);
    return { items, notes, tuplets, voice };
  });
  return {
    voices: made.map((m) => m.voice),
    /** 시간 → x (폭을 맞춘 뒤) */
    times: () => made.flatMap(({ items, notes }) => items.map(({ item }, k): [number, number] => [toFloat(item.start), notes[k]!.getAbsoluteX()])),
    draw(ctx) {
      const style = { fillStyle: ink.text, strokeStyle: ink.text };
      for (const { notes, tuplets, voice } of made) {
        const beams = measure.stems ? vf.Beam.generateBeams(notes, { groups: [look.beat], stemDirection: -1, flatBeams: true }) : [];
        voice.draw(ctx, stave);
        for (const b of beams) b.setStyle(style).setContext(ctx).draw();
        if (measure.stems) for (const tp of tuplets) tp.setStyle(style).setContext(ctx).draw();
      }
    },
  };
}

/**
 * [first, last] 마디를 host 안에 그린다 (host는 place.left[first] 자리에 놓인 칸). 앞 그림은 지운다.
 * place는 staffLayout에서 정한 마디 자리·폭 (한 줄 또는 줄바꿈한 줄 안). 돌려주는 자리도 place 기준
 */
export function drawStaff(...args: Parameters<typeof drawStaffSteps>): StaffDrawn {
  const steps = drawStaffSteps(...args);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** drawStaff를 나눠 그린다: 단 하나를 만들거나 그릴 때마다 멈출 수 있다 (화면 밖 줄을 재생을 끊지 않고 미리 그릴 때) */
export function* drawStaffSteps(
  vf: VexFlowModule,
  host: HTMLElement,
  bars: readonly StaffBar[],
  place: BarPlace,
  rows: readonly StaffRow[],
  range: readonly [number, number],
  ink: StaffInk,
  options: StaffDrawOptions = {},
): Generator<void, StaffDrawn> {
  const { Renderer, Stave, StaveNote, Voice, Formatter, Beam, Tuplet, StaveTie, Accidental, Dot, Fraction } = vf;
  const { repeatKey = false, trackOf, noteColor, fade, alert } = options;
  const font = options.font ?? TEXT_FONT;
  const labelWidth = (text: string, size: number, weight = "bold", style = "normal") => textWidth(text, size, weight, style, font);
  const geom = options.geom ?? staffGeom(rows, options.noteColor !== undefined);
  /** 음 머리 색 (트랙 색을 끄면 글자색) */
  const headColor = (id: string | undefined) => (noteColor && id !== undefined ? noteColor(id) : undefined) ?? ink.text;
  host.replaceChildren();
  const [first, last] = range;
  const left = place.left[first]!;
  const width = place.left[last]! + place.width[last]! - left + 2;
  const height = geom.height;
  const renderer = new Renderer(host as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const ctx = renderer.getContext();
  ctx.setFillStyle(ink.text);
  ctx.setStrokeStyle(ink.text);

  const anchors = new Map<number, TimeAnchors>();
  /** 그리는 일 (차례대로). row = 단 순서, 템포 줄은 -1. 자리를 다 잡은 뒤에 하므로 단마다 따로 그릴 수 있다 */
  const ops: { readonly row: number; readonly run: () => void }[] = [];
  const paint = (row: number, run: () => void) => void ops.push({ row, run });
  /** 음표마다 누를 자리 (마디, 단·성부 차례) */
  const spots: StaffHit[][] = [];
  const runHits: StaffRunHit[] = [];
  const chordHits: StaffChordHit[] = [];
  const tight: number[] = [];
  const texts: (StaffTextBox & { line: number; text: string })[] = [];
  /** 셈여림 (단마다 한 줄에 모아 겹치지 않게 놓는다): 원래 x(그림 칸), 글자, 마디 */
  const dynamics = rows.map(() => [] as { x: number; text: string; bar: number }[]);
  // 단마다 성부마다 (붙임줄을 마디 너머로 잇는다)
  const lanes = rows.flatMap((row, r) => (row.tabOnly ? [] : row.voices).map((view, v) => ({ r, v, count: row.voices.length, view, clef: row.clef, trackId: row.trackId })));
  const drawn = lanes.map(() => new Map<StaffItem, InstanceType<typeof StaveNote>>());
  /** 음표마다 기둥·꼬리·붙임줄 색 (머리가 모두 한 트랙이면 그 색, 섞이면 글자색) */
  const bodyColor = new Map<object, string>();

  /** 음표 하나의 누를 자리를 spot에 새로 적는다. box = 음표 상자 (그림 칸) */
  const noteSpots = (spot: StaffHit[], note: InstanceType<typeof StaveNote>, item: StaffItem, li: number, count: number, i: number, headX: number, box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }) => {
    const lane = lanes[li]!;
    const x0 = box.x + left - 2;
    const x1 = box.x + box.w + left + 2;
    const hit = (y0: number, y1: number, id: string, headY?: number) => spot.push({ x0, x1, headX, ...(headY === undefined ? {} : { headY }), y0, y1, trackId: trackOf?.get(id) ?? lane.trackId, noteId: id });
    spot.length = 0;
    // 화음은 머리마다 누를 자리 (그 음의 트랙으로 간다). 머리 높이 둘레 반 칸씩
    const drums = drumHeads(item);
    if (drums) {
      // 드럼보: 머리마다. 한 머리에 겹친 음도 모두 누를 자리가 있다 (앞 트랙이 먼저, 선택한 트랙이면 그 음)
      const ys = note.getYs();
      drums.forEach((h, k) => h.ids.forEach((id) => hit(ys[k]! - 6, ys[k]! + 6, id)));
    } else if (item.chord?.length && lane.clef !== "percussion") {
      const ids = headsOf(item, lane.clef, lane.v, lane.count, bars[i]!.fifths).ids;
      note.getYs().forEach((y, k) => {
        const id = ids[k];
        if (id !== undefined) hit(y - 6, y + 6, id, y);
      });
    }
    // 기둥·꼬리 쪽을 누르면 대표 음
    hit(box.y - 2, box.y + box.h + 2, item.noteId!, spot.length === 0 ? note.getYs()[0] : undefined);
  };

  for (let i = first; i <= last; i++) {
    const bar = bars[i]!;
    const x = place.left[i]! - left;
    const w = place.width[i]!;
    const voices: InstanceType<typeof Voice>[] = [];
    const staves: InstanceType<typeof Stave>[] = [];
    const perLane: { lane: number; voice: InstanceType<typeof Voice>; notes: InstanceType<typeof StaveNote>[]; items: readonly StaffItem[]; tuplets: InstanceType<typeof Tuplet>[]; count: number }[] = [];
    const beat = bar.unit === 8 && bar.beats > 3 && bar.beats % 3 === 0 ? new Fraction(3, 8) : new Fraction(1, bar.unit);
    /** 타브 단 (단 순서 → 그 단 아래의 타브) */
    const tabStaves = new Map<number, InstanceType<typeof Stave>>();
    const signed = (stave: InstanceType<typeof Stave>) => {
      if (bar.showSig) stave.addTimeSignature(`${(bar.shownSig ?? bar).beats}/${(bar.shownSig ?? bar).unit}`);
    };
    const inked = (stave: InstanceType<typeof Stave>) => {
      // 줄은 옅게, 조표·박자표는 음표 색으로
      stave.setStyle({ strokeStyle: ink.line, fillStyle: ink.line });
      for (const category of [vf.TimeSignature.CATEGORY, vf.KeySignature.CATEGORY]) {
        for (const mod of stave.getModifiers(vf.StaveModifierPosition.BEGIN, category)) mod.setStyle({ fillStyle: ink.text, strokeStyle: ink.text });
      }
      stave.setContext(ctx);
    };
    rows.forEach((row, r) => {
      if (row.tab) {
        const tab = tabStave(vf, x, geom.tabY![r]!, w, row.tab.lines);
        if (row.tabOnly) signed(tab);
        inked(tab);
        paint(r, () => void tab.drawWithStyle());
        tabStaves.set(r, tab);
        if (row.tabOnly) return void staves.push(tab);
      }
      const stave = new Stave(x, geom.staveY[r]!, w);
      // 음자리표는 맨 앞 칸에만 그리므로, 조표를 놓을 줄은 음자리표를 따로 알려 준다 (알리지 않으면 늘 높은음자리표 자리에 그린다)
      stave.getClef = () => row.clef;
      // 타악기 단은 음높이가 없어 조표를 그리지 않는다
      if (rows[r]!.clef !== "percussion" && keyShown(bar, repeatKey && i === first)) {
        stave.addKeySignature(keyName(bar.fifths), bar.showKey && bar.cancelKey !== undefined ? keyName(bar.cancelKey) : undefined);
      }
      signed(stave);
      inked(stave);
      paint(r, () => void stave.drawWithStyle());
      staves.push(stave);
    });
    /** 단마다 이 마디에 소리가 있는 성부 수 */
    const sounding = rows.map(() => 0);
    for (const lane of lanes) {
      const m = lane.view.measures[i];
      if (m && !m.fullRest && m.items.length > 0) sounding[lane.r]!++;
    }
    yield;
    for (const [li, lane] of lanes.entries()) {
      const stave = staves[lane.r]!;
      const m = lane.view.measures[i];
      const { clef, v } = lane;
      const vexClef = clef === "percussion" ? "percussion" : clef;
      const items = m && !m.fullRest ? m.items : [];
      // 이 마디에서 소리 나는 성부가 하나면 그 성부를 한 성부처럼 (기둥 자동, 쉼표 가운데). 둘이면 첫째 기둥 위·둘째 아래
      const count = sounding[lane.r]! > 1 ? lane.count : 1;
      // 쉬는 성부는 그리지 않는다. 단 전체가 쉬면 첫 성부만 온쉼표 (다른 성부 음과 겹치지 않게)
      if (items.length === 0 && (v > 0 || sounding[lane.r]! > 0)) continue;
      const drum = rows[lane.r]!.drum === true;
      // 드럼보는 한쪽 성부만 있어도 기둥 방향이 악기를 알려 주므로 그대로 둔다
      const stem = count > 1 || drum ? { stemDirection: v === 0 ? 1 : -1 } : { autoStem: true };
      const notes = items.map((item) => {
        const heads = headsOf(item, clef, v, count, bar.fifths);
        const note = new StaveNote({ keys: heads.keys, duration: DURATION[item.base] + (item.rest ? "r" : ""), dots: item.dots, clef: vexClef, ...stem });
        // 점은 하나씩 붙는다 (겹점음표는 두 번)
        for (let d = 0; d < item.dots; d++) Dot.buildAndAttach([note], { all: true });
        heads.accidentals.forEach((acc, k) => {
          if (acc) note.addModifier(new Accidental(acc), k);
        });
        /** 이 단이 트랙 하나면 그 트랙으로 흐리게 (큰보표는 쉼표가 어느 트랙 것인지 모르므로 그대로) */
        const restInk = (c: string) => (fade && !rows[lane.r]?.legend ? fade(lane.trackId, c) : c);
        if (item.rest && count > 1 && v > 0 && !drum) {
          // 둘째 성부 쉼표는 그리지 않고 자리만 차지한다 (피아노 악보 관례)
          inkNote(note, "none");
          note.setStave(stave);
          drawn[li]!.set(item, note);
          return note;
        }
        if ((noteColor || fade || alert) && !item.rest) {
          // 트랙 색: 머리마다 그 음의 트랙 색. 박자 밖 음은 색 대신 흐리게 (트랙 색과 겹치지 않게). 트랙 색을 끄면 먹색(박자 밖은 그 색)
          const shade = (c: string) => (item.approx ? (noteColor ? dimColor(c, ink.bg) : ink.approx) : c);
          // 다른 트랙 흐리게: 그 음의 트랙으로
          const faded = (id: string | undefined, c: string) => (fade ? fade((id !== undefined ? trackOf?.get(id) : undefined) ?? lane.trackId, c) : c);
          const heads2 = heads.ids.map((id) => faded(id, shade(headColor(id))));
          const body = sameColor(heads2) ?? shade(ink.text);
          inkNote(note, body);
          heads2.forEach((own, k) => {
            const id = heads.ids[k];
            const c = (id !== undefined ? alert?.(id) : undefined) ?? own;
            note.setKeyStyle(k, { fillStyle: c, strokeStyle: c });
          });
          bodyColor.set(note, body);
        } else {
          const c = restInk(item.approx ? ink.approx : ink.text);
          inkNote(note, c);
          if (c !== ink.text) bodyColor.set(note, c);
        }
        if (drum) addDrumMarks(vf, note, item, bodyColor.get(note) ?? ink.text);
        if (!item.rest) addSymbols(vf, note, item, clef, bar.fifths, count > 1 || drum ? v === 0 : undefined, bodyColor.get(note) ?? ink.text);
        note.setStave(stave);
        drawn[li]!.set(item, note);
        return note;
      });
      // 잇단음표 묶음 (박자 계산이 바뀌므로 성부에 넣기 전에)
      const groups = new Map<number, { notes: InstanceType<typeof StaveNote>[]; num: number; occupied: number }>();
      items.forEach((item, k) => {
        if (!item.tuplet) return;
        const g = groups.get(item.tuplet.group) ?? { notes: [], num: item.tuplet.num, occupied: item.tuplet.occupied };
        g.notes.push(notes[k]!);
        groups.set(item.tuplet.group, g);
      });
      const tuplets = [...groups.values()].map((g) => new Tuplet(g.notes, { numNotes: g.num, notesOccupied: g.occupied, bracketed: true, ratioed: false }));
      const voice = new Voice({ numBeats: bar.beats, beatValue: bar.unit }).setMode(Voice.Mode.SOFT);
      if (items.length === 0) {
        const rest = new StaveNote({ keys: [restKey(clef)], duration: "wr", clef: vexClef, alignCenter: true });
        inkNote(rest, fade && !rows[lane.r]?.legend ? fade(lane.trackId, ink.text) : ink.text);
        rest.setStave(stave);
        voice.addTickables([rest]);
      } else voice.addTickables(notes);
      voices.push(voice);
      perLane.push({ lane: li, voice, notes, items, tuplets, count });
      yield;
    }
    const noteStart = Math.max(...staves.map((s) => s.getNoteStartX())) - x;
    const tabs = [...tabStaves].map(([r, stave]) => {
      // 오선의 조표 자리만큼 비켜, 숫자가 위 음표와 같은 세로 자리에 오게 한다
      stave.setNoteStartX(x + noteStart);
      return { r, ...tabVoices(vf, stave, rows[r]!.tab!.measures[i]!, bar, { ink, font, color: headColor, beat }) };
    });
    for (const tab of tabs) voices.push(...tab.voices);
    // 단들을 함께 맞춰 같은 시간의 음이 위아래로 줄 서게 한다
    // joinVoices: 임시표·점·셈여림 자리(ModifierContext)를 만든다 (format만으로는 만들지 않는다)
    const formatter = new Formatter();
    if (perLane.length > 0) formatter.joinVoices(perLane.map((pl) => pl.voice));
    for (const tab of tabs) if (tab.voices.length > 0) formatter.joinVoices(tab.voices);
    const room = Math.max(20, w - noteStart - 12);
    // 어림한 마디 폭이 VexFlow가 음을 겹치지 않게 놓는 데 드는 폭(칸마다 음·임시표·점 폭의 합)보다 좁으면 적어 둔다 (점검용).
    // preCalculateMinTotalWidth가 돌려주는 값에는 보기 좋게 띄우는 덧여백이 더 들어 있어 getMinTotalWidth와 견준다
    if (voices.length > 0) {
      formatter.preCalculateMinTotalWidth(voices);
      const need = formatter.getMinTotalWidth();
      if (need > room + 0.5) tight.push(i);
      yield;
      formatter.format(voices, room);
      yield;
    }
    const beamed = perLane.map((): InstanceType<typeof Beam>[] => []);
    for (const [n, pl] of perLane.entries()) {
      const lane = lanes[pl.lane]!;
      paint(lane.r, () => {
        // 성부가 둘이면 묶음 기둥 방향을 성부에 맞춘다
        if (pl.notes.length > 0)
          beamed[n]!.push(
            ...Beam.generateBeams(pl.notes, { groups: [beat], ...(pl.count > 1 || rows[lane.r]!.drum ? { stemDirection: lane.v === 0 ? 1 : -1 } : {}) }).map((b) => {
              // 묶음 줄: 묶인 음이 모두 한 트랙 색이면 그 색
              const c = sameColor(b.getNotes().map((n) => bodyColor.get(n) ?? ink.text)) ?? ink.text;
              return b.setStyle({ fillStyle: c, strokeStyle: c }), b;
            }),
          );
        pl.voice.draw(ctx, staves[lane.r]!);
      });
    }
    perLane.forEach((pl, n) => paint(lanes[pl.lane]!.r, () => beamed[n]!.forEach((b) => void b.setContext(ctx).draw())));
    for (const pl of perLane)
      if (pl.tuplets.length > 0) paint(lanes[pl.lane]!.r, () => pl.tuplets.forEach((tp) => void tp.setStyle({ fillStyle: ink.text, strokeStyle: ink.text }).setContext(ctx).draw()));
    for (const tab of tabs) paint(tab.r, () => tab.draw(ctx));
    // 시간 → x (모든 단 음 자리, 시간 순으로 하나씩)
    const pts = new Map<number, number>();
    for (const tab of tabs) for (const [at, tx] of tab.times()) if (!pts.has(at)) pts.set(at, tx + left);
    for (const { lane, notes, items, count } of perLane) {
      items.forEach((item, k) => {
        const note = notes[k]!;
        const at = toFloat(item.start);
        const nx = note.getAbsoluteX() + left;
        if (!pts.has(at)) pts.set(at, nx);
        if (item.dynamic) dynamics[lanes[lane]!.r]!.push({ x: note.getAbsoluteX() - 2, text: item.dynamic, bar: i });
        if (!item.noteId) return;
        const spot: StaffHit[] = [];
        spots.push(spot);
        // 그리기 전에는 임시표·기둥 자리가 정해지지 않아 머리 자리로 어림한다 (화면 밖으로 끌어 고를 때)
        if (options.lazy) {
          const ys = note.getYs();
          const hx = note.getNoteHeadBeginX();
          noteSpots(spot, note, item, lane, count, i, nx, { x: hx, y: Math.min(...ys) - 6, w: note.getGlyphWidth(), h: Math.max(...ys) - Math.min(...ys) + 12 });
        }
        paint(lanes[lane]!.r, () => {
          if (options.folds && options.folds.size > 0) {
            const ids = headsOf(item, lanes[lane]!.clef, lanes[lane]!.v, lanes[lane]!.count, bar.fifths).ids;
            const ys = note.getYs();
            const ax = (note.getNoteHeadBeginX() + note.getNoteHeadEndX()) / 2;
            // 화음은 쪽마다 하나: 범위 밖 음은 늘 화음의 바깥쪽이라, 위로 접히면 맨 아래 머리 밑, 아래로 접히면 맨 위 머리 위
            for (const up of [true, false]) {
              const id = ids.find((x) => x !== undefined && (up ? (options.folds!.get(x) ?? 0) > 0 : (options.folds!.get(x) ?? 0) < 0));
              if (id === undefined) continue;
              ctx.save();
              ctx.openGroup("fold-arrow");
              ctx.setStrokeStyle(fade ? fade(trackOf?.get(id) ?? lanes[lane]!.trackId, ink.text) : ink.text);
              ctx.setLineWidth(1.5);
              strokeFoldArrow(ctx, ax, up ? Math.max(...ys) + STAFF_FOLD_DROP : Math.min(...ys) - STAFF_FOLD_DROP, STAFF_FOLD_SIZE, up);
              ctx.closeGroup();
              ctx.restore();
            }
          }
          const box = note.getBoundingBox();
          noteSpots(spot, note, item, lane, count, i, nx, { x: box.getX(), y: box.getY(), w: box.getW(), h: box.getH() });
        });
      });
    }
    anchors.set(
      i,
      [...pts.entries()].sort((a, b) => a[0] - b[0]).map(([at, nx]) => ({ at, x: nx })),
    );
  }

  // 붙임줄 (그린 범위 밖으로 이어지면 반쪽만). 화음은 모든 머리를 잇는다
  lanes.forEach((lane, li) => paint(lane.r, () => {
    const seq: StaffItem[] = [];
    for (let i = first; i <= last; i++) {
      const m = lane.view.measures[i];
      if (m && !m.fullRest) seq.push(...m.items);
    }
    const before = first > 0 ? lane.view.measures[first - 1] : undefined;
    const tiedIn = !!before && !before.fullRest && before.items.at(-1)?.tie === true;
    const map = drawn[li]!;
    // 반쪽 붙임줄도 앞뒤 번호 수가 같아야 한다 (VexFlow는 빈 쪽을 [0]으로 채워, 화음이면 수가 달라 멈췄다)
    const idx = (item: StaffItem) => Array.from({ length: Math.max(1, headPitches(item, lane.clef).length) }, (_, k) => k);
    // 붙임줄은 음표 기둥과 같은 색 (트랙 색이 섞인 화음이면 글자색)
    const style = (note: object) => {
      const c = bodyColor.get(note) ?? ink.text;
      return { fillStyle: c, strokeStyle: c };
    };
    if (tiedIn && seq[0] && map.get(seq[0])) new StaveTie({ lastNote: map.get(seq[0])!, firstIndexes: idx(seq[0]), lastIndexes: idx(seq[0]) }).setStyle(style(map.get(seq[0])!)).setContext(ctx).draw();
    seq.forEach((item, k) => {
      if (!item.tie || !map.get(item)) return;
      const next = seq[k + 1];
      const nextNote = next ? map.get(next) : undefined;
      // 다음 조각이 이어지지 않으면(빈 마디가 끼었거나 범위 밖) 반쪽만
      const joined = next && !next.rest && Math.abs(toFloat(next.start) - (toFloat(item.start) + toFloat(item.dur))) < 1e-9;
      // 양쪽 머리 수가 다른 화음(c·e·g&c·e 등)이면 같은 높이 머리끼리만 잇는다 (VexFlow는 수가 다르면 그리지 못하고 멈춘다)
      const pair = joined && nextNote ? tieIndexes(item, next, lane.clef) : undefined;
      new StaveTie(pair && nextNote ? { firstNote: map.get(item)!, lastNote: nextNote, firstIndexes: pair.first, lastIndexes: pair.last } : { firstNote: map.get(item)!, firstIndexes: idx(item), lastIndexes: idx(item) })
        .setStyle(style(map.get(item)!))
        .setContext(ctx)
        .draw();
    });
    // 한 단에 모으느라 뒤 음 자리까지만 그린 음: 머리 뒤에 짧은 곡선 (계속 울린다는 표시)
    for (const item of seq) {
      const note = item.rings && map.get(item);
      if (!note) continue;
      const { ids } = headsOf(item, lane.clef, lane.v, lane.count, 0);
      const rung = new Set(item.rings);
      const side = lane.count > 1 ? (lane.v === 0 ? -1 : 1) : note.getStemDirection() > 0 ? 1 : -1;
      const ys = note.getYs();
      ids.forEach((id, k) => {
        if (id === undefined || !rung.has(id)) return;
        ctx.openGroup("ring");
        drawRing(ctx, note.getNoteHeadEndX() + 2, ys[k]! + side * 3, side, bodyColor.get(note) ?? ink.text);
        ctx.closeGroup();
      });
    }
    // 이음줄 (높이가 다른 음을 &로 이은 사슬마다 곡선 하나). 그린 범위 처음·끝에서 이어지면 반쪽, 다른 단으로 넘어가면 반쪽
    if (lane.clef === "percussion") return;
    /** 다른 단·성부로 넘어가는 반쪽 곡선의 길이 */
    const HALF = 26;
    let open: number | undefined;
    const close = (lastAt: number) => {
      if (open === undefined) return;
      const group = seq.slice(open, lastAt + 1).filter((x) => map.get(x));
      open = undefined;
      const firstItem = group[0];
      const lastItem = group.at(-1);
      if (!firstItem || !lastItem) return;
      const first = map.get(firstItem)!;
      const last = map.get(lastItem)!;
      const fromOpen = firstItem.slur!.head !== "edge";
      const toOpen = lastItem.slur!.tail !== "edge";
      if (first === last && !fromOpen && !toOpen) return;
      // 곡선 자리: 성부가 둘이면 첫째는 위·둘째는 아래, 한 성부면 기둥 반대쪽 (기둥이 엇갈리면 위)
      const stems = group.map((x) => map.get(x)!.getStemDirection());
      const side: 1 | -1 = lane.count > 1 ? (lane.v === 0 ? -1 : 1) : stems.every((d) => d === stems[0]) ? (stems[0]! > 0 ? 1 : -1) : -1;
      const mid = (n: SlurNote) => (n.getNoteHeadBeginX() + n.getNoteHeadEndX()) / 2;
      // 그린 범위 처음·끝에서 이어지는 곡선은 마디 처음·끝까지, 다른 단으로 넘어가는 곡선은 음 앞뒤 조금만
      const fromX = !fromOpen ? undefined : firstItem === seq[0] && firstItem.slur!.head === "through" ? first.checkStave().getTieStartX() : mid(first) - HALF;
      const toX = !toOpen ? undefined : lastItem === seq.at(-1) && lastItem.slur!.tail === "through" ? last.checkStave().getTieEndX() : mid(last) + HALF;
      drawSlur(ctx, first, last, { fromX, toX }, side, bodyColor.get(first) ?? ink.text);
    };
    seq.forEach((item, k) => {
      const slur = item.slur;
      if (!slur) return close(k - 1);
      if (open !== undefined && slur.head !== "through") close(k - 1);
      open ??= k;
      if (slur.tail !== "through") close(k);
    });
    close(seq.length - 1);
  }));

  /** 마디 i의 그림 칸 왼쪽·오른쪽 끝 */
  const barLeft = (i: number) => place.left[i]! - left;
  const barRight = (i: number) => place.left[i]! + place.width[i]! - left;

  // 셈여림: 단마다 오선 아래 한 줄 (그 단에서 가장 낮은 음 밑). 음표에 붙이지 않아 다른 성부·덧줄을 피한다
  dynamics.forEach((list, r) => {
    const y = geom.dynamicY[r];
    if (y === undefined || list.length === 0) return;
    paint(r, () => {
      const ws = list.map((d) => textWidth(d.text, 13, "bold", "italic", "Academico"));
      const xs = placeTexts(list.map((d, k) => ({ x: d.x, w: ws[k]!, bar: d.bar })), barLeft, barRight, 4);
      ctx.save();
      ctx.setFont("Academico", 13, "bold", "italic");
      ctx.setFillStyle(ink.text);
      list.forEach((d, k) => {
        ctx.fillText(d.text, xs[k]!, y);
        texts.push({ x0: xs[k]! + left, x1: xs[k]! + ws[k]! + left, y0: y - 11, y1: y + 3, line: r, text: d.text });
      });
      ctx.restore();
    });
  });

  // 페달 (페달 넣기 G-2): 단 아래 페달 줄에 "Ped."와 뗌 꺾쇠. 바로 이어 밟으면 ∧ 모양으로 바꿈을 그린다.
  // 그린 범위 앞에서 밟았으면 줄 처음에 "(Ped.)", 범위 뒤에서 떼면 끝 꺾쇠 없이 마디 끝까지
  /** 곡 시간 → 그림 칸 x. 마디 경계의 끝 자리(뗌)는 앞 마디 끝에 그린다 */
  const barOfTime = (at: number, isEnd: boolean) => {
    for (let i = first; i <= last; i++) {
      const s0 = toFloat(bars[i]!.start);
      const e0 = toFloat(bars[i]!.end);
      if (at >= s0 - 1e-9 && (at < e0 - 1e-9 || (isEnd && at <= e0 + 1e-9))) return i;
    }
    return undefined;
  };
  const timeX = (at: number, isEnd: boolean): number | undefined => {
    const i = barOfTime(at, isEnd);
    if (i === undefined) return undefined;
    const s0 = toFloat(bars[i]!.start);
    const e0 = toFloat(bars[i]!.end);
    if (isEnd && Math.abs(at - e0) < 1e-9) return barRight(i) - 3;
    const hit = (anchors.get(i) ?? []).find((p) => Math.abs(p.at - at) < 1e-9);
    if (hit) return hit.x - left;
    return barLeft(i) + ((at - s0) / (e0 - s0)) * place.width[i]!;
  };
  const drawnFrom = toFloat(bars[first]!.start);
  const drawnTo = toFloat(bars[last]!.end);
  rows.forEach((row, r) => {
    const y = geom.pedalY[r];
    if (y === undefined || !row.pedal) return;
    const pedal = row.pedal;
    paint(r, () => {
      const spans = [...pedal].filter((p) => p.to > drawnFrom + 1e-9 && p.from < drawnTo - 1e-9).sort((a, b) => a.from - b.from);
      ctx.save();
      ctx.setFont("Academico", 12, "normal", "italic");
      spans.forEach((p, k) => {
        const color = p.dim ? ink.muted : ink.text;
        ctx.setFillStyle(color);
        ctx.setStrokeStyle(color);
        const prev = spans[k - 1];
        const next = spans[k + 1];
        const joinedIn = !!prev && Math.abs(prev.to - p.from) < 1e-9;
        const joinedOut = !!next && Math.abs(p.to - next.from) < 1e-9;
        const startsHere = p.from >= drawnFrom - 1e-9;
        const endsHere = p.to <= drawnTo + 1e-9;
        let x0 = startsHere ? (timeX(p.from, false) ?? barLeft(first)) : barLeft(first) + 2;
        const x1 = endsHere ? (timeX(p.to, true) ?? barRight(last)) : barRight(last);
        if (!joinedIn) {
          const name = p.ring ? "let ring" : "Ped.";
          const label = startsHere ? name : `(${name})`;
          const tw = textWidth(label, 12, "normal", "italic", "Academico");
          ctx.fillText(label, x0, y);
          texts.push({ x0: x0 + left, x1: x0 + tw + left, y0: y - 10, y1: y + 3, line: r, text: label });
          x0 += tw + 3;
        }
        const lineY = y - 2;
        ctx.beginPath();
        // 이어 밟은 자리: 앞 구간 끝 꺾쇠가 ∧로 이어지게 아래에서 올라온 선부터
        if (joinedIn) {
          ctx.moveTo(x0, lineY - 8);
          ctx.lineTo(x0 + 4, lineY);
          x0 += 4;
        } else ctx.moveTo(x0, lineY);
        if (endsHere && joinedOut) {
          ctx.lineTo(x1 - 4, lineY);
          ctx.lineTo(x1, lineY - 8);
        } else {
          ctx.lineTo(x1, lineY);
          if (endsHere) ctx.lineTo(x1, lineY - 8);
        }
        ctx.stroke();
      });
      ctx.restore();
    });
  });

  // 구간 8va·8vb: 글자와 점선, 끝나는 자리에 단 쪽으로 꺾은 선. 앞 줄에서 이어지면 "(8va)"부터
  rows.forEach((row, r) => {
    const spans = row.ottava?.filter((s) => s.to > drawnFrom + 1e-9 && s.from < drawnTo - 1e-9) ?? [];
    if (spans.length === 0) return;
    paint(r, () => {
      ctx.save();
      ctx.setFont("Academico", 12, "bold", "italic");
      ctx.setFillStyle(ink.text);
      ctx.setStrokeStyle(ink.text);
      for (const s of spans) {
        const above = s.mark === "8va";
        const y = (above ? geom.ottavaY?.above : geom.ottavaY?.below)?.[r];
        if (y === undefined) continue;
        const startsHere = s.from >= drawnFrom - 1e-9;
        const endsHere = s.to <= drawnTo + 1e-9;
        const x0 = startsHere ? (timeX(s.from, false) ?? barLeft(first)) : barLeft(first) + 2;
        const x1 = Math.max(x0 + 8, (endsHere ? (timeX(s.to, true) ?? barRight(last)) : barRight(last)) - 4);
        const label = startsHere ? s.mark : `(${s.mark})`;
        const tw = textWidth(label, 12, "bold", "italic", "Academico");
        ctx.fillText(label, x0, y);
        texts.push({ x0: x0 + left, x1: x0 + tw + left, y0: y - 10, y1: y + 3, line: above ? -3 - r : r, text: label });
        const lineY = above ? y - 7 : y - 2;
        for (let d = x0 + tw + 4; d + 2 <= x1; d += 7) {
          ctx.beginPath();
          ctx.moveTo(d, lineY);
          ctx.lineTo(Math.min(x1, d + 4), lineY);
          ctx.stroke();
        }
        if (endsHere) {
          ctx.beginPath();
          ctx.moveTo(x1, lineY);
          ctx.lineTo(x1, lineY + (above ? 8 : -8));
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  });

  // 템포 줄 (맨 위 단 위): 마디 번호(마디 왼쪽 끝, 옮기지 않음) + 템포 글자. 글자 폭을 재서 겹치지 않게 민다
  const mode = options.tempo?.mode ?? "all";
  const runs = options.tempo?.runs ?? (mode === "brief" ? staffTempoRuns(bars) : []);
  const allTexts = options.tempo?.texts ?? tempoTexts(bars, runs, mode);
  /** 곡 시간 → 그림 칸 x (그린 음 자리, 없으면 마디 안 비율) */
  const xAt = (i: number, at: number) => {
    const hit = (anchors.get(i) ?? []).find((p) => Math.abs(p.at - at) < 1e-9);
    if (hit) return hit.x - left;
    const s0 = toFloat(bars[i]!.start);
    return barLeft(i) + ((at - s0) / (toFloat(bars[i]!.end) - s0)) * place.width[i]!;
  };
  type LineText = { x: number; w: number; bar: number; fixed?: boolean; text: string; run?: number; number?: boolean; cont?: boolean };
  const line: LineText[] = [];
  for (let i = first; i <= last; i++) {
    const num = String(bars[i]!.number);
    line.push({ x: barLeft(i) + 2, w: labelWidth(num, BAR_NUMBER_FONT, "normal"), bar: i, fixed: true, text: num, number: true });
  }
  const shown = allTexts.filter((t) => t.bar >= first && t.bar <= last);
  // 줄바꿈 배치의 줄 처음: 앞 줄에서 시작한 묶음이 이어지면 "(rubato)"를 다시 적는다
  if (mode === "brief" && repeatKey) {
    runs.forEach((run, r) => {
      if (run.firstBar < first && run.lastBar >= first) line.push({ x: barLeft(first) + 2, w: labelWidth(runContinued(run), TEMPO_FONT, "bold", "italic"), bar: first, text: runContinued(run), run: r, cont: true });
    });
  }
  for (const t of shown) line.push({ x: xAt(t.bar, t.at), w: labelWidth(t.text, TEMPO_FONT, "bold", t.run === undefined ? "normal" : "italic"), bar: t.bar, text: t.text, ...(t.run === undefined ? {} : { run: t.run }) });
  const xs = placeTexts(line, barLeft, barRight);
  paint(-1, () => {
    ctx.save();
    line.forEach((t, k) => {
      const tx = xs[k]!;
      if (t.number) {
        ctx.setFont(font, BAR_NUMBER_FONT);
        ctx.setFillStyle(ink.muted);
      } else {
        ctx.setFont(font, TEMPO_FONT, "bold", t.run === undefined ? "normal" : "italic");
        ctx.setFillStyle(ink.text);
      }
      ctx.fillText(t.text, tx, TEMPO_BASE);
      const box = { x0: tx + left, x1: tx + t.w + left, y0: TEMPO_BASE - (t.number ? 9 : 11), y1: TEMPO_BASE + 3 };
      texts.push({ ...box, line: -1, text: t.text });
      if (t.run !== undefined) runHits.push({ ...box, y0: box.y0 - 3, y1: box.y1 + 3, run: t.run });
      // 밀린 글자는 원래 음 자리와 짧은 눈금으로 잇는다
      if (!t.number && !t.cont && Math.abs(tx - t.x) > 1) {
        ctx.setStrokeStyle(ink.muted);
        ctx.beginPath();
        ctx.moveTo(t.x, TEMPO_BASE + 8);
        ctx.lineTo(t.x, TEMPO_BASE + 4);
        ctx.lineTo(tx + 2, TEMPO_BASE + 4);
        ctx.stroke();
      }
    });
    // 화음 이름 줄: 템포 글자 아래 한 줄. 마디 안에서만 밀고, 마디에 다 못 넣으면 박 중간 화음부터 숨긴다
    if (options.chords) {
      const y = TEMPO_BASE + STAFF_CHORD_ROW;
      const wide = (text: string) => labelWidth(text, TEMPO_FONT);
      const more = wide(CHORD_MORE);
      const { shown: names, hidden } = pickStaffChords(options.chords.filter((c) => c.bar >= first && c.bar <= last), (c) => wide(c.label.text), (i) => place.width[i]! - (i === last ? more + 4 : 0));
      const chordXs = placeTexts(names.map((c) => ({ x: xAt(c.bar, c.label.at), w: wide(c.label.text), bar: c.bar })), barLeft, (i) => barRight(i) - (i === last ? more + 4 : 0), STAFF_CHORD_GAP);
      ctx.setFont(font, TEMPO_FONT, "bold");
      names.forEach((c, k) => {
        const x0 = chordXs[k]!;
        const w = wide(c.label.text);
        ctx.setFillStyle(c.label.weak ? dimColor(ink.text, ink.bg, 0.5) : ink.text);
        ctx.fillText(c.label.text, x0, y);
        chordHits.push({ x0: x0 + left, x1: x0 + w + left, y0: y - 13, y1: y + 4, label: c.label });
        texts.push({ x0: x0 + left, x1: x0 + w + left, y0: y - 11, y1: y + 3, line: -2, text: c.label.text });
      });
      if (hidden > 0) {
        ctx.setFillStyle(ink.muted);
        ctx.fillText(CHORD_MORE, barRight(last) - more - 2, y);
      }
    }
    // 묶음 점선: 이름 표시 끝(또는 그린 범위 처음)부터 묶음 마지막 표시(또는 그린 범위 끝)까지. 글자는 건너뛴다
    if (mode === "brief") {
      const lineY = TEMPO_BASE - 4;
      const placed = line.map((t, k) => ({ x0: xs[k]! - 2, x1: xs[k]! + t.w + 2 }));
      runs.forEach((run) => {
        if (run.lastBar < first || run.firstBar > last) return;
        const startAt = toFloat(run.marks[0]!.at);
        const endMark = run.marks[run.marks.length - 1]!;
        const from = run.firstBar >= first ? xAt(run.firstBar, startAt) : barLeft(first);
        const to = run.lastBar <= last ? xAt(run.lastBar, toFloat(endMark.at)) : barRight(last);
        // 글자(이름 표시·마디 번호·끝 템포)를 피해 조각으로 나눈다
        const cuts = placed.filter((p) => p.x1 > from && p.x0 < to + 40).sort((a, b) => a.x0 - b.x0);
        const segs: [number, number][] = [];
        let x = from;
        for (const c of cuts) {
          if (c.x0 > x) segs.push([x, Math.min(c.x0, to)]);
          x = Math.max(x, c.x1);
          if (x >= to) break;
        }
        if (x < to) segs.push([x, to]);
        ctx.setStrokeStyle(ink.line);
        for (const [a, b] of segs) {
          for (let d = a; d + 2 <= b; d += 6) {
            ctx.beginPath();
            ctx.moveTo(d, lineY);
            ctx.lineTo(Math.min(b, d + 3), lineY);
            ctx.stroke();
          }
        }
      });
    }
    ctx.restore();
  });
  yield;

  let hits: readonly StaffHit[] | undefined;
  const rest = new Set<number>(options.lazy ? rows.keys() : []);
  function* run(own: (row: number) => boolean): Generator<void, void> {
    for (const op of ops) {
      if (!own(op.row)) continue;
      op.run();
      yield;
    }
    hits = undefined;
  }
  // 단을 나중에 그려도 템포와 화음 이름은 늘 맨 위에 (높은 음의 기둥과 겹칠 수 있다)
  const head = options.lazy ? (ctx.openGroup("score-head") as SVGGElement) : undefined;
  yield* run((row) => !rest.has(row));
  if (head) ctx.closeGroup();
  return {
    anchors,
    get hits() {
      return (hits ??= spots.flat());
    },
    runHits,
    chordHits,
    texts,
    tight,
    rest,
    *paintRow(row: number) {
      if (!rest.has(row)) return;
      yield* run((r) => r === row);
      head?.parentNode?.append(head);
      rest.delete(row);
    },
  };
}

/**
 * 맨 앞 칸: 트랙 이름(트랙 색)과 음자리표. 스크롤해도 왼쪽에 붙어 있는 칸에 그린다.
 * trackColor가 있으면(트랙 색 켬) 큰보표는 악보 이름 밑에 묶인 트랙 이름을 각자 색으로 적어 범례로 쓴다
 */
export function drawGutter(
  vf: VexFlowModule,
  host: HTMLElement,
  rows: readonly StaffRow[],
  width: number,
  ink: StaffInk,
  trackColor?: (trackId: string) => string,
  geom: StaffGeom = staffGeom(rows, trackColor !== undefined),
  fade?: (trackId: string, color: string) => string,
  font: string = TEXT_FONT,
): void {
  const rowY = (r: number) => geom.staveY[r]!;
  const { Renderer, Stave, BarlineType, StaveConnector } = vf;
  host.replaceChildren();
  const renderer = new Renderer(host as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(width, geom.height);
  const ctx = renderer.getContext();
  ctx.setFillStyle(ink.text);
  ctx.setStrokeStyle(ink.text);
  // 큰보표 중괄호 자리 (단 왼쪽 바깥에 그려진다)
  const pad = rows.some((row) => row.braceDown) ? 14 : 0;
  const tabs = rows.map((row, r) => {
    if (!row.tab) return undefined;
    const tab = tabStave(vf, pad, geom.tabY![r]!, width - pad, row.tab.lines);
    tab.setBegBarType(BarlineType.SINGLE).setEndBarType(BarlineType.NONE);
    tab.setStyle({ strokeStyle: ink.line, fillStyle: ink.line }).setContext(ctx).drawWithStyle();
    // "TAB"은 줄 수에 맞춰 세로로 (VexFlow 글자는 6줄 크기 하나뿐이다)
    const tall = (row.tab.lines - 1) * TAB_LINE_GAP;
    const size = Math.min(13, Math.max(7, tall / 4.6));
    ctx.save();
    ctx.setFont(font, size, "bold");
    ctx.setFillStyle(ink.text);
    [..."TAB"].forEach((c, k) => ctx.fillText(c, pad + 14 - textWidth(c, size, "bold", "normal", font) / 2, geom.tabY![r]! + tall / 2 + (k - 1) * size * 1.4 + size * 0.48));
    ctx.restore();
    return tab;
  });
  const staves = rows.map((row, r) => {
    const stave = row.tabOnly ? tabs[r]! : new Stave(pad, rowY(r), width - pad);
    if (!row.tabOnly) stave.setBegBarType(BarlineType.SINGLE).setEndBarType(BarlineType.NONE).addClef(row.clef, "default", row.octave);
    // 줄은 옅게, 음자리표는 음표 색으로 (본문 조각과 같은 규칙)
    stave.setStyle({ strokeStyle: ink.line, fillStyle: ink.line });
    for (const mod of stave.getModifiers(vf.StaveModifierPosition.BEGIN, vf.Clef.CATEGORY)) {
      mod.setStyle({ fillStyle: ink.text, strokeStyle: ink.text });
      // VexFlow의 addClef는 8va·8vb만 알아서 15ma 음자리표는 글자를 바꿔 넣는다 (가온음자리표는 그대로 두고 아래에서 숫자를 적는다)
      if (row.octave === "15ma" && row.clef === "bass") mod.setText(vf.VexFlow.Glyphs.fClef15ma);
      if (row.octave === "15ma" && row.clef === "treble") mod.setText(vf.VexFlow.Glyphs.gClef15ma);
    }
    if (!row.tabOnly) stave.setContext(ctx).drawWithStyle();
    // 가온음자리표에는 옥타브 숫자가 붙은 글자가 없어 숫자를 따로 적는다
    if (!row.tabOnly && row.octave && (row.clef === "alto" || row.clef === "tenor")) {
      ctx.save();
      ctx.setFont(font, 9, "bold");
      ctx.setFillStyle(ink.text);
      const text = row.octave === "15ma" ? "15" : "8";
      const top = rowY(r) + STAVE_LINE0 - (row.clef === "tenor" ? 10 : 0);
      ctx.fillText(text, pad + 16 - textWidth(text, 9, "bold", "normal", font) / 2, row.octave === "8vb" ? top + 40 + 13 : top - 4);
      ctx.restore();
    }
    ctx.save();
    ctx.setFont(font, 11, "bold");
    // 칸 폭에 맞게 줄인다. 트랙 이름은 끝(번호)이 서로 달라서 가운데를 줄인다: "연주자 1-6" → "연주…1-6"
    const fit = (name: string, room: number): string => {
      if (ctx.measureText(name).width <= room) return name;
      const chars = [...name];
      const tail = chars.slice(-3).join("");
      for (let head = chars.length - 4; head > 0; head--) {
        const t = chars.slice(0, head).join("") + "…" + tail;
        if (ctx.measureText(t).width <= room) return t;
      }
      return "…" + tail;
    };
    // 이름은 단 맨 위 줄 바로 위에서부터 위로 쌓는다 (자리는 staffGeom이 labelLines만큼 비워 둔다)
    const lines = staffRowLabels(row, !!trackColor);
    const line0 = rowY(r) + STAVE_LINE0;
    // 큰보표 아래 단 이름은 중괄호 안쪽(위·아래 단 사이)에 들어가므로 중괄호 오른쪽에 적는다
    const x = rows[r - 1]?.braceDown ? pad + 4 : 4;
    lines.forEach((label, k) => {
      const y = line0 - labelGapOf(row) - (lines.length - 1 - k) * LABEL_LINE;
      // 이름표는 좁은 칸에서 줄지 않게 작은 글자로
      ctx.setFont(font, label.tag ? 8.5 : 11, label.tag ? "normal" : "bold");
      const color = label.trackId === undefined ? ink.muted : trackColor ? trackColor(label.trackId) : row.color;
      // 다른 트랙 이름표도 음표와 같이 흐리게
      ctx.setFillStyle(label.trackId !== undefined && fade ? fade(label.trackId, color) : color);
      ctx.fillText(fit(label.name, width - x - 2), x, y);
    });
    ctx.restore();
    return stave;
  });
  tabs.forEach((tab, r) => {
    if (tab && !rows[r]!.tabOnly) new StaveConnector(staves[r]!, tab).setType("singleLeft").setStyle({ fillStyle: ink.text, strokeStyle: ink.line }).setContext(ctx).drawWithStyle();
  });
  rows.forEach((row, r) => {
    const below = staves[r + 1];
    if (!row.braceDown || !below) return;
    for (const type of ["brace", "singleLeft"] as const) {
      new StaveConnector(staves[r]!, below).setType(type).setStyle({ fillStyle: ink.text, strokeStyle: ink.line }).setContext(ctx).drawWithStyle();
    }
  });
}
