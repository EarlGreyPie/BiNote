import "fake-indexeddb/auto";
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BASIC_SOUND_BYTES, BASIC_SOUND_PATH, BASIC_SOUND_VERSION, downloadBasic, forgetBasic, loadBasic, saveBasic } from "../src/lib/basicSound";

const publicDir = new URL("../public/", import.meta.url);

describe("기본 소리", () => {
  it("저장소의 파일과 크기·판 번호가 맞고 3 MB를 넘지 않는다", () => {
    const size = statSync(new URL(BASIC_SOUND_PATH, publicDir)).size;
    expect(size).toBe(BASIC_SOUND_BYTES);
    expect(size).toBeLessThanOrEqual(3 * 1024 * 1024);
    const build = readFileSync(new URL("../../../packages/audio/scripts/basic-sound/build.mjs", import.meta.url), "utf8");
    expect(build).toContain(`const VERSION = ${BASIC_SOUND_VERSION};`);
  });

  it("서비스 워커는 sounds/를 캐시에 담지 않는다", () => {
    const sw = readFileSync(new URL("sw.js", publicDir), "utf8");
    expect(sw).toContain(`new URL("sounds/", self.registration.scope)`);
  });

  it("라이선스 고지에 두 출처가 있다", () => {
    const text = readFileSync(new URL("licenses/third-party.txt", publicDir), "utf8");
    expect(text).toContain("Salamander Grand Piano");
    expect(text).toContain("CC BY 3.0");
    expect(text).toContain("Martin HD28");
    expect(text).toContain("CC0");
  });

  it("저장·불러오기·지우기", async () => {
    expect(await loadBasic()).toBeUndefined();
    expect(await saveBasic(new Blob(["x"]), 1)).toBe(true);
    expect((await loadBasic())?.version).toBe(1);
    await forgetBasic();
    expect(await loadBasic()).toBeUndefined();
  });

  it("크기가 다르거나 실패한 응답은 받지 않는다", async () => {
    const reply = (body: BlobPart, status = 200) => (async () => new Response(new Blob([body]), { status })) as unknown as typeof fetch;
    await expect(downloadBasic("https://example.test/app/", reply("short"))).rejects.toThrow();
    await expect(downloadBasic("https://example.test/app/", reply(new Uint8Array(BASIC_SOUND_BYTES), 404))).rejects.toThrow();
    let asked = "";
    const ok = (async (url: string) => {
      asked = url;
      return new Response(new Blob([new Uint8Array(BASIC_SOUND_BYTES)]));
    }) as unknown as typeof fetch;
    expect((await downloadBasic("https://example.test/app/", ok)).size).toBe(BASIC_SOUND_BYTES);
    expect(asked).toBe(`https://example.test/app/sounds/binote-basic.sf3?v=${BASIC_SOUND_VERSION}`);
  });
});
