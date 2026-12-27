import { readFileSync } from "node:fs";
import { compile } from "svelte/compiler";
import { describe, expect, it } from "vitest";
import { chosung, commandRank, foldText, searchCommands, type CommandEntry } from "../src/commandSearch";

const entry = (id: string, label: string, path: string[] = [], more: Partial<CommandEntry> = {}): CommandEntry => ({ id, label, path, run: () => {}, ...more });

const ENTRIES: CommandEntry[] = [
  entry("save", "프로젝트 저장", ["파일"], { hint: "Ctrl+S", keywords: ["Save project", "プロジェクトを保存"] }),
  entry("tempoList", "템포 목록…", ["실험실", "템포"], { keywords: ["Tempo list"] }),
  entry("tempoChange", "템포 바꾸기…", ["곡", "템포"]),
  entry("undo", "실행 취소", ["편집"], { hint: "Ctrl+Z", disabled: true }),
  entry("redo", "다시 실행", ["편집"], { hint: "Ctrl+Y" }),
];
const ids = (q: string) => searchCommands(ENTRIES, q).map((e) => e.id);

describe("명령 찾기 규칙", () => {
  it("빈 글이면 넘긴 차례 그대로 모두", () => {
    expect(ids("")).toEqual(["save", "tempoList", "tempoChange", "undo", "redo"]);
    expect(ids("   ")).toHaveLength(5);
  });

  it("이름으로 시작하는 것이 먼저, 그다음 이름에 든 것", () => {
    expect(ids("템포")).toEqual(["tempoList", "tempoChange"]);
    expect(ids("저장")).toEqual(["save"]);
  });

  it("빈칸을 빼고도 맞춘다 / 조각이 따로 맞아도 된다", () => {
    expect(ids("템포목록")).toEqual(["tempoList"]);
    expect(ids("실험실 목록")).toEqual(["tempoList"]);
    expect(ids("목록 템포")).toEqual(["tempoList"]);
  });

  it("다른 언어 이름·단축키·메뉴 자리로 찾는다 (대소문자 무시)", () => {
    expect(ids("save")).toEqual(["save"]);
    expect(ids("プロジェクト")).toEqual(["save"]);
    expect(ids("TEMPO LIST")).toEqual(["tempoList"]);
    expect(ids("ctrl+y")).toEqual(["redo"]);
    expect(ids("편집")).toEqual(["redo", "undo"]);
  });

  it("한글 자음만 치면 초성으로 찾는다", () => {
    expect(chosung("템포 목록")).toBe("ㅌㅍ ㅁㄹ");
    expect(ids("ㅌㅍㅁㄹ")).toEqual(["tempoList"]);
    expect(ids("ㅌㅍ")).toEqual(["tempoList", "tempoChange"]);
    expect(ids("ㅈㅈ")).toEqual(["save"]);
  });

  it("같은 단계면 쓸 수 있는 명령이 먼저 (흐린 명령도 목록에는 남는다)", () => {
    expect(ids("ctrl")).toEqual(["save", "redo", "undo"]);
    expect(ids("실행")).toEqual(["undo", "redo"]);
  });

  it("다른 이름이 친 말과 똑같은 명령은 이름에 그 말이 섞인 명령보다 위", () => {
    const run = () => {};
    const list: CommandEntry[] = [
      { id: "reset", label: "모든 설정을 기본값으로 되돌리기", path: [], run },
      { id: "undo", label: "실행 취소", path: [], keywords: ["되돌리기"], run },
    ];
    expect(searchCommands(list, "되돌리기").map((e) => e.id)).toEqual(["undo", "reset"]);
    expect(searchCommands(list, "설정").map((e) => e.id)).toEqual(["reset"]);
  });

  it("맞지 않으면 빠진다", () => {
    expect(ids("없는명령")).toEqual([]);
    expect(commandRank(ENTRIES[0]!, "템포")).toBeUndefined();
  });

  it("말줄임표·여러 빈칸은 맞출 때 무시한다", () => {
    expect(foldText("  템포   목록… ")).toBe("템포 목록");
    expect(foldText("Open...")).toBe("open");
  });
});

describe("명령 찾기 판 (CommandPalette.svelte)", () => {
  const src = readFileSync(new URL("../src/CommandPalette.svelte", import.meta.url), "utf8");

  it("경고 없이 만들어진다", () => {
    const out = compile(src, { filename: "CommandPalette.svelte", generate: "client" });
    expect(out.warnings.map((w) => w.message)).toEqual([]);
  });

  it("규격 2판 명령 찾기 토큰(폭·찾기 칸·줄·위 20%·모서리 16)을 쓰고, 색·px 크기를 직접 적지 않는다", () => {
    const style = src.split("<style>")[1] ?? "";
    for (const v of ["--command-palette-width", "--command-palette-input-height", "--command-palette-row", "--command-palette-top-percent", "--radius-panel", "--elevation-3"]) expect(style).toContain(`var(${v})`);
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(style).not.toMatch(/font-size:\s*[\d.]+/);
    expect(style).not.toMatch(/(min-)?height:\s*[\d.]+px/);
  });

  it("찾기 칸은 combobox, 목록은 listbox·option, 흐린 줄은 aria-disabled", () => {
    expect(src).toContain('role="combobox"');
    expect(src).toContain('role="listbox"');
    expect(src).toContain('role="option"');
    expect(src).toContain("aria-activedescendant");
    expect(src).toContain("aria-disabled={entry.disabled || undefined}");
  });
});
