import type { Song } from "@mmlce/core";
import { readShareText, ShareTextError } from "@mmlce/fileio";
import { SHARE_TEXT_BYTES } from "./shareLimits";

/**
 * 공유 링크: 곡을 주소의 # 뒤에 담는다 (서버로 가지 않는다). 모양은 `<앱 주소>#s=1.<길이>.<압축한 글>0`.
 * - 1은 형식의 버전. 담는 것이나 읽는 법이 바뀌면 올린다
 * - 길이는 압축한 글의 글자 수(36진수). 메신저가 뒤를 자르거나 다른 글을 붙였는지 안다
 * - 압축은 zlib(deflate). 끝에 검사 값이 있어 가운데가 바뀐 링크도 알아본다
 * - 맨 끝의 0은 읽지 않는다. 압축한 글이 - 나 _ 로 끝나면 메신저가 그 글자를 링크에서 빼는 일이 있어 붙인다
 * 시험 링크는 버전 자리에 t를 쓴다 (testLink)
 */
const VERSION = 1;
const MARK = "#s=";
const SHAPE = /#s=([0-9]+|t)\.([0-9a-z]{1,6})\.([A-Za-z0-9_-]*)/;

export type ShareProblem = "broken" | "newer" | "unsupported";
export type SharedLink =
  | { readonly kind: "song"; readonly song: Song }
  | { readonly kind: "problem"; readonly problem: ShareProblem }
  /** 시험 링크: 받은 글자 수와 보낸 글자 수(링크 전체), 온전한지 */
  | { readonly kind: "test"; readonly got: number; readonly full: number; readonly whole: boolean };

/** 이 브라우저가 링크를 만들고 읽을 수 있는지 */
export function canShareLink(): boolean {
  return typeof CompressionStream === "function" && typeof DecompressionStream === "function";
}

/** 글(주소, 메신저 글 전체)에 공유 링크가 들어 있는지 */
export function hasShareLink(text: string): boolean {
  return text.includes(MARK);
}

/** 앱 주소에서 ?와 # 뒤를 뗀 것 */
export function shareBase(href: string): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}`;
}

async function pump(input: Uint8Array, through: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Blob([input as BlobPart]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    size += r.value.length;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      throw new ShareTextError("broken");
    }
    parts.push(r.value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(text: string): Uint8Array {
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

/** 공유할 글(shareText)을 담은 링크 */
export async function shareLink(text: string, base: string): Promise<string> {
  const data = toBase64Url(await pump(new TextEncoder().encode(text), new CompressionStream("deflate")));
  return `${base}${MARK}${VERSION}.${data.length.toString(36)}.${data}0`;
}

/** 링크(또는 링크가 든 글)를 읽는다. 링크가 없으면 undefined */
export async function readShareLink(input: string): Promise<SharedLink | undefined> {
  if (!hasShareLink(input)) return undefined;
  const problem = (p: ShareProblem): SharedLink => ({ kind: "problem", problem: p });
  const m = SHAPE.exec(input);
  if (!m) return problem("broken");
  const [found, version, size, rest] = m as unknown as [string, string, string, string];
  const length = parseInt(size, 36);
  if (version === "t") return readTest(input, m.index, found, length);
  if (Number(version) > VERSION) return problem("newer");
  if (rest.length < length) return problem("broken");
  if (!canShareLink()) return problem("unsupported");
  try {
    const bytes = await pump(fromBase64Url(rest.slice(0, length)), new DecompressionStream("deflate"), SHARE_TEXT_BYTES);
    return { kind: "song", song: readShareText(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch (e) {
    return problem(e instanceof ShareTextError ? e.reason : "broken");
  }
}

/** 시험 링크의 채움 글: 자리마다 정해져 있어 가운데가 바뀐 것도 알아본다. 진짜 링크처럼 모든 base64url 글자가 섞인다 */
function filler(length: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let seed = 20261224;
  let out = "";
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    out += chars[(seed >>> 16) & 63];
  }
  return out;
}

/** 전체가 딱 total자인 시험 링크 (메신저가 긴 링크를 자르는지 본다. 곡은 들어 있지 않다) */
export function testLink(total: number, base: string): string {
  const front = `${base}${MARK}t.${total.toString(36)}.`;
  return `${front}${filler(total - front.length - 1)}0`;
}

function readTest(input: string, index: number, found: string, full: number): SharedLink {
  // 주소 앞부분은 앱이 열렸으니 온전하다. 글 속 링크면 가장 가까운 빈칸 뒤부터가 주소다
  const start = Math.max(input.lastIndexOf(" ", index), input.lastIndexOf("\n", index)) + 1;
  const link = input.slice(start, index + found.length);
  const head = link.length - found.length;
  const got = Math.min(link.length, full);
  return { kind: "test", got, full, whole: link.length >= full && link.slice(0, full) === testLink(full, link.slice(0, head)) };
}
