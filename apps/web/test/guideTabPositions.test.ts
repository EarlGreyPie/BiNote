import { describe, expect, it } from "vitest";
import { rawMessage, type MessageKey } from "@mmlce/i18n";
import { STANDARD_TUNING, staffBars, toFloat } from "@mmlce/core";
import { readExample } from "../src/lib/examples";
import { tabEventsOf } from "../src/lib/tabMarks";
import { scoreTuningOf, tuningStrings } from "../src/lib/tunings";
import { DANNY_BOY_TOPIC } from "../src/lib/guide/topics/examples";

/**
 * 타브 예제(대니 보이) 걸음 글에 함께 적은 줄·프렛 번호가 예제를 열었을 때 타브에 보이는 자리와 같은지.
 * 예제 곡이나 타브 줄 고르기가 바뀌면 글이 틀린 자리를 가리키게 되므로 여기서 잡는다
 */
describe("대니 보이 걸음 글의 줄·프렛", () => {
  /** "4번 줄 7프렛", "2번 줄 3→0프렛", "2번 줄 3프렛→0프렛" → [줄, 프렛] 목록 */
  function positions(text: string): [number, number][] {
    const out: [number, number][] = [];
    for (const m of text.matchAll(/(\d)번 줄 (\d+)(?:프렛)?(?:→(\d+)프렛)?/g)) {
      out.push([Number(m[1]), Number(m[2])]);
      if (m[3] !== undefined) out.push([Number(m[1]), Number(m[3])]);
    }
    return out;
  }

  it("글에 적은 자리마다 그 걸음 마디의 타브에 그 음이 있다", async () => {
    const read = await readExample("dannyBoy");
    const song = read.song;
    const bars = staffBars(song);
    const player = song.players[0]!;
    const st = scoreTuningOf(player.tab);
    const tuning = st ? { ...STANDARD_TUNING, strings: tuningStrings(st), capo: st.capo } : STANDARD_TUNING;
    const events = tabEventsOf(
      song.tracks.filter((tr) => tr.playerId === player.id && !tr.mute),
      tuning,
    );
    const steps = DANNY_BOY_TOPIC.parts.flatMap((p) => p.steps).filter((s) => s.bars);
    let checked = 0;
    for (const step of steps) {
      // 고스트 노트 걸음은 띠가 7-8마디를 보이지만 글은 5-8·13-14마디를 가리킨다
      const [lo, hi] = step.id === "ghost" ? [5, 14] : step.bars!;
      const from = toFloat(bars.find((b) => b.number === lo)!.start);
      const to = toFloat(bars.find((b) => b.number === hi)!.end);
      const here = new Set(
        events
          .filter((e) => toFloat(e.start) >= from - 1e-9 && toFloat(e.start) < to - 1e-9)
          .flatMap((e) => e.notes.flatMap((x) => (x.at ? [`${x.at.string}/${x.at.fret}`] : []))),
      );
      for (const key of [`guide.dannyBoy.${step.id}`, `guide.dannyBoy.${step.id}More`, `lesson.dannyBoy.${step.id}`]) {
        const text = rawMessage("ko", key as MessageKey) ?? "";
        for (const [s, f] of positions(text)) {
          expect(here.has(`${s}/${f}`), `${key}: ${s}번 줄 ${f}프렛`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(10);
  });
});
