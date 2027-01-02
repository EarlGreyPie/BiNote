import { barBreaks, barRehearsals, onDrumStaff, STANDARD_TUNING, staffBars, staffTempoRuns, toFloat, trackInstrument, type GameProfile, type MadeSymbols, type PedalMark, type Song, type StaffBar, type StaffTempoRun, type TabTuning } from "@mmlce/core";
import type { ChordLabel, StaffChord } from "./chordRow";
import type { PartTag } from "./duoPlay";
import { contentHeight, contentWidth, headHeight, MM, NOTE_SCALE, packSystems, PRINT_BAR_ZOOM, SYSTEM_GAP_MM, type NoteSize, type PrintKind } from "./printLayout";
import { readableColor } from "./staffColor";
import { drawGutter, drawStaff, textWidth, type StaffInk, type StaffRow, type VexFlowModule } from "./staffDraw";
import { barIndexAt, barWidths, keyLead, STAFF_GUTTER, staffGeom, wrapBars, type StaffGeom, type WrappedLayout } from "./staffLayout";
import { staffRows, staffTrackOf, type StaffStyle } from "./staffRows";
import { rhythmTab, staffTab, tabPlaces, withTab, type TabPlaces } from "./staffTab";
import { tempoLead, tempoReserve, tempoTexts, type TempoText } from "./staffTempo";
import { tuningStrings, type ScoreTuning } from "./tunings";

/**
 * 악보 인쇄(실험실 scorePrint)의 쪽 만들기. planPrint가 쪽을 나누고(그리지 않는다), printPage가 쪽 하나를 그린다.
 * 미리 보기와 인쇄가 같은 printPage를 써서 창에서 본 쪽이 그대로 종이에 찍힌다. 곡은 바꾸지 않는다
 */

/** 종이 색: 화면 테마와 상관없이 흰 바탕에 검은색, 어림해 그린 음은 회색 */
export const PRINT_INK: StaffInk = { text: "#000000", muted: "#444444", approx: "#808080", line: "#333333", bg: "#ffffff" };

/** 모아 인쇄하면 하나, 악보나 파트마다 따로 인쇄하면 그 수만큼 */
export interface PrintScore {
  readonly trackIds: readonly string[];
  /** 첫 쪽 왼쪽에 적는 줄 (악보 이름과 악기, 튜닝과 카포) */
  readonly lines: readonly string[];
  /** 파트 이름. 있으면 쪽마다 아래에 제목과 함께 적는다 (낱장이 섞여도 누구 몫인지 알게) */
  readonly name?: string;
}

export interface PrintInput {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly scores: readonly PrintScore[];
  readonly title: string;
  readonly author: string;
  readonly kind: PrintKind;
  readonly size: NoteSize;
  /** 화음 이름 (없으면 인쇄하지 않는다) */
  readonly chords?: readonly ChordLabel[] | undefined;
  /** 트랙 색 (밝은 화면의 색). 없으면 모두 검은색 */
  readonly colors?: ReadonlyMap<string, string> | undefined;
  readonly tuningOf: (playerId: string) => ScoreTuning;
  readonly pedals?: readonly PedalMark[];
  readonly symbols?: Pick<MadeSymbols, "song" | "marks"> | undefined;
  readonly parts?: ReadonlyMap<string, PartTag> | undefined;
  /** 드럼보로 모아 보기 (화면 설정을 따른다) */
  readonly drums?: { readonly name: string } | undefined;
  /** 악보를 적는 방법 (화면 설정을 따른다) */
  readonly style?: StaffStyle | undefined;
  /** 구조 마커 이름을 연습 기호로 적는다 */
  readonly rehearsals?: boolean | undefined;
  /** 한 줄 내내 쉬는 단을 그 줄에서 뺀다 */
  readonly hideRests?: boolean | undefined;
  /** 보기 정리를 했을 때 첫 쪽 아래에 작게 적는 글 */
  readonly note?: ((tidied: PrintPlan["tidied"]) => string) | undefined;
}

