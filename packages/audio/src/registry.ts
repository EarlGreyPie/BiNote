import { INSTRUMENTS, instrumentByName, instrumentByPcPreset, isMabiiccoPack, mabiiccoPackOf, MABIICCO_PACK_STRIDE, splitPackProgram, type InstrumentRef } from "@mmlce/core";
import { PARKED_BANK, readPresetHeaders, type BankMove, type PresetHeader } from "./packBanks.js";

/** 사운드팩에서 읽은 악기 하나 */
export interface PackInstrument {
  readonly program: number;
  readonly name: string;
  /** 이름으로 찾은 공통 ID. 모르는 악기면 없음 */
  readonly canonical?: string;
  /** PC 게임 음원의 악기 (번호와 이름이 모두 같다) */
  readonly pc?: true;
}

/**
 * 팩의 뱅크 0 밖 소리 하나: 드럼 키트나 다른 뱅크의 악기. 다른 소리로 듣기에서만 고르고, 게임 악기를 찾을 때는 보지 않는다
 */
export interface PackVoice {
  readonly program: number;
  readonly name: string;
  /** 파일에 적힌 뱅크 (CC 0)와 그 아래 자리 (CC 32, 0이 아닐 때만) */
  readonly bank: number;
  readonly lsb?: number;
  /** 드럼 키트: 건반마다 다른 타악기 소리 */
  readonly kit?: true;
  /** 키트에서 소리가 있는 건반 */
  readonly keys?: readonly number[];
  /** 신스에 올린 뱅크. 자리가 모자라 못 올린 소리는 없음 (지금은 고를 수 없다) */
  readonly at?: number;
}

/** 팩의 소리 하나를 가리키는 값 (다른 소리로 듣기). bank가 없으면 뱅크 0의 악기 소리 */
export interface PackVoiceRef {
  readonly pack: string;
  readonly program: number;
  readonly bank?: number;
  readonly lsb?: number;
  readonly kit?: true;
}

export interface SoundPackInfo {
  readonly id: string;
  readonly label: string;
  /** 이 팩에 준 뱅크 번호. 모든 팩이 뱅크 0을 써서 그대로 올리면 겹치므로 팩마다 다르게 준다 */
  readonly bank: number;
  readonly instruments: readonly PackInstrument[];
  /** 드럼 키트와 다른 뱅크의 소리. 뱅크 0만 있는 팩이면 없음 */
  readonly voices?: readonly PackVoice[];
  /**
   * BiNote 기본 소리 팩 (앱에 딸린 무료 소리, 게임 소리와 다름). 늘 목록 맨 끝이고, 이름으로 알아본 악기만 대답한다.
   * `mabi:번호`처럼 번호로만 아는 악기에는 대답하지 않는다: 번호만으로는 어떤 악기인지 몰라 다른 악기가 울릴 수 있다
   */
  readonly basic?: true;
}

/**
 * 악기별 음량(dB, 0이 그대로). 키는 gainKey(팩 이름, 번호).
 * 팩 이름(파일 이름)으로 기억하므로 같은 팩을 다시 올려도 그대로 남는다
 */
export type InstrumentGains = Readonly<Record<string, number>>;

export const gainKey = (packLabel: string, program: number) => `${packLabel}#${program}`;

/** dB → 곱할 배율 */
export const dbToGain = (db: number) => Math.pow(10, db / 20);

/** 실제로 소리 낼 (뱅크, 번호) */
export interface ResolvedPatch {
  readonly packId: string;
  readonly bank: number;
  readonly program: number;
  readonly name: string;
  /** 찾은 프리셋을 이름으로 알아본 공통 ID. `mabi:번호`로 찾았어도 음역·샘플 길이를 이걸로 정한다 */
  readonly canonical?: string;
  /** 기본 소리에 없는 PC 악기를 대신 내는 악기 (INSTRUMENTS의 basicAs). 샘플이 몇 옥타브 옮겨 나는지는 이 악기로 정한다 */
  readonly soundOf?: string;
  /** PC 게임 음원의 악기 */
  readonly pc?: true;
}

/** 등록부가 읽어야 하는 사운드뱅크 정보. SpessaSynth의 BasicSoundBank가 이 모양을 갖는다 */
export interface PresetSource {
  readonly presets: readonly { readonly program: number; readonly bankMSB: number; readonly name: string }[];
}

