import { DRUM_KIT, drumPartAt } from "./pc-drum.js";
import { foldPitch, isSilentPitch, soundingRangeOf, type GameProfile } from "./profile.js";

/**
 * 마비노기 악기 공통 ID. 곡 파일과 모델은 이 ID만 저장하고,
 * 사운드팩의 실제 (팩, 번호)는 재생할 때 사운드팩 등록부가 이름으로 찾는다.
 */
export interface InstrumentInfo {
  readonly id: string;
  /** PC 마비노기와 같은 번호로 알려진 경우. 모바일 전용 악기는 팩마다 달라 비워 둔다 */
  readonly program?: number;
  /** 사운드팩 프리셋 이름과 맞춰 볼 별칭 (소문자, 영문·숫자만) */
  readonly aliases: readonly string[];
  readonly percussion?: boolean;
  /** 음마다 다른 부위를 치는 악기 (PC 드럼, pc-drum.ts). 음높이가 가락이 아니라서 조 옮기기처럼 높이를 바꾸는 도구에서 뺀다 */
  readonly kit?: boolean;
  /** PC 게임 음원 파일(MSXspirit)의 이름. 번호까지 같으면 이 악기다: 이름이 겹치거나(5번 Flute, 54번 Flute) 다른 말로 적힌(6번 Oboe = 샬루모) 악기를 가린다 */
  readonly pcName?: string;
  /** 사운드팩에 이 악기가 없을 때 앱의 기본 소리(BINOTE BASIC)에서 대신 들려줄 악기 */
  readonly basicAs?: string;
  /** 이 악기가 있는 게임에서만 고른다 (GameProfile.extraInstruments). 적지 않은 악기는 모든 게임에서 고른다 */
  readonly extra?: boolean;
}