/** 한 줄에 그릴 단들 (쉬는 단을 숨기면 줄마다 다르다) */
interface PrintRows {
  readonly rows: readonly StaffRow[];
  readonly geom: StaffGeom;
}

interface PrintPart {
  readonly score: PrintScore;
  /** 줄마다 그릴 단. 같은 단을 그리는 줄은 같은 값을 함께 쓴다 */
  readonly shown: readonly PrintRows[];
  /** 줄마다 높이 (px, 종이 크기) */
  readonly heights: readonly number[];
  readonly wrapped: WrappedLayout;
  readonly pages: readonly (readonly [number, number])[];
  readonly head: number;
  readonly scale: number;
  readonly trackOf: ReadonlyMap<string, string>;
}

export interface PrintPlan {
  readonly input: PrintInput;
  readonly bars: readonly StaffBar[];
  readonly parts: readonly PrintPart[];
  readonly pageCount: number;
  /** 한 쪽에 가장 많이 들어가는 줄 수 */
  readonly perPage: number;
  /** 어림해 그린 음, 너무 짧아 그리지 못한 음, 타브에 놓이지 않은 음 */
  readonly approx: number;
  readonly hidden: number;
  readonly missing: number;
  readonly tooTall: boolean;
  readonly empty: boolean;
  /** 보기 정리로 실제와 다른 길이로 그린 음 수 */
  readonly tidied: { readonly gaps: number; readonly overlaps: number };
  /** 숨길 수 있는 단이 둘 이상인 인쇄가 있는지 (큰보표와 오선·타브 묶음은 하나로 센다) */
  readonly canHide: boolean;
  /** 마디 → 연습 기호 */
  readonly rehearsals: ReadonlyMap<number, string>;
  readonly runs: readonly StaffTempoRun[];
  readonly texts: readonly TempoText[];
  readonly chords: readonly StaffChord[] | undefined;
  readonly trackColor: ((trackId: string) => string) | undefined;
}

/** 연습 기호 줄의 높이와 글자 (화면 그림 크기 px) */
const MARK_ROW = 26;
const MARK_FONT = 13;
/** 연습 기호 글은 이만큼만 */
const MARK_MAX = 12;
export const rehearsalText = (name: string): string => ([...name].length > MARK_MAX ? [...name].slice(0, MARK_MAX).join("") + "…" : name);

/** 함께 숨기고 함께 보이는 단 묶음: 큰보표는 위아래 단 [첫 단, 끝 단] */
export function rowBundles(rows: readonly Pick<StaffRow, "braceDown">[]): (readonly [number, number])[] {
  const out: (readonly [number, number])[] = [];
  for (let r = 0; r < rows.length; r++) {
    if (rows[r]!.braceDown && r + 1 < rows.length) out.push([r, ++r]);
    else out.push([r, r]);
  }
  return out;
}

/** 그 단이 마디 [first, last]에서 내내 쉬는지 (오선에도 붙은 타브에도 음이 없다) */
export function rowRests(row: Pick<StaffRow, "voices" | "tab">, first: number, last: number): boolean {
  for (let i = first; i <= last; i++) {
    if (row.voices.some((v) => v.measures[i]?.items.some((it) => it.noteId !== undefined))) return false;
    if (row.tab?.measures[i]?.voices.some((v) => v.some((x) => x.marks.length > 0))) return false;
  }
  return true;
}

/** 줄마다 보일 단: 첫 줄은 모두, 그 뒤는 그 줄에 음이 있는 묶음만. 모두 쉬는 줄은 맨 위 묶음을 남긴다 */
export function shownRows(rows: readonly StaffRow[], systems: readonly { readonly first: number; readonly last: number }[], hide: boolean): (readonly number[])[] {
  const all = rows.map((_, r) => r);
  if (!hide) return systems.map(() => all);
  const bundles = rowBundles(rows);
  return systems.map((sys, k) => {
    if (k === 0) return all;
    const kept = bundles.filter(([a, b]) => all.slice(a, b + 1).some((r) => !rowRests(rows[r]!, sys.first, sys.last)));
    return (kept.length > 0 ? kept : bundles.slice(0, 1)).flatMap(([a, b]) => all.slice(a, b + 1));
  });
}