const UNUSED = /not\s*used/i;

/** 팩의 뱅크 0을 두는 자리 수 (0부터). 나머지 뱅크는 그 위(EXTRA_FROM부터 EXTRA_TO까지)를 위에서부터 쓴다 */
const HOME_BANKS = 48;
const EXTRA_FROM = HOME_BANKS;
const EXTRA_TO = 125;
/** GM2·XG에서 드럼 뱅크인 번호는 쓰지 않는다 */
const DRUM_BANK = 120;

/** 팩을 신스에 올리기 전에 정한 것: 밀어 올릴 값과 파일에서 고칠 뱅크 번호, 뱅크 0 밖 소리 */
export interface PackPlan {
  readonly bank: number;
  readonly moves: readonly BankMove[];
  readonly voices: readonly PackVoice[];
}

/** 이 소리인지 (뱅크·아래 자리·번호·키트) */
export const sameVoice = (v: Omit<PackVoiceRef, "pack">, ref: Omit<PackVoiceRef, "pack">): boolean =>
  v.program === ref.program && (v.bank ?? 0) === (ref.bank ?? 0) && (v.lsb ?? 0) === (ref.lsb ?? 0) && !!v.kit === !!ref.kit;

/**
 * PC 게임 음원 파일인지. 피아노(21)와 류트(0)는 모바일 팩도 번호와 이름이 같으므로, PC 번호를 쓰는 프리셋이 모두 PC 이름일 때만 그렇게 본다
 * (모바일 팩은 22번이 Viollin_vt가 아니라 Violin이다)
 */
function isPcGameBank(presets: PresetSource["presets"]): boolean {
  const known = presets.filter((p) => INSTRUMENTS.some((i) => i.pcName !== undefined && i.program === p.program));
  return known.length > 0 && known.every((p) => instrumentByPcPreset(p.program, p.name) !== undefined);
}

/**
 * 여러 사운드팩을 동시에 올려 두고, 공통 악기 ID를 (팩, 번호)로 바꿔 준다.
 * 팩 순서가 우선순위다. 앞 팩에 없는 악기는 다음 팩에서 찾는다.
 */
export class SoundPackRegistry {
  private packs: SoundPackInfo[] = [];
  private packCounter = 0;
  /** 팩마다 신스에서 쓰는 자리. 올리는 중인 팩도 들어 있다 */
  private plans = new Map<string, PackPlan>();

  get list(): readonly SoundPackInfo[] {
    return this.packs;
  }

  /** 기본 소리 팩이면 true */
  isBasic(packId: string | undefined): boolean {
    return packId !== undefined && this.packs.some((p) => p.id === packId && p.basic);
  }

  /** 기본 소리 팩을 늘 맨 끝에 둔다 (사용자 팩끼리의 순서는 그대로) */
  private basicLast(list: readonly SoundPackInfo[]): SoundPackInfo[] {
    return [...list.filter((p) => !p.basic), ...list.filter((p) => p.basic)];
  }

  /** 이 이름의 파일에 줄, 겹치지 않는 팩 id */
  newId(label: string): string {
    return `${label}#${this.packCounter++}`;
  }

  private usedBanks(): Set<number> {
    return new Set([...this.plans.values()].flatMap((p) => [p.bank, ...p.voices.flatMap((v) => (v.at === undefined ? [] : [v.at]))]));
  }

  /**
   * 파일을 신스에 올리기 바로 전에 부른다: 이미 올린 팩과 겹치지 않는 뱅크 자리를 정해 적어 둔다.
   * 돌려준 moves를 파일 바이트에 적용(moveBanks)하고 bank만큼 밀어 올린 뒤 add로 등록한다. 올리지 못했으면 release
   */
  plan(id: string, buffer: ArrayBuffer): PackPlan {
    return this.planOf(id, readPresetHeaders(buffer));
  }

