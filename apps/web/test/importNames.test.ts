import { MOBILE_PROFILE } from "@mmlce/core";
import { analyzeMidi, midiToSong, readSmf, suggestPlan, writeSmf, type ImportPlan, type SmfEvent } from "@mmlce/midi";
import { describe, expect, it } from "vitest";
import { slotNames, withNames } from "../src/lib/importNames";

/** 연주자 12명(두 자리 번호까지). 첫 연주자는 9음 화음이라 둘로 나뉜다 */
const analysis = (() => {
  const tracks = Array.from({ length: 12 }, (_, i) => {
    const channel = i < 9 ? i : i + 1;
    const pitches = i === 0 ? [40, 44, 47, 52, 56, 59, 64, 68, 71] : [60 + i];
    const notes = [0, 480, 960].flatMap((tick): SmfEvent[] => [
      ...pitches.map((pitch): SmfEvent => ({ tick, type: "noteOn", channel, pitch, velocity: 90 })),
      ...pitches.map((pitch): SmfEvent => ({ tick: tick + 400, type: "noteOff", channel, pitch })),
    ]);
    return { events: [{ tick: 0, type: "program", channel, program: i * 8 } as SmfEvent, ...notes] };
  });
  return analyzeMidi(readSmf(writeSmf({ format: 1, ppq: 480, tracks })));
})();

describe("가져오기 창의 연주자 이름", () => {
  const base = suggestPlan(analysis, MOBILE_PROFILE);
  // 빈 이름, 바꿔 넣기 기호($&), 번호처럼 보이는 이름, 같은 이름도 친 그대로 들어가야 한다
  const names = ["피아노", "", "$& $1", "1", "같은 이름", "같은 이름", "a (2)", "h", "i", "j", "k", "열둘째"];
  const players = base.players.map((p, k) => ({ ...p, name: names[k]!, chords: k === 0 ? 9 : 1 }));

  it.each([
    ["칸 맞춤", {}],
    ["적힌 길이 그대로 (MusicXML·기타 프로)", { quantize: { exact: true } }],
    ["새 방식", { order: "fresh", dedupeAcrossParts: true }],
  ] as [string, Partial<ImportPlan>][])("자리표로 만든 뒤 이름을 넣은 곡이 처음부터 이름을 넣고 만든 곡과 같다: %s", (_, extra) => {
    expect(players).toHaveLength(12);
    const direct = midiToSong(analysis, { ...base, ...extra, players }, MOBILE_PROFILE, "곡");
    const slotted = midiToSong(analysis, { ...base, ...extra, players: slotNames(players) }, MOBILE_PROFILE, "곡");
    expect(direct.song.players.map((p) => p.name)).toContain("피아노 (2)");
    expect(withNames(slotted.song, names)).toEqual(direct.song);
    expect({ ...slotted, song: undefined }).toEqual({ ...direct, song: undefined });
  });
});
