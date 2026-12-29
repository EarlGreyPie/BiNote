import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { translate } from "@mmlce/i18n";
import { gpCounts, gpMarkMemos, mixedTuning, tuningText } from "../src/lib/gpImport";
import { isGpFileName } from "../src/lib/gpFiles";
import { gpOpened, knownTuning } from "../src/lib/gpOpen";
import { readGpFile } from "../src/lib/gpRead";
import { importedName } from "../src/lib/saveName";

const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate("ko", key, params);
const file = (name: string) => {
  const b = readFileSync(new URL(`../../../packages/midi/test/fixtures/gp/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
async function demo() {
  const opened = gpOpened(await readGpFile(file("demo.gp")));
  if ("error" in opened) throw new Error(opened.error);
  return opened;
}

describe("기타 프로 파일 열기", () => {
  it("확장자로 알아보고, 저장할 이름은 프로젝트 확장자로 바꾼다", () => {
    for (const n of ["a.gp3", "a.GP4", "a.gp5", "a.gpx", "a.gp"]) {
      expect(isGpFileName(n)).toBe(true);
      expect(importedName(n, ".mme")).toBe("a.mme");
    }
    for (const n of ["a.gp6", "a.gpz", "gp", "a.gp.mid"]) expect(isGpFileName(n)).toBe(false);
  });

  it("줄 높이로 앱이 아는 튜닝을 찾는다", () => {
    expect(knownTuning([64, 59, 55, 50, 45, 38])).toBe("dropD");
    expect(knownTuning([43, 38, 33, 28])).toBe("bass4");
    expect(knownTuning([64, 59, 55, 50, 45, 36])).toBeUndefined();
  });

  it("실패는 까닭에 맞는 문구로 알린다", () => {
    expect(gpOpened(undefined)).toEqual({ error: "ui.gpOpenFailed" });
    expect(gpOpened({ ok: false, reason: "file" })).toEqual({ error: "ui.gpOpenFailed" });
    expect(gpOpened({ ok: false, reason: "download" })).toEqual({ error: "ui.gpDownloadFailed" });
  });

  it("트랙의 줄·튜닝·카포를 한 줄로 적는다", async () => {
    const { analysis } = await demo();
    expect(analysis.parts.map((p) => p.tab && tuningText(p.tab, t))).toEqual(["6줄 · 드롭 D (DADGBE) · 카포 2", "6줄 · 표준 (EADGBE)", "4줄 · 베이스 4줄 (EADG)"]);
    expect(tuningText({ tuning: "custom", capo: 0, strings: [64, 59, 55, 50, 45, 36] }, t)).toBe("6줄 · 직접 입력 (CADGBE)");
  });

  it("주법을 종류마다 세고, 자리마다 메모 하나로 묶는다", async () => {
    const { analysis, gp } = await demo();
    const counts = gpCounts(gp.marks);
    expect(counts.total).toBe(15);
    expect(counts.kinds[0]![1]).toBe(3);
    const memos = gpMarkMemos(gp.marks, analysis.parts, t);
    expect(memos.length).toBeLessThanOrEqual(15);
    expect(new Set(memos.map((m) => `${m.at.n}/${m.at.d}`)).size).toBe(memos.length);
    expect(memos.every((m) => m.kind === "memo")).toBe(true);
    expect(memos.some((m) => m.label.startsWith("Lead: "))).toBe(true);
    // 트랙 하나만이면 트랙 이름을 붙이지 않는다
    const lead = analysis.parts.find((p) => p.name === "Lead")!;
    expect(gpMarkMemos(gp.marks.filter((m) => m.part === lead.id), analysis.parts, t).every((m) => !m.label.includes(":"))).toBe(true);
  });

  it("튜닝이 다른 트랙을 한 연주자에 모으면 알린다", async () => {
    const { analysis } = await demo();
    const [a, b] = analysis.parts;
    expect(mixedTuning(analysis.parts, { [a!.id]: "k0", [b!.id]: "k1" })).toBe(false);
    expect(mixedTuning(analysis.parts, { [a!.id]: "k0", [b!.id]: "k0" })).toBe(true);
  });
});
