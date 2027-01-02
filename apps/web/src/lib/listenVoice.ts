import { sameVoice, type ListenVoiceRef, type MidiVoice, type SoundPackInfo } from "@mmlce/audio/browser";
import { gmDrumKeyOf, gmDrumName } from "@mmlce/core";

/**
 * 듣기 소리 바꾸기 (listenVoice, 1.1.0-beta.10, 설계_가상악기_추가_검토.md 4장).
 * 트랙마다 올린 사운드팩의 아무 소리(게임에 없는 악기, 다른 뱅크, 드럼 키트 포함)를 그 트랙의 듣기 소리로 고른다.
 * 듣기 층이라 곡(Song)·MML·곡 검사·마비꼬·3MLE·MIDI에 닿지 않고, 실행 취소 대상도 아니다. 화면 상태(.mme editor 칸)에 남는다.
 * 팩은 파일 이름으로 알아보고(트랙별 팩 고르기와 같은 규칙), 프리셋 이름은 같은 이름의 다른 파일을 알아채려고 같이 적는다
 */
export interface ListenVoice extends ListenVoiceRef {
  /** 고를 때의 프리셋 이름 */
  readonly name: string;
}

/**
 * 외부 MIDI로 듣기 (실험실 midiOut). 한 트랙은 사운드팩의 소리와 외부 MIDI 가운데 하나만 가진다.
 * 채널(1부터 16)이 없으면 자동, 음색 번호(0부터 127)와 뱅크가 없으면 보내지 않는다. 장치 이름은 기기마다 달라 여기에 두지 않는다
 */
export interface MidiOutVoice extends MidiVoice {
  readonly out: "midi";
}

export type TrackVoice = ListenVoice | MidiOutVoice;
export const isMidiVoice = (v: TrackVoice | undefined): v is MidiOutVoice => !!v && "out" in v;
export const packVoice = (v: TrackVoice | undefined): ListenVoice | undefined => (isMidiVoice(v) ? undefined : v);

/** 트랙 id → 듣기 소리 */
export type ListenVoices = Readonly<Record<string, TrackVoice>>;

const midi7 = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 127;

/** 소리를 가리키는 칸만 (기본값은 적지 않는다: 뱅크 0의 악기 소리는 예전 값과 같은 모양) */
const refOf = (v: ListenVoiceRef): ListenVoiceRef => ({
  pack: v.pack,
  program: v.program,
  ...(v.bank ? { bank: v.bank } : {}),
  ...(v.lsb ? { lsb: v.lsb } : {}),
  ...(v.kit ? { kit: true as const } : {}),
  ...(v.kit && v.key !== undefined ? { key: v.key } : {}),
});

/** 외부 MIDI 값. 틀린 칸은 버린다 (채널은 자동, 음색은 보내지 않음) */
function parseMidiVoice(v: Record<string, unknown>): MidiOutVoice {
  return {
    out: "midi",
    ...(midi7(v.channel) && v.channel >= 1 && v.channel <= 16 ? { channel: v.channel } : {}),
    ...(midi7(v.program) ? { program: v.program } : {}),
    ...(midi7(v.bankMsb) ? { bankMsb: v.bankMsb } : {}),
    ...(midi7(v.bankLsb) ? { bankLsb: v.bankLsb } : {}),
    ...(v.asWritten === true ? { asWritten: true as const } : {}),
  };
}

/** 외부 MIDI 값의 칸 하나를 바꾼다 (undefined면 비운다) */
export function withMidi(voice: MidiOutVoice, change: { readonly [K in keyof MidiVoice]?: MidiVoice[K] | undefined }): MidiOutVoice {
  return parseMidiVoice({ ...voice, ...change });
}