export function planPrint(input: PrintInput): PrintPlan {
  const { song, profile, kind } = input;
  const bars = staffBars(song);
  const runs = staffTempoRuns(bars);
  const texts = tempoTexts(bars, runs, "brief");
  const picked = new Set(input.scores.flatMap((s) => s.trackIds));
  const empty = !song.tracks.some((t) => picked.has(t.id) && t.notes.length > 0);
  const end = bars.length > 0 ? toFloat(bars[bars.length - 1]!.end) : 0;
  const chords = input.chords?.filter((label) => label.at < end).map((label) => ({ label, bar: barIndexAt(bars, label.at) }));
  const shades = new Map<string, string>();
  const trackColor = input.colors
    ? (id: string) => {
        let c = shades.get(id);
        if (c === undefined) shades.set(id, (c = readableColor(input.colors!.get(id) ?? PRINT_INK.text, PRINT_INK.bg, PRINT_INK.text)));
        return c;
      }
    : undefined;
  const colors = new Map(song.tracks.map((t) => [t.id, trackColor?.(t.id) ?? PRINT_INK.text]));
  const approx = new Set<string>();
  const missing = new Set<string>();
  let hidden = 0;

  const rowsOf = (ids: readonly string[], symbols: PrintInput["symbols"]) => staffRows(symbols?.song ?? song, ids, bars, colors, profile.volume, profile.soundingOctave, input.pedals, symbols, input.parts, input.drums, input.style);
  /** 악보 하나의 줄 배정. 손 자리는 타브 보기처럼 그 악보의 켜진 트랙을 모두 보고 정한다 */
  const placesOf = (playerId: string, ids: ReadonlySet<string>): { places: TabPlaces; lines: number } => {
    const tuning = input.tuningOf(playerId);
    const tab: TabTuning = { ...STANDARD_TUNING, strings: tuningStrings(tuning), capo: tuning.capo };
    const all = song.tracks.filter((t) => t.playerId === playerId && (!t.mute || ids.has(t.id)));
    const places = tabPlaces(all, tab);
    for (const t of all) if (ids.has(t.id)) for (const n of t.notes) if (places.missing.has(n.id)) missing.add(n.id);
    return { places, lines: tab.strings.length };
  };
  const build = (ids: readonly string[]): StaffRow[] => {
    if (kind === "staff") return rowsOf(ids, input.symbols);
    const out: StaffRow[] = [];
    // 타브는 그 악보의 오선 바로 아래에 와야 하므로 악보마다 만든다
    // 드럼보로 모으면 타악기는 악보별로 나누지 않고 맨 앞 타악기 트랙 자리에 한 단으로, 타브 없이 놓는다
    const drums = new Set(kind === "both" && input.drums ? ids.filter((id) => song.tracks.some((t) => t.id === id && onDrumStaff(trackInstrument(song, t).canonical))) : []);
    let drumsDone = false;
    const players = [...new Set(ids.map((id) => song.tracks.find((t) => t.id === id)?.playerId))].filter((p): p is string => p !== undefined);
    for (const playerId of players) {
      const tracks = song.tracks.filter((t) => t.playerId === playerId && ids.includes(t.id));
      const all = ids.filter((id) => tracks.some((t) => t.id === id));
      const own = all.filter((id) => !drums.has(id));
      if (!drumsDone && own.length < all.length) {
        drumsDone = true;
        out.push(...rowsOf([...drums], input.symbols));
      }
      if (own.length === 0) continue;
      const { places, lines } = placesOf(playerId, new Set(own));
      const staff = rowsOf(own, kind === "both" ? input.symbols : undefined);
      const voices = staff.flatMap((r) => r.voices);
      if (kind === "both") {
        out.push(...withTab(staff, staffTab(voices, places, lines, bars)));
        continue;
      }
      hidden += voices.reduce((s, v) => s + v.hidden, 0);
      const { tab, columns } = rhythmTab(tracks, voices, places, lines, bars, profile.volume);
      for (const m of tab.measures) for (const v of m.voices) for (const x of v) if (x.item.approx) for (const mark of x.marks) approx.add(mark.noteId);
      const name = song.players.find((p) => p.id === playerId)?.name ?? "";
      const tags = [...new Set(own.flatMap((id) => input.parts?.get(id)?.text ?? []))];
      // 여러 트랙이 한 줄에 모이므로 색을 켜면 트랙 이름을 범례로 적는다 (큰보표와 같게)
      const legend = tracks.map((t) => ({ trackId: t.id, name: t.name, color: colors.get(t.id)! }));
      out.push({ trackId: own[0]!, name, color: PRINT_INK.text, clef: "treble", voices: [columns], tab, tabOnly: true, legend, ...(tags.length > 0 ? { tags } : {}) });
    }
    return out;
  };

  const breaks = barBreaks(song.markers, bars);
  const rehearsals: ReadonlyMap<number, string> = input.rehearsals ? barRehearsals(song.markers, bars) : new Map();
  const tidied = { gaps: 0, overlaps: 0 };
  let canHide = false;
  let tooTall = false;
  let perPage = 0;
  const scale = NOTE_SCALE[input.size];
  const lineWidth = Math.floor(contentWidth() / scale) - STAFF_GUTTER;
  const parts = input.scores
    .filter((s) => s.trackIds.length > 0)
    .map((score): PrintPart => {
      const rows = build(score.trackIds);
      canHide ||= rowBundles(rows).length > 1;
      for (const row of rows) {
        tidied.gaps += row.tidied?.gaps ?? 0;
        tidied.overlaps += row.tidied?.overlaps ?? 0;
        if (row.tabOnly) continue;
        for (const v of row.voices) {
          hidden += v.hidden;
          for (const m of v.measures) for (const it of m.items) if (it.approx) for (const id of [it.noteId, ...(it.chord ?? []).map((c) => c.noteId)]) if (id !== undefined) approx.add(id);
        }
      }
      const widths = barWidths(
        bars,
        rows.map((r) => r.voices),
        PRINT_BAR_ZOOM,
        tempoReserve(bars, texts),
      );
      const key = keyLead(bars);
      const tempo = tempoLead(runs, "brief");
      const wrapped = wrapBars(widths, lineWidth, (i) => key(i) + tempo(i), breaks);
      const head = headHeight({ title: input.title !== "", subs: Math.max(score.lines.length, input.author === "" ? 0 : 1) });
      // 줄 높이는 남은 단의 조합마다 한 번만 센다
      const sets = new Map<string, PrintRows>();
      const shown = shownRows(rows, wrapped.systems, input.hideRests === true).map((own) => {
        const key = own.join();
        let made = sets.get(key);
        if (!made) {
          const list = own.length === rows.length ? rows : own.map((r) => rows[r]!);
          sets.set(key, (made = { rows: list, geom: staffGeom(list, trackColor !== undefined, !!chords) }));
        }
        return made;
      });
      const heights = shown.map(({ geom }, k) => (geom.height + (marksIn(rehearsals, wrapped.systems[k]!).length > 0 ? MARK_ROW : 0)) * scale);
      const newPage = new Set(wrapped.systems.flatMap((sys, k) => (breaks.get(sys.first) === "page" ? [k] : [])));
      const packed = packSystems(heights, { page: contentHeight(), head, gap: SYSTEM_GAP_MM * MM }, newPage);
      tooTall ||= packed.tooTall;
      for (const [a, b] of packed.pages) perPage = Math.max(perPage, b - a + 1);
      return { score, shown, heights, wrapped, pages: packed.pages, head, scale, trackOf: staffTrackOf(song, score.trackIds) };
    });
  const blocked = empty || tooTall;
  return {
    input,
    bars,
    parts,
    pageCount: blocked ? 0 : parts.reduce((s, p) => s + p.pages.length, 0),
    perPage,
    approx: approx.size,
    hidden,
    missing: missing.size,
    tooTall: tooTall && !empty,
    empty,
    tidied,
    canHide,
    rehearsals,
    runs,
    texts,
    chords,
    trackColor,
  };
}

