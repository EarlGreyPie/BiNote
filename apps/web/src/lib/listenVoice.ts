import type { ListenVoiceRef, SoundPackInfo } from "@mmlce/audio/browser";

/**
 * 실험실 듣기 소리 바꾸기 (listenVoice, 1.1.0-beta.10, 설계_가상악기_추가_검토.md 4장).
 * 트랙마다 올린 사운드팩의 아무 뱅크 0 프리셋(게임에 없는 악기 포함)을 그 트랙의 듣기 소리로 고른다.
 * 듣기 층이라 곡(Song)·MML·곡 검사·마비꼬·3MLE·MIDI에 닿지 않고, 실행 취소 대상도 아니다. 화면 상태(.mme editor 칸)에 남는다.
 * 팩은 파일 이름으로 알아보고(트랙별 팩 고르기와 같은 규칙), 프리셋 이름은 같은 이름의 다른 파일을 알아채려고 같이 적는다
 */
export interface ListenVoice extends ListenVoiceRef {
  /** 고를 때의 프리셋 이름 */
  readonly name: string;
}

/** 트랙 id → 듣기 소리 */
export type ListenVoices = Readonly<Record<string, ListenVoice>>;

/** 파일에서 읽은 값 하나를 듣기 소리로. 모양이 틀리면 undefined */
export function parseListenVoice(raw: unknown): ListenVoice | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const v = raw as Record<string, unknown>;
  if (typeof v.pack !== "string" || v.pack === "" || v.pack.length > 260) return undefined;
  if (typeof v.program !== "number" || !Number.isInteger(v.program) || v.program < 0 || v.program > 127) return undefined;
  const name = typeof v.name === "string" ? v.name.slice(0, 80) : "";
  return { pack: v.pack, program: v.program, name };
}

/** 한 트랙의 값을 바꾼 새 표 (undefined면 게임 악기 그대로 = 값 지우기) */
export function withListenVoice(map: ListenVoices, trackId: string, voice: ListenVoice | undefined): ListenVoices {
  const { [trackId]: _old, ...rest } = map;
  return voice ? { ...rest, [trackId]: voice } : rest;
}

/** 지금 곡에 있는 트랙의 값만 (지운 트랙·스냅샷으로 짝을 잃은 값은 저장할 때 치운다) */
export function keepListenVoices(map: ListenVoices, trackIds: readonly string[]): ListenVoices {
  const ids = new Set(trackIds);
  const out: Record<string, ListenVoice> = {};
  for (const [id, v] of Object.entries(map)) if (ids.has(id)) out[id] = v;
  return out;
}

/** 트랙 복제: 복제한 트랙도 같은 듣기 소리 */
export function copyListenVoice(map: ListenVoices, fromId: string, toId: string): ListenVoices {
  const v = map[fromId];
  return v ? { ...map, [toId]: v } : map;
}

/**
 * 지금 올린 팩에서 이 값의 상태. ok: 그대로 들림. missing: 팩이나 번호가 없어 게임 악기 소리로 들림.
 * renamed: 들리기는 하지만 프리셋 이름이 고를 때와 달라 다른 소리일 수 있음 (같은 이름의 다른 파일)
 */
export type ListenVoiceState = "ok" | "missing" | "renamed";

export function listenVoiceState(voice: ListenVoice, packs: readonly Pick<SoundPackInfo, "label" | "instruments">[]): ListenVoiceState {
  const preset = packs.filter((p) => p.label === voice.pack).flatMap((p) => p.instruments.filter((i) => i.program === voice.program))[0];
  if (!preset) return "missing";
  return voice.name !== "" && preset.name !== voice.name ? "renamed" : "ok";
}

/**
 * 엔진에 넘길 표: 실험실을 끄거나 게임처럼 듣기면 빈 표, 그 밖에는 지금 곡의 트랙이고 지금 팩에서 찾을 수 있는 값만
 * (찾지 못한 값은 게임 악기 소리로 들리므로 음색 경계 바꿔 타기도 게임처럼 남긴다)
 */
export function listenVoiceMap(
  map: ListenVoices,
  trackIds: readonly string[],
  packs: readonly Pick<SoundPackInfo, "label" | "instruments">[],
  off: boolean,
): ReadonlyMap<string, ListenVoiceRef> {
  if (off) return new Map();
  const ids = new Set(trackIds);
  return new Map(
    Object.entries(map)
      .filter(([id, v]) => ids.has(id) && listenVoiceState(v, packs) !== "missing")
      .map(([id, v]) => [id, { pack: v.pack, program: v.program }] as const),
  );
}

