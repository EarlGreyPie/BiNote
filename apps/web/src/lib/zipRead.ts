/**
 * 압축 파일(.zip) 읽기. 전체 백업에서 곡을 꺼낼 때 쓴다. 딸린 꾸러미 없이 직접 읽는다 (만들기는 zipStore.ts).
 *
 * - 끝의 목록만 읽고, 고른 항목만 푼다 (파일 전체를 메모리에 올리지 않는다).
 * - 묶기만 한 항목과 줄인(deflate) 항목을 읽는다. 사람이 풀었다가 다시 압축한 파일도 읽는다.
 * - 암호, 여러 조각, zip64는 받지 않는다. 푼 크기는 적힌 값을 믿지 않고 풀면서 센다.
 * - 항목 이름은 화면에 보이고 견주는 글로만 쓴다. 경로로 쓰지 않는다.
 */
import { crc32 } from "./zipStore";

/** notZip: 압축 파일이 아님, broken: 잘렸거나 어긋남, unsupported: 암호·여러 조각·zip64·모르는 압축 방법, tooLarge: 한도를 넘음 */
export type ZipReadReason = "notZip" | "broken" | "unsupported" | "tooLarge";

export class ZipReadError extends Error {
  constructor(readonly reason: ZipReadReason) {
    super(`zip: ${reason}`);
    this.name = "ZipReadError";
  }
}

export interface ZipItem {
  readonly name: string;
  /** 푼 크기 (적힌 값) */
  readonly size: number;
  readonly packedSize: number;
  readonly deflated: boolean;
  readonly crc: number;
  /** 항목 머리글 자리 */
  readonly offset: number;
}

export interface ZipLimits {
  readonly entries: number;
  readonly entryBytes: number;
}

const END_SIZE = 22;
const MAX_COMMENT = 0xffff;
const ENCRYPTED = 0x0001;
const UTF8_NAME = 0x0800;
const STORED = 0;
const DEFLATED = 8;

async function viewOf(blob: Blob, from: number, to: number): Promise<DataView> {
  if (from < 0 || to > blob.size || from > to) throw new ZipReadError("broken");
  return new DataView(await blob.slice(from, to).arrayBuffer());
}

/** 이름 표시가 없는 파일은 UTF-8로 먼저 읽고, 안 되면 한국어 윈도우가 쓰는 CP949로 읽는다 */
function decodeName(bytes: Uint8Array, utf8: boolean): string {
  if (!utf8) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder("euc-kr").decode(bytes);
    }
  }
  return new TextDecoder().decode(bytes);
}

/** 끝의 목록이 적힌 자리를 찾는다. 뒤에 붙은 설명글 길이까지 맞는 것만 */
async function findEnd(blob: Blob): Promise<{ count: number; size: number; offset: number; at: number }> {
  const from = Math.max(0, blob.size - END_SIZE - MAX_COMMENT);
  const tail = await viewOf(blob, from, blob.size);
  for (let i = tail.byteLength - END_SIZE; i >= 0; i--) {
    if (tail.getUint32(i, true) !== 0x06054b50 || i + END_SIZE + tail.getUint16(i + 20, true) !== tail.byteLength) continue;
    const [disk, startDisk, here, count] = [4, 6, 8, 10].map((o) => tail.getUint16(i + o, true)) as [number, number, number, number];
    const [size, offset] = [tail.getUint32(i + 12, true), tail.getUint32(i + 16, true)];
    if (disk !== 0 || startDisk !== 0 || here !== count || count === 0xffff || size === 0xffffffff || offset === 0xffffffff) throw new ZipReadError("unsupported");
    return { count, size, offset, at: from + i };
  }
  // 앞머리는 압축 파일인데 끝이 없으면 잘린 파일이다
  const head = blob.size >= 4 ? (await viewOf(blob, 0, 4)).getUint32(0, true) : 0;
  throw new ZipReadError(head === 0x04034b50 ? "broken" : "notZip");
}

/** 압축 파일에 든 항목 (적힌 차례, 폴더는 뺀다) */
export async function listZip(blob: Blob, limits: ZipLimits): Promise<ZipItem[]> {
  const end = await findEnd(blob);
  if (end.count > limits.entries) throw new ZipReadError("tooLarge");
  // 항목 수에 견주어 목록이 터무니없이 크면 읽어 들이지 않는다 (이름·덧붙임·설명은 저마다 65,535바이트까지)
  if (end.offset + end.size > end.at || end.size > end.count * (46 + 3 * 0xffff)) throw new ZipReadError("broken");
  const dir = await viewOf(blob, end.offset, end.offset + end.size);
  const out: ZipItem[] = [];
  let at = 0;
  for (let i = 0; i < end.count; i++) {
    if (at + 46 > dir.byteLength || dir.getUint32(at, true) !== 0x02014b50) throw new ZipReadError("broken");
    const flags = dir.getUint16(at + 8, true);
    const method = dir.getUint16(at + 10, true);
    const nameLength = dir.getUint16(at + 28, true);
    const next = at + 46 + nameLength + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
    if (next > dir.byteLength) throw new ZipReadError("broken");
    const [packedSize, size, offset] = [dir.getUint32(at + 20, true), dir.getUint32(at + 24, true), dir.getUint32(at + 42, true)];
    if (flags & ENCRYPTED || (method !== STORED && method !== DEFLATED) || packedSize === 0xffffffff || size === 0xffffffff || offset === 0xffffffff) throw new ZipReadError("unsupported");
    const name = decodeName(new Uint8Array(dir.buffer, at + 46, nameLength), (flags & UTF8_NAME) !== 0);
    if (!name.endsWith("/")) out.push({ name, size, packedSize, deflated: method === DEFLATED, crc: dir.getUint32(at + 16, true), offset });
    at = next;
  }
  return out;
}

/** 항목 하나를 푼다. 푼 크기가 maxBytes를 넘으면 그 자리에서 멈춘다 */
export async function readZipItem(blob: Blob, item: ZipItem, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (item.size > maxBytes) throw new ZipReadError("tooLarge");
  // 그대로 묶은 항목은 두 크기가 같아야 한다. 어긋난 파일을 통째로 메모리에 올리지 않게 읽기 전에 본다
  if (!item.deflated && item.packedSize !== item.size) throw new ZipReadError("broken");
  const head = await viewOf(blob, item.offset, item.offset + 30);
  if (head.getUint32(0, true) !== 0x04034b50) throw new ZipReadError("broken");
  // 덧붙임 길이는 끝의 목록과 다를 수 있어 여기 적힌 것을 쓴다
  const start = item.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  if (start + item.packedSize > blob.size) throw new ZipReadError("broken");
  const packed = blob.slice(start, start + item.packedSize);
  const bytes = item.deflated ? await inflate(packed, item.size) : new Uint8Array(await packed.arrayBuffer());
  if (bytes.length !== item.size || crc32(bytes) !== item.crc) throw new ZipReadError("broken");
  return bytes;
}

/** 적힌 크기만큼만 받는다: 더 나오면 어긋난 파일이라 다 풀지 않고 멈춘다 */
async function inflate(packed: Blob, size: number): Promise<Uint8Array<ArrayBuffer>> {
  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream("deflate-raw");
  } catch {
    throw new ZipReadError("unsupported");
  }
  const out = new Uint8Array(size);
  const reader = packed.stream().pipeThrough(stream).getReader();
  let at = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (at + value.length > size) throw new ZipReadError("broken");
      out.set(value, at);
      at += value.length;
    }
  } catch {
    void reader.cancel().catch(() => {});
    throw new ZipReadError("broken");
  }
  return out.subarray(0, at);
}
