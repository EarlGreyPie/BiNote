import { programForPack, type SoundPackInfo, type SoundPackRegistry } from "@mmlce/audio/browser";
import type { InstrumentInfo, InstrumentRef } from "@mmlce/core";
import { getContext, setContext } from "svelte";
import { presetText, type ListenVoice, type ListenVoiceField } from "./listenVoice";
import { parseJson } from "./persist";

/**
 * 악기와 소리 창 (1.1.5-beta.1, 설계_악기와_소리_선택창). 악기 버튼(트랙 줄·편집기 머리·살펴보기·악보 줄)과 트랙 메뉴,
 * 명령 찾기가 모두 App에 하나 있는 창을 연다. 버튼은 이 문맥으로 지금 글을 읽고 창을 연다
 */
export type InstrumentTarget = { readonly kind: "track"; readonly id: string } | { readonly kind: "score"; readonly id: string };

/** 창을 붙일 자리 (화면 좌표) */
export type PickAnchor = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

/** 악기 버튼에 보이는 글 */
export interface InstrumentText {
  /** 게임 악기: "피아노", .2·.3 팩 악기는 "하프(24.2)" */
  readonly name: string;
  /** 뒤에 붙는 글: 고른 사운드팩 "my-pack-a", 다른 소리로 듣기 "♪ Alto Sax". 없으면 악기만 */
  readonly tail?: string | undefined;
  /** 좁은 자리에서 뒤 글 대신 보일 짧은 표시 */
  readonly shortTail?: string | undefined;
}

export interface InstrumentPick {
  textOf(target: InstrumentTarget): InstrumentText;
  canonicalOf(target: InstrumentTarget): string;
  /** 이 곡의 게임에 있는 악기 */
  instruments(): readonly InstrumentInfo[];
  choose(target: InstrumentTarget, canonical: string): void;
  open(target: InstrumentTarget, anchor?: PickAnchor): void;
}

const KEY = Symbol("instrumentPick");
export const provideInstrumentPick = (pick: InstrumentPick): InstrumentPick => setContext(KEY, pick);
export const useInstrumentPick = (): InstrumentPick => getContext<InstrumentPick>(KEY);

/** 사운드팩 칸의 한 줄 */
export interface PackChoice {
  readonly label: string;
  /** 이 악기가 이 팩에 있는지 */
  readonly has: boolean;
}

export interface PackState {
  /** 직접 고른 팩 파일 이름 (없으면 자동) */
  readonly chosen: string | undefined;
  /** 고른 팩이 지금 없음 */
  readonly missing: boolean;
  readonly choices: readonly PackChoice[];
  /** 지금 들리는 팩 (어디에도 없으면 undefined) */
  readonly heard: string | undefined;
  /** 자동이면 들릴 팩 */
  readonly auto: string | undefined;
}

/** 악기 하나를 지금 올린 팩에서 어떻게 듣는지. 찾는 규칙은 재생과 같은 registry.resolve를 그대로 쓴다 */
export function packState(ref: InstrumentRef, registry: Pick<SoundPackRegistry, "list" | "resolve" | "idOfLabel">): PackState {
  const labelOf = (id: string | undefined) => registry.list.find((p) => p.id === id)?.label;
  const heard = labelOf(registry.resolve(ref.canonical, ref.program, registry.idOfLabel(ref.packId))?.packId);
  const { packId: chosen, ...plain } = ref;
  const auto = chosen === undefined ? heard : labelOf(registry.resolve(ref.canonical, programForPack(plain, undefined))?.packId);
  const firsts = new Map<string, SoundPackInfo>();
  // 같은 이름 팩이 여럿이면 재생처럼 위쪽 것 하나
  for (const p of registry.list) if (!firsts.has(p.label)) firsts.set(p.label, p);
  const choices = [...firsts.values()].map((p) => ({ label: p.label, has: registry.resolve(ref.canonical, programForPack(ref, p), p.id)?.packId === p.id }));
  return { chosen, missing: chosen !== undefined && !firsts.has(chosen), choices, heard, auto };
}

/** 버튼에 보일 짧은 팩 이름 (확장자를 뗀다) */
export const shortPackName = (label: string) => label.replace(/\.(dls|sf2|sf3)$/i, "") || label;

/** 지금 다른 소리로 들리는 값 (팩이 없거나 게임처럼 듣기면 게임 악기 소리라 없음) */
export const heardVoice = (field: ListenVoiceField | undefined): ListenVoice | undefined =>
  field?.value && field.state !== "missing" && !field.gameLike ? field.value : undefined;

/** 소리 찾기: 이름 일부나 번호("65", "065")로. 빈 글이면 모두 */
export function findPresets<P extends { readonly program: number; readonly name: string }>(presets: readonly P[], query: string): readonly P[] {
  const q = query.trim().toLowerCase();
  if (!q) return presets;
  return presets.filter((p) => presetText(p.program, p.name).toLowerCase().includes(q) || (/^\d+$/.test(q) && p.program === Number(q)));
}

/** 화살표로 칩·줄 사이 옮기기: 다음 차례 (끝에서 멈춘다). 옮기지 않는 키면 undefined */
export function moveIndex(key: string, index: number, count: number, columns: number): number | undefined {
  const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : key === "ArrowUp" ? -columns : key === "ArrowDown" ? columns : undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (step === undefined) return undefined;
  const next = index + step;
  return next < 0 || next >= count ? index : next;
}

/**
 * 악기와 소리 창 설정 (이 기기에 기억, 설계_악기와_소리_선택창 3.2·8장).
 * mode: 악기 버튼을 누르면 창을 열지(window), 게임 악기 목록을 바로 펼칠지(list). 목록이어도 맨 아래 항목으로 창을 연다.
 * packOpen·voiceOpen: 사운드팩, 다른 소리로 듣기 칸을 펼쳐 두었는지 (처음에는 둘 다 접는다)
 */
export type InstrumentPickMode = "window" | "list";

export interface InstrumentPickPrefs {
  readonly mode: InstrumentPickMode;
  readonly packOpen: boolean;
  readonly voiceOpen: boolean;
}

export const INSTRUMENT_PICK_STORAGE = "mmlce.instrumentPick";

export function parseInstrumentPickPrefs(raw: string | null): InstrumentPickPrefs {
  const v = parseJson(raw);
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  return { mode: o.mode === "list" ? "list" : "window", packOpen: o.packOpen === true, voiceOpen: o.voiceOpen === true };
}