  private planOf(id: string, headers: readonly PresetHeader[]): PackPlan {
    const used = this.usedBanks();
    // 빈 자리 가운데 가장 낮은 것. 바로 앞에 뺀 팩의 자리를 다시 써도 팩을 뺄 때 신스가 준비한 음을 비우므로 섞이지 않는다
    const bank = [...Array(PARKED_BANK).keys()].find((b) => b !== DRUM_BANK && !used.has(b)) ?? PARKED_BANK;
    used.add(bank);
    const plain = headers.filter((h) => !h.kit && h.bank === 0 && h.lsb === 0);
    const taken = new Set(plain.map((h) => h.program));
    const moves: BankMove[] = [];
    /** 뱅크 0에 이 번호가 비어 있으면 뱅크 0의 악기로 본다: 아래 자리만 다른 것, 드럼으로 표시된 게임 타악기(큰북 등) */
    const adopted = headers.filter((h) => {
      if (plain.includes(h) || h.bank !== 0 || taken.has(h.program)) return false;
      if (h.kit && !instrumentByName(h.name) && !instrumentByPcPreset(h.program, h.name)) return false;
      taken.add(h.program);
      moves.push({ at: h.at, format: h.format, to: 0 });
      return true;
    });
    const rest = headers.filter((h) => !plain.includes(h) && !adopted.includes(h));
    const free = Array.from({ length: EXTRA_TO - EXTRA_FROM + 1 }, (_, i) => EXTRA_TO - i).filter((b) => b !== DRUM_BANK && b > bank && !used.has(b));
    const seats = new Map<string, number | undefined>();
    const groupOf = (h: PresetHeader) => `${h.kit ? "kit" : "bank"}/${h.bank}/${h.lsb}`;
    // 자리가 모자랄 때 드럼 키트를 먼저, 그다음 낮은 뱅크부터 넣는다
    for (const h of [...rest].sort((x, y) => Number(y.kit) - Number(x.kit) || x.bank - y.bank || x.lsb - y.lsb)) {
      const g = groupOf(h);
      if (!seats.has(g)) seats.set(g, free.shift());
    }
    const voices: PackVoice[] = [];
    for (const h of rest) {
      const at = seats.get(groupOf(h));
      moves.push({ at: h.at, format: h.format, to: at === undefined ? PARKED_BANK : at - bank });
      const v: PackVoice = {
        program: h.program,
        name: h.name,
        bank: h.bank,
        ...(h.lsb ? { lsb: h.lsb } : {}),
        ...(h.kit ? { kit: true as const, keys: h.keys ?? [] } : {}),
        ...(at === undefined ? {} : { at }),
      };
      // 같은 자리에 둘이 적힌 파일은 신스처럼 앞의 것만
      if (!UNUSED.test(h.name) && !voices.some((x) => sameVoice(x, v))) voices.push(v);
    }
    voices.sort((x, y) => Number(!!y.kit) - Number(!!x.kit) || x.program - y.program || x.bank - y.bank || (x.lsb ?? 0) - (y.lsb ?? 0));
    const plan: PackPlan = { bank, moves, voices };
    this.plans.set(id, plan);
    return plan;
  }

  /** 올리지 못한 팩의 자리를 돌려준다 */
  release(id: string): void {
    this.plans.delete(id);
  }

  add(id: string, label: string, source: PresetSource, options: { basic?: boolean } = {}): SoundPackInfo {
    if (this.packs.some((p) => p.id === id)) throw new Error(`이미 올린 사운드팩: ${id}`);
    const presets = source.presets.filter((p) => p.bankMSB === 0 && !UNUSED.test(p.name));
    const isPc = !options.basic && isPcGameBank(presets);
    const instruments = presets
      .map((p) => {
        // PC 게임 음원은 이름이 겹치거나 다른 말로 적혀 있어 번호와 이름을 함께 본다. 파일 이름이나 올린 순서와 상관없다
        const pc = isPc ? instrumentByPcPreset(p.program, p.name) : undefined;
        if (pc) return { program: p.program, name: p.name, canonical: pc.id, pc: true as const };
        const canonical = instrumentByName(p.name)?.id;
        return canonical ? { program: p.program, name: p.name, canonical } : { program: p.program, name: p.name };
      })
      .sort((a, b) => a.program - b.program);
    const { bank, voices } = this.plans.get(id) ?? this.planOf(id, []);
    const info: SoundPackInfo = { id, label, bank, instruments, ...(voices.length > 0 ? { voices } : {}), ...(options.basic ? { basic: true as const } : {}) };
    // 기본 소리를 먼저 올려 두었어도 새 사용자 팩은 그 앞에 들어간다
    this.packs = this.basicLast([...this.packs, info]);
    return info;
  }

