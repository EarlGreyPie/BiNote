import { INSTRUMENTS, maxChordsOf, PROFILES, rat, songProfile, type InstrumentRef, type Player, type PlayerTab, type Rat, type Song } from "@mmlce/core";
import { audibleTempo, gameScores, sameTempo, scoreEnd, tempoBefore, widestLimit } from "@mmlce/mml";
import { readMmlAt } from "./mmlat.js";
import { projectFromObject, projectObject } from "./project.js";

/**
 * 공유 링크에 담는 글 (설계_합주안내_카드와_공유링크.md 6-2). 첫 줄은 머리 정보(JSON 한 줄), 그 뒤는 연주자마다 한 줄씩
 * 게임에 넣는 글(MML@…;)이다. 압축과 주소는 앱 쪽(shareLink.ts)이 맡는다.
 * 듣고 가져가는 사본이라 작업 메모, 구조 마커, 곡 버전, 맡을 사람, 색, 뮤트·솔로, 만든 기록은 담지 않는다.
 * 읽을 때는 MML@ 붙여넣기와 같은 길(readMmlAt)로 글을 읽고, 머리 정보는 .mme 읽기의 검사를 거친다
 */

/** 이름과 제목 글자 수 한도. 넘으면 자른다 (주소로 받은 글이라 길이를 믿지 않는다) */
export const SHARE_NAME_MAX = 60;

/** 온음표 단위 자리: 정수면 수 하나, 아니면 [분자, 분모] */
type At = number | readonly [number, number];
/** 악기: 번호가 알려진 악기는 공통 ID만, 아니면 [공통 ID, 번호] */
type HeadInstrument = string | readonly [string, number];

/** 머리 정보. 링크가 짧아지게 칸 이름을 한 글자로 쓴다. 칸을 바꾸면 링크 형식의 버전(shareLink.ts)을 올린다 */
interface Head {
  /** 제목, 지은이, 게임 */
  readonly t?: string;
  readonly a?: string;
  readonly g: string;
  /** 박자표 [자리, 박, 단위, 못갖춘마디면 1] */
  readonly m?: readonly (readonly [At, number, number, 1?])[];
  /** 조표 [자리, 올림표 수] */
  readonly k?: readonly (readonly [At, number])[];
  /** 곡 템포 [자리, 템포]. 글에 적힌 템포를 모은 것과 다를 때만 */
  readonly q?: readonly (readonly [At, number])[];
  /** 연주자 (글 줄과 같은 차례) */
  readonly p: readonly HeadPlayer[];
}
interface HeadPlayer {
  readonly n: string;
  readonly i: HeadInstrument;
  /** 트랙 이름 (트랙 차례) */
  readonly c: readonly string[];
  /** 악기를 따로 정한 트랙 [트랙 차례, 악기] */
  readonly o?: readonly (readonly [number, HeadInstrument])[];
  /** 타브 조율 [이름, 카포, 직접 입력한 줄] */
  readonly b?: readonly [string, number, (readonly number[])?];
  /** 둘이 나눠 연주하는 악보 (Player.duoPlay). 모르는 앱은 지나친다 */
  readonly d?: 1;
}

export type ShareText =
  | { readonly text: string }
  /** 게임 길이로 쓸 수 없는 음이 있어 담을 수 없는 트랙 */
  | { readonly blocked: readonly string[] };

/** 링크의 글을 읽지 못했다: 이 버전이 모르는 게임(newer)이거나 글이 깨졌다(broken) */
export class ShareTextError extends Error {
  constructor(readonly reason: "newer" | "broken") {
    super(reason);
  }
}

const cut = (text: string) => [...text.replace(/\s+/g, " ").trim()].slice(0, SHARE_NAME_MAX).join("");
const atOf = (r: Rat): At => (r.d === 1 ? r.n : [r.n, r.d]);
const instrumentOf = (ref: InstrumentRef): HeadInstrument =>
  ref.program === undefined || INSTRUMENTS.some((i) => i.id === ref.canonical) ? ref.canonical : [ref.canonical, ref.program];

/**
 * 곡을 공유 링크에 담을 글로. 음이 없는 연주자의 트랙도 자리는 지킨다.
 * tabOf: 그 악보에서 지금 보이는 타브 조율 (악보에 정한 조율이 없으면 앱의 조율이라 부르는 쪽이 준다. 기본 조율이면 undefined)
 */
