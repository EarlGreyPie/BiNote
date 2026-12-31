import { add, drumSeat, GRAND_SPLIT, ottavaShift, plainAccidental, spellOf, staffNoteName, toFloat, trackInstrument, type Song, type StaffBar } from "@mmlce/core";
import type { RecordGhost } from "../recordPlan";
import { rowOttava } from "../staffClick";
import type { StaffRow } from "../staffDraw";
import { trackWriting, type StaffStyle } from "../staffRows";
import { barIndexAt, staffHead, type StaffGeom } from "../staffLayout";

/** 오선보에 흐리게 겹쳐 그릴 음 하나 (번호에 마우스를 올려 본 녹음). y는 줄 안 자리 */
export interface StaffGhost {
  readonly from: number;
  readonly to: number;
  readonly y: number;
  readonly ledgers: readonly number[];
  /** 조표와 다르면 붙이는 임시표 */
  readonly accidental: "" | "♯" | "♭" | "♮" | "𝄪" | "𝄫";
  /** 두드려 넣기: 있던 음과 겹쳐 넣지 못한 두드림 (×) / 넣을 음 (녹음 색). 없으면 올려 본 녹음 */
  readonly mark: "live" | "miss" | undefined;
}

const GHOST_ACCIDENTAL = { "#": "♯", b: "♭", n: "♮", "##": "𝄪", bb: "𝄫" } as const;

/** 덧줄이 이보다 많으면 큰보표의 다른 단에 그린다 */
const MAX_LEDGERS = 3;

/**
 * 녹음의 음을 지금 그려진 단 위에 놓는다. 곡을 바꾸지 않고 자리만 보여 주므로 음표 길이는 가로줄로 나타낸다.
 * 단은 음이 들어갈 트랙의 단이고, 큰보표는 그 트랙이 그려진 단(가온 도로 나눴으면 음 높이대로)이다. 트랙이 화면에 없으면 뺀다.
 * 8va·8vb 꺾쇠 안이면 그 단의 음처럼 한 옥타브 옮겨 적는다
 */
export function staffGhosts(song: Song, rows: readonly StaffRow[], geom: Pick<StaffGeom, "staveY">, bars: readonly StaffBar[], ghosts: readonly (Pick<RecordGhost, "trackId" | "start" | "dur" | "pitch"> & Partial<Pick<RecordGhost, "kind">>)[], soundingOctave: Readonly<Record<string, number>> = {}, style: StaffStyle = {}): StaffGhost[] {
  const out: StaffGhost[] = [];
  if (bars.length === 0) return out;
  const end = toFloat(bars[bars.length - 1]!.end);
  const has = (row: StaffRow | undefined, id: string) => !!row?.legend?.some((l) => l.trackId === id);
  for (const g of ghosts) {
    const from = toFloat(g.start);
    const track = song.tracks.find((x) => x.id === g.trackId);
    if (!track || from >= end) continue;
    const fifths = bars[barIndexAt(bars, from)]!.fifths;
    const canonical = trackInstrument(song, track).canonical;
    // 현악기를 모은 단은 그 단이 올려 적은 만큼
    const own = rows.findIndex((r) => r.shift !== undefined && (r.trackId === track.id || has(r, track.id)));
    const pitch = g.pitch + (rows[own]?.shift ?? trackWriting(song, track, soundingOctave, style).shift);
    // 겹쳐 보이는 음은 다음 음을 모르므로 조표만 보고 고른 이름을 쓴다
    const name = style.keyNames ? staffNoteName(pitch, fifths) : undefined;
    const writtenAt = (r: number) => pitch + ottavaShift(rowOttava(rows[r], g.start));
    const headAt = (r: number) => staffHead(geom.staveY[r]!, rows[r]!.clef, writtenAt(r), fifths, rows[r]!.drum ? drumSeat(canonical, g.pitch) : undefined, name);
    const upper = rows.findIndex((r, i) => r.braceDown && (has(r, track.id) || has(rows[i + 1], track.id)));
    let row = own >= 0 ? own : rows.findIndex((r) => r.trackId === track.id || (r.drum && has(r, track.id)));
    if (upper >= 0) {
      const byPitch = pitch >= GRAND_SPLIT ? upper : upper + 1;
      row = rows[upper]!.split !== "track" ? byPitch : has(rows[upper], track.id) ? upper : upper + 1;
      if (headAt(row).ledgers.length > MAX_LEDGERS) row = byPitch;
    }
    if (row < 0) continue;
    const acc = rows[row]!.clef === "percussion" ? undefined : plainAccidental(spellOf({ pitch: writtenAt(row), ...(name === undefined ? {} : { name }) }, fifths), fifths);
    out.push({ from, to: Math.min(end, toFloat(add(g.start, g.dur))), ...headAt(row), accidental: acc ? GHOST_ACCIDENTAL[acc] : "", mark: g.kind === "placed" ? "live" : g.kind === "dropped" ? "miss" : undefined });
  }
  return out;
}
