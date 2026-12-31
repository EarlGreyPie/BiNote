import { describe, expect, it } from "vitest";
import { LOCALES, rawMessage } from "@mmlce/i18n";
import {
  buildMenu,
  GROUP_LABELS,
  MENU_LAYOUT,
  MENU_SLOTS,
  TOP_MENUS,
  type MenuAction,
  type MenuItem,
  type MenuSlot,
  type MenuSub,
  type TopRow,
} from "../src/lib/menuLayout";

/** 자리표 한 메뉴의 모든 자리 (하위 메뉴 안 포함) */
function slotsOf(rows: readonly TopRow[]): MenuSlot[] {
  return rows.flatMap((row) => (row === "-" ? [] : typeof row === "string" ? [row] : row.items.filter((it): it is MenuSlot => it !== "-")));
}

/**
 * beta.4까지 메뉴에 있던 항목 (실험실을 켠 상태). 하나도 빠지지 않고 새 자리표 어딘가에 있어야 한다.
 * 1.1.0에 실험실에서 정식으로 올린 항목은 옮긴 자리 이름으로 적는다 (lab.ghost → edit.ghost처럼)
 */
const BEFORE_BETA5: Record<string, readonly MenuSlot[]> = {
  파일: [
    "file.new", "file.open", "file.paste", "lab.pasteAt", "file.recover", "file.saveProject", "file.saveAs",
    "file.save3mle", "file.saveMmi", "file.saveMidi", "file.saveWav", "file.output", "tools.addPack", "tools.midiKeys",
  ],
  편집: [
    "edit.undo", "edit.redo", "edit.selectAll", "edit.selectTracks", "edit.selectBefore", "edit.selectAfter", "edit.pickNotes", "edit.snapNotes",
    "edit.delete", "edit.cut", "edit.copy", "edit.paste", "edit.pasteInPlace", "edit.duplicate",
    "edit.lengthDouble", "edit.lengthHalf", "edit.dotToggle", "edit.volumeUp", "edit.volumeDown", "edit.octaveUp", "edit.octaveDown", "edit.tie", "edit.split", "edit.glue",
    "edit.arpeggio", "edit.slide", "edit.grace", "edit.trill", "edit.madeRestore", "edit.madeReedit", "edit.arpAdopt",
  ],
  곡: [
    "song.info", "song.transpose", "song.volume", "song.keyFit", "song.chordAtt", "song.voice", "song.meter", "song.insertBar", "song.deleteBar", "song.deleteBars",
    "song.tapTempo", "song.tempoClear", "song.tempoChange", "song.tempoRamp", "view.tempoList", "song.fermata", "song.tempoSnap", "song.tempoTidy", "lab.tempoLength", "song.tempoFillScores",
    "song.offgrid", "song.restoreTuplets", "song.foldReview", "song.checks", "song.fastRun", "song.addTrack", "song.addScore",
    "song.distribute", "song.merge", "song.split", "song.cutHere", "song.bookTurnHere", "song.compact",
  ],
  // 보기 메뉴의 "단축키"는 도움말 메뉴에만 남겼다 (같은 창, 같은 단축키)
  보기: [
    "view.roll", "view.tab", "view.staff", "view.staffPane", "view.dockBottom", "view.dockRight", "view.sideBySide", "view.editorCount", "view.vertical",
    "view.events", "view.splitPreview", "view.noteList", "view.pauseMark", "edit.pickBackground", "view.mmlPad", "view.tabPad", "view.followCursor", "view.language",
  ],
  실험실: [
    // lab.midiRecord는 1.1.0-beta.7에 정식 기능(file.midiRecord)이 되어 빠졌다
    "edit.ghost", "edit.harmonic", "edit.gate", "edit.bend", "lab.reverb", "lab.reverbStamp", "lab.videoBars", "tools.rollRecord",
    "view.tempoList", "song.fermata", "song.tempoSnap", "song.tempoTidy", "lab.tempoLength", "song.fastRun", "edit.pickNotes", "edit.snapNotes", "song.keyMode",
    "tools.loudness", "view.memoPanel", "song.memoAdd", "file.musicXmlImport", "file.musicXmlExport", "lab.transcribe", "view.staffPane", "lab.game", "lab.importGame",
  ],
};