/** 그 줄에 적을 연습 기호 [마디, 글] */
const marksIn = (rehearsals: ReadonlyMap<number, string>, sys: { readonly first: number; readonly last: number }): (readonly [number, string])[] =>
  [...rehearsals].filter(([i]) => i >= sys.first && i <= sys.last);

/** 연습 기호 줄: 마디 왼쪽 끝에 맞춘 네모 안 글자. 앞 기호와 겹치면 오른쪽으로 민다 */
function drawRehearsals(marks: readonly (readonly [number, string])[], leftOf: (bar: number) => number, width: number, scale: number, font: string): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${MARK_ROW}`);
  svg.setAttribute("width", String(width * scale));
  svg.setAttribute("height", String(MARK_ROW * scale));
  svg.setAttribute("class", "print-marks");
  let edge = 0;
  for (const [bar, name] of marks) {
    const text = rehearsalText(name);
    const w = textWidth(text, MARK_FONT, "bold", "normal", font) + 10;
    const x = Math.max(edge, Math.min(leftOf(bar), width - w - 1));
    edge = x + w + 4;
    const rect = document.createElementNS(NS, "rect");
    for (const [k, v] of Object.entries({ x: x + 0.5, y: 3.5, width: w, height: MARK_ROW - 8, fill: "none", stroke: PRINT_INK.text, "stroke-width": 1.2 })) rect.setAttribute(k, String(v));
    const label = document.createElementNS(NS, "text");
    for (const [k, v] of Object.entries({ x: x + 5.5, y: MARK_ROW - 9.5, "font-size": MARK_FONT, "font-weight": "bold", "font-family": font, fill: PRINT_INK.text })) label.setAttribute(k, String(v));
    label.textContent = text;
    svg.append(rect, label);
  }
  return svg;
}

function box(className: string, text?: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** 그린 그림을 벡터 그대로 줄인다. 화면 배율(rem)을 따르지 않게 크기를 속성으로 적는다 */
function shrink(host: HTMLElement, width: number, height: number, scale: number): void {
  const svg = host.querySelector("svg");
  if (!svg) return;
  svg.style.width = "";
  svg.style.height = "";
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", String(width * scale));
  svg.setAttribute("height", String(height * scale));
}

/** 쪽 하나를 그린다 (k는 0부터, 모든 악보를 이어 센다) */
export function printPage(vf: VexFlowModule, plan: PrintPlan, k: number, font: string): HTMLElement {
  let at = k;
  const part = plan.parts.find((p) => at < p.pages.length || ((at -= p.pages.length), false));
  const page = box("print-page");
  if (!part) return page;
  const { title, author } = plan.input;
  if (at === 0 && part.head > 0) {
    const head = box("print-head");
    head.style.height = `${part.head / MM}mm`;
    if (title !== "") head.append(box("print-title", title));
    const subs = Math.max(part.score.lines.length, author === "" ? 0 : 1);
    for (let i = 0; i < subs; i++) {
      const sub = box("print-sub");
      sub.append(box("print-left", part.score.lines[i] ?? ""), box("print-right", i === 0 ? author : ""));
      head.append(sub);
    }
    page.append(head);
  }
  const { wrapped, scale } = part;
  const lineWidth = Math.floor(contentWidth() / scale) - STAFF_GUTTER;
  const trackColor = plan.trackColor;
  const noteColor = trackColor
    ? (id: string) => {
        const tr = part.trackOf.get(id);
        return tr === undefined ? undefined : trackColor(tr);
      }
    : undefined;
  const [first, last] = part.pages[at]!;
  for (let s = first; s <= last; s++) {
    const sys = wrapped.systems[s]!;
    const { rows, geom } = part.shown[s]!;
    const el = box("print-system");
    // 줄 사이는 다음 줄과의 사이라 마지막 줄에는 없다
    el.style.height = `${part.heights[s]! / MM + (s < last ? SYSTEM_GAP_MM : 0)}mm`;
    const gutter = box("");
    const body = box("");
    el.append(gutter, body);
    const width = wrapped.left[sys.last]! + wrapped.width[sys.last]! - wrapped.left[sys.first]!;
    // 마디 하나가 종이보다 넓으면 그 줄만 더 줄인다
    const fit = scale * Math.min(1, (STAFF_GUTTER + lineWidth) / (STAFF_GUTTER + width));
    const marks = marksIn(plan.rehearsals, sys);
    if (marks.length > 0) {
      el.style.paddingTop = `${(MARK_ROW * scale) / MM}mm`;
      el.prepend(drawRehearsals(marks, (bar) => STAFF_GUTTER + wrapped.left[bar]! - wrapped.left[sys.first]!, STAFF_GUTTER + Math.max(lineWidth, width), fit, font));
    }
    drawGutter(vf, gutter, rows, STAFF_GUTTER, PRINT_INK, trackColor, geom, undefined, font);
    drawStaff(vf, body, plan.bars, wrapped, rows, [sys.first, sys.last], PRINT_INK, {
      font,
      repeatKey: true,
      geom,
      chords: plan.chords,
      trackOf: part.trackOf,
      ...(noteColor ? { noteColor } : {}),
      tempo: { mode: "brief", runs: plan.runs, texts: plan.texts },
    });
    shrink(gutter, STAFF_GUTTER, geom.height, fit);
    shrink(body, width + 2, geom.height, fit);
    page.append(el);
  }
  const foot = box("print-foot");
  const left = box("print-left", [title, part.score.name ?? ""].filter((x) => x !== "").join(" · "));
  // 첫 쪽에만: 실제와 다른 길이로 그린 음이 있음을 종이에도 남긴다
  if (k === 0 && plan.input.note && plan.tidied.gaps + plan.tidied.overlaps > 0) left.append(box("print-note", plan.input.note(plan.tidied)));
  foot.append(left, box("print-right", `${at + 1} / ${part.pages.length}`));
  page.append(foot);
  return page;
}

/** 앱 글꼴 (언어마다 다르다). 글자 폭을 재고 그리는 데 같은 값을 쓴다 */
export function printFont(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--ui-font").trim() || "sans-serif";
}

/**
 * 종이 한 쪽의 모양. 미리 보기와 인쇄가 같이 쓴다. 화면 스타일(app.css)에 두지 않는다: 그쪽은 화면 배율을 따르는 글자 크기와
 * 테마 색 변수를 쓰는데, 종이는 mm·pt 고정 크기에 검은색이어야 해서 창이 열려 있는 동안만 따로 붙인다
 */
const PAPER_CSS = `
.print-page {
  position: relative;
  box-sizing: border-box;
  width: 210mm;
  height: 296.5mm;
  padding: 12mm 12mm 14mm;
  overflow: hidden;
  background: #fff;
  color: #000;
  color-scheme: light;
  font-family: var(--ui-font);
  line-height: 1.3;
  text-align: left;
}
.print-title {
  height: 11mm;
  overflow: hidden;
  font-size: 20pt;
  font-weight: 600;
  line-height: 10mm;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.print-sub {
  display: flex;
  justify-content: space-between;
  gap: 8mm;
  height: 6mm;
  font-size: 10pt;
  line-height: 6mm;
}
.print-left {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.print-right {
  flex: none;
  max-width: 50%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.print-note {
  display: inline;
  margin-left: 4mm;
  font-size: 7.5pt;
}
.print-system {
  display: flex;
  position: relative;
  box-sizing: border-box;
  align-items: flex-start;
}
.print-system > div {
  flex: none;
  line-height: 0;
}
.print-marks {
  position: absolute;
  top: 0;
  left: 0;
}
.print-foot {
  position: absolute;
  right: 12mm;
  bottom: 7mm;
  left: 12mm;
  display: flex;
  justify-content: space-between;
  gap: 8mm;
  font-size: 9pt;
}
#print-root {
  position: fixed;
  top: 0;
  left: -10000px;
}
@media print {
  html.printing,
  html.printing body {
    height: auto;
    overflow: visible;
    background: #fff;
    color-scheme: light;
  }
  html.printing body > :not(#print-root) {
    display: none !important;
  }
  html.printing #print-root {
    position: static;
  }
  html.printing .print-page {
    break-after: page;
    break-inside: avoid;
    print-color-adjust: exact;
  }
  html.printing .print-page:last-child {
    break-after: auto;
  }
}
`;

/** 종이 모양을 문서에 붙인다. 돌려주는 함수로 뗀다 */
export function installPaper(): () => void {
  const style = document.createElement("style");
  style.textContent = PAPER_CSS;
  document.head.append(style);
  return () => style.remove();
}

let clear: (() => void) | undefined;

/** 인쇄용 쪽을 치운다. 창을 닫거나 설정을 바꾸거나 다시 인쇄할 때 부른다 */
export function clearPrint(): void {
  clear?.();
  clear = undefined;
}

/**
 * 모든 쪽을 문서 끝에 만들고 브라우저 인쇄 화면을 연다. 그리는 동안 화면이 멈추지 않게 나눠 그리고, cancelled가 true면 그만둔다.
 * 쪽은 인쇄 화면이 닫혀도 바로 치우지 않는다: 아이패드는 인쇄 화면이 열려 있는 동안에도 문서를 다시 읽는다 (clearPrint가 치운다)
 */
export async function printAll(vf: VexFlowModule, plan: PrintPlan, onprogress: (done: number) => void, cancelled: () => boolean): Promise<boolean> {
  clearPrint();
  const root = box("");
  root.id = "print-root";
  root.setAttribute("aria-hidden", "true");
  const sheet = document.createElement("style");
  // 이 창에서 인쇄할 때만: 브라우저 여백과 주소·날짜를 없앤다 (여백은 쪽 상자 안에 있다)
  sheet.textContent = "@page { size: A4 portrait; margin: 0; }";
  document.body.append(root);
  document.head.append(sheet);
  const oldTitle = document.title;
  // PDF 파일 이름은 문서 제목을 따른다
  const name = plan.input.title;
  clear = () => {
    root.remove();
    sheet.remove();
    document.documentElement.classList.remove("printing");
    if (name !== "" && document.title === name) document.title = oldTitle;
  };
  const font = printFont();
  // 그리는 사이 설정이 바뀌어 치워졌으면 그만둔 것과 같다
  const given = () => cancelled() || !root.isConnected;
  let rested = performance.now();
  for (let k = 0; k < plan.pageCount; k++) {
    root.append(printPage(vf, plan, k, font));
    onprogress(k + 1);
    if (performance.now() - rested > 40) {
      await new Promise((done) => setTimeout(done));
      rested = performance.now();
    }
    if (given()) {
      clearPrint();
      return false;
    }
  }
  await document.fonts?.ready;
  if (given()) {
    clearPrint();
    return false;
  }
  if (name !== "") document.title = name;
  document.documentElement.classList.add("printing");
  window.print();
  return true;
}
