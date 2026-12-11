import { readFileSync } from "node:fs";
import { readMme } from "@mmlce/mme";
import { pruneMade } from "@mmlce/core";
import { describe, expect, it } from "vitest";
import { readProject } from "../src/project.js";

/** 앱 읽기(readProject)는 MIT 읽기(@mmlce/mme)에 게임 프로필을 넘긴 것과 같아야 한다 */
describe("앱 읽기와 @mmlce/mme 읽기", () => {
  for (const name of ["v1-beta32.mme", "v2-future.mme"]) {
    it(`${name}: 모바일 곡은 설정 없이 읽어도 같은 곡`, () => {
      const text = readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
      const app = readProject(text);
      const plain = readMme(text);
      expect(pruneMade(plain.song as Parameters<typeof pruneMade>[0])).toEqual(app.song);
      expect(plain.extras).toEqual(app.extras);
    });
  }
});
