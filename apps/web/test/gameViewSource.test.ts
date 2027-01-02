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
    // comments.ts는 글이 아니라 편집 앞뒤의 곡 음끼리 견준다 (소리가 같으면 주석 자리를 그대로 둔다)
    expect(hits(/\bsameSound\(/)).toEqual(["packages/mml/src/comments.ts", "packages/mml/src/compare.ts"]);
  });

  it("곡의 음 자리를 틱으로 바꿔 곡에 되적는 함수가 다시 생기지 않는다", () => {
    expect(hits(/\b(snapSongToTicks|settleToTicks|songOnTicks|snapKeepingEnd|lostOnReturn)\b/)).toEqual([]);
    // 기록의 다듬기(세 번째 인자)는 주석·작업 메모 맞추기(settleEdit = keepTrackComments + settleCommentMemos) 하나만. 틱으로 되적는 다듬기는 다시 넣지 않는다
    expect(hits(/new History\([^)]*,[^)]*,(?!\s*settleEdit\))/)).toEqual([]);
    const app = readFileSync(join(root, "apps/web/src/App.svelte"), "utf8");
    const settle = /function settleEdit\([^)]*\)[^{]*\{([\s\S]*?)\n  \}/.exec(app)?.[1] ?? "";
    expect(settle).toContain("settleCommentMemos(before, keepTrackComments(before, after, command), command");
    expect(settle.replace(/\/\/.*$/gm, "")).not.toMatch(/tick|Tick|toGame|gameView/);
  });

  it("게임 바꾸기로 원문을 고쳐 쓰거나 음을 틱으로 바꾸던 옛 길이 다시 생기지 않는다 (beta.3 다시 설계)", () => {
    expect(hits(/\b(keepExact|retextTrack|endLost|endMoved|profileEndLost|profileEndMoved)\b/)).toEqual([]);
  });

  it("음·템포를 게임 모양으로 바꾸는 gameNotes·gameTempo를 부르는 곳은 정해진 파일뿐 (나머지는 toGame을 거친다)", () => {
    expect(hits(/\b(gameNotes|gameTempo)\(/)).toEqual([
      "packages/core/src/game-view.ts",
      "packages/fileio/src/mmi.ts",
      "packages/mml/src/compare.ts",
      "packages/mml/src/edit.ts",
      "packages/mml/src/game-output.ts",
      "packages/mml/src/printer.ts",
      "packages/mml/src/read-edit.ts",
      "packages/mml/src/split.ts",
      "packages/mml/src/tempo-placement.ts",
      "packages/mml/src/tempo-text.ts",
      "packages/mml/src/unwritable.ts",
      "packages/mml/src/validate.ts",
    ]);
  });

  it("History는 편집마다 굳음 검사(frozenByEdit)를 돈다", () => {
    expect(hits(/\bfrozenByEdit\(/)).toEqual(["packages/core/src/command.ts", "packages/core/src/game-view.ts"]);
  });
});
