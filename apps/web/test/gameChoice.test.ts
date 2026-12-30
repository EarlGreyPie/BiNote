import { readFileSync } from "node:fs";
import { emptySong, MOBILE_PROFILE, PC_PROFILE, PROFILES } from "@mmlce/core";
import { writeProject } from "@mmlce/fileio";
import { gameCheckCount, newSong } from "@mmlce/mml";
import { accentFill, contrast, deriveAccent, onAccent } from "@mmlce/ui/onAccent";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCENT_SURFACES, ACCENTS, accentFor, applyAppearance, DEFAULT_APPEARANCE, MABINOGI_ACCENT, MABINOGI_ACCENTS, parseAppearance, themeKeyOf } from "../src/lib/appearance";

/** 게임 스위치 (1.1.5-beta.9): 새로 생기는 곡의 게임은 값 하나, 게임마다 이름과 강조색 */
vi.stubGlobal("$state", Object.assign((v: unknown) => v, { raw: (v: unknown) => v }));
vi.stubGlobal("navigator", { languages: ["ko-KR"], language: "ko-KR" });
const stored = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) });
const read = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");

async function labsAs(version: string, values: Record<string, string>) {
  vi.resetModules();
  vi.stubGlobal("__MMLCE_BUILD__", { version, commit: "", build: "", published: true });
  stored.clear();
  for (const [k, v] of Object.entries(values)) stored.set(k, v);
  return import("../src/lib/labs.svelte");
}