  remove(id: string): void {
    this.plans.delete(id);
    this.packs = this.packs.filter((p) => p.id !== id);
  }

  /** 우선순위 바꾸기. 목록에 없는 팩은 뒤로. 기본 소리는 어디에 두라 해도 맨 끝 */
  setOrder(ids: readonly string[]): void {
    const rank = (p: SoundPackInfo) => {
      const i = ids.indexOf(p.id);
      return i < 0 ? ids.length : i;
    };
    this.packs = this.basicLast([...this.packs].sort((a, b) => rank(a) - rank(b)));
  }

  /**
   * 공통 ID(예: "folk-guitar")나 `mabi:번호`를 실제 패치로.
   * `preferPack`을 주면 그 팩을 먼저 본다(트랙별로 팩을 고른 경우).
   * 마비꼬 추가 팩 번호(팩 × 512 + 번호, 화면의 "40.3", 파일의 1576)는 `mabi:번호`나 `program`에서 팩 번호를 읽는다.
   * - 그 팩 번호에 맞는 사운드팩(.2·.3)을 올린 순서와 상관없이 먼저 본다.
   * - 번호로만 찾을 때는 그 팩(또는 `preferPack`) 안에서만 찾는다. 팩마다 같은 번호가 다른 악기일 수 있어서
   *   (같은 기타가 한 팩은 30번, 다른 팩은 40번) 다른 팩의 같은 번호로 넘어가면 다른 악기가 울린다. 없으면 찾지 못한 악기
   * - 공통 ID(하프 등)는 같은 악기임이 이름으로 확인되므로 그 팩에 없으면 다른 팩에서도 찾는다
   * - 기본 소리 팩은 늘 마지막에 보고(트랙에서 기본 소리를 고른 때만 먼저), 번호로는 찾지 않는다
   */
  resolve(instrument: string, program?: number, preferPack?: string): ResolvedPatch | undefined {
    const numbered = /^mabi:(\d+)$/.exec(instrument);
    const raw = numbered ? Number(numbered[1]) : program;
    const split = raw === undefined ? undefined : splitPackProgram(raw);
    const suffix = split?.pack ?? 0;
    const own = (p: SoundPackInfo) => suffix > 0 && isMabiiccoPack(suffix, p.label);
    // 번호로 찾아도 되는 팩: 팩 번호가 없으면 모든 팩, 있으면 그 팩과 사용자가 고른 팩만
    const byNumber = (p: SoundPackInfo) => suffix === 0 || own(p) || p.id === preferPack;
    const first = (want: (p: SoundPackInfo) => boolean, list: readonly SoundPackInfo[]) => [
      ...list.filter(want),
      ...list.filter((p) => !want(p)),
    ];
    let order: readonly SoundPackInfo[] = first(own, this.basicLast(this.packs));
    if (preferPack) order = first((p) => p.id === preferPack, order);
    for (const pack of order) {
      if (pack.basic && numbered) continue;
      const number = split && byNumber(pack) && !pack.basic ? split.number : undefined;
      const found = numbered
        ? number === undefined ? undefined : pack.instruments.find((i) => i.program === number)
        : (pack.instruments.find((i) => i.canonical === instrument) ??
          (number === undefined ? undefined : pack.instruments.find((i) => i.program === number && !i.canonical)));
      if (!found && pack.basic) {
        // PC에만 있는 악기는 기본 소리에 없다. 소리가 없는 것보다 낫게 가까운 악기로 들려준다 (음역·길이는 원래 악기로 정한다)
        const as = INSTRUMENTS.find((i) => i.id === instrument)?.basicAs;
        const like = as === undefined ? undefined : pack.instruments.find((i) => i.canonical === as);
        if (like) return { packId: pack.id, bank: pack.bank, program: like.program, name: like.name, canonical: instrument, ...(as ? { soundOf: as } : {}) };
      }
      if (found) {
        const patch = { packId: pack.id, bank: pack.bank, program: found.program, name: found.name };
        return found.canonical ? { ...patch, canonical: found.canonical, ...(found.pc ? { pc: found.pc } : {}) } : patch;
      }
    }
    return undefined;
  }