export function shareText(song: Song, tabOf: (player: Player) => PlayerTab | undefined = (p) => p.tab): ShareText {
  const profile = songProfile(song);
  const chords = (id: string) => maxChordsOf(profile, song.players.find((p) => p.id === id)?.instrument.canonical);
  // 되읽을 곡의 악보 길이가 늘지 않게, 짧은 악보를 곡 끝까지 채우지 않는다
  const scores = gameScores(song, chords, profile.maxChordsPerPlayer, widestLimit(profile), "own");
  const blocked = [...new Set(scores.flatMap((s) => s.blocked.map((b) => b.trackId)))];
  if (blocked.length > 0) return { blocked };
  // 화음 수 한도로 나뉜 악보는 연주자 하나로 다시 모은다. 읽는 쪽에서 같은 한도로 다시 나뉜다
  const written = new Map(scores.flatMap((s) => s.texts.map((x) => [x.trackId, x.text] as const)));
  const players = song.players.filter((p) => song.tracks.some((t) => t.playerId === p.id));
  const lines: string[] = [];
  const head: Head = {
    ...(song.meta.title.trim() ? { t: cut(song.meta.title) } : {}),
    ...(song.meta.author.trim() ? { a: cut(song.meta.author) } : {}),
    g: profile.id,
    ...(song.timeSig.length > 0 ? { m: song.timeSig.map((e) => (e.pickup ? ([atOf(e.at), e.beats, e.unit, 1] as const) : ([atOf(e.at), e.beats, e.unit] as const))) } : {}),
    ...(song.keys && song.keys.length > 0 ? { k: song.keys.map((e) => [atOf(e.at), e.fifths] as const) } : {}),
    p: players.map((p) => {
      const tracks = song.tracks.filter((t) => t.playerId === p.id);
      const own = tracks.flatMap((t, i) => (t.instrument ? [[i, instrumentOf(t.instrument)] as const] : []));
      const tab = tabOf(p);
      // 앱이 되읽는 글이라 게임에 넣는 글(mmlAt)과 달리 빈 트랙을 쉼표로 채우지 않는다
      lines.push(`MML@${tracks.map((t) => written.get(t.id) ?? "").join(",")};`);
      return {
        n: cut(p.name),
        i: instrumentOf(p.instrument),
        c: tracks.map((t) => cut(t.name)),
        ...(own.length > 0 ? { o: own } : {}),
        ...(p.duoPlay ? { d: 1 as const } : {}),
        ...(tab ? { b: tab.strings ? ([tab.tuning, tab.capo, tab.strings] as const) : ([tab.tuning, tab.capo] as const) } : {}),
      };
    }),
  };
  const write = (h: Head) => [JSON.stringify(h), ...lines].join("\n");
  const plain = write(head);
  // 트랙이 하나도 없는 곡: 담을 글이 없어 되읽어 견줄 것도 없다 (공유 창이 빈 곡이라고 알린다)
  if (lines.length === 0) return { text: plain };
  // 음 가운데라 옮겨 적은 템포, 음이 짧은 악보에는 들어가지 않은 템포는 글만으로 되살아나지 않는다. 그때만 곡 템포를 따로 담는다
  const end = scoreEnd(song.tracks, undefined, profile.length);
  const heard = (tempo: Song["tempo"]) => audibleTempo(tempoBefore(tempo, end));
  const want = heard(song.tempo);
  const same = sameTempo(withoutStart(want), withoutStart(heard(readShareText(plain).tempo)));
  return { text: same ? plain : write({ ...head, q: want.map((e) => [atOf(e.at), e.bpm] as const) }) };
}

/** 처음 자리 t120은 게임 기본값이라 글에 적지 않는다. 있든 없든 같은 템포로 본다 */
function withoutStart(tempo: Song["tempo"]): Song["tempo"] {
  return tempo[0]?.at.n === 0 && tempo[0].bpm === 120 ? tempo.slice(1) : tempo;
}

/** 공유 링크의 글을 곡으로. 읽지 못하면 ShareTextError */
export function readShareText(text: string): Song {
  try {
    return read(text);
  } catch (e) {
    throw e instanceof ShareTextError ? e : new ShareTextError("broken");
  }
}

function read(text: string): Song {
  const broken = () => new ShareTextError("broken");
  const cutAt = text.indexOf("\n");
  if (cutAt < 0) throw broken();
  const head = JSON.parse(text.slice(0, cutAt)) as Head;
  if (typeof head.g !== "string" || !Array.isArray(head.p)) throw broken();
  if (!Object.hasOwn(PROFILES, head.g)) throw new ShareTextError("newer");
  const { song, playerBlocks } = readMmlAt(text.slice(cutAt + 1), { profileId: head.g });
  if (song.players.length !== head.p.length || Object.values(playerBlocks).some((b) => b.length !== 1)) throw broken();
  const at = (x: At): Rat => (typeof x === "number" ? rat(x) : rat(x[0], x[1]));
  const name = (x: unknown) => (typeof x === "string" ? cut(x) : "");
  const instrument = (x: HeadInstrument): InstrumentRef => {
    const [canonical, program] = typeof x === "string" ? [x, INSTRUMENTS.find((i) => i.id === x)?.program] : x;
    if (typeof canonical !== "string" || (program !== undefined && !Number.isInteger(program))) throw broken();
    return { canonical, ...(program === undefined ? {} : { program }) };
  };
  const made: Song = {
    ...song,
    meta: { ...song.meta, title: name(head.t), author: name(head.a) },
    ...(head.q ? { tempo: head.q.map(([a, bpm]) => ({ at: at(a), bpm })) } : {}),
    timeSig: (head.m ?? []).map(([a, beats, unit, pickup]) => ({ at: at(a), beats, unit, ...(pickup ? { pickup: true } : {}) })),
    ...(head.k ? { keys: head.k.map(([a, fifths]) => ({ at: at(a), fifths })) } : {}),
    players: song.players.map((p, i) => {
      const h = head.p[i]!;
      return { ...p, name: name(h.n), instrument: instrument(h.i), ...(h.b ? { tab: { tuning: h.b[0], capo: h.b[1], ...(h.b[2] ? { strings: h.b[2] } : {}) } } : {}), ...(h.d === 1 ? { duoPlay: true as const } : {}) };
    }),
    tracks: song.players.flatMap((p, i) => {
      const h = head.p[i]!;
      const mine = song.tracks.filter((t) => t.playerId === p.id);
      if (mine.length !== h.c.length) throw broken();
      const own = new Map(h.o ?? []);
      return mine.map((t, k) => ({ ...t, name: name(h.c[k]), ...(own.has(k) ? { instrument: instrument(own.get(k)!) } : {}) }));
    }),
  };
  // 박자·조표·조율처럼 머리에서 온 값은 .mme 읽기가 하는 검사를 그대로 거친다 (범위 밖이면 버리거나 던진다)
  return projectFromObject(JSON.parse(JSON.stringify(projectObject(made)))).song;
}
