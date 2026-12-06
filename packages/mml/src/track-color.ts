import type { Song, Track } from "@mmlce/core";

/** 트랙을 만들 때 주는 기본 6색 (3MLE·마비꼬와 비슷한 색을 차례로). 파일에 저장되는 값 */
export const TRACK_COLORS: readonly string[] = ["#4f8cff", "#ff7a59", "#2bb673", "#b061ff", "#f2b705", "#00b8d9"];

/**
 * 악보마다 톤 (실험실 scoreColors): 기본 6색 × 톤 4개 = 24색. 파일에 저장되는 값이라 한 번 내보낸 값은 바꾸지 않는다
 * (값 고정 테스트가 있다). 톤 0은 기본 6색 그대로라서 악보가 하나인 곡은 지금과 똑같다.
 * 톤 1 연한, 2 진한, 3 사이 색(이웃 색 사이 색조). 화면 색은 테마·차분하게 보기마다 scores.ts의 짝 표로 바꿔 보여 준다
 */
export const SCORE_TONE_COLORS: readonly (readonly string[])[] = [
  TRACK_COLORS,
  ["#94bafd", "#febfaf", "#92d6ac", "#cba4fe", "#ffe9be", "#93dbef"],
  ["#2b5fc1", "#c35135", "#0b834f", "#7f37c1", "#b78b11", "#00869f"],
  ["#736ae7", "#d87902", "#019e93", "#d82793", "#a0bd2c", "#359cd9"],
];
export const SCORE_TONES = SCORE_TONE_COLORS.length;
const HUES = TRACK_COLORS.length;

/** 저장 색이 24색 표의 어느 칸인지 (표에 없으면 undefined) */
export function toneSlot(color: string): { tone: number; hue: number } | undefined {
  const c = color.toLowerCase();
  for (let tone = 0; tone < SCORE_TONES; tone++) {
    const hue = SCORE_TONE_COLORS[tone]!.indexOf(c);
    if (hue >= 0) return { tone, hue };
  }
  return undefined;
}

/**
 * 새 트랙·가져온 곡에 악보마다 톤을 줄지. 앱이 실험실 스위치를 따라 켜고 끈다 (꺼져 있으면 예전 규칙 그대로).
 * 화면 색 바꾸기(표 조회)는 이 값과 상관없이 늘 동작한다
 */
let scoreTonesOn = false;
export function setScoreTones(on: boolean): void {
  scoreTonesOn = on;
}
export function scoreTonesEnabled(): boolean {
  return scoreTonesOn;
}

/** 곡 안 연주자 차례 (연주자 목록에 없으면 맨 끝 자리) */
function playerIndex(song: Pick<Song, "players">, playerId: string): number {
  const i = song.players.findIndex((p) => p.id === playerId);
  return i >= 0 ? i : song.players.length;
}

/** 연주자의 트랙 중 색을 고정하지 않고 24색 표에 든 트랙의 칸 */
function slotsOf(song: Pick<Song, "tracks">, playerId: string): { tone: number; hue: number }[] {
  const out: { tone: number; hue: number }[] = [];
  for (const t of song.tracks) {
    if (t.playerId !== playerId || t.colorPinned) continue;
    const s = toneSlot(t.color);
    if (s) out.push(s);
  }
  return out;
}

/**
 * 악보(연주자)의 톤: 고정 안 한 트랙 중 표에 든 색이 가장 많이 속한 톤 (같으면 앞 트랙 것).
 * 읽을 색이 없으면 undefined
 */
export function scoreTone(song: Pick<Song, "tracks">, playerId: string): number | undefined {
  const slots = slotsOf(song, playerId);
  if (slots.length === 0) return undefined;
  const count = new Map<number, number>();
  for (const s of slots) count.set(s.tone, (count.get(s.tone) ?? 0) + 1);
  let best = slots[0]!.tone;
  for (const s of slots) if (count.get(s.tone)! > count.get(best)!) best = s.tone;
  return best;
}

/** 트랙이 없는 새 악보가 받을 톤: 다른 악보가 안 쓰는 앞 톤, 다 쓰면 악보 차례로 돈다 */
function freeTone(song: Pick<Song, "tracks" | "players">, playerId: string): number {
  const used = new Set<number>();
  const owners = new Set([...song.players.map((p) => p.id), ...song.tracks.map((t) => t.playerId)]);
  for (const id of owners) {
    if (id === playerId) continue;
    const tone = scoreTone(song, id);
    if (tone !== undefined) used.add(tone);
  }
  for (let tone = 0; tone < SCORE_TONES; tone++) if (!used.has(tone)) return tone;
  return playerIndex(song, playerId) % SCORE_TONES;
}

/**
 * 악보(연주자)에 새로 넣는 트랙의 색.
 * - 예전 규칙(실험실 꺼짐): 그 악보 트랙이 아직 안 쓰는 기본 색 중 앞의 것. 다 쓰고 있으면 그 악보 트랙 수 차례의 색
 * - 악보마다 톤(실험실 켜짐): 그 악보의 톤(없으면 다른 악보가 안 쓰는 톤)에서 아직 안 쓴 색. 색 차례는 악보의 첫 트랙 색부터
 *   (트랙이 없으면 악보 차례만큼 밀어서 시작해 악보마다 멜로디 색이 갈린다). 악보가 하나인 곡은 예전 규칙과 같은 색이 나온다
 * 한 번 정한 색은 트랙을 옮겨도 그대로 둔다
 */
