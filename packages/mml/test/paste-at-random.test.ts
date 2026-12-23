import { describe, expect, it } from "vitest";
import { History, type Note } from "@mmlce/core";
import { planPasteAt, pasteSongAt, promiseGuard, scoreEnd } from "../src/index.js";
import { barsOf, randomOptions, randomSong } from "./paste-random.js";

/** 원본·옵션도 씨앗으로: 붙일 마디, 원본 마디 구간, 두 방법, 트랙 맞춤(이 곡 트랙·새 트랙·새 악보·가져오지 않음), 템포·마커 켬·끔 */
const shape = (notes: readonly Note[]) =>
  [...notes]
    .map((n) => `${n.pitch}|${n.vol}|${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}|${n.tie}`)
    .sort()
    .join(",");

/** 붙이기를 거절해도 되는 까닭 (고른 트랙이 맞지 않음 등). 그 밖의 거절(약속 검사, 끝 쉼표 잃음)은 시험 실패 */
const FINE = new Set(["no-notes", "duplicate-target", "missing-target", "solo-score"]);

const RUNS = 2000;
/** PC 마비노기(틱 셈) 곡으로도 돌린다 */
const PC_RUNS = 300;

describe("다른 곡 이어 붙이기 무작위 곡 시험", () => {
  for (const [profileId, runs] of [["mobile", RUNS], ["pc", PC_RUNS]] as const)
  it(`${profileId} 무작위 곡 ${runs}번: 약속 검사를 지나고, 실행 취소·다시 실행이 정확하고, 빈 뒤 끼워 넣기는 덮어쓰기와 같다`, () => {
    const failures: string[] = [];
    let pasted = 0;
    // 넓게 돌려 찾은 씨앗도 늘 본다 (9119, 10676: 덮어쓴 구간 안에서 시작한 박자를 구간 끝에 되살리지 않음)
    const extra = profileId === "mobile" ? [9119, 10676] : [];
    for (const seed of [...Array.from({ length: runs }, (_, k) => k + 1), ...extra]) {
      if (failures.length >= 5) break;
      const song = randomSong(seed, "", profileId);
      const source = randomSong(seed + 100000, "x", profileId);
      const o = randomOptions(seed, song, source);
      const result = planPasteAt(song, source, o);
      if (!result.ok) {
        if (!FINE.has(result.problem)) failures.push(`씨앗 ${seed}: ${result.problem} (${o.mode})`);
        continue;
      }
      pasted++;
      // History로 넣고 실행 취소하면 앞 곡, 다시 실행하면 뒤 곡 (약속 검사를 편집 검사로 다시 본다)
      const history = new History(song, promiseGuard);
      const after = history.run(pasteSongAt(source, o, "붙이기", result.promise));
      if (history.refused) failures.push(`씨앗 ${seed}: 편집 검사 거절`);
      else if (after !== song) {
        if (JSON.stringify(history.undo()) !== JSON.stringify(song)) failures.push(`씨앗 ${seed}: 실행 취소가 앞 곡과 다름`);
        if (JSON.stringify(history.redo()) !== JSON.stringify(result.song)) failures.push(`씨앗 ${seed}: 다시 실행이 뒤 곡과 다름`);
      }
      // 곡 끝 뒤에 붙이면 끼워 넣기와 덮어쓰기의 음이 같다
      if (o.mode === "insert" && o.at.n / o.at.d >= scoreEnd(song.tracks).n / scoreEnd(song.tracks).d) {
        const over = planPasteAt(song, source, { ...o, mode: "overwrite" });
        if (!over.ok) failures.push(`씨앗 ${seed}: 곡 끝 뒤 덮어쓰기 거절 ${over.problem}`);
        else if (over.song.tracks.map((t) => shape(t.notes)).join(";") !== result.song.tracks.map((t) => shape(t.notes)).join(";"))
          failures.push(`씨앗 ${seed}: 곡 끝 뒤 끼워 넣기와 덮어쓰기의 음이 다름`);
      }
    }
    expect(failures).toEqual([]);
    // 시험이 거절만 보지 않게: 대부분은 실제로 붙는다
    expect(pasted).toBeGreaterThan(runs * 0.6);
  }, 120_000);
});
