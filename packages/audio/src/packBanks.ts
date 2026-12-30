/**
 * 사운드팩 파일의 프리셋 머리(SF2·SF3의 phdr, DLS의 insh)를 직접 읽고, 뱅크 번호를 팩끼리 겹치지 않는 자리로 고쳐 쓴다.
 *
 * 신스(SpessaSynth 4.3)는 올린 팩의 프리셋을 한 목록에 섞고, 드럼 키트는 뱅크와 상관없이 번호 하나로만 가린다.
 * 그래서 그대로 올리면 키트는 번호마다 한 팩의 것만 나고, 뱅크 0이 아닌 소리는 다른 팩의 자리와 겹친다.
 * 키트와 다른 뱅크를 하나씩 빈 뱅크의 보통 악기로 고쳐 올리면 어느 팩의 것이든 (뱅크, 번호)로 정확히 고를 수 있다.
 * 뱅크 0은 고치지 않는다: 지금처럼 팩마다 뱅크를 밀어 올린다 (뱅크 0만 있는 팩은 한 바이트도 바뀌지 않는다).
 */

/** 파일에 적힌 프리셋 하나 */
export interface PresetHeader {
  readonly name: string;
  readonly program: number;
  /** 뱅크 (CC 0). 드럼 키트면 키트 표시를 뺀 값 */
  readonly bank: number;
  /** 뱅크 아래 자리 (CC 32). 대개 0 */
  readonly lsb: number;
  readonly kit: boolean;
  /** 소리가 있는 건반 (키트만 읽는다) */
  readonly keys?: readonly number[];
  /** 뱅크가 적힌 자리(바이트)와 모양 */
  readonly at: number;
  readonly format: "sf2" | "dls";
}

const text = (b: Uint8Array, at: number, n: number) => {
  let s = "";
  for (let i = at; i < at + n && b[i]; i++) s += String.fromCharCode(b[i]!);
  return s.trim();
};
const tag = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));

/** 덩어리들을 차례로. LIST면 type에 종류가 있고 내용은 그 뒤부터다 */
interface Chunk {
  readonly id: string;
  readonly type: string;
  readonly from: number;
  readonly to: number;
}
function* chunks(b: Uint8Array, view: DataView, from: number, to: number): Generator<Chunk> {
  for (let at = from; at + 8 <= to; ) {
    const id = tag(b, at);
    const size = view.getUint32(at + 4, true);
    const end = Math.min(to, at + 8 + size);
    const list = id === "LIST" && at + 12 <= end;
    yield { id, type: list ? tag(b, at + 8) : "", from: at + (list ? 12 : 8), to: end };
    at += 8 + size + (size % 2);
  }
}

/** XG 방식 드럼(뱅크 127·126·120)에 쓰는 번호. 그 뱅크에 다른 번호가 섞여 있으면 XG가 아니라 보통 소리로 본다 (신스와 같은 판단) */
const XG_KITS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 16, 17, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 40, 41, 48, 56, 57, 58, 64, 65, 66, 126, 127]);

/** 파일의 프리셋 머리. 읽을 수 없는 파일이면 빈 목록 (부르는 쪽은 뱅크 0만 쓴다) */
export function readPresetHeaders(buffer: ArrayBuffer): PresetHeader[] {
  const b = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (b.length < 12 || tag(b, 0) !== "RIFF") return [];
  try {
    const form = tag(b, 8);
    const top = [...chunks(b, view, 12, Math.min(b.length, 8 + view.getUint32(4, true)))];
    const found = form === "sfbk" ? sf2Presets(b, view, top) : form === "DLS " ? dlsPresets(b, view, top) : [];
    const xg = found.filter((p) => !p.kit && (p.bank === 127 || p.bank === 120));
    const isXg = xg.length > 0 && xg.every((p) => XG_KITS.has(p.program));
    return found.map(({ readKeys, ...p }) => (p.kit || (isXg && [120, 126, 127].includes(p.bank)) ? { ...p, kit: true, keys: readKeys() } : p));
  } catch {
    return [];
  }
}

type Raw = Omit<PresetHeader, "keys"> & { readonly readKeys: () => number[] };

