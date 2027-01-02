/**
 * 압축 파일(.zip) 만들기. 딸린 꾸러미 없이 직접 쓴다. 트랙별 WAV 저장(묶기만)과 전체 백업(글이라 줄여서 담기)이 함께 쓴다.
 *
 * - 내용은 Blob 조각으로 들고 마지막에 잇는다. 큰 Blob은 브라우저가 디스크에 둘 수 있어 메모리 부담이 덜하다.
 * - 이름은 UTF-8이고 그 표시(깃발 11번)를 켠다 (한글 이름).
 * - zip64는 쓰지 않는다: 항목이 65,535개, 파일이 4 GB에 닿으면 ZipTooLargeError. 부르는 쪽은 그보다 훨씬 아래에 자기 한도를 둔다.
 */

export interface ZipEntry {
  /** 압축 파일 안의 이름. 폴더는 /로 나눈다. 같은 이름이 둘이면 오류 */
  readonly name: string;
  readonly data: Uint8Array | Blob;
  /** 이미 셈한 CRC-32 (워커가 내용을 만들며 셈했을 때). 없으면 여기서 셈한다 */
  readonly crc?: number;
  /** 줄여서 담기 (deflate). 기본은 묶기만. 줄여도 작아지지 않거나 브라우저가 줄이지 못하면 묶기만 한다 */
  readonly deflate?: boolean;
}

export class ZipTooLargeError extends Error {
  constructor() {
    super("zip: too large");
    this.name = "ZipTooLargeError";
  }
}

export const ZIP_MIME = "application/zip";
const MAX_ENTRIES = 0xffff;
const MAX_BYTES = 0xffffffff;
const STORED = 0;
const DEFLATED = 8;
/** 푸는 데 필요한 zip 규격 2.0 */
const VERSION = 20;
/** 이름이 UTF-8 */
const UTF8_NAME = 0x0800;

let table: Uint32Array | undefined;

function crcTable(): Uint32Array {
  if (table) return table;
  table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

/** CRC-32. 나눠 셈할 때는 앞 조각의 결과를 before로 넘긴다 */
export function crc32(bytes: Uint8Array, before = 0): number {
  const t = crcTable();
  let c = ~before;
  for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return ~c >>> 0;
}

/** Blob을 이만큼씩 읽어 셈한다 (통째로 메모리에 올리지 않게) */
const CRC_CHUNK = 4 * 1024 * 1024;

async function crcOf(data: Uint8Array | Blob): Promise<number> {
  if (data instanceof Uint8Array) return crc32(data);
  let c = 0;
  for (let at = 0; at < data.size; at += CRC_CHUNK) c = crc32(new Uint8Array(await data.slice(at, at + CRC_CHUNK).arrayBuffer()), c);
  return c;
}

/** 줄인 내용. 이 브라우저가 deflate-raw를 모르면 undefined */
async function deflateRaw(data: Blob): Promise<Blob | undefined> {
  let stream: CompressionStream;
  try {
    stream = new CompressionStream("deflate-raw");
  } catch {
    return undefined;
  }
  return new Response(data.stream().pipeThrough(stream)).blob();
}

/** zip의 날짜와 시각 (이 기기 시간, 2초 단위, 1980년부터) */
function dosTime(at: Date): { time: number; date: number } {
  if (at.getFullYear() < 1980) return { time: 0, date: (1 << 5) | 1 };
  return {
    time: (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1),
    date: ((Math.min(at.getFullYear(), 2107) - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate(),
  };
}

/** 항목들을 적힌 차례대로 .zip 하나로 묶는다. savedAt: 항목에 적을 시각 */
export async function makeZip(entries: readonly ZipEntry[], savedAt: Date = new Date()): Promise<Blob> {
  if (entries.length > MAX_ENTRIES) throw new ZipTooLargeError();
  const { time, date } = dosTime(savedAt);
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  const names = new Set<string>();
  let offset = 0;
  let directorySize = 0;

  for (const entry of entries) {
    if (names.has(entry.name)) throw new Error(`zip: duplicate name ${entry.name}`);
    names.add(entry.name);
    const name = new TextEncoder().encode(entry.name);
    if (name.length === 0 || name.length > 0xffff) throw new Error("zip: bad name length");
    const raw = entry.data instanceof Blob ? entry.data : new Blob([entry.data as BlobPart]);
    if (raw.size >= MAX_BYTES) throw new ZipTooLargeError();
    const crc = entry.crc ?? (await crcOf(entry.data));
    const small = entry.deflate ? await deflateRaw(raw) : undefined;
    const deflated = small !== undefined && small.size < raw.size;
    const body = deflated ? small : raw;

    // 두 머리글이 같이 쓰는 칸 (규격, 깃발, 방법, 시각, CRC, 크기 둘, 이름 길이, 덧붙임 길이)
    const common = (view: DataView, at: number) => {
      view.setUint16(at, VERSION, true);
      view.setUint16(at + 2, UTF8_NAME, true);
      view.setUint16(at + 4, deflated ? DEFLATED : STORED, true);
      view.setUint16(at + 6, time, true);
      view.setUint16(at + 8, date, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, body.size, true);
      view.setUint32(at + 18, raw.size, true);
      view.setUint16(at + 22, name.length, true);
      view.setUint16(at + 24, 0, true);
    };
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    common(local, 4);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, VERSION, true);
    common(central, 6);
    central.setUint32(42, offset, true);

    parts.push(local.buffer as ArrayBuffer, name, body);
    directory.push(central.buffer as ArrayBuffer, name);
    offset += 30 + name.length + body.size;
    directorySize += 46 + name.length;
    if (offset + directorySize >= MAX_BYTES) throw new ZipTooLargeError();
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer as ArrayBuffer], { type: ZIP_MIME });
}
