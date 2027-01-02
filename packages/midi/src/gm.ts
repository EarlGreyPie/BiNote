import { drumPitchOf, GM_GONG, heardPitch, instrumentInGame, isKit, type DrumPart, type GameProfile } from "@mmlce/core";

/**
 * GM 악기 번호 → 마비노기 악기 추천. 게임에 없는 악기가 많아서 가까운 악기를 고르고
 * 대응이 없으면 matched=false로 알린다. 표는 모바일 기준이고, PC 곡은 suggestionIn이 PC 표로 바꾼다.
 */
export interface InstrumentSuggestion {
  readonly canonical: string;
  /** GM 악기와 잘 맞는 마비노기 악기가 있는지 */
  readonly matched: boolean;
  /** 그 밖의 후보 */
  readonly alternatives: readonly string[];
}

const RANGES: readonly [number, number, string, boolean, readonly string[]][] = [
  // [첫 번호, 끝 번호, 추천, 대응 있음, 다른 후보]
  [0, 7, "piano", true, ["harp", "lute"]],
  [8, 10, "music-box", true, ["xylophone", "harp"]],
  [11, 13, "xylophone", true, ["music-box"]],
  [14, 15, "music-box", false, ["xylophone"]],
  [16, 21, "piano", false, ["chalumeau", "flute"]],
  [22, 22, "harmonica", true, ["chalumeau"]],
  [23, 23, "harmonica", false, ["chalumeau"]],
  [24, 24, "folk-guitar", true, ["lute"]],
  [25, 31, "lute", true, ["folk-guitar", "mandolin"]],
  [32, 39, "lute", false, ["piano", "folk-guitar"]],
  [40, 44, "violin", true, ["chalumeau"]],
  [45, 45, "harp", false, ["lute", "violin"]],
  [46, 46, "harp", true, ["lute"]],
  [47, 47, "bass-drum", false, ["piano"]],
  [48, 55, "violin", false, ["flute", "chalumeau"]],
  [56, 63, "chalumeau", false, ["flute", "violin"]],
  [64, 71, "chalumeau", true, ["flute"]],
  [72, 79, "flute", true, ["chalumeau"]],
  [80, 87, "flute", false, ["chalumeau", "violin"]],
  [88, 103, "violin", false, ["piano", "flute"]],
  [104, 104, "lute", false, ["mandolin"]],
  [105, 105, "mandolin", false, ["lute"]],
  [106, 106, "mandolin", false, ["lute"]],
  [107, 108, "harp", false, ["lute"]],
  [109, 111, "chalumeau", false, ["flute"]],
  [112, 112, "music-box", false, ["xylophone"]],
  [113, 119, "bass-drum", false, ["cymbal"]],
  [120, 127, "piano", false, []],
];

/** PC 곡의 추천. 모바일 전용 악기가 없고 베이스, 일렉기타, 첼로, 튜바 등이 있다 */
const PC_RANGES: typeof RANGES = [
  [0, 7, "piano", true, ["harp", "lute"]],
  [8, 10, "xylophone", false, ["lyre", "harp"]],
  [11, 13, "xylophone", true, ["lyre"]],
  [14, 15, "xylophone", false, ["lyre"]],
  [16, 21, "piano", false, ["chalumeau", "flute"]],
  [22, 23, "roncadora", false, ["chalumeau", "whistle"]],
  [24, 25, "lute", true, ["ukulele", "electric-guitar"]],
  [26, 31, "electric-guitar", true, ["lute"]],
  [32, 39, "bass-guitar", true, ["cello", "lute"]],
  [40, 41, "violin", true, ["tuned-violin"]],
  [42, 43, "cello", true, ["tuned-cello", "bass-guitar"]],
  [44, 44, "violin", true, ["cello"]],
  [45, 45, "harp", false, ["lute", "violin"]],
  [46, 46, "harp", true, ["lyre"]],
  [47, 47, "bass-drum", false, ["piano"]],
  [48, 55, "violin", false, ["cello", "flute"]],
  [56, 56, "chalumeau", false, ["roncadora", "tuba"]],
  [57, 57, "tuba", false, ["chalumeau"]],
  [58, 58, "tuba", true, ["chalumeau"]],
  [59, 63, "chalumeau", false, ["roncadora", "tuba"]],
  [64, 71, "chalumeau", true, ["roncadora"]],
  [72, 77, "flute", true, ["whistle", "tuned-flute"]],
  [78, 78, "whistle", true, ["flute"]],
  [79, 79, "flute", true, ["whistle"]],
  [80, 87, "flute", false, ["electric-guitar", "violin"]],
  [88, 103, "violin", false, ["piano", "flute"]],
  [104, 104, "lute", false, ["mandolin"]],
  [105, 106, "mandolin", false, ["ukulele", "lute"]],
  [107, 107, "gayageum", false, ["harp", "lute"]],
  [108, 108, "xylophone", false, ["lyre"]],
  [109, 111, "roncadora", false, ["chalumeau", "flute"]],
  [112, 112, "xylophone", false, ["lyre"]],
  [113, 119, "bass-drum", false, ["snare-drum", "cymbal"]],
  [120, 127, "piano", false, []],
];