export const INSTRUMENTS: readonly InstrumentInfo[] = [
  { id: "lute", program: 0, pcName: "Lute", aliases: ["lute"] },
  { id: "mandolin", program: 2, pcName: "Mandolin", aliases: ["mandolin"] },
  { id: "flute", program: 5, pcName: "Flute", aliases: ["flute"] },
  { id: "chalumeau", program: 6, pcName: "Oboe", aliases: ["chalumeau"] },
  { id: "piano", program: 21, pcName: "Piano", aliases: ["piano"] },
  { id: "violin", program: 22, pcName: "Viollin_vt", aliases: ["violin"] },
  { id: "harp", program: 24, pcName: "Harp", aliases: ["harp"] },
  { id: "music-box", program: 29, aliases: ["musicbox"] },
  // 모바일 전용: 팩마다 번호가 다르다(30/40 등). 인게임 번호는 실측 전 (프로필 pending mobileInstrumentPrograms)
  { id: "folk-guitar", aliases: ["folkguitar", "guitar"] },
  { id: "harmonica", aliases: ["harmonica"] },
  { id: "cat-harmonica", aliases: ["nyanmonica", "catharmonica"] },
  // 하우징 가구 축음기. BINOTE DLS Pack v0.2에서는 43번
  { id: "gramophone", aliases: ["gramophone"] },
  { id: "bass-drum", program: 66, pcName: "bassdrum", aliases: ["bassdrum"], percussion: true },
  { id: "cymbal", program: 68, pcName: "cymbal", aliases: ["cymbal"], percussion: true },
  { id: "xylophone", program: 77, pcName: "Chime", aliases: ["xylophone"] },
  // 모바일 새 악기 (2027년 1월 설 무렵 들어온다고 들음, 공식 공지 전). 실측 전이라 음역·샘플 길이·음색 경계·게임 안 번호는
  // 모르고(프로필 pending newInstrumentValues·mobileInstrumentPrograms), 소리는 기본 소리(BINOTE BASIC v4)의 Daegeum·Geomungo가 이름으로 맞는다
  { id: "daegeum", aliases: ["daegeum"] },
  { id: "geomungo", aliases: ["geomungo"] },
  // PC 마비노기에만 있다. 번호는 게임 음원 파일의 번호이고, 축제·튜닝 악기는 일반 악기와 번호도 소리도 다르다 (PC_PROFILE pending pcInstruments)
  { id: "ukulele", program: 1, pcName: "Ukulele", basicAs: "lute", aliases: ["ukulele"], extra: true },
  { id: "whistle", program: 3, pcName: "Recorder", basicAs: "flute", aliases: ["whistle"], extra: true },
  { id: "roncadora", program: 4, pcName: "Pipe", basicAs: "chalumeau", aliases: ["roncadora"], extra: true },
  { id: "tuba", program: 18, pcName: "Tuba", basicAs: "chalumeau", aliases: ["tuba"], extra: true },
  { id: "lyre", program: 19, pcName: "Lyra", basicAs: "harp", aliases: ["lyre", "lyra"], extra: true },
  { id: "electric-guitar", program: 20, pcName: "electricguitar", basicAs: "folk-guitar", aliases: ["electricguitar"], extra: true },
  { id: "cello", program: 23, pcName: "Cello", basicAs: "violin", aliases: ["cello"], extra: true },
  { id: "gayageum", program: 28, pcName: "Gayageum", basicAs: "geomungo", aliases: ["gayageum"], extra: true },
  { id: "bass-guitar", program: 29, pcName: "Bass", basicAs: "folk-guitar", aliases: ["bassguitar"], extra: true },
  { id: "snare-drum", program: 67, pcName: "snare_1", basicAs: "bass-drum", aliases: ["snaredrum"], percussion: true, extra: true },
  { id: "festival-lute", program: 50, pcName: "Lute", basicAs: "lute", aliases: ["festivallute"], extra: true },
  { id: "festival-ukulele", program: 51, pcName: "Ukulele", basicAs: "lute", aliases: ["festivalukulele"], extra: true },
  { id: "festival-mandolin", program: 52, pcName: "Mandolin", basicAs: "mandolin", aliases: ["festivalmandolin"], extra: true },
  { id: "festival-whistle", program: 53, pcName: "Whistle", basicAs: "flute", aliases: ["festivalwhistle"], extra: true },
  { id: "festival-flute", program: 54, pcName: "Flute", basicAs: "flute", aliases: ["festivalflute"], extra: true },
  { id: "tuned-whistle", program: 56, pcName: "Whistle_Nonvib", basicAs: "flute", aliases: ["tunedwhistle"], extra: true },
  { id: "tuned-flute", program: 55, pcName: "Flute_Nonvib", basicAs: "flute", aliases: ["tunedflute"], extra: true },
  { id: "tuned-violin", program: 25, pcName: "Viollin_long", basicAs: "violin", aliases: ["tunedviolin"], extra: true },
  { id: "tuned-cello", program: 26, pcName: "Cello_Marcato", basicAs: "violin", aliases: ["tunedcello"], extra: true },
  { id: DRUM_KIT, program: 27, pcName: "Drum", aliases: ["drum"], kit: true, extra: true },
];

/** 이 게임에서 고를 수 있는 악기인지. 모르는 악기(번호로만 아는 악기 등)는 판단하지 않고 있다고 본다 */
export function instrumentInGame(profile: Pick<GameProfile, "extraInstruments" | "missingInstruments">, canonical: string): boolean {
  if (profile.missingInstruments?.includes(canonical)) return false;
  return !INSTRUMENTS.some((i) => i.id === canonical && i.extra) || profile.extraInstruments.includes(canonical);
}

/** 이 게임의 악기 목록 (고르는 칸에 보이는 차례) */
export function instrumentsOf(profile: Pick<GameProfile, "extraInstruments" | "missingInstruments">): readonly InstrumentInfo[] {
  return INSTRUMENTS.filter((i) => instrumentInGame(profile, i.id));
}

const KITS: ReadonlySet<string> = new Set(INSTRUMENTS.filter((i) => i.kit).map((i) => i.id));

/** 음마다 다른 부위를 치는 악기(PC 드럼)인지 */
export function isKit(canonical: string): boolean {
  return KITS.has(canonical);
}

/**
 * 음높이를 옮기면 안 되거나 옮길 뜻이 없는 악기인지: 높이가 없는 타악기(큰북·심벌즈)와 음마다 부위가 다른 PC 드럼.
 * 조와 음역을 다루는 도구는 이 악기의 트랙을 뺀다. 글을 한 높이로 줄이는 것(pitchlessForOutput)은 큰북·심벌즈만이다
 */
export function hasFixedPitch(profile: Pick<GameProfile, "pitchlessInstruments">, canonical: string): boolean {
  return profile.pitchlessInstruments.includes(canonical) || isKit(canonical);
}

