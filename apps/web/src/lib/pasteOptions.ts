import { LOCALES } from "@mmlce/i18n";
import { INSTRUMENTS, instrumentsOf, type GameProfile, type InstrumentInfo, type InstrumentRef } from "@mmlce/core";
import type { InstrumentName, MmlAtBlock } from "@mmlce/fileio";
import { instrumentNameIn } from "./instrumentLabel";

/**
 * 붙여넣기 창에서 고를 수 있는 악기: 악보 더하기·구조 목록과 같은 목록. 지금 곡의 게임과 글을 읽을 게임 가운데 한 곳에만 있는 악기도 넣는다.
 * 모바일 전용 악기(포크 기타·하모니카 등)는 팩마다 번호가 달라 번호 없이 공통 ID만 적고, 듣기는 올린 팩에서 이름으로 찾는다
 */
export const pasteChoices = (...profiles: readonly GameProfile[]): readonly InstrumentInfo[] => {
  const ids = new Set(profiles.flatMap((p) => instrumentsOf(p).map((i) => i.id)));
  return INSTRUMENTS.filter((i) => ids.has(i.id));
};

/** 공통 ID로 붙여넣을 악기. 번호가 알려진 악기만 번호를 적는다. 모르는 ID면 첫 악기 */
export function pasteInstrumentRef(id: string, choices: readonly InstrumentInfo[]): InstrumentRef {
  const info = choices.find((i) => i.id === id) ?? choices[0]!;
  return info.program === undefined ? { canonical: info.id } : { canonical: info.id, program: info.program };
}

/**
 * MML@ 글 머리줄에서 찾을 악기 이름: 고를 수 있는 악기마다 5개 언어 화면 이름과 공통 ID(piano 등).
 * 글은 다른 언어 사용자가 썼을 수도 있으므로 지금 화면 언어만 보지 않는다
 */
export function pasteInstrumentNames(choices: readonly InstrumentInfo[]): InstrumentName[] {
  const out: InstrumentName[] = [];
  for (const info of choices) {
    const instrument = pasteInstrumentRef(info.id, choices);
    const names = new Set([info.id, info.id.replace(/-/g, " "), ...LOCALES.map((l) => instrumentNameIn(l, info.id))]);
    for (const name of names) out.push({ name, instrument });
  }
  return out;
}

/** 지금 트랙을 덮어쓸 때 고를 수 있는 글: 글 안 모든 악보의 트랙 하나하나 (글 순서) */
export interface ReplaceSource {
  /** 악보 차례 (1부터) */
  readonly score: number;
  /** 그 악보 안 트랙 차례 (1부터) */
  readonly track: number;
  readonly text: string;
}

export function replaceSources(blocks: readonly MmlAtBlock[]): ReplaceSource[] {
  return blocks.flatMap((b, k) => b.parts.map((text, i) => ({ score: k + 1, track: i + 1, text })));
}
