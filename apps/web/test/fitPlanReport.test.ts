import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOBILE_PROFILE } from "@mmlce/core";
import { read3mle, readProject } from "@mmlce/fileio";
import { fitPlan, FIT_PLAN_CUTS, measureTracks, type FitPlanCut, type FitPlanKnown } from "@mmlce/mml";
import { ensembleSong } from "../e2e/fitPlanSong";

// 곡 전체 계획을 실제 곡으로 재는 스크립트. 곡 파일은 저장소에 넣지 않으므로 평소에는 건너뛴다.
//   MMLCE_PLAN_SONG="곡.mme 또는 곡.mml (sample이면 e2e의 만든 곡)" [MMLCE_PLAN_TARGETS=24,18,12,6] [MMLCE_PLAN_CUT=inner] npx vitest run apps/web/test/fitPlanReport.test.ts
const file = process.env.MMLCE_PLAN_SONG;
const targets = (process.env.MMLCE_PLAN_TARGETS ?? "24,18,12,6").split(",").map(Number);
const cut = (process.env.MMLCE_PLAN_CUT ?? "inner") as FitPlanCut;

describe.skipIf(!file)("곡 전체 계획 재기", () => {
  it("목표마다 트랙 수, 빠지는 음, 걸린 시간", { timeout: 1_800_000 }, () => {
    expect(FIT_PLAN_CUTS).toContain(cut);
    const text = file === "sample" ? "" : readFileSync(file!, "utf8");
    const song = file === "sample" ? ensembleSong() : /\.mme$/i.test(file!) ? readProject(text).song : read3mle(text).song;
    let known: FitPlanKnown = {};
    for (const target of targets) {
      const start = performance.now();
      const plan = fitPlan(song, MOBILE_PROFILE, { target, cut, known });
      known = plan.known;
      console.log(`목표 ${target}: ${plan.problem ? JSON.stringify(plan.problem) : `${plan.before.tracks} → ${plan.tracks}트랙, 빠짐 ${plan.dropped}, 끝 짧아짐 ${plan.trimmed}, ${plan.people}명`}, ${((performance.now() - start) / 1000).toFixed(1)}초`);
      for (const r of plan.rows) console.log(`  ${r.instrument} ${r.before.tracks}(${r.before.longest}) → ${r.after.tracks}(${r.after.longest}) 빠짐 ${r.after.dropped} ${JSON.stringify(r.steps)}${r.blocked ? ` 막힘 ${JSON.stringify(r.blocked)}` : ""}`);
      const over = [...measureTracks(plan.song, MOBILE_PROFILE).values()].some((m) => m.chars > m.limit);
      if (!plan.problem) expect(over).toBe(plan.rows.some((r) => r.blocked));
    }
  });
});
