import { GRAND_SPLIT, pitchForLetter, toFloat, type Note, type OttavaMark, type Rat, type Song } from "@mmlce/core";
import type { StaffRow } from "./staffDraw";
import { staffLineAt, type StaffGeom } from "./staffLayout";

/**
 * 오선보 눌러 넣기 (실험실 staffClick)의 셈: 누른 자리 → 단과 줄 → 넣을 높이. 곡을 바꾸지 않는다.
 * 넣기와 놓을 자리 미리 보기가 같은 값을 써서 보인 자리에 그대로 들어간다
 */

/** 덧줄이 이보다 많이 필요한 곳은 단 밖이다 (누르면 편집 커서만 옮긴다) */
const MAX_LEDGERS = 3;

export interface StaffLine {
  /** 단 번호 (rows) */
  readonly row: number;
  /** 온음 자리 (옥타브 × 7 + 글자 순서) */
  readonly step: number;
  /** 음표 머리 자리와 덧줄 (줄 안 y) */
  readonly y: number;
  readonly ledgers: readonly number[];
}

/** 줄 안 y에서 가장 가까운 단의 줄이나 칸. 단에서 멀거나 음 높이를 적지 않는 단(타악기)이면 undefined */
export function staffLine(rows: readonly StaffRow[], geom: Pick<StaffGeom, "staveY">, y: number): StaffLine | undefined {
  let best: (StaffLine & { readonly far: number }) | undefined;
  rows.forEach((row, r) => {
    if (row.tabOnly) return;
    const at = staffLineAt(geom.staveY[r]!, row.clef, y);
    if (!best || at.far < best.far) best = { row: r, ...at };
  });
  if (!best || rows[best.row]!.clef === "percussion" || best.ledgers.length > MAX_LEDGERS) return undefined;
  const { far: _, ...line } = best;
  return line;
}

const LETTERS = ["c", "d", "e", "f", "g", "a", "b"] as const;
const NATURAL = [0, 2, 4, 5, 7, 9, 11] as const;

/** 그 줄에 적는 음의 실제 높이: 조표를 따르고(글쇠 A-G와 같은 pitchForLetter. 드럼처럼 조표를 따르지 않는 트랙은 undefined), 올려 적은 만큼(shift) 되돌린다. 0-127 밖이면 undefined */
export function linePitch(step: number, fifths: number | undefined, shift: number): number | undefined {
  const letter = ((step % 7) + 7) % 7;
  const written = pitchForLetter(LETTERS[letter]!, 12 * (Math.floor(step / 7) + 1) + NATURAL[letter]!, fifths);
  if (written === undefined) return undefined;
  const pitch = written - shift;
  return pitch >= 0 && pitch <= 127 ? pitch : undefined;
}

/** 이 트랙의 음이 그려지는 단인지. 가온 도로 나눈 큰보표와 아직 음이 없는 트랙은 위아래 단 모두 */
export function ownsRow(song: Song, rows: readonly StaffRow[], r: number, trackId: string): boolean {
  const has = (row: StaffRow | undefined) => !!row && (row.legend ? row.legend.some((l) => l.trackId === trackId) : row.trackId === trackId);
  if (has(rows[r])) return true;
  const upper = rows[r]?.braceDown ? r : rows[r - 1]?.braceDown ? r - 1 : undefined;
  if (upper === undefined || !(has(rows[upper]) || has(rows[upper + 1]))) return false;
  return rows[upper]!.split === "pitch" || song.tracks.find((t) => t.id === trackId)?.notes.length === 0;
}

/** 이 단에 그려진 꺾쇠 가운데 at을 덮는 것. 음 하나짜리 꺾쇠나 마지막 음의 가운데도 든다 */
export const rowOttava = (row: StaffRow | undefined, at: Rat): OttavaMark | undefined => row?.ottava?.find((o) => o.from <= toFloat(at) + 1e-9 && toFloat(at) < o.to - 1e-9)?.mark;

/** 이 트랙에 넣는 음이 그려질 단의 꺾쇠. 가온 도로 나눈 큰보표는 적는 높이(shift = 올려 적은 반음 수)로 단을 정한다 */
export function ottavaForInput(song: Song, rows: readonly StaffRow[], trackId: string, pitch: number, at: Rat, shift = 0): Note["ottava"] | undefined {
  const own = rows.flatMap((row, r) => (ownsRow(song, rows, r, trackId) ? [row] : []));
  const mark = rowOttava(own.length > 1 && own[0]!.braceDown && pitch + shift < GRAND_SPLIT ? own[1] : own[0], at);
  return mark === undefined ? undefined : mark === "8va" ? 1 : -1;
}

/** 그 단을 누르면 선택할 트랙: 단에 적힌 첫 트랙 */
export const trackOfRow = (row: StaffRow): string => row.legend?.[0]?.trackId ?? row.trackId;

/** 미리 보기가 바뀌었는지 볼 열쇠: 시간 칸과 줄 */
export const lineKey = (at: Rat, line: StaffLine): string => `${toFloat(at)}/${line.row}/${line.step}`;
