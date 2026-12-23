import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * packages/ui만 MIT로 내놓는다 (설계_UI표준_바이노트_맞추기.md 6-1).
 * 이 묶음이 GPL 꾸러미에 기대거나, 조건이 맞지 않는 의존을 들이면 MIT로 내놓을 수 없다
 */
const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Record<string, unknown>;
/** 받아도 되는 의존 조건 */
const ALLOWED = /^(MIT|ISC|0BSD|BSD-2-Clause|BSD-3-Clause|Apache-2\.0)$/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules") return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
const code = files(root).filter((f) => /\.(ts|mts|mjs|js|svelte|css)$/.test(f));

/** 파일 안의 불러오기 대상 (import·export from·import()·CSS @import) */
function specifiers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+(?:url\()?)["']([^"']+)["']/g)) out.push(m[1]!);
  return out;
}

describe("@mmlce/ui는 MIT로 내놓을 수 있다", () => {
  it("LICENSE는 MIT, 저작권자 EarlGreyPie, package.json도 MIT", () => {
    const license = readFileSync(join(root, "LICENSE"), "utf8");
    expect(license).toMatch(/^MIT License/);
    expect(license).toContain("EarlGreyPie");
    expect(pkg.license).toBe("MIT");
  });

  it("바이노트의 GPL 꾸러미(@mmlce/*)나 묶음 밖 파일을 불러오지 않는다", () => {
    const bad: string[] = [];
    for (const f of code) {
      for (const s of specifiers(readFileSync(f, "utf8"))) {
        const outside = s.startsWith(".") && relative(root, resolve(dirname(f), s)).startsWith("..");
        if (s.startsWith("@mmlce/") || outside || /(^|\/)apps\/web\b/.test(s)) bad.push(`${relative(root, f)}: ${s}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("의존은 모두 MIT·ISC·BSD·Apache-2.0 조건이다", () => {
    const req = createRequire(join(root, "package.json"));
    const names = ["dependencies", "peerDependencies", "devDependencies"].flatMap((k) => Object.keys((pkg[k] as Record<string, string> | undefined) ?? {}));
    const bad = names
      .map((name) => {
        const p = JSON.parse(readFileSync(req.resolve(`${name}/package.json`), "utf8")) as { license?: unknown };
        return [name, String(p.license)] as const;
      })
      .filter(([, license]) => !ALLOWED.test(license))
      .map(([name, license]) => `${name} (${license})`);
    expect(bad).toEqual([]);
  });

  it("남의 것 고지(THIRD-PARTY.txt)에 Lucide ISC 표시가 있다", () => {
    const notice = readFileSync(join(root, "THIRD-PARTY.txt"), "utf8");
    expect(notice).toContain("Lucide");
    expect(notice).toContain("ISC License");
    expect(notice).toContain("Lucide Contributors");
  });

  it("글꼴 파일은 넣지 않는다 (앱이 갖는다)", () => {
    expect(files(root).filter((f) => /\.(woff2?|ttf|otf)$/i.test(f))).toEqual([]);
  });
});
