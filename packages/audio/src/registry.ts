import { INSTRUMENTS, instrumentByName, isMabiiccoPack, mabiiccoPackOf, MABIICCO_PACK_STRIDE, splitPackProgram, type InstrumentRef } from "@mmlce/core";

/** 사운드팩에서 읽은 악기 하나 */
export interface PackInstrument {
  readonly program: number;
  readonly name: string;
  /** 이름으로 찾은 공통 ID. 모르는 악기면 없음 */
  readonly canonical?: string;
}

export interface SoundPackInfo {
  readonly id: string;
  readonly label: string;
  /** 이 팩에 준 뱅크 번호. 모든 팩이 뱅크 0을 써서 그대로 올리면 겹치므로 팩마다 다르게 준다 */
  readonly bank: number;
  readonly instruments: readonly PackInstrument[];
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
}

/** 등록부가 읽어야 하는 사운드뱅크 정보. SpessaSynth의 BasicSoundBank가 이 모양을 갖는다 */
export interface PresetSource {
  readonly presets: readonly { readonly program: number; readonly bankMSB: number; readonly name: string }[];
}

const UNUSED = /not\s*used/i;

/**
 * 여러 사운드팩을 동시에 올려 두고, 공통 악기 ID를 (팩, 번호)로 바꿔 준다.
 * 팩 순서가 우선순위다. 앞 팩에 없는 악기는 다음 팩에서 찾는다.
 */
export class SoundPackRegistry {
  private packs: SoundPackInfo[] = [];
  private bankCounter = 0;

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

  /** 다음에 올릴 팩이 받을 뱅크 번호. 신스에 먼저 올리고 등록할 때 쓴다 */
  get nextBank(): number {
    return this.bankCounter;
  }

  add(id: string, label: string, source: PresetSource, options: { basic?: boolean } = {}): SoundPackInfo {
    if (this.packs.some((p) => p.id === id)) throw new Error(`이미 올린 사운드팩: ${id}`);
    const instruments = source.presets
      .filter((p) => p.bankMSB === 0 && !UNUSED.test(p.name))
      .map((p) => {
        const canonical = instrumentByName(p.name)?.id;
        return canonical ? { program: p.program, name: p.name, canonical } : { program: p.program, name: p.name };
      })
      .sort((a, b) => a.program - b.program);
    const bank = this.bankCounter++;
    const info: SoundPackInfo = options.basic ? { id, label, bank, instruments, basic: true } : { id, label, bank, instruments };
    // 기본 소리를 먼저 올려 두었어도 새 사용자 팩은 그 앞에 들어간다
    this.packs = this.basicLast([...this.packs, info]);
    return info;
  }

  remove(id: string): void {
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
      if (found) {
        const patch = { packId: pack.id, bank: pack.bank, program: found.program, name: found.name };
        return found.canonical ? { ...patch, canonical: found.canonical } : patch;
      }
    }
    return undefined;
  }

  /**
   * 실험실 듣기 소리: 팩 파일 이름과 뱅크 0 프리셋 번호로 그 프리셋을 찾는다 (이름이 게임 악기와 달라도).
   * 같은 이름 팩이 여럿이면 목록 위쪽 것. 없으면 undefined (부르는 쪽이 게임 악기 소리로 대신한다)
   */
  voice(packLabel: string, program: number): ResolvedPatch | undefined {
    for (const pack of this.packs) {
      if (pack.label !== packLabel) continue;
      const found = pack.instruments.find((i) => i.program === program);
      if (!found) continue;
      const patch = { packId: pack.id, bank: pack.bank, program: found.program, name: found.name };
      return found.canonical ? { ...patch, canonical: found.canonical } : patch;
    }
    return undefined;
  }

  /** 곡에 저장한 팩 파일 이름 → 지금 올린 팩 중 그 이름인 첫 팩의 id (resolve의 preferPack). 없으면 undefined */
  idOfLabel(label: string | undefined): string | undefined {
    return label === undefined ? undefined : this.packs.find((p) => p.label === label)?.id;
  }

  /** 이 팩의 이 악기에 줄 음량 배율 (설정에 없으면 1) */
  gainOf(packId: string, program: number, gains: InstrumentGains): number {
    const pack = this.packs.find((p) => p.id === packId);
    const db = pack ? gains[gainKey(pack.label, program)] : undefined;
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
