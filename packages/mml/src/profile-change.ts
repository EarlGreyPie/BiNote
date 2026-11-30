import { add, cmp, eq, gameAt, gameLengths, gameTempo, PROFILES, songProfile, sub, ZERO, type Command, type GameProfile, type LengthLimit, type Rat, type Song, type Track } from "@mmlce/core";
import { textMatches } from "./compare.js";
import { notesEnd, paddedText, parseTrackText, restoreSong, textTempo, trackSource } from "./edit.js";
import { parseMml } from "./parser.js";
import { textEnd } from "./score-end.js";
import { tempoAtPosition } from "./tempo-text.js";

/**
 * 게임 바꾸기. 곡은 게임과 상관없이 늘 정확한 분수 하나라, 게임을 바꿔도 음·템포·마커·조표는 움직이지 않는다.
 * 바뀌는 것은 곡의 게임 이름표(meta.profileId)와, 새 게임 셈으로 읽으면 뜻이 달라지는 원문(Track.mml)뿐이다.
 * 틱으로 바꾸는 계산은 출력기 들머리(gameView)가 글을 쓸 때만 한다
 */

/** 곡의 게임을 바꾼 결과 */
export interface ProfileChangeResult {
  readonly song: Song;
  /** 원문을 새 게임의 셈으로 읽으면 소리가 달라져 다시 쓴 트랙 id (원문을 지우거나 끝 쉼표까지 다시 쓴 글로 바꿈) */
  readonly rewritten: readonly string[];
  /** 원문 끝 쉼표로 지키던 트랙 길이를 새 게임 글로 정확히 쓸 수 없어 잃은 트랙 id (짧은 음 때문에 출력기가 정확히 못 쓰는 트랙) */
  readonly endLost: readonly string[];
  /** 끝 쉼표 길이를 새 게임에서 정확히 쓸 수 없어 가장 가까운 쓸 수 있는 길이로 채운 트랙 id */
  readonly endMoved: readonly string[];
}

/**
 * 원문이 있는 트랙 하나를 새 게임 셈으로 다시 판정한다 (게임 바꾸기에서 끝 쉼표 길이가 걸린 곳은 여기 하나다).
 * 1. 원문을 새 게임 셈으로 읽은 음이 트랙 음의 새 게임 모양과 같고, 템포가 같고, 글 끝이 gameAt(옛 끝)이면 원문을 그대로 둔다.
 * 2. 다르면 출력기로 다시 쓴다. 옛 원문에 마지막 음 뒤 끝 쉼표가 있었으면 새 글을 gameAt(옛 끝)까지 쉼표로 채워 원문으로 남긴다
 *    (그 사이에 원문이 적었던 템포도 다시 적는다). 없었으면 원문 없이 둔다.
 * 3. 채운 글이 맞지 않으면: 음은 쓸 수 있는데 쉼표 길이만 정확히 못 쓰면 가장 가까운 쓸 수 있는 길이로 채우고 moved,
 *    음부터 쓸 수 없으면 lost (원문 없이 둔다. 조용히 잃지 않게 알린다)
 * song: 이름표를 새 게임으로 바꾼 곡 (트랙은 아직 옛 원문을 가진 그대로)
 */
export function retextTrack(song: Song, track: Track, from: GameProfile, to: GameProfile): { track: Track; end: "kept" | "moved" | "lost" | "none"; rewritten: boolean } {
  if (!track.mml) return { track, end: "none", rewritten: false };
  const was = parseTrackText(track.id, track.mml, from.length);
  const now = parseTrackText(track.id, track.mml, to.length);
  const oldEnd = textEnd(track.mml, was.parsed, from.length);
  const wantTempo = gameTempo(was.tempo, to.length);
  const sameTempo = wantTempo.length === now.tempo.length && wantTempo.every((e, k) => eq(e.at, now.tempo[k]!.at) && e.bpm === now.tempo[k]!.bpm);
  const target = gameAt(oldEnd, to.length);
  if (sameTempo && eq(textEnd(track.mml, now.parsed, to.length), target) && textMatches(now.notes, track.notes, to.length)) return { track, end: "none", rewritten: false };
  const { mml: _mml, ...bare } = track;
  // 끝 쉼표가 없던 원문(음이 끝까지 찬 원문)은 음 끝이 길이라 원문 없이 둔다
  if (cmp(oldEnd, gameAt(notesEnd(track.notes), from.length)) <= 0 || cmp(target, gameAt(notesEnd(track.notes), to.length)) <= 0) {
    return { track: bare, end: "none", rewritten: true };
  }
  const plain: Song = { ...song, tracks: song.tracks.map((t) => (t.id === track.id ? bare : t)) };
  const own = textTempo(track.id, track.mml, from.length).map((e) => ({ at: gameAt(e.at, to.length), bpm: tempoAtPosition(song.tempo, e.at) ?? e.bpm }));
  const exact = paddedText(plain, bare, own, target, to.length);
  if (exact) return { track: { ...bare, mml: exact }, end: "kept", rewritten: true };
  // 음부터 새 게임 글로 정확히 쓸 수 없으면(짧은 음 등) 끝 길이를 지킬 수 없다
  const base = trackSource(plain, bare);
  if (!textMatches(parseTrackText(track.id, base, to.length).notes, bare.notes, to.length)) return { track: bare, end: "lost", rewritten: true };
  for (const end of nearEnds(parseMml(base.text, { lengths: to.length }).end, target, to.length)) {
    const mml = paddedText(plain, bare, own, end, to.length);
    if (mml) return { track: { ...bare, mml }, end: "moved", rewritten: true };
  }
  return { track: bare, end: "lost", rewritten: true };
}

