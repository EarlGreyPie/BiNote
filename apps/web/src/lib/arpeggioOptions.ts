import { CHORD_KIND_IDS, cmp, defaultLengthLimit, type ArpAccent, type ArpGuess, type ArpOrder, type ArpSource, type ArpStyle, type ChordKind, type Note, type Rat, type Song } from "@mmlce/core";
import type { LengthName } from "./roll";
import { isGameLengthName } from "./tuplet";

/** 아르페지오 음 길이 목록: 셋잇단(l3·l6·l12·l24·l48)을 넣어 긴 것부터 길이 순 (게임 한도는 lengthsFor로 거른다) */
export const ARP_LENGTHS = ["grid", "1", "2.", "2", "4.", "3", "4", "8.", "6", "8", "16.", "12", "16", "32.", "24", "32", "64.", "48", "64"] as const satisfies readonly LengthName[];
/** 목록 길이 + 사용자가 정한 잇단음 ("20", "20.") */
export type ArpLength = (typeof ARP_LENGTHS)[number] | `${number}` | `${number}.`;

/** 아르페지오 창에서 고른 것 (이 브라우저에 마지막 값을 기억한다) */
export interface ArpChoice {
  readonly source: ArpSource;
  readonly chord: ChordKind;
  readonly style: ArpStyle;
  readonly order: ArpOrder;
  readonly length: ArpLength;
  /** 따로 길이를 줄 음 (none이면 모든 음이 length) */
  readonly accent: "none" | ArpAccent;
  /** 따로 길이 */
  readonly accentLength: ArpLength;
  readonly octaves: 1 | 2 | 3;
  readonly repeat: boolean;
  readonly clear: boolean;
  /** 굴려 치기 트랙 접기 (실험실): 남길 트랙 수, 0이면 접지 않음 */
  readonly fold: number;
}

export const ARP_KEY = "mmlce.arpeggio";

/** 만든 기록에 남기는 아르페지오 설정: 고른 것과 같은 시간 음에서 뺀 트랙 */
export interface ArpMade {
  readonly choice: ArpChoice;
  readonly excluded: readonly string[];
  /** 타브 보기에서 만들어 줄 순서를 따랐는지 (다시 고칠 때 보기와 상관없이 같은 순서 기준을 쓴다). 없으면 음높이 순서 */
  readonly tab?: boolean;
}

/** 만든 기록의 설정을 읽는다 (모르는 값은 기본으로. 판이 붙은 지금 모양으로 남긴다) */
export function parseArpMade(raw: unknown): ArpMade {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const excluded = Array.isArray(v.excluded) ? v.excluded.filter((x): x is string => typeof x === "string") : [];
  return { choice: parseArpChoice(v.choice && typeof v.choice === "object" ? { ...v.choice, v: ARP_STORE_VERSION } : undefined), excluded, ...(v.tab === true ? { tab: true } : {}) };
}
/**
 * 아르페지오로 알아보기의 짐작을 만든 기록 설정으로. 한 음 길이가 길이 이름(16, 16., 잇단음 12 등)으로 안 되면 격자
 * (다시 고치기 창에서 고른다). 화음은 같은 시간 음, 뺀 트랙 없음
 */
export function arpMadeOfGuess(guess: Extract<ArpGuess, { ok: true }>): ArpMade {
  const { n, d } = guess.step;
  const name = n === 1 ? `${d}` : n === 3 && d % 2 === 0 ? `${d / 2}.` : undefined;
  const length: ArpLength = name !== undefined && (ARP_LENGTHS.includes(name as never) || isGameLengthName(name, defaultLengthLimit())) ? (name as ArpLength) : "grid";
  return {
    choice: { source: "together", chord: DEFAULT_ARP.chord, style: guess.style, order: guess.order, length, accent: "none", accentLength: DEFAULT_ARP.accentLength, octaves: guess.octaves, repeat: guess.repeat, clear: guess.clearChordTracks, fold: 0 },
    excluded: [],
  };
}

/** 저장값 판: 2부터 굴려 치기가 방식(roll)으로 따로 있다. 판이 없는 예전 값만 옮겨 읽는다 */
export const ARP_STORE_VERSION = 2;

/** 저장할 글 (판을 붙인다) */
export function storeArpChoice(choice: ArpChoice): string {
  return JSON.stringify({ ...choice, v: ARP_STORE_VERSION });
}

