import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { safeNamePart, uniqueNames } from "../src/lib/entryNames";
import { crc32, makeZip, type ZipEntry } from "../src/lib/zipStore";

const bytes = (text: string) => new TextEncoder().encode(text);

/** 시험용 읽기: 끝의 목록을 따라 항목을 푼다 */
async function readZip(blob: Blob) {
  const buf = Buffer.from(await blob.arrayBuffer());
  const end = buf.length - 22;
  expect(buf.readUInt32LE(end)).toBe(0x06054b50);
  const count = buf.readUInt16LE(end + 10);
  const start = buf.readUInt32LE(end + 16);
  expect(start + buf.readUInt32LE(end + 12)).toBe(end);
  const out: { name: string; method: number; time: number; date: number; data: Buffer }[] = [];
  let at = start;
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(at)).toBe(0x02014b50);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    expect(buf.readUInt32LE(local)).toBe(0x04034b50);
    // 두 머리글의 같은 칸은 값도 같다
    expect(buf.subarray(local + 4, local + 30)).toEqual(buf.subarray(at + 6, at + 32));
    expect(buf.readUInt16LE(at + 8) & 0x0800).toBe(0x0800);
    const method = buf.readUInt16LE(at + 10);
    const body = buf.subarray(local + 30 + nameLength, local + 30 + nameLength + buf.readUInt32LE(at + 20));
    const data = method === 8 ? inflateRawSync(body) : body;
    expect(data.length).toBe(buf.readUInt32LE(at + 24));
    expect(crc32(data)).toBe(buf.readUInt32LE(at + 16));
    out.push({ name: buf.subarray(at + 46, at + 46 + nameLength).toString("utf8"), method, time: buf.readUInt16LE(at + 12), date: buf.readUInt16LE(at + 14), data });
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return out;
}

afterEach(() => vi.unstubAllGlobals());

describe("zip 만들기", () => {
  it("CRC-32는 알려진 값과 같고, 나눠 셈해도 같다", () => {
    expect(crc32(bytes("123456789"))).toBe(0xcbf43926);
    expect(crc32(bytes("56789"), crc32(bytes("1234")))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("한글 이름, 바이트와 Blob, 빈 항목을 그대로 담는다", async () => {
    const entries: ZipEntry[] = [
      { name: "곡-01-멜로디.wav", data: bytes("하나") },
      { name: "폴더/둘.txt", data: new Blob([bytes("둘둘")]) },
      { name: "빈 것", data: new Uint8Array() },
    ];
    const got = await readZip(await makeZip(entries, new Date(2026, 11, 24, 13, 20, 30)));
    expect(got.map((e) => [e.name, e.method, e.data.toString("utf8")])).toEqual([
      ["곡-01-멜로디.wav", 0, "하나"],
      ["폴더/둘.txt", 0, "둘둘"],
      ["빈 것", 0, ""],
    ]);
    expect(got[0]!.date).toBe((46 << 9) | (12 << 5) | 24);
    expect(got[0]!.time).toBe((13 << 11) | (20 << 5) | 15);
  });

  it("항목마다 줄여서 담기를 고른다. 작아지지 않으면 묶기만 한다", async () => {
    const text = "MML@t120l8cdefg;".repeat(500);
    const zip = await makeZip([
      { name: "줄임.mme", data: bytes(text), deflate: true },
      { name: "그대로.wav", data: bytes(text) },
      { name: "짧음", data: bytes("a"), deflate: true },
    ]);
    const got = await readZip(zip);
    expect(got.map((e) => e.method)).toEqual([8, 0, 0]);
    expect(got[0]!.data.toString()).toBe(text);
    expect(got[2]!.data.toString()).toBe("a");
    expect(zip.size).toBeLessThan(text.length * 1.2);
  });

  it("줄이기를 모르는 브라우저에서는 묶기만 한다", async () => {
    vi.stubGlobal("CompressionStream", undefined);
    const got = await readZip(await makeZip([{ name: "a", data: bytes("a".repeat(1000)), deflate: true }]));
    expect(got[0]).toMatchObject({ method: 0 });
    expect(got[0]!.data.length).toBe(1000);
  });

  it("넘겨받은 CRC를 그대로 쓰고, 큰 Blob은 나눠 셈해도 맞다", async () => {
    const big = new Uint8Array(9 * 1024 * 1024).map((_, i) => i * 31);
    const got = await readZip(await makeZip([{ name: "big", data: new Blob([big]) }, { name: "given", data: bytes("x"), crc: crc32(bytes("x")) }]));
    expect(got[0]!.data.length).toBe(big.length);
  });

  it("같은 이름이 둘이면 만들지 않는다", async () => {
    await expect(makeZip([{ name: "a", data: bytes("1") }, { name: "a", data: bytes("2") }])).rejects.toThrow("duplicate");
  });

  it("다른 프로그램(파이썬 zipfile)도 읽는다", async (ctx) => {
    const dir = mkdtempSync(join(tmpdir(), "zip-"));
    try {
      const file = join(dir, "t.zip");
      const zip = await makeZip([{ name: "곡.mme", data: bytes("가나다".repeat(100)), deflate: true }, { name: "b.wav", data: bytes("b") }]);
      writeFileSync(file, new Uint8Array(await zip.arrayBuffer()));
      let out: string;
      try {
        out = execFileSync("python3", ["-I", "-X", "utf8", "-c", "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),*z.namelist(),sep='|')", file], { encoding: "utf8", stdio: "pipe" });
      } catch (e) {
        if ((e as { code?: string }).code === "ENOENT") return ctx.skip();
        throw e;
      }
      expect(out.trim()).toBe("None|곡.mme|b.wav");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

describe("여러 파일의 이름", () => {
  it("못 쓰는 글자는 _로, 끝의 점과 빈칸은 뺀다", () => {
    expect(safeNamePart(' a/b\\c:d*e?"f<g>h|i\n. ')).toBe("a_b_c_d_e__f_g_h_i_");
    expect(safeNamePart("...")).toBe("");
    expect([...safeNamePart("가".repeat(200))]).toHaveLength(80);
    // 4바이트 글자는 바이트로 자르고, 글자 중간에서 끊지 않는다
    expect(safeNamePart("🎵".repeat(80))).toBe("🎵".repeat(60));
    expect(safeNamePart("a🎵".repeat(80), 10)).toBe("a🎵".repeat(5));
    expect(safeNamePart("🎵".repeat(80), 1)).toBe("");
  });
  it("같은 이름에는 번호를 붙인다 (대소문자만 달라도, 번호 붙은 이름이 이미 있어도)", () => {
    expect(uniqueNames(["a.wav", "A.wav", "a 2.wav", "b", "b"])).toEqual(["a.wav", "A 2.wav", "a 2 2.wav", "b", "b 2"]);
  });
});
