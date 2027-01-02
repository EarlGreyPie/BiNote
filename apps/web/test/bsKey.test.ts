import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BS_PUBLIC_KEYS, checkKey, keyInHash, type KeyRules } from "../src/lib/bsKey";
import { DEV_KEY, DEV_PUBLIC_KEYS } from "../src/lib/bsKeyDev";

/** 열쇠를 만드는 도구 (비밀키는 시험마다 새로 만든다) */
const tool = (await import(/* @vite-ignore */ new URL("../../../dev docs/tools/bs-key.mjs", import.meta.url).href)) as {
  newPrivateKey(): KeyObject;
  publicText(key: KeyObject): string;
  issue(key: KeyObject, payload: object): string;
  check(publicKey: string, text: string): boolean;
};

const secret = tool.newPrivateKey();
const keys = { 1: tool.publicText(secret) };
const at = (time: string): number => Date.parse(time);
const check = (text: string, more: Partial<KeyRules> = {}) => checkKey(text, { keys, blocked: [], now: at("2027-01-02T00:00:00Z"), ...more });
const make = (payload: object, key = secret) => tool.issue(key, { for: "bs", k: 1, id: "b4-all", ...payload });
/** 내용을 글 그대로 서명한다 (JSON이 아닌 것도) */
function raw(body: string): string {
  const head = `BSK1.${Buffer.from(body).toString("base64url")}`;
  return `${head}.${sign("sha256", Buffer.from(head), { key: secret, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

describe("BSK1 열쇠", () => {
  it("맞는 열쇠는 이름과 기한을 읽고, 모르는 칸은 무시한다", async () => {
    expect(await check(make({}))).toEqual({ kind: "ok", key: { id: "b4-all", exp: undefined } });
    expect(await check(make({ id: "u-0007", exp: "2027-12-31", later: [1] }))).toEqual({ kind: "ok", key: { id: "u-0007", exp: "2027-12-31" } });
    expect(tool.check(keys[1], make({}))).toBe(true);
  });

  it("서명이 다르거나 내용이 바뀌면 틀리다", async () => {
    const text = make({});
    const [head, body, sig] = text.split(".") as [string, string, string];
    const other = Buffer.from(JSON.stringify({ for: "bs", k: 1, id: "b4-alL".toLowerCase() + "x" })).toString("base64url");
    const flipped = Buffer.from(sig, "base64url");
    flipped[10]! ^= 1;
    for (const bad of [`${head}.${other}.${sig}`, `${head}.${body}.${flipped.toString("base64url")}`, make({}, generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey)]) expect(await check(bad), bad).toEqual({ kind: "bad" });
  });

  it("모양, 쓰임, 칸이 규격과 다르면 서명이 맞아도 틀리다", async () => {
    const text = make({});
    const bad = ["", "x", "BSK1", "BSK1..", "BSK1.e30", `${text}.x`, `${text}=`, text.slice(0, -4), ` ${text}`, text.replace("BSK1", "BSKX"), `BSK1.${"A".repeat(700)}.x`];
    bad.push(make({ for: "other" }), make({ k: 0 }), make({ k: 1.5 }), make({ k: "1" }), make({ id: "" }), make({ id: "B4" }), make({ id: "a".repeat(33) }), make({ exp: 20270101 }), make({ exp: "2027-02-30" }), make({ exp: "2027-1-1" }), raw("null"), raw("[]"), raw("{"));
    for (const one of bad) expect(await check(one), one).toEqual({ kind: "bad" });
    // 600자를 넘으면 서명이 맞아도 읽지 않는다
    expect((await check(make({ pad: "a".repeat(300) }))).kind).toBe("ok");
    expect((await check(make({ pad: "a".repeat(500) }))).kind).toBe("bad");
  });

  it("모르는 머리와 모르는 공개키 번호는 새 열쇠로 본다", async () => {
    expect(await check("BSK2.anything")).toEqual({ kind: "newer" });
    expect(await check(make({ k: 2 }))).toEqual({ kind: "newer" });
  });

  it("막은 이름은 틀리다", async () => {
    expect((await check(make({ id: "u-0007" }), { blocked: ["u-0007"] })).kind).toBe("bad");
    expect((await check(make({ id: "u-0008" }), { blocked: ["u-0007"] })).kind).toBe("ok");
  });

  it("기한은 그날 UTC 끝까지다", async () => {
    const text = make({ exp: "2027-03-31" });
    for (const [now, kind] of [["2027-03-30T12:00:00Z", "ok"], ["2027-03-31T23:59:59.999Z", "ok"], ["2027-04-01T00:00:00Z", "expired"]] as const) expect((await check(text, { now: at(now) })).kind, now).toBe(kind);
  });

  it("공개키를 읽지 못하면 틀렸다고 하지 않는다", async () => {
    expect(await check(make({}), { keys: { 1: "" } })).toEqual({ kind: "unchecked" });
  });

  it("주소의 # 뒤가 bs-key=로 시작할 때만 열쇠로 읽는다", () => {
    expect(keyInHash("#bs-key=abc ")).toBe("abc");
    expect(keyInHash("#bs-key=")).toBe("");
    for (const other of ["", "#", "#song=bs-key=abc", "#x&bs-key=abc"]) expect(keyInHash(other)).toBeUndefined();
  });

  it("개발용 열쇠는 개발용 공개키로만 맞고, 공개하는 표에는 없다", async () => {
    expect((await check(DEV_KEY, { keys: DEV_PUBLIC_KEYS })).kind).toBe("ok");
    expect((await check(DEV_KEY, { keys: BS_PUBLIC_KEYS })).kind).toBe("newer");
  });

  // 공개키가 비었거나 잘못 옮겨 적혀 있으면 아무도 연결을 열 수 없다: 읽히기만 하면 다른 비밀키로 서명한 열쇠는 bad다
  it("공개하는 표의 공개키는 모두 읽을 수 있는 P-256 점이다", async () => {
    expect(Object.keys(BS_PUBLIC_KEYS)).toContain("1");
    for (const k of Object.keys(BS_PUBLIC_KEYS)) expect(await check(make({ k: Number(k) }), { keys: BS_PUBLIC_KEYS }), `공개키 ${k}`).toEqual({ kind: "bad" });
  });
});
