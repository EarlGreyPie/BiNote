import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isBasicSoundBank, soundBankName } from "../src/index.js";

const read = (path: string) => {
  const b = readFileSync(new URL(path, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

/** 아주 작은 RIFF: 맨 위에 다른 덩어리 하나와 LIST INFO(INAM) */
function riff(form: string, name: string): ArrayBuffer {
  const enc = new TextEncoder();
  const chunk = (id: string, body: Uint8Array) => {
    const out = new Uint8Array(8 + body.length + (body.length % 2));
    out.set(enc.encode(id));
    new DataView(out.buffer).setUint32(4, body.length, true);
    out.set(body, 8);
    return out;
  };
  const cat = (...parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) (out.set(p, at), (at += p.length));
    return out;
  };
  const info = chunk("LIST", cat(enc.encode("INFO"), chunk("INAM", cat(enc.encode(name), new Uint8Array(1)))));
  return chunk("RIFF", cat(enc.encode(form), chunk("colh", new Uint8Array(4)), info)).buffer as ArrayBuffer;
}

describe("기본 소리 파일 알아보기", () => {
  it("사이트에 둔 sf3·DLS는 기본 소리로 알아본다", () => {
    for (const f of ["binote-basic.sf3", "binote-basic.dls"]) {
      const buf = read(`../../../apps/web/public/sounds/${f}`);
      expect(soundBankName(buf), f).toMatch(/^BINOTE BASIC v\d+$/);
      expect(isBasicSoundBank(buf), f).toBe(true);
    }
  });

  it("2판 이름(BiNote Basic Sound v2)도 기본 소리, 다른 팩·RIFF가 아닌 파일은 아니다", () => {
    expect(isBasicSoundBank(riff("sfbk", "BiNote Basic Sound v2"))).toBe(true);
    expect(isBasicSoundBank(riff("DLS ", "BINOTE BASIC v3"))).toBe(true);
    expect(isBasicSoundBank(riff("DLS ", "My Mabinogi Pack"))).toBe(false);
    // 이름에 BINOTE가 들어가도 BASIC이 아니면 기본 소리가 아니다 (이름이 비슷한 다른 팩과 헷갈리지 않게)
    expect(isBasicSoundBank(riff("DLS ", "BINOTE Custom Pack v1"))).toBe(false);
    expect(isBasicSoundBank(new TextEncoder().encode("not a riff file").buffer as ArrayBuffer)).toBe(false);
  });
});
