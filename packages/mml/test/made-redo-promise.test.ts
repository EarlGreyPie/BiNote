import { describe, expect, it } from "vitest";
import { emptySong, History, rat, restoreMade, retimed, withPromise, type Note, type Song } from "@mmlce/core";
import { applyMadeRestore, madeCommand, promiseGuard, setTracksNotes } from "../src/index.js";

// 만든 것 다시 고치기의 약속: 옛 결과가 아니라 되돌린 곡과 견준다 (페달·다음 음까지 늘이기를 더 짧게 다시 고치기)

const note = (id: string, at: number, len: number): Note => ({ id, start: rat(at, 4), dur: rat(len, 4), pitch: 60, vol: 12, tie: "none" });
const song: Song = {
  ...emptySong({ title: "", author: "", profileId: "mobile" }),
  players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
  tracks: [{ id: "t1", playerId: "p1", name: "가락", color: "#000", role: "melody", mute: false, solo: false, notes: [note("a", 0, 1), note("b", 4, 1)], spelling: {} }],
};
/** 마지막 음의 길이를 바꾸는 도구 (길이가 줄지 않는다는 약속을 단다) */
const lengthen = (len: number) => withPromise(setTracksNotes([{ trackId: "t1", notes: [note("a", 0, 1), note("b", 4, len)] }], "늘이기", "hold"), {});
const info = { tool: "pedal", options: {}, picked: ["a", "b"] } as const;
const lastOf = (h: History) => h.song.tracks[0]!.notes.at(-1)!.dur;

function made(len: number) {
  const h = new History(song, promiseGuard);
  h.run(madeCommand(lengthen(len), info));
  const plan = restoreMade(h.song, [h.song.made![0]!.id]);
  if (!plan.ok) throw new Error("restore");
  return { h, base: (s: Song) => applyMadeRestore(s, plan) };
}

describe("다시 고치기의 약속", () => {
  it("늘였던 음을 덜 늘이게 다시 고칠 수 있고, 실행 취소하면 앞의 결과로 돌아온다", () => {
    for (const wrap of [(c: ReturnType<typeof madeCommand>) => c, retimed]) {
      const { h, base } = made(4);
      h.run(wrap(madeCommand(lengthen(2), info, base)));
      expect(lastOf(h)).toEqual(rat(2, 4));
      h.undo();
      expect(lastOf(h)).toEqual(rat(4, 4));
    }
  });

  it("되돌린 곡보다 짧게 만드는 다시 고치기와, 다시 고치기가 아닌 줄이기는 그대로 거절한다", () => {
    const { h, base } = made(4);
    // hold가 없으면 끝 쉼표를 채우지 않아 트랙이 정말로 짧아진다
    const shorten = (notes: readonly Note[]) => withPromise(setTracksNotes([{ trackId: "t1", notes }], "줄이기"), {});
    h.run(madeCommand(shorten([note("a", 0, 1)]), info, base));
    expect(lastOf(h)).toEqual(rat(4, 4));
    h.run(shorten([note("a", 0, 1), note("b", 4, 2)]));
    expect(lastOf(h)).toEqual(rat(4, 4));
  });
});