/**
 * 읽을 때 정한 추천(번호나 이름)을 이 곡의 게임에 맞춘다. 읽는 쪽은 어느 게임 곡으로 옮길지 모른다.
 * GM 번호로 고른 추천만 PC 표로 다시 고르고, 이름으로 알아본 악기는 이 게임에 있으면 그대로 둔다
 */
export function suggestionIn(profile: GameProfile, part: { readonly program: number; readonly drum?: boolean; readonly suggestion: InstrumentSuggestion }): InstrumentSuggestion {
  const { suggestion, program } = part;
  if (!profile.missingInstruments || part.drum) return suggestion;
  if (suggestion.canonical !== suggestInstrument(program).canonical && instrumentInGame(profile, suggestion.canonical)) return suggestion;
  const row = PC_RANGES.find(([from, to]) => program >= from && program <= to) ?? PC_RANGES[0]!;
  return { canonical: row[2], matched: row[3], alternatives: row[4] };
}

export function suggestInstrument(program: number): InstrumentSuggestion {
  const row = RANGES.find(([from, to]) => program >= from && program <= to) ?? RANGES[0]!;
  return { canonical: row[2], matched: row[3], alternatives: row[4] };
}

/**
 * 트랙·파트 이름으로 먼저 알아보는 악기 (GM 번호보다 앞선다). 국악 악보의 대금·거문고 파트는 대개 피아노(0번)나
 * 엉뚱한 번호로 저장되어 이름만이 단서다.
 * 1.1.0-beta.11부터 대금·거문고가 악기 목록에 있어 그 악기로 권한다 (후보는 가까운 플루트·류트)
 */
const NAME_SUGGESTIONS: readonly [RegExp, InstrumentSuggestion][] = [
  [/대금|daegeum|daegum|taegum|テグム|大笒/i, { canonical: "daegeum", matched: true, alternatives: ["flute", "chalumeau"] }],
  [/거문고|geomungo|komungo|gomungo|コムンゴ|玄琴/i, { canonical: "geomungo", matched: true, alternatives: ["lute", "harp"] }],
];

/** 이름으로 알아본 악기 추천. 모르는 이름이면 undefined (번호로 추천한다) */
export function suggestInstrumentByName(name: string): InstrumentSuggestion | undefined {
  return NAME_SUGGESTIONS.find(([re]) => re.test(name))?.[1];
}

/**
 * GM 드럼(10번 채널) 음 번호 → 마비노기 타악기. 없는 소리는 빼고 개수만 알린다.
 * 모바일의 타악기는 큰북·심벌즈 두 가지뿐이다. 드럼이 있는 PC 곡은 drumKitPitch를 쓴다
 */
export function drumInstrument(pitch: number): "bass-drum" | "cymbal" | undefined {
  if (pitch === 35 || pitch === 36 || pitch === 41 || pitch === 43) return "bass-drum";
  if ([49, 51, 52, 53, 55, 57, 59].includes(pitch)) return "cymbal";
  return undefined;
}

/** GM 드럼 건반을 한 소리만 나는 타악기(큰북, 심벌즈, 작은북)로 칠 때의 높이. 이 타악기에 없는 소리면 undefined. gmDrumKey의 반대 */
export function drumKeyPitch(canonical: string, key: number, profile: Pick<GameProfile, "percussionPitch" | "pitchedKeys">): number | undefined {
  if (canonical === "snare-drum" ? !isSnareKey(key) : drumInstrument(key) !== canonical) return undefined;
  return (key === GM_GONG ? profile.pitchedKeys?.[canonical]?.[0] : undefined) ?? profile.percussionPitch;
}