describe("메뉴 자리표", () => {
  const all = TOP_MENUS.flatMap((m) => slotsOf(MENU_LAYOUT[m]));

  it("모든 자리가 메뉴 한 곳에만 있다 (빠짐·겹침 없음)", () => {
    const counts = new Map<string, number>();
    for (const s of all) counts.set(s, (counts.get(s) ?? 0) + 1);
    expect([...counts].filter(([, n]) => n > 1).map(([s]) => s)).toEqual([]);
    expect(MENU_SLOTS.filter((s) => !counts.has(s))).toEqual([]);
    expect(all.length).toBe(MENU_SLOTS.length);
  });

  it("beta.4까지 메뉴에 있던 항목이 하나도 빠지지 않았다", () => {
    const now = new Set(all);
    for (const [menu, slots] of Object.entries(BEFORE_BETA5)) expect(slots.filter((s) => !now.has(s)), menu).toEqual([]);
  });

  it("실험 기능은 실험실 메뉴에만, 실험실 메뉴에는 실험 기능만 있다", () => {
    for (const m of TOP_MENUS) {
      const slots = slotsOf(MENU_LAYOUT[m]);
      if (m === "labs") expect(slots.filter((s) => !s.startsWith("lab."))).toEqual([]);
      else expect(slots.filter((s) => s.startsWith("lab."))).toEqual([]);
    }
  });

  it("맨 위는 12줄 이하이고, 줄 긋기가 처음·끝에 오거나 겹치지 않는다", () => {
    for (const m of TOP_MENUS) {
      const rows = MENU_LAYOUT[m];
      expect(rows.filter((r) => r !== "-").length, m).toBeLessThanOrEqual(12);
      for (const list of [rows, ...rows.flatMap((r) => (typeof r === "object" ? [r.items] : []))] as readonly (readonly unknown[])[]) {
        expect(list[0], m).not.toBe("-");
        expect(list[list.length - 1], m).not.toBe("-");
        expect(list.some((r, i) => r === "-" && list[i + 1] === "-"), m).toBe(false);
      }
    }
  });

  it("하위 메뉴는 한 단계뿐이고, 묶음 이름은 겹치지 않으며, 비어 있지 않다", () => {
    const groups = TOP_MENUS.flatMap((m) => MENU_LAYOUT[m].filter((r): r is Exclude<TopRow, string> => typeof r === "object"));
    for (const g of groups) {
      expect(g.items.every((it) => typeof it === "string"), g.group).toBe(true);
      expect(g.items.some((it) => it !== "-"), g.group).toBe(true);
    }
    const ids = groups.map((g) => g.group);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(GROUP_LABELS).sort()).toEqual([...ids].sort());
  });

  it("트랙 더하기·악보 더하기는 곡 메뉴 맨 위 단계에 있다 (하위 메뉴 안이 아니다)", () => {
    expect(MENU_LAYOUT.song).toContain("song.addTrack");
    expect(MENU_LAYOUT.song).toContain("song.addScore");
    expect(MENU_LAYOUT.song.indexOf("song.addTrack")).toBeLessThan(MENU_LAYOUT.song.indexOf("-"));
  });

  it("실험실 안 묶음은 정식 메뉴 묶음과 같은 이름을 쓴다 (승급할 때 옮길 곳)", () => {
    expect(GROUP_LABELS["lab.technique"]).toBe(GROUP_LABELS["edit.technique"]);
    expect(GROUP_LABELS["lab.tempo"]).toBe(GROUP_LABELS["song.tempo"]);
    expect(GROUP_LABELS["lab.show"]).toBe(GROUP_LABELS["view.show"]);
  });

  it("묶음 이름 문구가 5개 언어에 모두 있다", () => {
    for (const locale of LOCALES) for (const key of new Set(Object.values(GROUP_LABELS))) expect(rawMessage(locale, key), `${locale} ${key}`).toBeTruthy();
  });
});

describe("buildMenu", () => {
  const act = (label: string, extra: Partial<MenuAction> = {}): MenuAction => ({ label, run: () => {}, ...extra });
  const head = (g: string) => ({ label: `[${g}]` });
  const labels = (items: readonly MenuItem[]): string[] => items.map((it) => ("separator" in it ? "-" : "items" in it ? `${it.label}:${labels(it.items).join(",")}` : it.label));

  it("보이지 않는 자리를 빼고 남는 줄 긋기를 정리한다", () => {
    const fill = (s: MenuSlot) => (s === "file.new" || s === "file.saveProject" ? undefined : act(s));
    const menu = buildMenu(["file.new", "-", "file.open", "-", "-", "file.saveProject", "-"], fill, head);
    expect(labels(menu)).toEqual(["file.open"]);
  });

  it("안이 모두 숨은 하위 메뉴는 묶음째 숨긴다", () => {
    const fill = (s: MenuSlot) => (s === "lab.pasteAt" ? undefined : act(s));
    const menu = buildMenu(["view.staff", "-", { group: "lab.importExport", items: ["lab.pasteAt"] }], fill, head);
    expect(labels(menu)).toEqual(["view.staff"]);
  });

  it("고르는 목록은 여러 줄로 펼치고, 막힌 항목은 숨기지 않는다", () => {
    const fill = (s: MenuSlot) => (s === "view.editorCount" ? [act("1"), act("2")] : act(s, { disabled: true }));
    const menu = buildMenu([{ group: "view.layout", items: ["view.dockBottom", "-", "view.editorCount"] }], fill, head);
    expect(labels(menu)).toEqual(["[view.layout]:view.dockBottom,-,1,2"]);
    expect(((menu[0] as MenuSub).items[0] as MenuAction).disabled).toBe(true);
  });

  it("앞쪽 자리가 숨어 묶음 처음에 줄 긋기가 남지 않는다", () => {
    const fill = (s: MenuSlot) => (s === "lab.pasteAt" ? undefined : act(s));
    const menu = buildMenu([{ group: "lab.importExport", items: ["lab.pasteAt", "-", "lab.transcribe"] }], fill, head);
    expect(labels(menu)).toEqual(["[lab.importExport]:lab.transcribe"]);
  });
});
