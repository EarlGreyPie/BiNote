import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SETTING_GROUPS, SETTINGS } from "../src/lib/settingsRegistry";

const SRC = fileURLToPath(new URL("../src", import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return /\.(ts|svelte)$/.test(e.name) && e.name !== "settingsRegistry.ts" ? [path] : [];
  });
}

/** 소스에서 찾은 저장 칸 이름과, 뒤에 글을 이어 붙이는 앞머리 */
function keysInSource(): { keys: Set<string>; prefixes: Set<string> } {
  const keys = new Set<string>();
  const prefixes = new Set<string>();
  for (const path of sources(SRC)) {
    const text = readFileSync(path, "utf8");
    for (const [, name] of text.matchAll(/["'`](mmlce\.[\w.-]+)["'`]/g)) {
      if (!name!.endsWith(".")) {
        keys.add(name!);
        continue;
      }
      // const KEY = "mmlce.x."; … KEY + "y"
      prefixes.add(name!);
      const variable = new RegExp(`(\\w+) = ["'\`]${name!.replaceAll(".", "\\.")}["'\`]`).exec(text)?.[1];
      if (variable) for (const [, tail] of text.matchAll(new RegExp(`\\b${variable} \\+ ["'\`](\\w+)["'\`]`, "g"))) keys.add(name! + tail!);
    }
    // `mmlce.x.${y}z`
    for (const [, head] of text.matchAll(/`(mmlce\.[\w.-]+)\$\{/g)) prefixes.add(head!);
  }
  return { keys, prefixes };
}

// 새 설정을 만들면 "옮김 / 이 기기 값 / 넣지 않음"을 꼭 고르게 한다
describe("저장 칸 목록", () => {
  const { keys, prefixes } = keysInSource();
  const listed = new Set(SETTINGS.map((s) => s.key));

  it("소스에 있는 모든 저장 칸이 목록에 있다 (없으면 settingsRegistry.ts에 한 줄 더한다)", () => {
    expect(keys.size).toBeGreaterThan(100);
    expect([...keys].filter((k) => !listed.has(k))).toEqual([]);
    expect([...prefixes].filter((p) => !SETTINGS.some((s) => s.key.startsWith(p)))).toEqual([]);
  });

  it("목록에 있는 칸은 소스에서 쓴다", () => {
    expect([...listed].filter((k) => !keys.has(k) && ![...prefixes].some((p) => k.startsWith(p)))).toEqual([]);
  });

  it("같은 칸이 두 번 없고 묶음이 맞다", () => {
    expect(listed.size).toBe(SETTINGS.length);
    for (const s of SETTINGS) {
      expect(SETTING_GROUPS).toContain(s.group);
      expect(s.group === "device", s.key).toBe(s.scope !== "portable");
      if (s.split) expect(s.scope, s.key).toBe("portable");
    }
  });
});