/**
 * MIDI 건반이나 패드로 이 악기의 트랙에 칠 때 적을 음. 드럼은 GM 드럼 건반(36 = 베이스 드럼)으로 보고 파일을 가져올 때와 같은 부위로 바꾼다.
 * 표에 없는 건반은 누른 음 그대로다. 높이가 없는 타악기는 누른 음이 이 게임에서 소리 나지 않을 때만 소리 나는 음으로 바꾼다 (징 건반은 징)
 */
export function playedKeyPitch(canonical: string, key: number, profile: GameProfile): number {
  if (isKit(canonical)) return drumKitPitch(key) ?? key;
  if (!profile.pitchlessInstruments.includes(canonical)) return key;
  if (key === GM_GONG) return drumKeyPitch(canonical, key, profile) ?? key;
  return heardPitch(profile, canonical, key) === undefined ? profile.percussionPitch : key;
}

/** 작은북으로 칠 GM 드럼 건반인지 (어쿠스틱·일렉트릭 스네어). 작은북은 PC에만 있다 */
export function isSnareKey(pitch: number): boolean {
  return pitch === 38 || pitch === 40;
}

const DRUM_KIT_PART: Readonly<Record<number, DrumPart>> = {
  35: "bass", 36: "bass",
  37: "side-stick",
  38: "snare", 40: "snare",
  41: "low-tom", 43: "low-tom", 45: "low-tom",
  47: "middle-tom",
  48: "high-tom", 50: "high-tom",
  42: "closed-hat", 44: "foot-hat", 46: "open-hat",
  // 스플래시와 차이나는 표에 없어 가장 가까운 크래시로
  49: "crash", 52: "crash", 55: "crash", 57: "crash",
  51: "ride", 59: "ride", 53: "ride-cup",
};

/** 악보 파일(기타 프로)에만 적혀 있는 치는 방법. GM 번호로는 나뉘지 않는다 */
export type DrumStroke = "rim-shot" | "choke" | "ghost";

/** GM 드럼 음 번호 → PC 마비노기 드럼의 음 (core pc-drum.ts). 표에 없는 소리(카우벨, 콩가 등)는 undefined */
export function drumKitPitch(key: number, stroke?: DrumStroke): number | undefined {
  const part = DRUM_KIT_PART[key];
  if (part === undefined) return undefined;
  if (part === "snare" && stroke === "rim-shot") return drumPitchOf("rim-shot");
  if (part === "snare" && stroke === "ghost") return drumPitchOf("ghost");
  if (part === "crash" && stroke === "choke") return drumPitchOf("crash-choke");
  return drumPitchOf(part);
}

/** 마비노기 악기 → GM 악기 번호 (MIDI로 저장할 때). 다시 가져오면 같은 악기로 추천되는 번호를 고른다 */
const GM_PROGRAM: Readonly<Record<string, number>> = {
  piano: 0,
  "music-box": 10,
  xylophone: 13,
  // 국악기: GM에 없어 가까운 소리 (가져올 때는 이름으로 알아본다)
  daegeum: 77,
  geomungo: 107,
  harmonica: 22,
  "cat-harmonica": 22,
  "folk-guitar": 24,
  lute: 25,
  violin: 40,
  harp: 46,
  chalumeau: 71,
  flute: 73,
  mandolin: 105,
  // PC 악기
  ukulele: 24,
  whistle: 78,
  roncadora: 109,
  tuba: 58,
  lyre: 46,
  "electric-guitar": 27,
  cello: 42,
  gayageum: 107,
  "bass-guitar": 33,
  "festival-lute": 25,
  "festival-ukulele": 24,
  "festival-mandolin": 105,
  "festival-whistle": 78,
  "festival-flute": 73,
  "tuned-whistle": 78,
  "tuned-flute": 73,
  "tuned-violin": 40,
  "tuned-cello": 42,
};

export function gmProgramOf(canonical: string): number {
  return GM_PROGRAM[canonical] ?? 0;
}

// 타악기를 GM 드럼 건반으로 바꾸는 표는 듣기(사운드팩의 드럼 키트)와 함께 쓰므로 core에 있다
export { gmDrumKey } from "@mmlce/core";