describe("새로 생기는 곡의 게임 (newSongProfile)", () => {
  afterEach(() => vi.resetModules());

  it("베타 판에서 고른 게임을 따르고, 고른 적이 없거나 모르는 값이면 기본 게임이다", async () => {
    const labs = await labsAs("1.1.5-beta.9", { "mmlce.labs": "1" });
    expect(labs.newSongProfile().id).toBe("mobile");
    for (const id of Object.keys(PROFILES)) {
      labs.setImportGame(id);
      expect(labs.newSongProfile().id).toBe(id);
    }
    labs.setImportGame("no-such-game");
    expect(labs.newSongProfile().id).toBe("mobile");
    expect((await labsAs("1.1.5-beta.9", { "mmlce.labs": "1", "mmlce.labs.importGame": "pc" })).newSongProfile().id).toBe("pc");
  });

  it("정식판이거나 실험실을 끄면 저장된 값이 있어도 기본 게임이고 고르는 화면이 없다", async () => {
    for (const [version, on] of [["1.1.5", "1"], ["1.1.5-beta.9", "0"]] as const) {
      const labs = await labsAs(version, { "mmlce.labs": on, "mmlce.labs.importGame": "pc" });
      expect(labs.gameChoiceOn()).toBe(false);
      expect(labs.newSongProfile().id).toBe("mobile");
    }
  });

  it("저장 값을 직접 읽는 곳은 newSongProfile 하나뿐이다", () => {
    expect(read("lib/labs.svelte.ts").match(/(?<!mmlce\.)labs\.importGame(?! =)/g)).toHaveLength(1);
    for (const file of ["App.svelte", "lib/load.ts", "lib/PasteDialog.svelte", "lib/MidiDialog.svelte", "lib/StartScreen.svelte"]) expect(read(file), file).not.toMatch(/labs\.importGame|importGameId/);
  });

  it("새 곡을 만들거나 글을 읽는 모든 자리가 게임을 넘긴다 (빠뜨리면 늘 기본 게임이 된다)", () => {
    const app = read("App.svelte");
    const calls = app.match(/\bnewSong\([^;]*;|readMmlAt\([^;]*;/g) ?? [];
    expect(calls.length).toBe(3);
    for (const call of calls) expect(call).toContain("profileId: newSongProfile().id");
    expect(app).toMatch(/builtInTemplates\(\{\s*profileId: newSongProfile\(\)\.id/);
    expect(app).toContain("profile={midi.insert ? profile : newSongProfile()}");
    expect(app).toContain("readMusicXml(text, { shortest: shortestLength(newSongProfile().length) })");
    const load = read("lib/load.ts");
    expect(load).toContain("const profileId = newSongProfile().id;");
    expect(load.match(/read(?:Mmi|MmlAt|3mle)\(text[^;]*profileId[^;]*;/g)).toHaveLength(3);
  });
});

describe("게임 이름", () => {
  it("노래 파트 제외도 마비노기이고, 모르는 게임은 곡을 열 때처럼 기본 게임이다", async () => {
    const { gameKind, gameName, gameShort } = await import("../src/lib/gameLook");
    expect(["mobile", "pc", "pc-nosong", "??", undefined].map(gameKind)).toEqual(["mobile", "mabinogi", "mabinogi", "mobile", "mobile"]);
    expect([gameName("mobile"), gameShort("mobile"), gameName("mabinogi"), gameShort("mabinogi")]).toEqual(["마비노기 모바일", "모바일", "마비노기", "마비노기"]);
  });

  it("확인할 것은 0이 아닌 것만 한 줄씩이다", async () => {
    const { gameCheckLines } = await import("../src/lib/gameCheckText");
    const c = {
      missing: { scores: 2, instruments: ["folk-guitar", "music-box"] },
      silent: 34,
      moved: { scores: 3, instruments: [{ instrument: "piano", octaves: 1 }, { instrument: "flute" }] },
      crowded: { scores: 0, limit: 3 },
      long: 1,
      lengths: 0,
    };
    const lines = gameCheckLines(c, "마비노기");
    expect(lines).toEqual(["마비노기에 없는 악기를 쓰는 악보 2개(포크 기타, 오르골)", "소리가 나지 않는 음 34개", "높이가 다르게 들리는 악보 3개(피아노 1옥타브 위, 플루트 일부 음)", "글자 수 제한을 초과한 트랙 1개"]);
    expect(lines).toHaveLength(gameCheckCount(c));
  });
});

describe("지난 작업의 게임", () => {
  it("저장된 프로젝트 글에서 곡의 게임을 읽는다", async () => {
    const { projectGame } = await import("../src/lib/workStore");
    for (const profileId of ["mobile", "pc", "pc-nosong"]) {
      const song = newSong({ playerName: "p", trackName: "t", profileId, title: '"profileId":"거짓"' });
      const versions = [{ name: "앞", savedAt: 0, song: emptySong({ title: "", author: "", profileId: "mobile" }) }];
      expect(projectGame(writeProject(song))).toBe(profileId);
      expect(projectGame(writeProject(song, { snapshots: versions as never }))).toBe(profileId);
    }
    expect(projectGame("{}")).toBeUndefined();
  });
});

describe("게임마다 강조색 (공통 표준 4.3절)", () => {
  const tokens = JSON.parse(readFileSync(new URL("../../../packages/ui/tokens/ui-tokens.json", import.meta.url), "utf8")) as { accents: { binoteMabinogi: Record<"light" | "gray" | "dark", Record<"base" | "fill" | "on" | "soft" | "text" | "focus", string>> } };
  const vars = (over: Partial<typeof DEFAULT_APPEARANCE>, game?: "mobile" | "mabinogi", systemDark = false) => {
    const out: Record<string, string> = {};
    const root = { dataset: {}, style: { setProperty: (k: string, v: string) => (out[k] = v) } };
    applyAppearance({ ...DEFAULT_APPEARANCE, ...over }, root as unknown as HTMLElement, { systemDark, ...(game ? { game } : {}) });
    return out;
  };

  it("마비노기의 처음 색은 표준 값과 같고, 계산한 값도 표준과 같다", () => {
    const want = tokens.accents.binoteMabinogi;
    for (const [key, base, surface] of [["light", MABINOGI_ACCENT.light, ACCENT_SURFACES.modernLight], ["gray", MABINOGI_ACCENT.light, ACCENT_SURFACES.modernGray], ["dark", MABINOGI_ACCENT.dark, ACCENT_SURFACES.modernDark]] as const) {
      expect(base.toUpperCase()).toBe(want[key].base);
      expect(accentFill(base)).toBe(want[key].fill);
      expect(onAccent(accentFill(base))).toBe(want[key].on);
      expect(deriveAccent(base, surface)).toEqual({ soft: want[key].soft, text: want[key].text, focus: want[key].focus });
    }
  });

  it("화면의 게임에 따라 강조색이 바뀌고, 게임을 모르면 지금까지와 같다", () => {
    expect(vars({})["--accent-light"]).toBe("#3b6fd8");
    expect(vars({}, "mobile")).toEqual(vars({}));
    expect(vars({}, "mabinogi")).toMatchObject({ "--accent-light": "#ff9550", "--accent-dark": "#ff9e4a", "--on-accent-light": "#121212", "--on-accent-dark": "#121212", "--accent-text-light": "#995930" });
  });

  it("이름표 색은 화면의 게임과 상관없이 게임마다 하나이고 지금 밝기를 따른다", () => {
    for (const game of ["mobile", "mabinogi"] as const) {
      expect(vars({}, game)).toMatchObject({ "--game-mabinogi-soft": "#FFEEE3", "--game-mabinogi-text": "#995930", "--game-mabinogi-focus": "#C4733E" });
      expect(vars({ lightBackground: "gray" }, game)["--game-mabinogi-soft"]).toBe("#F4E4DB");
      expect(vars({}, game, true)).toMatchObject({ "--game-mabinogi-soft": "#413630", "--game-mabinogi-text": "#FEAD6D" });
      expect(vars({ theme: "light" }, game, true)["--game-mabinogi-soft"]).toBe("#FFEEE3");
    }
    // 이름표 글자는 어느 바탕에서도 4.5 : 1을 넘는다
    for (const lightBackground of ["white", "gray", "midgray", "darkgray"] as const)
      for (const theme of ["light", "dark"] as const)
        for (const palette of ["modern", "classic"] as const)
          for (const { id } of MABINOGI_ACCENTS) {
            const v = vars({ lightBackground, theme, palette, accentMabinogi: id });
            for (const game of ["mobile", "mabinogi"]) expect(contrast(v[`--game-${game}-text`]!, v[`--game-${game}-soft`]!), `${lightBackground} ${theme} ${palette} ${id} ${game}`).toBeGreaterThanOrEqual(4.5);
          }
  });

  it("강조색은 게임마다 따로 저장한다. 예전 설정은 마비노기 모바일의 색으로 남는다", () => {
    expect(parseAppearance(JSON.stringify({ accent: "green" }))).toMatchObject({ accent: "green", accentMabinogi: "mabinogi" });
    expect(parseAppearance(JSON.stringify({ accent: "green", accentMabinogi: "pink" }))).toMatchObject({ accent: "green", accentMabinogi: "pink" });
    // 마비노기 주황은 마비노기 줄에서만 고를 수 있다
    expect(parseAppearance(JSON.stringify({ accent: "mabinogi", accentMabinogi: "?" }))).toMatchObject({ accent: "blue", accentMabinogi: "mabinogi" });
    expect(ACCENTS.some((a) => (a.id as string) === "mabinogi")).toBe(false);
    expect(accentFor({ ...DEFAULT_APPEARANCE, accentMabinogi: "teal" }, "mabinogi").id).toBe("teal");
  });

  it("게임이 바뀌면 캔버스를 다시 그리고, 문서 색은 그리기 효과보다 먼저 바꾼다", () => {
    expect(themeKeyOf(DEFAULT_APPEARANCE, false, "mabinogi")).not.toBe(themeKeyOf(DEFAULT_APPEARANCE, false, "mobile"));
    expect(themeKeyOf(DEFAULT_APPEARANCE, false)).toBe(themeKeyOf(DEFAULT_APPEARANCE, false, "mobile"));
    expect(read("App.svelte")).toMatch(/\$effect\.pre\(\(\) => \{[^}]*applyAppearance\(appearance, document\.documentElement, \{ systemDark, coarse: coarseNow, game: themeGame \}/);
  });
});

it("두 프로필의 id", () => {
  expect(MOBILE_PROFILE.id).toBe("mobile");
  expect(PC_PROFILE.id).toBe("pc");
});
