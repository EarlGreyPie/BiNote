import type { Song } from "@mmlce/core";
import { parseTrillMade } from "../trillOptions";

/**
 * 곡에 쓰인 주법의 수 (GuideFacts.song.techniques, 예제 곡 걸음·정거장 검사가 함께 쓴다):
 * - 만든 기록: 도구마다 기록 수. 트릴 창은 설정의 종류대로 trill·tremolo로 나눈다
 * - 실험실 음 표시: 종류마다(ghost·harmonic) 음 수
 * - tie: &로 다음 음과 이은 음 수
 */
export function techniquesOf(song: Pick<Song, "made" | "tracks">): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (key: string) => (out[key] = (out[key] ?? 0) + 1);
  for (const m of song.made ?? []) add(m.tool === "trill" ? parseTrillMade(m.options).choice.kind : m.tool);
  for (const t of song.tracks)
    for (const n of t.notes) {
      if (n.lab) add(n.lab.kind);
      if (n.tie === "next") add("tie");
    }
  return out;
}