/**
 * 이 악기로 적은 음이 게임에서 실제로 들리는 높이. 소리가 나지 않으면 undefined.
 * 옥타브째 접은 높이에 악기가 옮겨 내는 옥타브(soundingOctave)를 더한다. 옮겨 적기에 쓰는 soundingShift와 달리 모바일의 실로폰·오르골은 한 옥타브 위로, 샬루모는 한 옥타브 아래로 센다.
 * 높이가 없는 타악기와 드럼은 접지 않는다: 타악기는 어느 음이든 같은 소리라 percussionPitch 하나이고(pitchedKeys의 음만 따로),
 * 드럼은 부위가 있는 음만 적은 그대로다
 */
export function heardPitch(profile: GameProfile, instrument: string, pitch: number): number | undefined {
  if (isKit(instrument)) return drumPartAt(pitch) === undefined ? undefined : pitch;
  const range = soundingRangeOf(profile, instrument);
  if (isSilentPitch(pitch, range)) return undefined;
  if (profile.pitchlessInstruments.includes(instrument)) return profile.pitchedKeys?.[instrument]?.includes(pitch) ? pitch : profile.percussionPitch;
  return foldPitch(pitch, range) + 12 * (profile.soundingOctave[instrument] ?? 0);
}

/**
 * 이 악기의 두 음이 겹친 음인지 (한쪽을 빼도 같은 소리나 같은 음 이름이 남는다). 가락 악기는 옥타브가 달라도 겹친 음이다.
 * 드럼은 옥타브가 다르면 다른 부위라(o2a 스네어와 o3a 하이햇) 같은 음만, 높이가 없는 타악기는 들리는 소리가 같으면 겹친 음이다
 */
export function doublesPitch(profile: GameProfile, instrument: string, a: number, b: number): boolean {
  if (a === b) return true;
  if (!hasFixedPitch(profile, instrument)) return (a - b) % 12 === 0;
  if (isKit(instrument)) return false;
  const heard = heardPitch(profile, instrument, a);
  return heard !== undefined && heard === heardPitch(profile, instrument, b);
}

/**
 * 음 점수(noteWeight)에 줄, 함께 울리는 음의 높이. 높이가 가락이 아닌 악기는 맨 위·맨 아래 음이 없고 옥타브 겹침도 없으므로,
 * 화음 가운데 음처럼 위아래로 하나씩 두고 겹친 음(doublesPitch)이 있을 때만 같은 높이를 더한다
 */
export function weighedOthers(profile: GameProfile, instrument: string, pitch: number, others: readonly number[]): readonly number[] {
  if (others.length === 0 || !hasFixedPitch(profile, instrument)) return others;
  return [pitch - 1, pitch + 1, ...(others.some((p) => doublesPitch(profile, instrument, p, pitch)) ? [pitch] : [])];
}

/**
 * 이 악기에서 heard 높이가 들리게 적을 음 (heardPitch의 거꾸로). 그 높이를 낼 수 없으면 낼 수 있는 가장 가까운 옥타브의 음이고,
 * octaves가 몇 옥타브 달라지는지다 (0이면 같은 높이. 위아래가 같은 거리면 아래). 어느 옥타브도 낼 수 없으면 undefined.
 * near: 이 자리에 적어도 같은 높이로 들리면 그대로 쓴다 (음역 밖이라 되풀이해 들리던 음이 적은 자리를 지키게)
 */
export function writtenFor(profile: GameProfile, instrument: string, heard: number, near?: number): { readonly pitch: number; readonly octaves: number } | undefined {
  const low = (profile.octave.min + 1) * 12;
  const high = Math.min(127, (profile.octave.max + 1) * 12 + 11);
  const up = 12 * (profile.soundingOctave[instrument] ?? 0);
  const sounds = (pitch: number, want: number) => pitch >= low && pitch <= high && heardPitch(profile, instrument, pitch) === want;
  for (let k = 0; k <= 10; k++) {
    for (const octaves of k === 0 ? [0] : [-k, k]) {
      const want = heard + 12 * octaves;
      if (near !== undefined && sounds(near, want)) return { pitch: near, octaves };
      if (sounds(want - up, want)) return { pitch: want - up, octaves };
    }
  }
  return undefined;
}

