import { readdirSync, readFileSync } from "node:fs";
import { LOCALES, translate } from "@mmlce/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEV_KEY } from "../src/lib/bsKeyDev";
import { SETTINGS } from "../src/lib/settingsRegistry";

/** Basic Scriptor 연결은 맞는 열쇠가 있을 때만 보인다. 누구나 쓰게 되면 이 시험도 함께 고친다 */
vi.stubGlobal("$state", Object.assign((v: unknown) => v, { raw: (v: unknown) => v }));
const KEY = "mmlce.bsKey";
const stored = new Map<string, string>();
let full = false;
const store = {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new Error("full");
    stored.set(k, v);
  },
  removeItem: (k: string) => void stored.delete(k),
};
vi.stubGlobal("localStorage", store);

async function gateIn(version: string) {
  vi.resetModules();
  vi.stubGlobal("__MMLCE_BUILD__", { version, commit: "", build: "", published: true });
  return import("../src/lib/scriptorGate.svelte");
}
const BROKEN = `${DEV_KEY.slice(0, -6)}AAAAAA`;

describe("Basic Scriptor 켜기·숨기기", () => {
  beforeEach(() => {
    stored.clear();
    full = false;
  });

  for (const version of ["1.2.0-beta.1", "1.2.0-rc.1", "1.2.0"]) {
    it(`${version}: 열쇠가 없으면 숨고, 맞는 열쇠를 받으면 보이고, 다시 켜도 남고, 숨기면 지워진다`, async () => {
      let gate = await gateIn(version);
      await gate.restoreScriptorKey();
      expect(gate.scriptorOn()).toBe(false);
      expect(await gate.takeScriptorKey(DEV_KEY)).toBe("ok");
      expect([gate.scriptorOn(), gate.scriptorKeyId(), stored.get(KEY)]).toEqual([true, "dev", DEV_KEY]);
      expect(await gate.takeScriptorKey(DEV_KEY)).toBe("same");

      gate = await gateIn(version);
      expect(gate.scriptorOn()).toBe(false);
      await gate.restoreScriptorKey();
      expect(gate.scriptorOn()).toBe(true);
      gate.hideScriptor();
      expect([gate.scriptorOn(), stored.has(KEY)]).toEqual([false, false]);
    });
  }

  it("실험실 설명도 열쇠를 따라 바뀐다", async () => {
    const gate = await gateIn("1.2.0");
    const { LAB_FEATURES } = await import("../src/lib/labs.svelte");
    const help = (id = "transcribe") => LAB_FEATURES.find((f) => f.id === id)!.help;
    expect([help(), help("lengthFit")]).toEqual(["ui.labTranscribeHelp", "ui.labLengthFitHelp"]);
    await gate.takeScriptorKey(DEV_KEY);
    expect([help(), help("lengthFit")]).toEqual(["ui.labTranscribeHelpScriptor", "ui.labLengthFitHelpScriptor"]);
  });

  it("틀린 링크는 켜 둔 연결을 건드리지 않는다", async () => {
    const gate = await gateIn("1.2.0");
    expect(await gate.takeScriptorKey(BROKEN)).toBe("bad");
    expect([gate.scriptorOn(), stored.has(KEY)]).toEqual([false, false]);
    await gate.takeScriptorKey(DEV_KEY);
    for (const [text, why] of [[BROKEN, "bad"], ["BSK2.x", "newer"]] as const) expect(await gate.takeScriptorKey(text)).toBe(why);
    expect([gate.scriptorOn(), stored.get(KEY)]).toEqual([true, DEV_KEY]);
  });

  it("저장된 열쇠가 틀렸으면 지우고, 이 판이 모르거나 확인하지 못한 것이면 남긴다", async () => {
    stored.set(KEY, BROKEN);
    await (await gateIn("1.2.0")).restoreScriptorKey();
    expect(stored.has(KEY)).toBe(false);

    stored.set(KEY, "BSK2.x");
    await (await gateIn("1.2.0")).restoreScriptorKey();
    expect(stored.get(KEY)).toBe("BSK2.x");

    stored.set(KEY, DEV_KEY);
    const verify = vi.spyOn(crypto.subtle, "verify").mockRejectedValue(new Error("no"));
    const gate = await gateIn("1.2.0");
    await gate.restoreScriptorKey();
    verify.mockRestore();
    expect([gate.scriptorOn(), stored.get(KEY)]).toEqual([false, DEV_KEY]);
  });

  it("저장하지 못하면 이번 창에서만 켜고 그렇게 알린다", async () => {
    full = true;
    const gate = await gateIn("1.2.0");
    expect(await gate.takeScriptorKey(DEV_KEY)).toBe("unsaved");
    expect(gate.scriptorOn()).toBe(true);
  });

  it("검증하는 사이 숨기기를 누르면 다시 켜지지 않는다", async () => {
    const gate = await gateIn("1.2.0");
    const taking = [gate.takeScriptorKey(DEV_KEY), gate.takeScriptorKey(DEV_KEY)];
    gate.hideScriptor();
    expect(await Promise.all(taking)).toEqual([undefined, undefined]);
    expect([gate.scriptorOn(), stored.has(KEY)]).toEqual([false, false]);
    expect(await gate.takeScriptorKey(DEV_KEY)).toBe("ok");
  });

  it("켤 때의 검증과 링크가 겹쳐도 링크의 열쇠가 남는다", async () => {
    stored.set(KEY, BROKEN);
    const gate = await gateIn("1.2.0");
    const [, taken] = await Promise.all([gate.restoreScriptorKey(), gate.takeScriptorKey(DEV_KEY)]);
    expect([taken, stored.get(KEY)]).toEqual(["ok", DEV_KEY]);
  });

  it("열쇠 칸은 설정 파일에 넣지 않고, 이 모듈만 읽고 쓴다", () => {
    expect(SETTINGS.find((s) => s.key === KEY)?.scope).toBe("never");
    const lib = new URL("../src/lib/", import.meta.url);
    const users = readdirSync(lib).filter((f) => /\.(ts|svelte)$/.test(f) && readFileSync(new URL(f, lib), "utf8").includes(KEY));
    expect(users).toEqual(["scriptorGate.svelte.ts"]);
  });

  it("켰을 때 쓰는 문구는 어느 언어에도 Basic Scriptor를 말한다", () => {
    for (const locale of LOCALES) {
      expect(translate(locale, "ui.labTranscribeHelpScriptor"), locale).toMatch(/Basic Scriptor|베이직 스크립터/);
    }
  });

  it("숨겼을 때 보이는 문구는 어느 언어에도 Basic Scriptor·MuScriptor를 말하지 않는다", () => {
    const keys = ["ui.labTranscribeHelp", "ui.transcribeSongTempoHelp", "ui.transcribeRights", "ui.transcribeTooLong", "ui.labLengthFitHelp", "ui.lengthFitIntro", "ui.lengthFitKept", "ui.lengthFitStored", "ui.lengthFitNoStored"] as const;
    for (const locale of LOCALES) {
      for (const key of keys) {
        const text = translate(locale, key, { minutes: 10 });
        expect(text, `${locale} ${key}`).not.toMatch(/Basic Scriptor|베이직 스크립터|MuScriptor/);
      }
    }
  });
});
