import { add, drumSeat, GRAND_SPLIT, keyAlter, staffOctaveOf, staffSpell, toFloat, trackInstrument, type Song, type StaffBar } from "@mmlce/core";
import type { RecordGhost } from "../recordPlan";
import type { StaffRow } from "../staffDraw";
import { barIndexAt, staffHead, type StaffGeom } from "../staffLayout";

/** 오선보에 흐리게 겹쳐 그릴 음 하나 (번호에 마우스를 올려 본 녹음). y는 줄 안 자리 */
export interface StaffGhost {
  readonly from: number;
  readonly to: number;
  readonly y: number;
  readonly ledgers: readonly number[];
  /** 조표와 다르면 붙이는 임시표 */
  readonly accidental: "" | "♯" | "♭" | "♮";
  /** 두드려 넣기: 있던 음과 겹쳐 넣지 못한 두드림 (×) / 넣을 음 (녹음 색). 없으면 올려 본 녹음 */
  readonly mark: "live" | "miss" | undefined;
}

/** 덧줄이 이보다 많으면 큰보표의 다른 단에 그린다 */
const MAX_LEDGERS = 3;

/**
 * 녹음의 음을 지금 그려진 단 위에 놓는다. 곡을 바꾸지 않고 자리만 보여 주므로 음표 길이는 가로줄로 나타낸다.
 * 단은 음이 들어갈 트랙의 단이고, 큰보표는 그 트랙이 그려진 단(가온 도로 나눴으면 음 높이대로)이다. 트랙이 화면에 없으면 뺀다
 */
export function staffGhosts(song: Song, rows: readonly StaffRow[], geom: Pick<StaffGeom, "staveY">, bars: readonly StaffBar[], ghosts: readonly (Pick<RecordGhost, "trackId" | "start" | "dur" | "pitch"> & Partial<Pick<RecordGhost, "kind">>)[], soundingOctave: Readonly<Record<string, number>> = {}): StaffGhost[] {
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
    const pitch = g.pitch + staffOctaveOf(canonical, soundingOctave).shift;
    const headAt = (r: number) => staffHead(geom.staveY[r]!, rows[r]!.clef, pitch, fifths, rows[r]!.drum ? drumSeat(canonical, g.pitch) : undefined);
    const upper = rows.findIndex((r, i) => r.braceDown && (has(r, track.id) || has(rows[i + 1], track.id)));
    let row = rows.findIndex((r) => r.trackId === track.id || (r.drum && has(r, track.id)));
    if (upper >= 0) {
      const byPitch = pitch >= GRAND_SPLIT ? upper : upper + 1;
      row = rows[upper]!.split !== "track" ? byPitch : has(rows[upper], track.id) ? upper : upper + 1;
      if (headAt(row).ledgers.length > MAX_LEDGERS) row = byPitch;
    }
    if (row < 0) continue;
    const sp = staffSpell(pitch, fifths);
    const plain = rows[row]!.clef === "percussion" || sp.alter === keyAlter(sp.letter, fifths);
    out.push({ from, to: Math.min(end, toFloat(add(g.start, g.dur))), ...headAt(row), accidental: plain ? "" : sp.alter === 1 ? "♯" : sp.alter === -1 ? "♭" : "♮", mark: g.kind === "placed" ? "live" : g.kind === "dropped" ? "miss" : undefined });
  }
  return out;
}