/** 쉼표 토막 1~2개로 쓸 수 있는 1보다 짧은 길이들 (가까운 끝 찾기). 길이 한도마다 한 번만 만든다 */
const restCache = new Map<LengthLimit, readonly Rat[]>();
function restValues(limit: LengthLimit): readonly Rat[] {
  const hit = restCache.get(limit);
  if (hit) return hit;
  const singles = gameLengths(limit).map((p) => p.value).filter((v) => cmp(v, { n: 1, d: 1 }) < 0);
  const seen = new Map<string, Rat>([["0/1", ZERO]]);
  for (const a of singles) {
    seen.set(`${a.n}/${a.d}`, a);
    for (const b of singles) {
      const v = add(a, b);
      if (cmp(v, { n: 1, d: 1 }) < 0) seen.set(`${v.n}/${v.d}`, v);
    }
  }
  const out = [...seen.values()];
  restCache.set(limit, out);
  return out;
}

/** start(다시 쓴 글 끝)에서 쓸 수 있는 쉼표 길이로 닿는 끝 가운데 target에 가까운 순서로 몇 개 */
function nearEnds(start: Rat, target: Rat, limit: LengthLimit): Rat[] {
  const fill = sub(target, start);
  if (cmp(fill, ZERO) <= 0) return [];
  const whole = Math.floor(fill.n / fill.d);
  const part = sub(fill, { n: whole, d: 1 });
  const dist = (v: Rat) => {
    const d = sub(v, part);
    return d.n < 0 ? { n: -d.n, d: d.d } : d;
  };
  return [...restValues(limit)]
    .sort((a, b) => cmp(dist(a), dist(b)) || cmp(a, b))
    .slice(0, 24)
    .map((v) => add(start, add({ n: whole, d: 1 }, v)))
    .filter((e) => cmp(e, start) > 0);
}

/**
 * 곡의 게임(프로필)을 바꾼다. 음·템포·마커·조표는 그대로 두고 이름표와 원문만 바꾼다 (retextTrack).
 * 모르는 게임이거나 지금과 같은 게임이면 곡을 그대로 둔다
 */
export function songProfileChange(song: Song, profileId: string): ProfileChangeResult {
  const none: ProfileChangeResult = { song, rewritten: [], endLost: [], endMoved: [] };
  const to = PROFILES[profileId];
  const from = songProfile(song);
  if (!to || from.id === to.id) return none;
  const switched: Song = { ...song, meta: { ...song.meta, profileId: to.id } };
  const rewritten: string[] = [];
  const endLost: string[] = [];
  const endMoved: string[] = [];
  const tracks = song.tracks.map((t) => {
    const r = retextTrack(switched, t, from, to);
    if (r.rewritten) rewritten.push(t.id);
    if (r.end === "lost") endLost.push(t.id);
    if (r.end === "moved") endMoved.push(t.id);
    return r.track;
  });
  return { song: { ...switched, tracks }, rewritten, endLost, endMoved };
}

/** 곡의 게임을 바꾸는 명령 (실행 취소 한 칸). 결과 알림은 songProfileChange로 미리 센다 */
export function setSongProfile(profileId: string, label = "게임 바꾸기"): Command {
  return {
    label,
    apply: (song) => songProfileChange(song, profileId).song,
    invert: (before) => restoreSong(before),
  };
}