  /**
   * 다른 소리로 듣기: 팩 파일 이름과 뱅크·번호로 그 소리를 찾는다 (이름이 게임 악기와 달라도).
   * 같은 이름 팩이 여럿이면 목록 위쪽 것. 없으면 undefined (부르는 쪽이 게임 악기 소리로 대신한다)
   */
  voice(ref: PackVoiceRef): ResolvedPatch | undefined {
    for (const pack of this.packs) {
      if (pack.label !== ref.pack) continue;
      if (ref.kit || ref.bank || ref.lsb) {
        const v = pack.voices?.find((x) => sameVoice(x, ref));
        if (v?.at !== undefined) return { packId: pack.id, bank: v.at, program: v.program, name: v.name };
        continue;
      }
      const found = pack.instruments.find((i) => i.program === ref.program);
      if (!found) continue;
      const patch = { packId: pack.id, bank: pack.bank, program: found.program, name: found.name };
      return found.canonical ? { ...patch, canonical: found.canonical, ...(found.pc ? { pc: found.pc } : {}) } : patch;
    }
    return undefined;
  }

  /** 곡에 저장한 팩 파일 이름 → 지금 올린 팩 중 그 이름인 첫 팩의 id (resolve의 preferPack). 없으면 undefined */
  idOfLabel(label: string | undefined): string | undefined {
    return label === undefined ? undefined : this.packs.find((p) => p.label === label)?.id;
  }

  /** 이 팩의 이 악기에 줄 음량 배율 (설정에 없으면 1). 악기별 음량은 뱅크 0의 악기에만 있다 */
  gainOf(patch: Pick<ResolvedPatch, "packId" | "bank" | "program">, gains: InstrumentGains): number {
    const { packId, bank, program } = patch;
    const pack = this.packs.find((p) => p.id === packId);
    const db = pack && pack.bank === bank ? gains[gainKey(pack.label, program)] : undefined;
    return db ? dbToGain(db) : 1;
  }
}

/**
 * 트랙에서 들을 팩을 고를 때 악기 번호의 마비꼬 팩 번호 부분을 맞춘다 (마비꼬로 저장해도 같은 팩으로 들리게).
 * - 고른 팩이 .2·.3 팩이면 팩 번호 × 512 + 그 팩에서 같은 악기(공통 ID)의 번호. 그 팩에 없으면 번호 그대로
 * - 그 밖의 팩이나 자동(pack 없음)이면 팩 번호를 뗀다. 공통 표에 번호가 있는 악기는 그 번호
 * 번호로만 아는 악기(`mabi:번호`)는 공통 ID 안의 번호가 기준(파일에 적혀 있던 악기)이고 program은 고른 팩을 따른다:
 * 고른 .2·.3 팩에 같은 팩 안 번호가 있으면 그 팩 번호 × 512 + 팩 안 번호 (재생도 그 팩의 그 번호를 쓴다),
 * 아니면(그 밖의 팩, 자동, 그 번호가 없는 팩) 기준 번호 그대로 (자동으로 되돌리면 원래 번호로 돌아간다)
 */
export function programForPack(ref: InstrumentRef, pack: Pick<SoundPackInfo, "label" | "instruments"> | undefined): number | undefined {
  const numbered = /^mabi:(\d+)$/.exec(ref.canonical);
  if (numbered) {
    const original = Number(numbered[1]);
    const suffix = pack ? mabiiccoPackOf(pack.label) : undefined;
    const { number } = splitPackProgram(original);
    return pack && suffix !== undefined && pack.instruments.some((i) => i.program === number) ? suffix * MABIICCO_PACK_STRIDE + number : original;
  }
  const suffix = pack ? mabiiccoPackOf(pack.label) : undefined;
  if (pack && suffix !== undefined) {
    const preset = pack.instruments.find((i) => i.canonical === ref.canonical);
    return preset ? suffix * MABIICCO_PACK_STRIDE + preset.program : ref.program;
  }
  const table = INSTRUMENTS.find((i) => i.id === ref.canonical)?.program;
  return table ?? (ref.program === undefined ? undefined : splitPackProgram(ref.program).number);
}
