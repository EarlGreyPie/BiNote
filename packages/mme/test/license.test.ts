import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * packages/mme는 MIT로 내놓는다 (다른 프로그램이 GPL 조건 없이 .mme를 읽게).
 * 바이노트의 GPL 꾸러미에 기대거나 의존을 들이면 MIT로 내놓을 수 없다
 */
const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Record<string, unknown>;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist") return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
const code = files(root).filter((f) => /\.(ts|mts|mjs|js)$/.test(f));

/** 파일 안의 불러오기 대상 (import·export from·import()) */
function specifiers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)) out.push(m[1]!);
  return out;
}

describe("@mmlce/mme는 MIT로 내놓을 수 있다", () => {
  it("LICENSE는 MIT, 저작권자 EarlGreyPie, package.json도 MIT", () => {
    const license = readFileSync(join(root, "LICENSE"), "utf8");
    expect(license).toMatch(/^MIT License/);
    expect(license).toContain("EarlGreyPie");
    expect(pkg.license).toBe("MIT");
  });

  it("의존이 없다", () => {
    for (const k of ["dependencies", "peerDependencies", "devDependencies", "optionalDependencies"]) expect(pkg[k]).toBeUndefined();
  });

  it("바이노트의 GPL 꾸러미(@mmlce/*)나 묶음 밖 파일을 불러오지 않는다 (시험은 node:·vitest만 더 쓴다)", () => {
    const bad: string[] = [];
    for (const f of code) {
      const isTest = relative(root, f).startsWith("test");
      for (const s of specifiers(readFileSync(f, "utf8"))) {
        if (s.startsWith(".")) {
          if (relative(root, resolve(dirname(f), s)).startsWith("..")) bad.push(`${relative(root, f)}: ${s}`);
        } else if (!(isTest && (s.startsWith("node:") || s === "vitest"))) bad.push(`${relative(root, f)}: ${s}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
