import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = readFileSync(new URL("../src/App.svelte", import.meta.url), "utf8");
const labs = readFileSync(new URL("../src/lib/labs.svelte.ts", import.meta.url), "utf8");

describe("실험실 다른 곡 이어 붙이기", () => {
  it("실험실 목록에 있고, 실험실이 꺼져 있거나 PASTE_AT_ON이 꺼져 있으면 메뉴와 창이 보이지 않는다", () => {
    expect(labs).toContain('{ id: "pasteAt", label: "ui.labPasteAt", help: "ui.labPasteAtHelp" }');
    expect(labs).toContain('(PASTE_AT_ON || f.id !== "pasteAt")');
    // 1.1.0-beta.3에서 다시 설계해 켠다 (beta.2에서는 숨김)
    expect(labs).toContain("export const PASTE_AT_ON = true;");
    const menu = app.split("\n").filter((line) => line.includes('t("ui.pasteAtMenu")'));
    expect(menu.length).toBeGreaterThan(0);
    for (const line of menu) expect(line).toMatch(/labs\.on && PASTE_AT_ON \?/);
    expect(app).toContain("{#if pasteAtOpen && song && labs.on && PASTE_AT_ON}");
    // 마디 눈금 메뉴와 MML@ 붙여넣기 창 단추도
    expect(app).toContain("onbarmenu={labs.on && PASTE_AT_ON ? openBarMenu : undefined}");
    expect(app).toContain("{#if barMenu && song && labs.on && PASTE_AT_ON}");
    expect(app).toMatch(/onpasteat=\{song && labs\.on && PASTE_AT_ON \?/);
    expect(app).toMatch(/function openPasteAt\([^)]*\) \{\n\s+if \(!history \|\| !labs\.on \|\| !PASTE_AT_ON \|\| picking\) return;/);
  });

  it("붙이기는 편집 검사를 건너뛰지 않는다 (commitBig·commitBarEdit만 쓴다)", () => {
    const body = app.slice(app.indexOf("function applyPasteAt("), app.indexOf("/** 이 자리에서 받은 MML@ 글로 붙여넣기 창을 열어도 되는지"));
    expect(body).not.toContain("unchecked");
    expect(body).toContain("commitBarEdit(command");
    expect(body).toContain("commitBig(how.task, command)");
  });
});