/** 파일에서 읽은 값 하나를 듣기 소리로. 모양이 틀리면 undefined */
export function parseListenVoice(raw: unknown): TrackVoice | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const v = raw as Record<string, unknown>;
  if (v.out === "midi") return parseMidiVoice(v);
  if (typeof v.pack !== "string" || v.pack === "" || v.pack.length > 260) return undefined;
  if (!midi7(v.program)) return undefined;
  // 뱅크가 틀렸으면 엉뚱한 소리가 나지 않게 값을 통째로 버린다. 키트에서 낼 소리만 틀렸으면 기본값으로
  if ((v.bank !== undefined && !midi7(v.bank)) || (v.lsb !== undefined && !midi7(v.lsb))) return undefined;
  const name = typeof v.name === "string" ? v.name.slice(0, 80) : "";
  return {
    ...refOf({
      pack: v.pack,
      program: v.program,
      ...(midi7(v.bank) ? { bank: v.bank } : {}),
      ...(midi7(v.lsb) ? { lsb: v.lsb } : {}),
      ...(v.kit === true ? { kit: true as const } : {}),
      ...(midi7(v.key) ? { key: v.key } : {}),
    }),
    name,
  };
}

/** 한 트랙의 값을 바꾼 새 표 (undefined면 게임 악기 그대로 = 값 지우기) */
export function withListenVoice(map: ListenVoices, trackId: string, voice: TrackVoice | undefined): ListenVoices {
  const { [trackId]: _old, ...rest } = map;
  return voice ? { ...rest, [trackId]: voice } : rest;
}