export function normalizeInstrumentName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** 프리셋이 PC 게임 음원의 악기인지 (번호와 이름이 모두 같을 때만). 이름만으로는 일반·축제 악기를 가릴 수 없다 */
export function instrumentByPcPreset(program: number, name: string): InstrumentInfo | undefined {
  return INSTRUMENTS.find((i) => i.program === program && i.pcName !== undefined && normalizeInstrumentName(i.pcName) === normalizeInstrumentName(name));
}

/** 프리셋 이름으로 공통 ID를 찾는다. 모르면 undefined */
export function instrumentByName(name: string): InstrumentInfo | undefined {
  const key = normalizeInstrumentName(name);
  return INSTRUMENTS.find((i) => i.aliases.includes(key));
}

/**
 * 마비꼬는 추가 사운드팩의 악기를 화면에 "번호.팩"(예: 24.2)으로 보이고, 파일에는 팩 × 512 + 번호로 적는다.
 * 팩 0은 PC 마비노기 기본 음원이다. 실제 파일(1048 = 하프 24.2, 1090 = 북 66.2 등)로 확인한 규칙
 */
export const MABIICCO_PACK_STRIDE = 512;

export function splitPackProgram(program: number): { pack: number; number: number } {
  return { pack: Math.floor(program / MABIICCO_PACK_STRIDE), number: program % MABIICCO_PACK_STRIDE };
}

/**
 * .2 팩 이름. 앞뒤에 영문자가 붙으면 다른 낱말로 본다(밑줄·숫자·기호는 경계로 본다).
 * 앞쪽 경계는 lookbehind 대신 (?:^|[^a-z])로 잡는다. 옛 사파리(16.4 미만)는 lookbehind 정규식이 있으면 스크립트를 읽지 못한다
 */
const MABIICCO_PACK2_NAME = /(?:^|[^a-z])fur(?:y|ika)(?![a-z])/i;
/** .3 팩 이름. 두 낱말 사이에 공백·밑줄·하이픈이 없거나 여러 개여도 같다 */
const MABIICCO_PACK3_NAME = /(?:^|[^a-z])harmonic[\s_-]*muse(?![a-z])/i;

/**
 * 마비꼬 팩 번호(.2·.3)가 가리키는 사운드팩을 파일 이름으로 알아본다.
 * .2는 원본 팩과 그걸 고친 팩 이름을 모두 받는다. .2 팩 파일 이름에도 .3 팩 이름이 들어 있으므로 .3에서는 뺀다.
 * 팩 이름 앞뒤에 영문자가 붙은 이름(비슷한 다른 낱말)은 맞지 않는 것으로 본다.
 * 모르는 팩 번호면 false
 */
export function isMabiiccoPack(pack: number, label: string): boolean {
  if (pack === 2) return MABIICCO_PACK2_NAME.test(label);
  if (pack === 3) return MABIICCO_PACK3_NAME.test(label) && !MABIICCO_PACK2_NAME.test(label);
  return false;
}

/** 마비꼬가 아는 추가 팩 번호 */
const MABIICCO_PACKS = [2, 3] as const;

/** 파일 이름으로 알아본 마비꼬 팩 번호(.2·.3). 그 밖의 팩이면 undefined */
export function mabiiccoPackOf(label: string): number | undefined {
  return MABIICCO_PACKS.find((pack) => isMabiiccoPack(pack, label));
}

/**
 * 파일에 적힌 악기 번호로 공통 ID를 찾는다. 번호가 겹치지 않는 악기만.
 * 마비꼬 추가 팩 번호(팩 × 512 + 번호)도 팩 안 번호가 PC 마비노기와 같아서 같은 표로 찾는다
 * PC 곡으로 읽을 때(profile)는 그 게임의 악기로 읽는다: 29번은 모바일 팩에서는 오르골, PC에서는 베이스다. 번호에 추가 팩 번호가 있으면 모바일 팩의 악기다
 */
export function instrumentByProgram(program: number, profile?: Pick<GameProfile, "extraInstruments" | "missingInstruments">): InstrumentInfo | undefined {
  const { pack, number } = splitPackProgram(program);
  const hits = INSTRUMENTS.filter((i) => i.program === number);
  return (profile && pack === 0 ? hits.find((i) => instrumentInGame(profile, i.id)) : undefined) ?? hits.find((i) => !i.extra);
}