export const DEFAULT_ARP: ArpChoice = { source: "together", chord: "major", style: "spread", order: "up", length: "16", accent: "none", accentLength: "8", octaves: 1, repeat: true, clear: true, fold: 0 };

/** 저장해 둔 값을 읽는다. 모르는 값은 기본으로 */
export function parseArpChoice(raw: unknown): ArpChoice {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
  // 잇단음은 게임이 받는 한 토막이면 받는다 (곡 프로필로 다시 거르는 건 창이 한다)
  const lengthOf = (value: unknown, fallback: ArpLength): ArpLength => (isGameLengthName(value, defaultLengthLimit()) ? (value as ArpLength) : pick(value, ARP_LENGTHS, fallback));
  const octaves = pick(v.octaves, [1, 2, 3] as const, DEFAULT_ARP.octaves);
  const repeat = typeof v.repeat === "boolean" ? v.repeat : DEFAULT_ARP.repeat;
  // 예전(beta.21까지, 판 없음)에는 깔기 + 옥타브 1 + 반복 끔이 굴려 치기였다
  const style = pick(v.style, ["spread", "roll", "strum"] as const, DEFAULT_ARP.style);
  const old = v.v !== ARP_STORE_VERSION;
  return {
    source: pick(v.source, ["together", "selected", "chord"] as const, DEFAULT_ARP.source),
    chord: pick(v.chord, CHORD_KIND_IDS, DEFAULT_ARP.chord),
    style: old && style === "strum" && octaves === 1 && !repeat ? "roll" : style,
    order: pick(v.order, ["up", "down", "updown", "random"] as const, DEFAULT_ARP.order),
    length: lengthOf(v.length, DEFAULT_ARP.length),
    // 따로 길이가 없는 예전 값·만든 기록은 모든 음이 같은 길이
    accent: pick(v.accent, ["none", "low", "high", "both"] as const, DEFAULT_ARP.accent),
    accentLength: lengthOf(v.accentLength, DEFAULT_ARP.accentLength),
    octaves,
    repeat,
    clear: typeof v.clear === "boolean" ? v.clear : DEFAULT_ARP.clear,
    fold: pick(v.fold, [0, 1, 2, 3, 4, 5] as const, DEFAULT_ARP.fold),
  };
}

/**
 * 타브 보기에서 아르페지오에 넘길 화음. 타브는 화음 음이 줄마다 다른 트랙에 있어서 같은 악보의 여러 트랙 음을 함께 넘긴다.
 * 고른 음이 있으면 첫 고른 음의 트랙을 고른 트랙으로, 그 악보에서 고른 음 전부.
 * 없으면 타브 커서 자리(at)에서 시작하는 같은 악보(소리 끄지 않은 트랙, 타브에 보이는 트랙)의 음 전부:
 * 고른 트랙에 그 자리 음이 있으면 고른 트랙, 없으면 그 자리 음이 있는 위쪽 트랙이 고른 트랙. 하나도 없으면 undefined
 */
export function tabArpPick(
  song: Pick<Song, "tracks">,
  activeTrackId: string | undefined,
  at: Rat | undefined,
  selected: readonly Note[] = [],
): { trackId: string; picked: Note[] } | undefined {
  if (selected.length > 0) {
    const ids = new Set(selected.map((n) => n.id));
    const track = song.tracks.find((t) => t.notes.some((n) => n.id === selected[0]!.id));
    if (track) {
      const score = song.tracks.filter((t) => t.playerId === track.playerId);
      return { trackId: track.id, picked: score.flatMap((t) => t.notes.filter((n) => ids.has(n.id))) };
    }
  }
  const active = song.tracks.find((t) => t.id === activeTrackId);
  if (!active || !at) return undefined;
  const same = song.tracks.filter((t) => t.playerId === active.playerId && !t.mute);
  const order = [active, ...same.filter((x) => x.id !== active.id)];
  const hits = order.map((t) => ({ t, notes: t.notes.filter((n) => cmp(n.start, at) === 0) })).filter((x) => x.notes.length > 0);
  if (hits.length === 0) return undefined;
  return { trackId: hits[0]!.t.id, picked: hits.flatMap((x) => x.notes) };
}
