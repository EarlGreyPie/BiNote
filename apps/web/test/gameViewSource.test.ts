import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * 게임 모양(gameView)이 다시 흩어지지 않게 막는 소스 읽기 시험 (설계 묶음 4-2).
 * 틱 계산은 core/game-view.ts 한 곳에 있고, 부르는 곳은 출력기 들머리와 글 견주기(textMatches)뿐이다
 */
const root = fileURLToPath(new URL("../../../", import.meta.url));
const dirs = ["packages/core/src", "packages/mml/src", "packages/fileio/src", "packages/midi/src", "packages/audio/src", "apps/web/src"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|svelte)$/.test(name) ? [path] : [];
  });
}
/** 주석 줄을 뺀 코드 줄 (파일 경로, 줄) */
const code = dirs.flatMap((d) =>
  files(join(root, d)).flatMap((path) =>
    readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .map((line) => ({ file: relative(root, path).replaceAll("\\", "/"), line })),
  ),
);
const hits = (pattern: RegExp) => [...new Set(code.filter((c) => pattern.test(c.line)).map((c) => c.file))].sort();

describe("게임 모양 계산이 한 곳에만 있다", () => {
  it("길이 한도의 ticks를 읽는 코드는 note-length.ts, game-view.ts, 출력기의 길이 표(printer.ts)뿐 (프로필 정의 빼고)", () => {
    expect(hits(/(?:limit|lengths|length)\??\.ticks\b/)).toEqual(["packages/core/src/game-view.ts", "packages/core/src/note-length.ts", "packages/mml/src/printer.ts"]);
  });

  it("sameSound(를 직접 부르는 코드는 compare.ts뿐 (글 견주기는 textMatches)", () => {
    expect(hits(/\bsameSound\(/)).toEqual(["packages/mml/src/compare.ts"]);
  });

  it("곡의 음 자리를 틱으로 바꿔 곡에 되적는 함수가 다시 생기지 않는다", () => {
    expect(hits(/\b(snapSongToTicks|settleToTicks|songOnTicks|snapKeepingEnd|lostOnReturn)\b/)).toEqual([]);
    expect(hits(/new History\([^)]*,[^)]*,/)).toEqual([]);
  });
});