/** 지금 곡에 있는 트랙의 값만 (지운 트랙·스냅샷으로 짝을 잃은 값은 저장할 때 치운다) */
export function keepListenVoices(map: ListenVoices, trackIds: readonly string[]): ListenVoices {
  const ids = new Set(trackIds);
  const out: Record<string, TrackVoice> = {};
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

type Packs = readonly Pick<SoundPackInfo, "label" | "instruments" | "voices">[];

export function listenVoiceState(voice: ListenVoice, packs: Packs): ListenVoiceState {
  const plain = !voice.kit && !voice.bank && !voice.lsb;
  // 찾는 규칙은 재생(registry.voice)과 같다. 자리가 없어 올리지 못한 소리는 없는 것으로 본다
  const preset = packs
    .filter((p) => p.label === voice.pack)
    .flatMap((p): readonly { readonly name: string }[] =>
      plain ? p.instruments.filter((i) => i.program === voice.program) : (p.voices ?? []).filter((v) => v.at !== undefined && sameVoice(v, voice)))[0];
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
  packs: Packs,
  off: boolean,
): ReadonlyMap<string, ListenVoiceRef> {
  if (off) return new Map();
  const ids = new Set(trackIds);
  return new Map(
    Object.entries(map)
      .flatMap(([id, v]) => (!isMidiVoice(v) && ids.has(id) && listenVoiceState(v, packs) !== "missing" ? [[id, refOf(v)] as const] : [])),
  );
}

/** 외부 MIDI로 보내도록 정한 트랙과 그 값 (지금 곡의 트랙만, 곡 순서) */
export function midiVoices(map: ListenVoices, trackIds: readonly string[]): readonly (readonly [string, MidiOutVoice])[] {
  return trackIds.flatMap((id) => {
    const v = map[id];
    return isMidiVoice(v) ? [[id, v] as const] : [];
  });
}

/** 고르기 목록의 한 줄 */
export interface ListenPreset {
  readonly program: number;
  readonly name: string;
  readonly bank?: number;
  readonly lsb?: number;
  readonly kit?: true;
  /** 키트에서 소리가 있는 건반 */
  readonly keys?: readonly number[];
  /** 자리가 모자라 지금은 고를 수 없음 */
  readonly off?: true;
}

/** 고르기 목록: 팩마다(같은 이름은 하나) 드럼 키트와 악기 소리를 번호, 뱅크 순으로 */
export interface ListenVoiceGroup {
  readonly pack: string;
  /** 악기 소리 (다른 뱅크 포함) */
  readonly presets: readonly ListenPreset[];
  readonly kits: readonly ListenPreset[];
}

export function listenVoiceGroups(packs: Packs): ListenVoiceGroup[] {
  const seen = new Set<string>();
  const out: ListenVoiceGroup[] = [];
  for (const p of packs) {
    if (seen.has(p.label)) continue;
    seen.add(p.label);
    const extra = (p.voices ?? []).map(({ at, ...v }): ListenPreset => (at === undefined ? { ...v, off: true } : v));
    if (p.instruments.length + extra.length === 0) continue;
    const order = (a: ListenPreset, b: ListenPreset) => a.program - b.program || (a.bank ?? 0) - (b.bank ?? 0) || (a.lsb ?? 0) - (b.lsb ?? 0);
    out.push({
      pack: p.label,
      presets: [...p.instruments.map((i) => ({ program: i.program, name: i.name })), ...extra.filter((v) => !v.kit)].sort(order),
      kits: extra.filter((v) => v.kit).sort(order),
    });
  }
  return out;
}

/** 목록에서 고른 줄을 트랙 값으로. 키트에서 다른 키트로 바꾸면 키트에서 낼 소리는 그대로 */
export const voiceOfPreset = (pack: string, p: ListenPreset, before: ListenVoice | undefined): ListenVoice => ({
  ...refOf({ pack, ...p, ...(before?.key === undefined ? {} : { key: before.key }) }),
  name: p.name,
});

/** 뱅크 글: "8", 아래 자리까지 있으면 "8:1". 뱅크 0이면 없음 */
export const bankText = (v: Pick<ListenPreset, "bank" | "lsb">): string | undefined =>
  v.bank || v.lsb ? `${v.bank ?? 0}${v.lsb ? `:${v.lsb}` : ""}` : undefined;

/** 키트의 소리 하나: "36 Bass Drum 1". GM 표준에 없는 번호는 번호만 */
export const kitKeyText = (key: number) => `${key} ${gmDrumName(key) ?? ""}`.trim();

/** 키트에서 낼 소리를 고르는 악기(큰북·심벌즈·작은북)면 지금 값. 그 밖의 악기는 undefined */
export const oneKitKey = (canonical: string, voice: ListenVoice): number | undefined => {
  const base = gmDrumKeyOf(canonical);
  return base === undefined ? undefined : (voice.key ?? base);
};

/** 키트에서 낼 소리를 바꾼 값. 그 악기의 기본값이면 적지 않는다 */
export function withKitKey(canonical: string, voice: ListenVoice, key: number): ListenVoice {
  const { key: _old, ...rest } = voice;
  return key === gmDrumKeyOf(canonical) ? rest : { ...rest, key };
}

/** 프리셋 글: "066 Alto Sax" (번호는 사운드폰트처럼 1부터가 아니라 파일의 번호 그대로 0부터) */
export const presetText = (program: number, name: string) => `${String(program).padStart(3, "0")} ${name}`;

/** 트랙 편집기·속성 칸의 듣기 소리 칸 하나에 넘기는 값 (실험실이 꺼져 있으면 칸을 넘기지 않는다) */
export interface ListenVoiceField {
  /** 이 트랙에 고른 값 (없으면 게임 악기 그대로) */
  readonly value: ListenVoice | undefined;
  readonly groups: readonly ListenVoiceGroup[];
  /** 고른 값의 상태 (없음·이름이 다릅니다) */
  readonly state: ListenVoiceState | undefined;
  /** 게임처럼 듣기라 지금은 게임 악기 소리로 들림 */
  readonly gameLike: boolean;
  readonly onchange: (voice: ListenVoice | undefined) => void;
}

/** 악기와 소리 창의 외부 MIDI 칸. 악보에서 열었으면 그 악보의 모든 트랙에 함께 건다 */
export interface MidiVoiceField {
  /** 지금 값 (외부 MIDI가 아니면 없음). 악보의 트랙마다 다르면 첫 트랙의 값 */
  readonly value: MidiOutVoice | undefined;
  /** 이 기기에서 쓸 수 없음 (아이패드·사파리) */
  readonly unsupported: boolean;
  /** 지금 보낼 수 있음 */
  readonly ready: boolean;
  readonly port: string | undefined;
  /** 지금 쓰는 채널. 채널이 모자라 게임 악기 소리로 들리면 없음 */
  readonly channel: number | undefined;
  /** 자동이면 받을 채널이 모자람 */
  readonly overflow: boolean;
  readonly percussion: boolean;
  /** 소리 하나로 나는 타악기(큰북·심벌즈·작은북)가 있음: 적은 음높이 그대로 보낼 수 있다 */
  readonly oneSound: boolean;
  readonly gameLike: boolean;
  readonly score: boolean;
  readonly onchange: (voice: MidiOutVoice | undefined) => void;
  readonly ontest: () => void;
  readonly onsettings: () => void;
}

/** 트랙 목록이 트랙마다 칸 값을 만든다 (App이 넘김) */
export type ListenVoiceFieldOf = (trackId: string) => ListenVoiceField;