function sf2Presets(b: Uint8Array, view: DataView, top: readonly Chunk[]): Raw[] {
  const pdta = top.find((c) => c.type === "pdta");
  if (!pdta) return [];
  const part = new Map([...chunks(b, view, pdta.from, pdta.to)].map((c) => [c.id, c]));
  const phdr = part.get("phdr");
  if (!phdr) return [];
  const u16 = (at: number) => view.getUint16(at, true);
  /** 구역들의 건반 범위와 가리키는 번호 (generator: 프리셋은 악기 41, 악기는 샘플 53). 맨 앞 전체 구역의 범위는 나머지의 기본값 */
  const zones = (bag: Chunk | undefined, gen: Chunk | undefined, first: number, last: number, target: number) => {
    const out: { lo: number; hi: number; id: number }[] = [];
    let base = { lo: 0, hi: 127 };
    if (!bag || !gen) return out;
    for (let z = first; z < last && bag.from + z * 4 + 6 <= bag.to; z++) {
      let range = base;
      let id: number | undefined;
      const stop = Math.min(gen.to, gen.from + u16(bag.from + (z + 1) * 4) * 4);
      for (let g = gen.from + u16(bag.from + z * 4) * 4; g + 4 <= stop; g += 4) {
        const op = u16(g);
        if (op === 43) range = { lo: b[g + 2]!, hi: b[g + 3]! };
        else if (op === target) id = u16(g + 2);
      }
      if (id !== undefined) out.push({ ...range, id });
      else if (z === first) base = range;
    }
    return out;
  };
  const out: Raw[] = [];
  const inst = part.get("inst");
  // 마지막 하나는 끝 표시(EOP)
  for (let at = phdr.from; at + 76 <= phdr.to; at += 38) {
    const raw = u16(at + 22);
    out.push({
      name: text(b, at, 20),
      program: u16(at + 20) & 127,
      bank: raw & 127,
      lsb: raw >> 8,
      kit: (raw & 128) !== 0,
      at: at + 22,
      format: "sf2",
      readKeys: () => {
        const keys = new Set<number>();
        for (const p of zones(part.get("pbag"), part.get("pgen"), u16(at + 24), u16(at + 38 + 24), 41)) {
          const i = inst && inst.from + p.id * 22;
          if (!inst || i === undefined || i + 44 > inst.to) continue;
          for (const z of zones(part.get("ibag"), part.get("igen"), u16(i + 20), u16(i + 42), 53)) {
            for (let k = Math.max(p.lo, z.lo); k <= Math.min(p.hi, z.hi, 127); k++) keys.add(k);
          }
        }
        return [...keys].sort((x, y) => x - y);
      },
    });
  }
  return out;
}

function dlsPresets(b: Uint8Array, view: DataView, top: readonly Chunk[]): Raw[] {
  // MobileBAE 별칭 표는 뱅크 번호로 다른 악기를 가리켜, 번호를 고치면 어긋난다. 이런 파일은 뱅크 0만 쓴다
  const lins = top.find((c) => c.type === "lins");
  if (!lins || top.some((c) => c.id === "pgal")) return [];
  const out: Raw[] = [];
  for (const ins of chunks(b, view, lins.from, lins.to)) {
    if (ins.type !== "ins ") continue;
    const parts = [...chunks(b, view, ins.from, ins.to)];
    const insh = parts.find((c) => c.id === "insh");
    if (!insh || insh.from + 12 > insh.to) continue;
    const info = parts.find((c) => c.type === "INFO");
    const inam = info && [...chunks(b, view, info.from, info.to)].find((c) => c.id === "INAM");
    const raw = view.getUint32(insh.from + 4, true);
    out.push({
      name: (inam && text(b, inam.from, inam.to - inam.from)) || "Unnamed Instrument",
      program: view.getUint32(insh.from + 8, true) & 127,
      bank: (raw >>> 8) & 127,
      lsb: raw & 127,
      kit: raw >>> 31 === 1,
      at: insh.from + 4,
      format: "dls",
      readKeys: () => {
        const keys = new Set<number>();
        const lrgn = parts.find((c) => c.type === "lrgn");
        for (const rgn of lrgn ? chunks(b, view, lrgn.from, lrgn.to) : []) {
          const head = [...chunks(b, view, rgn.from, rgn.to)].find((c) => c.id === "rgnh");
          if (!head || head.from + 4 > head.to) continue;
          for (let k = view.getUint16(head.from, true); k <= Math.min(127, view.getUint16(head.from + 2, true)); k++) keys.add(k);
        }
        return [...keys].sort((x, y) => x - y);
      },
    });
  }
  return out;
}

/** 뱅크를 못 받은 소리를 치워 두는 자리. 팩마다 밀어 올리는 값을 더해도 127에서 멈추고, 이 뱅크는 아무도 고르지 않는다 */
export const PARKED_BANK = 127;

/** 고쳐 쓸 자리 하나: 파일의 at에 뱅크 to를 (키트 표시와 아래 자리는 지운다) */
export interface BankMove {
  readonly at: number;
  readonly format: "sf2" | "dls";
  readonly to: number;
}

/** 파일 바이트의 뱅크 번호를 고친다 (받은 바이트를 바로 고친다) */
export function moveBanks(buffer: ArrayBuffer, moves: readonly BankMove[]): ArrayBuffer {
  const view = new DataView(buffer);
  for (const m of moves) {
    if (m.format === "sf2") view.setUint16(m.at, m.to, true);
    else view.setUint32(m.at, m.to << 8, true);
  }
  return buffer;
}