export function newTrackColor(song: Pick<Song, "tracks"> & Partial<Pick<Song, "players">>, playerId: string): string {
  const mine = song.tracks.filter((t) => t.playerId === playerId);
  if (!scoreTonesOn || !song.players) {
    const used = new Set(mine.map((t) => t.color.toLowerCase()));
    return TRACK_COLORS.find((c) => !used.has(c)) ?? TRACK_COLORS[mine.length % TRACK_COLORS.length]!;
  }
  const full = { tracks: song.tracks, players: song.players };
  const tone = scoreTone(full, playerId) ?? freeTone(full, playerId);
  const row = SCORE_TONE_COLORS[tone]!;
  const first = slotsOf(full, playerId)[0];
  const start = first ? first.hue : playerIndex(full, playerId) % HUES;
  const used = new Set(mine.map((t) => t.color.toLowerCase()));
  for (let k = 0; k < HUES; k++) {
    const c = row[(start + k) % HUES]!;
    if (!used.has(c)) return c;
  }
  return row[(start + mine.length) % HUES]!;
}

/** 연주자 차례대로 (목록에 없는 연주자의 트랙은 맨 끝) */
function owners(song: Pick<Song, "tracks" | "players">): string[] {
  return [...new Set([...song.players.map((p) => p.id), ...song.tracks.map((t) => t.playerId)])];
}

/**
 * 악보마다 색 칠하기: 고정 안 한 트랙을 연주자(악보) 차례로 톤(0 기본, 1 연한, 2 진한, 3 사이 색, 다섯째부터 돈다),
 * 연주자 안 차례로 기본 6색을 주되 악보 차례만큼 밀어서 시작한다. 악보 1은 지금 6색 차례 그대로다.
 * colorsKept를 붙인다. 두 번 불러도 같다
 */
export function paintByScore<S extends Song>(song: S): S {
  const color = new Map<string, string>();
  owners(song).forEach((playerId, i) => {
    const row = SCORE_TONE_COLORS[i % SCORE_TONES]!;
    let k = 0;
    for (const t of song.tracks) {
      if (t.playerId !== playerId || t.colorPinned) continue;
      color.set(t.id, row[(i + k++) % HUES]!);
    }
  });
  return { ...song, tracks: recolor(song.tracks, color), colorsKept: true };
}

/** 6색으로 다시 칠하기: 고정 안 한 트랙을 악보마다 기본 6색 차례로 (악보마다 톤 전의 모습). colorsKept를 붙인다 */
export function paintSixColors<S extends Song>(song: S): S {
  const color = new Map<string, string>();
  for (const playerId of owners(song)) {
    let k = 0;
    for (const t of song.tracks) {
      if (t.playerId !== playerId || t.colorPinned) continue;
      color.set(t.id, TRACK_COLORS[k++ % HUES]!);
    }
  }
  return { ...song, tracks: recolor(song.tracks, color), colorsKept: true };
}

/**
 * 악보(연주자)의 톤 바꾸기: 고정 안 한 트랙 중 표에 든 색은 색(hue)은 그대로 두고 톤만 바꾼다.
 * 표에 없는 색의 트랙은 그 악보 안 차례 색을 준다
 */
export function withScoreTone<S extends Song>(song: S, playerId: string, tone: number): S {
  const row = SCORE_TONE_COLORS[((tone % SCORE_TONES) + SCORE_TONES) % SCORE_TONES]!;
  const color = new Map<string, string>();
  let k = 0;
  for (const t of song.tracks) {
    if (t.playerId !== playerId || t.colorPinned) continue;
    const slot = toneSlot(t.color);
    color.set(t.id, row[slot ? slot.hue : k % HUES]!);
    k++;
  }
  return { ...song, tracks: recolor(song.tracks, color), colorsKept: true };
}

/**
 * 다른 곡을 더할 때(appendSong) 더하는 연주자의 톤이 받는 곡과 겹치면 안 쓰는 톤으로 옮긴다 (색 차례는 그대로).
 * taken: 받는 곡이 이미 쓰는 톤. 사용자 색은 그대로
 */
export function shiftAddedTones(added: readonly Track[], playerOrder: readonly string[], taken: ReadonlySet<number>): Track[] {
  const used = new Set(taken);
  const toneOf = new Map<string, number>();
  for (const playerId of playerOrder) {
    const tone = scoreTone({ tracks: added }, playerId);
    if (tone === undefined) continue;
    let next = tone;
    if (used.has(next)) {
      const free = [...Array(SCORE_TONES).keys()].find((x) => !used.has(x));
      if (free !== undefined) next = free;
    }
    used.add(next);
    toneOf.set(playerId, next);
  }
  return added.map((t) => {
    const tone = toneOf.get(t.playerId);
    const slot = t.colorPinned ? undefined : toneSlot(t.color);
    if (tone === undefined || !slot || slot.tone === tone) return t;
    return { ...t, color: SCORE_TONE_COLORS[tone]![slot.hue]! };
  });
}

/** 곡이 쓰는 톤들 (연주자마다 읽은 톤) */
export function usedTones(song: Pick<Song, "tracks" | "players">): Set<number> {
  const out = new Set<number>();
  for (const id of owners(song)) {
    const tone = scoreTone(song, id);
    if (tone !== undefined) out.add(tone);
  }
  return out;
}

function recolor(tracks: readonly Track[], color: ReadonlyMap<string, string>): Track[] {
  return tracks.map((t) => {
    const c = color.get(t.id);
    return c === undefined || c === t.color ? t : { ...t, color: c };
  });
}