/** 고르기 목록의 한 항목 값 ("팩 이름\n번호"). 팩 이름에 줄바꿈은 없다 */
export const listenVoiceKey = (pack: string, program: number) => `${pack}\n${program}`;

/** 고르기 목록: 팩마다(같은 이름은 하나) 뱅크 0 프리셋을 번호 순으로 */
export interface ListenVoiceGroup {
  readonly pack: string;
  readonly presets: readonly { readonly program: number; readonly name: string }[];
}

export function listenVoiceGroups(packs: readonly Pick<SoundPackInfo, "label" | "instruments">[]): ListenVoiceGroup[] {
  const seen = new Set<string>();
  const out: ListenVoiceGroup[] = [];
  for (const p of packs) {
    if (seen.has(p.label)) continue;
    seen.add(p.label);
    if (p.instruments.length === 0) continue;
    out.push({ pack: p.label, presets: p.instruments.map((i) => ({ program: i.program, name: i.name })) });
  }
  return out;
}

/** 프리셋 글: "066 Alto Sax" (번호는 사운드폰트처럼 1부터가 아니라 파일의 번호 그대로 0부터) */
export const presetText = (program: number, name: string) => `${String(program).padStart(3, "0")} ${name}`;

/** 트랙 편집기·속성 칸의 듣기 소리 칸 하나에 넘기는 값 (실험실이 꺼져 있으면 칸을 넘기지 않는다) */
export interface ListenVoiceField {
  /** 이 트랙에 고른 값 (없으면 게임 악기 그대로) */
  readonly value: ListenVoice | undefined;
  readonly groups: readonly ListenVoiceGroup[];
  /** 고른 값의 상태 (없음·이름이 달라요) */
  readonly state: ListenVoiceState | undefined;
  /** 게임처럼 듣기라 지금은 게임 악기 소리로 들림 */
  readonly gameLike: boolean;
  readonly onchange: (voice: ListenVoice | undefined) => void;
}

/** 트랙 목록이 트랙마다 칸 값을 만든다 (App이 넘김) */
export type ListenVoiceFieldOf = (trackId: string) => ListenVoiceField;

/**
 * 악기 고르기 목록 안의 듣기 소리 항목 값 (1.1.0-beta.11: 따로 칸을 두지 않고 악기 목록 아래 묶음으로 넣는다).
 * 게임 악기 id와 겹치지 않게 앞에 "voice:"를 붙인다
 */
export const VOICE_PREFIX = "voice:";
/** 듣기 소리 끄기 (게임 악기 소리로 듣기) */
export const VOICE_OFF = `${VOICE_PREFIX}off`;
/** 지금 고른 악기 + 듣기 소리를 보이는 맨 위 항목 */
export const VOICE_CURRENT = `${VOICE_PREFIX}current`;
export const voiceOptionValue = (pack: string, program: number) => `${VOICE_PREFIX}${listenVoiceKey(pack, program)}`;

/**
 * 악기 목록에서 고른 값이 듣기 소리 항목이면 듣기 소리를 바꾸고 true (게임 악기는 그대로). 게임 악기 항목이면 false.
 * VOICE_CURRENT는 아무것도 바꾸지 않고 true
 */
export function applyVoicePick(raw: string, field: ListenVoiceField | undefined): boolean {
  if (!raw.startsWith(VOICE_PREFIX)) return false;
  if (!field || raw === VOICE_CURRENT) return true;
  if (raw === VOICE_OFF) {
    field.onchange(undefined);
    return true;
  }
  const [pack, num] = raw.slice(VOICE_PREFIX.length).split("\n");
  const program = Number(num);
  const preset = field.groups.find((g) => g.pack === pack)?.presets.find((p) => p.program === program);
  if (pack !== undefined && preset) field.onchange({ pack, program, name: preset.name });
  return true;
}

/** 악기 목록에 듣기 소리 묶음을 보일지 (실험실이 켜져 있고, 고를 음색이 있거나 이미 고른 값이 있을 때) */
export const showVoiceOptions = (field: ListenVoiceField | undefined): field is ListenVoiceField => !!field && (field.groups.length > 0 || !!field.value);
