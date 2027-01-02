import { bpmBefore, add, cmp, DEFAULT_BPM, cutMarkers, sectionMarkers, eq, maxChordsOf, normalizeTempo, positionToSeconds, rat, soundsOf, sub, ZERO, type GameProfile, type LengthLimit, type Marker, type Note, type Rat, type Song, type TempoEvent, DEFAULT_PROFILE, gameTempo } from "@mmlce/core";
import { blockedTracks, type BlockedTrack } from "./unwritable.js";
import { scoreChunks } from "./clipboard.js";
import { optimizeMml } from "./optimizer.js";
import { printMml, restText, type PrintableNote } from "./printer.js";
import { placeTempo, tempoSeats, overByTempo, worthScattering, type TempoMove } from "./tempo-placement.js";
import { parseMml } from "./parser.js";
import { textMatches } from "./compare.js";
import { audibleTempo } from "./tempo-text.js";
import { barStarts } from "./spread.js";
import { canAddTempoTrack, tempoTrackHelps, tempoTrackText } from "./tempo-track.js";
import { filledEnd, padScore, sheetEnd, THROWAWAY_REST } from "./score-end.js";
import { songForOutput } from "./pitchless.js";
import { widestLimit } from "./track-limits.js";
import { measureTracks } from "./track-measure.js";

/**
 * 악보책 나누기 (설계 8장). 채널 하나라도 글자 수 한도를 넘으면 곡을 여러 권으로 나눈다.
 * 모든 채널을 같은 시점에서 자른다(연주자끼리 박자가 어긋나지 않게).
 *
 * 권 수는 늘 가장 적게: 먼저 권마다 가장 멀리까지 넣어 최소 권 수와 그때의 권 끝들을 구한다.
 * 자르는 자리 고르기: 한도 안에 들어가는 가장 먼 자리까지 찾은 뒤 (1) 마커, (2) 완전히 쉬는 자리(아래),
 * (3) 그 앞쪽 일부(window) 안에서 잘려 나가는 소리가 가장 짧은 곳 → 끊기는 음이 가장 적은 곳, (4) 더 뒤쪽 순으로 고른다.
 * 완전히 쉬는 자리: 자르는 자리 앞 지연 구간(앞당겨 끝내느라 버리는 구간, 약 1.01초)에 모든 트랙
 * (접힌 음·음역 밖 음 포함, 음 높이는 보지 않는다)이 비어 있는 자리. 잃는 소리가 없으므로 window 밖, 권 안 어디서든 찾는다.
 * 마디선 먼저: 고른 자리가 마디 가운데면, 그 앞뒤 권 끝을 그대로 두고 옮길 수 있는 마디선 가운데 잘려 나가는 소리가
 * BAR_SLACK_SEC 안쪽으로만 다른 자리로 옮긴다 (다음 권을 누르는 사람이 마디 첫 박에 맞추기 쉽다). 마커와 고정한 자리는 옮기지 않고,
 * 완전히 쉬는 자리는 완전히 쉬는 마디선으로만 옮긴다.
 * 다만 고른 자리에서 남은 곡을 남은 권 수 안에 넣을 수 있을 때만 골라, 좋은 자리를 고르느라 권이 늘지 않게 한다.
 * 각 권의 시작에서 옥타브·길이·볼륨은 출력기가 기본값부터 다시 쓰고, 그때의 템포를 다시 적는다.
 * 게임은 악보(연주자)마다 따로 붙여넣고 따로 넘기므로, 템포와 권 끝 쉼표는 악보마다 넣는다.
 *
 * 권 끝 쉼표: 게임은 채널마다 맨 끝 쉼표 하나를 길이에서 빼고, 악보 길이는 가장 긴 채널로 정한다(실측).
 * 그래서 권 끝을 쉼표로 채울 때는 버려질 쉼표를 하나 더 붙인다 (render 참고).
 * 곡 끝: 악보마다 원래 길이(원문 끝 쉼표 포함, score-end.ts)까지 쓰고, 그 길이 뒤 템포는 쓰지 않는다.
 * 마지막 권에는 음이 꼭 들어가게 자른다 (끝 쉼표만 남은 빈 권을 만들지 않는다). `r1 t120`처럼 뒤에 명령이 있는
 * 끝 쉼표는 게임이 길이에 넣으므로 마지막 권 끝에 그대로 남긴다.
 *
 * 권 사이 지연: 악보책은 다음 권으로 넘어갈 때 scoreBookGapMs(실측 1010ms)만큼 늦게 시작한다.
 * 그래서 앞 권을 자르는 자리보다 그만큼 일찍 끝내 박자를 맞추고(trim), 자를 자리는 그 구간에서
 * 울리는 음이 가장 적은 곳으로 고른다. 쉼표가 있으면 잃는 게 없고, 없으면 걸친 음 끝이 짧아진다.
 * 자르는 자리에 걸친 음은 다음 권 첫머리에서 다시 치는데, 다음 권으로 넘어가는 부분이 아주 짧으면(MIN_CARRY_SEC 미만)
 * 다시 치면 "툭" 하고만 나므로 넘기지 않고 버린다 (이런 음도 cut에 든다: 자르는 자리에 걸친 음).
 *
 * 넘어가는 방법: 위는 박자 지키기다. 나눌 자리 마커에 소리 지키기(Marker.pause)가 있으면 앞당기지 않는다. 앞 권은 자르는 자리 앞에서
 * 시작한 소리를 끝까지 담고, 다음 권은 그 소리를 다시 치지 않는다. 걸친 소리가 가장 늦게 끝나는 자리까지 모든 악보를 채워
 * 연주자마다 다음 권이 같은 때에 시작하게 한다. 그 자리에서는 걸친 소리와 지연만큼 쉰다 (SplitPart.wait).
 */
export interface SplitOptions {
  /** 한도 안에 들어가는 가장 먼 자리에서 이 비율만큼 앞까지를 자를 후보로 본다 */
  readonly window?: number;
  /** 권 사이 지연(ms). 생략하면 프로필 값, null이면 메우지 않는다 */
  readonly gapMs?: number | null;
  /** 악보 하나의 트랙 수. 생략하면 프로필의 악기별 화음 수 */
  readonly maxChords?: number | ((playerId: string) => number);
  /**
   * 꼼꼼히 나누기: 큰 곡도 권마다 한도 경계 근처 자리를 여러 갈래로 따라가 권이 줄어드는 길을 찾는다.
   * 오래 걸린다. 끄면 큰 곡은 가장 멀리 넣기로 센다 (작은 곡은 늘 정확한 최소 권 수)
   */
  readonly thorough?: boolean;
  /** 정확한 최소 권 수를 계산할 곡 크기 (어림 비용). 시험용, 보통은 생략 */
  readonly exactBudget?: number;
  /** 다음 권으로 넘겨 다시 칠 가장 짧은 길이(초). 이보다 짧게 넘어가는 음은 버린다. 생략하면 MIN_CARRY_SEC, 0이면 늘 다시 친다 */
  readonly minCarrySec?: number;
  /** 권 하나를 정할 때마다 곡 어디까지 왔는지 (0~1) */
  readonly onProgress?: (fraction: number) => void;
  /**
   * 사용자가 고정한 자르는 자리 (나누기 창에서 고른 자리). 이 자리에서는 꼭 자르고, 그 사이를 따로 나눈다.
   * 곡의 나눌 자리 마커(Marker.cut)는 여기 적지 않아도 늘 함께 지킨다 (파트마다 이어 읽는 악보집이 아닐 때).
   * 첫 음 앞이나 마지막 음 끝 뒤 자리는 쓰지 않고 SplitResult.ignored로 돌려준다. 고정 자리가 있으면 꼼꼼히 나누기는 하지 않는다
   */
  readonly fixed?: readonly Rat[];
  /** 권 끝마다 옮겨 자를 수 있는 다른 자리(SplitPart.choices)도 찾는다. 자리마다 한도 검사를 하므로 조금 더 걸린다 */
  readonly choices?: boolean;
}

/** 권 끝을 옮겨 자를 수 있는 다른 자리 (권 수는 늘지 않는다) */
export interface SplitChoice {
  readonly at: Rat;
  /** 지연 구간(앞당겨 끝내느라 버리는 구간)에서 모든 트랙이 쉬는지 */
  readonly clean: boolean;
  /** 지연 구간에서 잘려 나가는 소리 길이 (초, 음마다 따로 센 합). 지연을 메우지 못하면 Infinity */
  readonly lost: number;
  /** 지연 구간에서 소리가 나던 시간 (초, 겹친 음은 한 번만). 화면에 "빠지는 소리"로 보이는 값이라 틈보다 길어지지 않는다. 지연을 메우지 못하면 0 */
  readonly gone: number;
  /** 끊기는 음 수 */
  readonly cut: number;
}

export interface SplitPart {
  readonly start: Rat;
  readonly end: Rat;
  /** 곡의 트랙 순서대로 */
  readonly texts: readonly { readonly trackId: string; readonly text: string }[];
  /** 악보마다 맨 뒤에 더한 템포 트랙의 글 (tempo-track.ts, 악보 첫 트랙 id → 글). 더하지 않은 악보는 없다 */
  readonly tempoTracks: ReadonlyMap<string, string>;
  /** 이 권의 끝에서 끊기거나 지연을 메우느라 짧아지는 음 수 (마지막 권은 0) */
  readonly cut: number;
  /** 다음 권의 지연을 메우려고 end 앞에서 뺀 길이 (온음표 단위, 마지막 권은 0) */
  readonly trim: Rat;
  /** 음을 쪼갤 수 없어 뒤쪽 음 경계로 옮겨 쓴 템포 수 (악보마다 센다) */
  readonly moved: number;
  /** 다시 읽으면 음이나 템포 자리가 달라지는 트랙 (출력기로 정확히 쓸 수 없는 길이). 이 트랙 글은 소리가 다르다 */
  readonly lossy: readonly string[];
  /** 이 권에 게임 길이로 쓸 수 없는 조각(1/128 등)이 든 트랙과 그 자리. 그대로 넣으면 음이 빠지므로 그 악보는 복사하지 않는다 */
  readonly blocked: readonly BlockedTrack[];
  /** 지연 구간에서 모든 트랙이 쉬는지 (마지막 권은 true) */
  readonly clean: boolean;
  /** 지연 구간에서 잘려 나가는 소리 길이 (초). 마지막 권은 0, 지연을 메우지 못하면 Infinity */
  readonly lost: number;
  /** 지연 구간에서 소리가 나던 시간 (초, SplitChoice.gone). 마지막 권은 0 */
  readonly gone: number;
  /** 권 끝이 사용자가 고정한 자리인지 */
  readonly fixed: boolean;
  /** 권 끝에서 소리 지키기로 넘어가는지. 빠지는 소리가 없어 clean은 true, trim·cut·lost·gone은 0이다 */
  readonly pause: boolean;
  /** 소리 지키기에서 권 끝 자리부터 다음 권까지 (초): 걸친 소리가 울리는 시간(ring)과 권 사이 지연. 박자 지키기는 0 */
  readonly wait: number;
  /** wait 가운데 걸친 소리가 울리는 시간 (초) */
  readonly ring: number;
  /** 이 권 끝 대신 자를 수 있는 다른 자리 (options.choices일 때, 위치 순. 지금 자리는 빠진다). 마지막 권은 빈 목록 */
  readonly choices: readonly SplitChoice[];
}

export interface SplitResult {
  readonly parts: SplitPart[];
  /** 내보내기 글자 수가 한도를 넘는 채널이 있어 나눌 필요가 있었는지. 그대로 넣을 수 없는 트랙(stuck)만 넘으면 나눠도 한 권일 수 있다 */
  readonly needed: boolean;
  /** 한 권에 들어가지만(needed가 false) 나눌 자리 마커에 맞춰 나눴는지 */
  readonly forced: boolean;
  /** 쓰지 못한 고정 자리와 나눌 자리 마커 (첫 음 앞, 마지막 음 끝과 그 뒤). 마커가 없고 나눌 필요가 없는 곡은 고정 자리 모두 */
  readonly ignored: readonly Rat[];
  /**
   * 게임에 그대로 넣을 수 없는 트랙 (곡 순서): length = 게임이 못 읽는 길이가 있음, other = 한 트랙 안에서 음이 겹치는 등 다시 쓸 수 없어 화면의 글을 그대로 씀.
   * 고치면 글자 수가 달라져 나누는 자리도 달라질 수 있으므로 나누기 창이 맨 위에서 먼저 알린다
   */
  readonly stuck: readonly StuckTrack[];
}

export interface StuckTrack {
  readonly trackId: string;
  readonly why: "length" | "other";
}

/** 같은 자리를 하나로, 위치 순 */
function distinct(list: readonly Rat[]): Rat[] {
  return [...list].sort(cmp).filter((r, k, all) => k === 0 || !eq(r, all[k - 1]!));
}

/** 나눌 자리 마커를 쓸 수 없는 까닭: front = 첫 음 앞(첫 음 자리도), end = 마지막 음 끝과 그 뒤. 그 자리에서 자르면 빈 권이 된다 */
export type CutTrouble = "front" | "end";

/** 자를 수 있는 자리의 규칙 (splitSong과 cutPlaces가 함께 쓴다) */
interface CutScope {
  /** 쓸 수 있는 소리 지키기 자리 (위치 순) */
  readonly pauses: readonly Rat[];
  /** 그 자리에서 자를 수 없는 까닭. pause면 다음 권에 새로 시작하는 소리가 있어야 한다 */
  readonly trouble: (at: Rat, pause?: boolean) => CutTrouble | undefined;
  /** 같은 높이로 이은 소리의 첫 음 자리. 소리 지키기는 소리마다 앞뒤 권 하나에만 담는다 */
  readonly origin: (n: PrintableNote) => Rat;
}

function cutScope(tracks: readonly (readonly Note[])[], wanted: readonly Rat[]): CutScope {
  let first: Rat | undefined;
  let last: Rat = ZERO;
  for (const n of tracks.flat()) {
    if (!first || cmp(n.start, first) < 0) first = n.start;
    last = max(last, add(n.start, n.dur));
  }
  const front = first ?? ZERO;
  const plain = (at: Rat): CutTrouble | undefined => (cmp(at, ZERO) <= 0 || cmp(at, front) <= 0 ? "front" : cmp(at, last) >= 0 ? "end" : undefined);
  if (wanted.length === 0) return { pauses: [], trouble: plain, origin: (n) => n.start };
  const sounds = tracks.flatMap((notes) => soundsOf(notes)).map((s) => ({ notes: s, from: s[0]!.start, to: add(s[s.length - 1]!.start, s[s.length - 1]!.dur) }));
  const origins = new Map<PrintableNote, Rat>();
  for (const s of sounds) for (const n of s.notes) origins.set(n, s.from);
  const fresh = (at: Rat) => sounds.some((s) => cmp(s.from, at) >= 0);
  const pauses = wanted.filter((at) => !plain(at) && fresh(at));
  const trouble = (at: Rat, pause = false) => {
    const why = plain(at);
    if (why) return why;
    if (pause) return fresh(at) ? undefined : "end";
    // 앞 권에서 끝까지 울린 소리만 남은 자리에서 자르면 빈 권이 된다
    const after = pauses.filter((p) => cmp(p, at) <= 0).pop();
    return !after || sounds.some((s) => cmp(s.from, after) >= 0 && cmp(s.to, at) > 0) ? undefined : "end";
  };
  return { pauses, trouble, origin: (n) => origins.get(n) ?? n.start };
}

/** 나눌 자리 마커들과, 쓸 수 없는 마커는 그 까닭 (자리순). splitSong이 지키는 자리와 같은 규칙이다 */
export function cutPlaces(song: Song): { readonly marker: Marker; readonly trouble?: CutTrouble }[] {
  const marked = cutMarkers(song.markers);
  if (marked.length === 0) return [];
  const scope = cutScope(song.tracks.map((t) => t.notes), marked.filter((m) => m.pause).map((m) => m.at));
  return marked.map((marker) => {
    const trouble = scope.trouble(marker.at, marker.pause);
    return trouble ? { marker, trouble } : { marker };
  });
}

export function splitSong(song: Song, profile: GameProfile, options: SplitOptions = {}): SplitResult {
  const sheet = sheetEnd(song);
  // 높이와 상관없는 타악기(큰북·심벌즈)는 한 높이로, 적을 수 없는 높이는 같은 소리로 나는 옥타브로 쓴다 (나눈 권은 게임에 넣을 글이다)
  song = songForOutput(song, profile);
  const limit = widestLimit(profile);
  const window = options.window ?? 0.25;
  const gapMs = options.gapMs === undefined ? profile.scoreBookGapMs : options.gapMs;
  const minCarry = options.minCarrySec ?? MIN_CARRY_SEC;
  const tracks = song.tracks.map((t) => [...t.notes].sort((a, b) => cmp(a.start, b.start)));
  // 들리지 않는 같은 빠르기 템포는 쓰지 않는다
  const tempo = audibleTempo(song.tempo);
  const scores = scoreIndexes(song, options.maxChords ?? ((id) => maxChordsOf(profile, song.players.find((p) => p.id === id)?.instrument.canonical)));

  // 악보마다 길이 (원문 끝 쉼표 포함). 짧은 악보도 가장 긴 악보 끝까지 채운다: 마지막 권 길이가 다르면 합주에서 반복할 때 어긋난다 (sheetEnd)
  const ends = scores.map((score) => filledEnd(score.map((k) => song.tracks[k]!), sheet, profile.length));
  let lastNote: Rat = ZERO;
  for (const notes of tracks) for (const n of notes) lastNote = max(lastNote, add(n.start, n.dur));
  const songEnd = ends.reduce(max, lastNote);

  // 곡 자체에 있는 조각만 본다. 자르는 자리에서만 생기는 짧은 조각은 전처럼 버리고 lossy로 알린다
  const blockedIn = (from: Rat, to: Rat) => blockedTracks(song, song.tracks.map((t) => t.id), profile.length, { from, to });

  const whole = render(song, scores, ends, tracks, tempo, ZERO, songEnd, false, false, true, 0, limit, profile);
  // 나눌 필요가 있는지는 내보내기 창과 같은 글(measureTracks)로 정한다. 그대로 넣을 수 있는 트랙은 여기서 쓴 글이 한도 안이면 그 글을 쓰면 된다
  const measured = measureTracks(song, profile);
  const lengthStuck = new Set(blockedIn(ZERO, songEnd).map((b) => b.trackId));
  const stuck = song.tracks.flatMap((t): StuckTrack[] => (measured.get(t.id)?.writable === false ? [{ trackId: t.id, why: lengthStuck.has(t.id) ? "length" : "other" }] : []));
  const fitting = whole.texts.map((t) => {
    const m = measured.get(t.trackId);
    if (t.text.length <= limit) return !m || m.writable || m.chars <= limit ? t : undefined;
    return m && m.chars <= limit ? { trackId: t.trackId, text: m.text } : undefined;
  });
  // 고정 자리와 나눌 자리 마커: 첫 음 앞과 마지막 음 끝부터는 자를 수 없다 (빈 권이 된다). 음 가운데 자리도 받는다 (걸친 음은 다음 권에서 다시 친다)
  const cutsHere = profile.scoreBook.perPart ? [] : cutMarkers(song.markers);
  const scope = cutScope(tracks, cutsHere.filter((m) => m.pause).map((m) => m.at));
  const { pauses } = scope;
  const usable = (r: Rat) => !scope.trouble(r, cutsHere.some((m) => m.pause && eq(m.at, r)));
  const marked = cutsHere.map((m) => m.at);
  const oneBook = fitting.every((t) => t !== undefined);
  // 한 권에 들어가는 곡은 쓸 수 있는 나눌 자리 마커가 있을 때만 나눈다
  if (oneBook && !marked.some(usable)) {
    return { parts: [{ start: ZERO, end: songEnd, texts: fitting.flatMap((t) => (t ? [t] : [])), tempoTracks: whole.tempoTracks, cut: 0, trim: ZERO, moved: whole.moved, lossy: whole.lossy, blocked: blockedIn(ZERO, songEnd), ...LAST }], needed: false, forced: false, ignored: distinct([...(options.fixed ?? []), ...marked]), stuck };
  }

  // 자를 수 있는 자리: 음의 시작·끝
  const keys = new Map<string, Rat>();
  for (const notes of tracks) {
    for (const n of notes) {
      keys.set(`${n.start.n}/${n.start.d}`, n.start);
      const end = add(n.start, n.dur);
      keys.set(`${end.n}/${end.d}`, end);
    }
  }
  const fixedCuts: Rat[] = [];
  const ignored: Rat[] = [];
  for (const r of distinct([...(options.fixed ?? []), ...marked])) {
    if (!usable(r)) ignored.push(r);
    else {
      fixedCuts.push(r);
      keys.set(`${r.n}/${r.d}`, r);
    }
  }
  // 마지막 음 끝에서는 자르지 않는다 (그 뒤는 끝 쉼표뿐이라 빈 권이 된다)
  const candidates = [...keys.values()].filter(usable).sort(cmp);
  // 구조 마커만 나눌 자리로 먼저 본다 (작업 메모는 곡 구조가 아니다)
  const markers = sectionMarkers(song.markers).map((m) => m.at);

  /** start에서 시작하는 권의 앞 소리 지키기 자리 (없으면 ZERO). 그 앞에서 시작한 소리는 앞 권이 끝까지 울렸다 */
  const floorOf = (start: Rat) => pauses.filter((p) => cmp(p, start) <= 0).pop() ?? ZERO;
  const listMemo = new Map<string, readonly (readonly PrintableNote[])[]>();
  /** [from, to)에서 시작한 소리만 담은 음 목록. 이어질 음이 빠진 음은 &를 풀어 준다 */
  const soundsIn = (from: Rat, to?: Rat): readonly (readonly PrintableNote[])[] => {
    if (pauses.length === 0) return tracks;
    const key = `${from.n}/${from.d}-${to ? `${to.n}/${to.d}` : ""}`;
    let known = listMemo.get(key);
    if (!known) {
      known = tracks.map((notes) => {
        const mine = notes.filter((n) => cmp(scope.origin(n), from) >= 0 && (!to || cmp(scope.origin(n), to) < 0));
        return mine.map((n, k) => {
          if (n.tie !== "next") return n;
          const next = mine[k + 1];
          return next && eq(next.start, add(n.start, n.dur)) ? n : { ...n, tie: "none" as const };
        });
      });
      listMemo.set(key, known);
    }
    return known;
  };
  /** 소리 지키기 자리 end에 걸친 소리가 가장 늦게 끝나는 자리 (걸친 소리가 없으면 end) */
  const ringEnd = (start: Rat, end: Rat) => soundsIn(floorOf(start), end).flat().reduce<Rat>((late, n) => max(late, add(n.start, n.dur)), end);
  const pauseAt = (end: Rat) => pauses.some((p) => eq(p, end));

  /** [start, end)를 한 권으로 쓴 결과. 끝이 곡 끝이 아니면 다음 권 지연만큼 앞당겨 끝내고, 그 길이를 끝 쉼표로 채운다. 소리 지키기 자리면 걸친 소리 끝까지 쓴다 */
  const part = (start: Rat, end: Rat, quick = false, verify = false) => {
    const floor = floorOf(start);
    if (pauseAt(end)) {
      const until = ringEnd(start, end);
      return { trim: ZERO, until, ...render(song, scores, ends, soundsIn(floor, end), tempo, start, until, quick, true, verify, minCarry, limit, profile) };
    }
    const trim = cmp(end, songEnd) < 0 ? gapAt(tempo, end, gapMs, start) : ZERO;
    const until = sub(end, trim);
    return { trim, until, ...render(song, scores, ends, soundsIn(floor), tempo, start, until, quick, cmp(end, songEnd) < 0, verify, minCarry, limit, profile) };
  };
  // 실제로 내보낼 글(앞당김·끝 쉼표 포함)로 한도를 검사한다. 단순 출력이 들어가면 최적화 출력도 들어간다.
  // 같은 구간을 여러 번 묻게 되므로(최소 권 수 계산 + 자리 고르기) 결과를 기억해 둔다
  const fitMemo = new Map<string, boolean>();
  /** 단순 출력에서 가장 긴 채널의 글자 수 */
  const quickMemo = new Map<string, number>();
  const quickLength = (start: Rat, end: Rat) => {
    const key = `${start.n}/${start.d}-${end.n}/${end.d}`;
    let known = quickMemo.get(key);
    if (known === undefined) quickMemo.set(key, (known = Math.max(0, ...part(start, end, true).texts.map((t) => t.text.length))));
    return known;
  };
  const fits = (start: Rat, end: Rat) => {
    const key = `${start.n}/${start.d}-${end.n}/${end.d}`;
    const known = fitMemo.get(key);
    if (known !== undefined) return known;
    const ok = quickLength(start, end) <= limit || part(start, end).texts.every((t) => t.text.length <= limit);
    fitMemo.set(key, ok);
    return ok;
  };

  // 진행률: 정한 권 끝, 권을 찾는 동안에는 한도 안에 들어간다고 확인한 가장 먼 자리 (줄어들지 않게).
  // 최소 권 수를 먼저 한 번 훑으므로 앞 절반은 그 훑기, 뒤 절반은 실제로 자르기다.
  // 꼼꼼히 나누기면 가운데에 정확한 권 수 계산이 들어가 셋으로 나눈다
  let shown = 0;
  let phase = 0;
  const phases = options.thorough ? 3 : 2;
  const step = (fraction: number) => {
    const overall = Math.min(1, (phase + fraction) / phases);
    if (overall > shown) options.onProgress?.((shown = overall));
  };
  const report = (at: Rat) => step(toNumber(at) / toNumber(songEnd));

  /** start에서 한 권에 넣을 수 있는 가장 먼 후보의 번호 (after 안에서). 없으면 -1 */
  const farthest = (start: Rat, after: readonly Rat[]) => {
    // 길이는 끝으로 갈수록 늘어난다고 보고 이분 탐색
    let lo = 0;
    let hi = after.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (fits(start, after[mid]!)) {
        best = mid;
        report(after[mid]!);
        lo = mid + 1;
      } else hi = mid - 1;
    }
    // 끝 쉼표·앞당김 때문에 길이가 늘기만 하지는 않는다(뒤 후보가 다시 들어갈 수 있음).
    // 이분 탐색이 놓친 뒤쪽 후보를 조금 더 훑는다: 단순 출력이 한도를 크게 넘으면 그만 본다
    for (let i = best + 1; i < after.length && i <= best + LOOK_PAST; i++) {
      const quick = part(start, after[i]!, true).texts;
      if (fits(start, after[i]!)) best = i;
      else if (quick.some((t) => t.text.length > Math.max(limit * 1.1, limit + 16))) break;
    }
    return best;
  };

  // 1) 최소 권 수: 권마다 가장 멀리까지 넣으면 권 수가 가장 적다. 그 권 끝들(greedy)을 기억해 두고,
  //    실제로 자를 때 k번째 권 끝이 greedy의 k번째 끝보다 앞서지 않게 해서 권 수가 늘지 않게 한다
  //    고정 자리가 있으면 고정 자리 사이(구간)마다 따로 센다
  /** from에서 stop까지 가장 멀리 넣기로 자른 권 끝들 (stop 앞 자리만) */
  const greedyIn = (from: Rat, stop: Rat): Rat[] => {
    const out: Rat[] = [];
    for (let at = from; cmp(at, stop) < 0; ) {
      if (fits(at, stop)) break;
      const after = candidates.filter((c) => cmp(c, at) > 0 && cmp(c, stop) < 0);
      const best = farthest(at, after);
      at = best < 0 ? (after[0] ?? stop) : after[best]!;
      if (cmp(at, stop) < 0) out.push(at);
    }
    return out;
  };
  const stops = [...fixedCuts, songEnd];
  const greedy: Rat[] = fixedCuts.length === 0 ? greedyIn(ZERO, songEnd) : [];
  /** 구간(고정 자리 사이)마다 [시작, 끝, 그 구간을 가장 멀리 넣기로 자른 권 끝들] */
  const intervals = stops.map((stop, i) => {
    const from = i === 0 ? ZERO : stops[i - 1]!;
    return { from, stop, floors: fixedCuts.length === 0 ? greedy : greedyIn(from, stop) };
  });
  phase = 1;
  step(0);

  // 1-2) 정확한 최소 권 수. 끝 쉼표·앞당김·권 머리 명령 때문에 글자 수가 자르는 자리마다 들쭉날쭉해서
  //   가장 멀리 넣기(greedy)가 최소가 아닐 수 있다. 자리마다 "여기서 구간 끝까지 드는 권 수"(need)를
  //   뒤에서부터 모든 후보로 계산하면 정확하지만, 후보 쌍을 거의 다 그려 봐야 한다.
  //   곡이 크면(실제 2400자 악보는 후보가 수천 개) 몇 분씩 걸려, 어림 비용이 EXACT_BUDGET 안일 때만 한다.
  //   고정 자리가 있으면 고정 자리 사이(구간)마다 따로 센다: 고정 없이 나눈 결과의 "다른 자리"는 이 계산으로
  //   권 수가 늘지 않는다고 확인한 자리라, 그 자리를 고정해 다시 나눌 때도 같은 계산을 써야 권 수가 그대로다
  const inside = (from: Rat, stop: Rat) => candidates.filter((c) => cmp(c, from) > 0 && cmp(c, stop) < 0);
  const exactCost = intervals.reduce((sum, { from, stop, floors }) => {
    const n = inside(from, stop).length;
    return sum + (n * n) / (floors.length + 1);
  }, 0);
  const exact = exactCost <= (options.exactBudget ?? EXACT_BUDGET);
  const need = exact ? exactNeed() : undefined;
  function exactNeed(): Map<string, number> {
    const out = new Map<string, number>();
    const key = (r: Rat) => `${r.n}/${r.d}`;
    // 최적화 출력은 단순 출력보다 짧지만 이 둘레를 넘으면 들어가지 않는다고 본다 (그 뒤는 더 그려 보지 않는다)
    const cutoff = Math.max(limit * 2, limit + 64);
    const total = candidates.length + intervals.length;
    let done = 0;
    for (const { from, stop } of intervals) {
      const pool = inside(from, stop);
      for (let i = pool.length; i >= 0; i--) {
        if (options.thorough) step(done++ / total);
        const at = i === 0 ? from : pool[i - 1]!;
        if (fits(at, stop)) {
          out.set(key(at), 1);
          continue;
        }
        let best = Infinity;
        for (let j = i; j < pool.length; j++) {
          const end = pool[j]!;
          if (fits(at, end)) best = Math.min(best, 1 + (out.get(key(end)) ?? Infinity));
          else if (quickLength(at, end) > cutoff) break;
        }
        out.set(key(at), best);
      }
    }
    return out;
  }
  const needAt = (at: Rat) => need?.get(`${at.n}/${at.d}`) ?? Infinity;

  // 1-3) 꼼꼼히 나누기(큰 곡): 정확한 계산 대신, 권마다 한도 경계 근처의 자리 여러 개를 함께 따라가
  //   (가장 먼 자리만이 아니라 조금 앞 자리에서 시작하면 다음 권이 더 멀리 가는 경우를 잡는다) 권이 줄어드는 길을 찾는다
  const path = options.thorough && !need && fixedCuts.length === 0 ? beamPath() : undefined;
  function beamPath(): Rat[] | undefined {
    let layer: { at: Rat; path: Rat[] }[] = [{ at: ZERO, path: [] }];
    // greedy보다 적은 권으로 끝나는 길만 찾는다 (같으면 아래의 자리 고르기가 더 낫다)
    for (let k = 0; k < greedy.length; k++) {
      step(k / greedy.length);
      const done = layer.find((s) => fits(s.at, songEnd));
      if (done) return done.path;
      const next = new Map<string, { at: Rat; path: Rat[] }>();
      for (const s of layer) {
        const after = candidates.filter((c) => cmp(c, s.at) > 0);
        let taken = 0;
        for (let i = farthest(s.at, after); i >= 0 && taken < BEAM_BRANCH; i--) {
          const c = after[i]!;
          if (!fits(s.at, c)) continue;
          taken++;
          const key = `${c.n}/${c.d}`;
          if (!next.has(key)) next.set(key, { at: c, path: [...s.path, c] });
        }
      }
      layer = [...next.values()].sort((a, b) => cmp(b.at, a.at)).slice(0, BEAM_WIDTH);
      if (layer.length === 0) return undefined;
    }
    return undefined;
  }
  if (options.thorough) {
    phase = 2;
    step(0);
  }

  // 모든 트랙에서 소리가 나는 구간(초). 완전히 쉬는 자리와 잘려 나가는 소리 길이를 잴 때 쓴다
  const timeline = normalizeTempo(tempo);
  const sec = (r: Rat) => positionToSeconds(timeline, r);
  // v0으로 시작한 붙임 사슬은 소리가 없으니 쉬는 자리로 본다 (자를 자리 고르기에만 쓴다)
  const heardMemo = new Map<Rat, { audible: PrintableNote[][]; sounding: ReturnType<typeof busySpans> }>();
  /** start에서 시작하는 권에서 들리는 음 (소리 지키기로 앞 권에서 끝까지 울린 소리는 빼고) */
  const heard = (start: Rat) => {
    const floor = floorOf(start);
    let known = heardMemo.get(floor);
    if (!known) {
      const audible = soundsIn(floor).map(audibleNotes);
      heardMemo.set(floor, (known = { audible, sounding: busySpans(audible, sec) }));
    }
    return known;
  };
  /** start에서 c로 자를 때 지연 구간 [from, at] (초). 메우지 못하면 undefined */
  const windowAt = (start: Rat, c: Rat) => {
    const gap = gapAt(tempo, c, gapMs, start);
    return gapMs && gap === ZERO ? undefined : { gap, from: sec(sub(c, gap)), at: sec(c) };
  };
  /** 지연 구간에서 모든 트랙이 쉬는 자리인지 (권 안 모든 후보를 보므로 가볍게 본다) */
  const cleanAt = (start: Rat, c: Rat) => {
    const w = windowAt(start, c);
    return w !== undefined && !overlaps(heard(start).sounding, w.from, w.at);
  };
  /** start에서 자르는 자리마다 값. 정렬 비교마다 다시 세지 않게 후보마다 한 번만 센다 (곡이 길면 cutCount가 가장 오래 걸린다) */
  const costFrom = (start: Rat) => {
    const costs = new Map<Rat, Cost>();
    const { audible, sounding } = heard(start);
    return (c: Rat): Cost => {
      let known = costs.get(c);
      if (known !== undefined) return known;
      const w = windowAt(start, c);
      // 권이 지연보다 짧아 메우지 못하면 다음 권이 늦어지므로 가장 나쁜 자리로 본다
      if (!w) known = { clean: false, lost: Infinity, count: Number.MAX_SAFE_INTEGER };
      // 완전히 쉬면 끊기는 음도 없다 (걸친 음도 지연 구간에서 울린다)
      else if (!overlaps(sounding, w.from, w.at)) known = { clean: true, lost: 0, count: 0 };
      else known = { clean: false, lost: Math.round(lostSeconds(sounding, w.from, w.at) * 100), count: cutCount(audible, c, w.gap) };
      costs.set(c, known);
      return known;
    };
  };
  /** 마커 자리 먼저, 그다음 완전히 쉬는 자리(뒤쪽 먼저), 그다음 잘려 나가는 소리가 짧은 순 → 끊기는 음이 적은 순, 같으면 뒤쪽 */
  const rank = (start: Rat, pool: readonly Rat[], whole: readonly Rat[] = pool) => {
    const cost = costFrom(start);
    const byCost = (a: Rat, b: Rat) => {
      const x = cost(a);
      const y = cost(b);
      return Number(y.clean) - Number(x.clean) || (x.clean ? 0 : x.lost - y.lost || x.count - y.count) || cmp(b, a);
    };
    const marked = pool.filter((c) => markers.some((m) => eq(m, c)));
    // 완전히 쉬는 자리는 window 밖(권 앞쪽)에서도 찾는다
    const inPool = new Set(pool);
    const clean = whole.filter((c) => !inPool.has(c) && cleanAt(start, c));
    return [...[...marked].sort(byCost), ...[...pool.filter((c) => !marked.includes(c)), ...clean].sort(byCost)];
  };
  /** 자리 값을 나누기 결과에 쓰는 꼴로 (잘려 나가는 소리는 초) */
  const choiceAt = (start: Rat, c: Rat): SplitChoice => {
    const x = costFrom(start)(c);
    const w = windowAt(start, c);
    return { at: c, clean: x.clean, lost: x.lost === Infinity ? Infinity : x.lost / 100, gone: w ? spanSeconds(heard(start).sounding, w.from, w.at) : 0, cut: x.clean ? 0 : x.count };
  };
  const barLines = new Set(barStarts(song.timeSig, songEnd).map((r) => `${r.n}/${r.d}`));
  const onBar = (r: Rat) => barLines.has(`${r.n}/${r.d}`);
  /**
   * 정한 권 끝(ends, 마지막은 곡 끝)을 값이 같은 마디선으로 옮긴다. 앞뒤 권 끝은 그대로 두고 두 권이 모두 한도 안인 자리로만 옮기므로 권 수가 늘지 않는다.
   * 권마다 고르는 범위(window)보다 앞으로는 가지 않는다
   */
  const alignToBars = (ends: Rat[]) => {
    const lostAt = (prev: Rat, c: Rat) => {
      const w = windowAt(prev, c);
      return w ? lostSeconds(heard(prev).sounding, w.from, w.at) : Infinity;
    };
    for (let k = 0; k < ends.length - 1; k++) {
      const end = ends[k]!;
      if (onBar(end) || [...fixedCuts, ...markers].some((r) => eq(r, end))) continue;
      const prev = k === 0 ? ZERO : ends[k - 1]!;
      const following = ends[k + 1]!;
      const now = lostAt(prev, end);
      if (now === Infinity) continue;
      const clean = cleanAt(prev, end);
      const from = toNumber(prev) + (toNumber(end) - toNumber(prev)) * (1 - window);
      const same = (c: Rat) => (clean ? cleanAt(prev, c) : lostAt(prev, c) <= now + BAR_SLACK_SEC);
      const pool = candidates.filter((c) => onBar(c) && toNumber(c) >= from && cmp(c, prev) > 0 && cmp(c, following) < 0 && same(c));
      const bar = rank(prev, pool).find((c) => fits(prev, c) && fits(c, following));
      if (bar) ends[k] = bar;
    }
  };
  /** 고른 자리 대신 쓸 수 있는 자리 (ranked 순으로 ok인 것 MAX_CHOICES개, 위치 순) */
  const choicesOf = (start: Rat, chosen: Rat, ranked: readonly Rat[], ok: (c: Rat) => boolean): SplitChoice[] => {
    if (!options.choices) return [];
    const out: Rat[] = [];
    // 앞쪽(좋은 자리)부터 몇 개만 검사한다: 자리마다 한도 검사와 남은 권 수 확인이 든다
    for (const c of ranked.slice(0, MAX_CHOICE_TRIES)) {
      if (out.length >= MAX_CHOICES) break;
      if (!eq(c, chosen) && ok(c)) out.push(c);
    }
    return out.sort(cmp).map((c) => choiceAt(start, c));
  };
  /** 권에 담긴 쓸 수 없는 조각. 앞 권에서 끝까지 울린 소리는 이 권의 글에 없다 */
  const blockedPart = (from: Rat, to: Rat) => {
    const floor = floorOf(from);
    return blockedIn(from, to).flatMap((b) => {
      const spots = b.spots.filter((s) => s.kind === "r" || cmp(s.at, floor) >= 0);
      return spots.length > 0 ? [{ ...b, spots }] : [];
    });
  };
  /** [start, end)를 내보낼 권으로 (마지막 권이면 끝까지) */
  const finalPart = (start: Rat, end: Rat, choices: readonly SplitChoice[] = []): SplitPart => {
    if (cmp(end, songEnd) >= 0) {
      const last = part(start, songEnd, false, true);
      return { start, end: songEnd, texts: last.texts, tempoTracks: last.tempoTracks, cut: 0, trim: ZERO, moved: last.moved, lossy: last.lossy, blocked: blockedPart(start, songEnd), ...LAST };
    }
    const chosen = part(start, end, false, true);
    const fixed = fixedCuts.some((f) => eq(f, end));
    if (pauseAt(end)) {
      const ring = sec(chosen.until) - sec(end);
      return { start, end, texts: chosen.texts, tempoTracks: chosen.tempoTracks, cut: 0, trim: ZERO, moved: chosen.moved, lossy: chosen.lossy, blocked: blockedPart(start, end), clean: true, lost: 0, gone: 0, fixed, pause: true, ring, wait: ring + (gapMs ?? 0) / 1000, choices };
    }
    const x = choiceAt(start, end);
    return {
      start,
      end,
      texts: chosen.texts,
      tempoTracks: chosen.tempoTracks,
      cut: cutCount(soundsIn(floorOf(start)), end, chosen.trim),
      trim: chosen.trim,
      moved: chosen.moved,
      lossy: chosen.lossy,
      blocked: blockedPart(start, end),
      clean: x.clean,
      lost: x.lost,
      gone: x.gone,
      fixed,
      pause: false,
      wait: 0,
      ring: 0,
      choices,
    };
  };

  if (path) {
    // 찾은 길의 권 수를 지키며 자리를 다듬는다: 앞뒤 권 끝은 그대로 두고, 앞 권과 이 권이 모두 들어가는
    // 자리 가운데 마커 → 끊기는 음이 적은 곳을 고른다 (그려 보는 수를 BEAM_ADJUST개로 줄인다)
    const ends = [...path, songEnd];
    const rankedAt: Rat[][] = [];
    for (let k = 0; k < path.length; k++) {
      const prev = k === 0 ? ZERO : ends[k - 1]!;
      const following = ends[k + 1]!;
      const from = toNumber(prev) + (toNumber(ends[k]!) - toNumber(prev)) * (1 - window);
      const pool = candidates.filter((c) => toNumber(c) >= from && cmp(c, following) < 0);
      const whole = candidates.filter((c) => cmp(c, prev) > 0 && toNumber(c) < from);
      let tried = 0;
      const ranked = rank(prev, pool, [...whole, ...pool]);
      rankedAt[k] = ranked;
      for (const c of ranked) {
        if (eq(c, ends[k]!)) break;
        if (tried++ >= BEAM_ADJUST) break;
        if (fits(prev, c) && fits(c, following)) {
          ends[k] = c;
          break;
        }
      }
      step((k + 1) / (path.length + 1));
    }
    alignToBars(ends);
    const parts: SplitPart[] = [];
    let start: Rat = ZERO;
    ends.forEach((end, k) => {
      const prev = start;
      const following = ends[k + 1];
      const choices = following ? choicesOf(prev, end, (rankedAt[k] ?? []).slice(0, BEAM_ADJUST).filter((c) => cmp(c, prev) > 0), (c) => fits(prev, c) && fits(c, following)) : [];
      parts.push(finalPart(start, end, choices));
      start = end;
    });
    step(1);
    return { parts, needed: !oneBook, forced: oneBook, ignored, stuck };
  }

  /**
   * at에서 시작해 stop까지 남은 구간을 budget권 안에 넣을 수 있는지. floors(가장 멀리 넣기)의 같은 차례 끝(k번째)보다
   * 뒤면 늘 된다 (늦게 시작해서 권이 늘지는 않는다). 앞이면 가장 멀리 넣기로 budget권까지만 따라가 본다
   */
  const finishes = (at: Rat, k: number, budget: number, floors: readonly Rat[], stop: Rat) => {
    const floor = floors[k];
    if (!floor || cmp(at, floor) >= 0) return true;
    let pos = at;
    for (let used = 0; used < budget; used++) {
      if (fits(pos, stop)) return true;
      const after = candidates.filter((c) => cmp(c, pos) > 0 && cmp(c, stop) < 0);
      const best = farthest(pos, after);
      if (best < 0) return false;
      pos = after[best]!;
    }
    return false;
  };

  // 2) 자리 고르기: 최소 권 수를 지키는 범위에서 마커 → 끊기는 음이 적은 곳 → 뒤쪽 순.
  //    고정 자리가 있으면 고정 자리 사이(구간)마다 그 구간의 최소 권 수를 지킨다
  /** 정한 권 끝. ranked는 살펴본 자리(좋은 순), ok는 그 자리에서 시작해도 남은 권 수 안에 끝나는지 */
  const cuts: { end: Rat; ranked: readonly Rat[]; ok: (c: Rat) => boolean }[] = [];
  let start: Rat = ZERO;
  for (const { stop, floors } of intervals) {
    const first = cuts.length;
    while (cmp(start, stop) < 0) {
      if (fits(start, stop)) {
        cuts.push({ end: stop, ranked: [], ok: () => false });
        start = stop;
        break;
      }
      const after = candidates.filter((c) => cmp(c, start) > 0 && cmp(c, stop) < 0);
      const best = farthest(start, after);
      let end: Rat;
      let ranked: Rat[] = [];
      let rest: (c: Rat) => boolean = () => false;
      if (best < 0) {
        // 음 하나도 못 넣는 경우는 없겠지만, 그래도 앞으로 나아가게 첫 후보에서 자른다
        end = after[0] ?? stop;
      } else {
        const far = after[best]!;
        const from = toNumber(start) + (toNumber(far) - toNumber(start)) * (1 - window);
        const pool = after.slice(0, best + 1).filter((c) => toNumber(c) >= from);
        // 이분 탐색은 길이가 늘기만 한다고 가정하므로 고른 자리도 다시 검사한다
        ranked = rank(start, pool, after.slice(0, best + 1));
        const at = start;
        const ok = (c: Rat) => fits(at, c) && rest(c);
        if (need) {
          // 정확한 권 수를 알면: 남은 권 수가 하나 줄어드는 자리만 고른다. 고른 범위에 없으면 그런 자리 중 가장 뒤
          const left = needAt(start) - 1;
          rest = (c) => needAt(c) <= left;
          end = ranked.find(ok) ?? [...after].reverse().find((c) => needAt(c) <= left && fits(at, c)) ?? far;
        } else {
          // 이 권 끝에서 남은 구간을 남은 권 수 안에 넣을 수 있어야 한다 (권 수가 늘지 않게)
          const k = cuts.length - first;
          const budget = floors.length - k;
          rest = (c) => finishes(c, k, budget, floors, stop);
          end = ranked.find(ok) ?? far;
        }
      }
      cuts.push({ end, ranked, ok: rest });
      start = end;
      report(start);
    }
  }
  const bookEnds = cuts.map((c) => c.end);
  alignToBars(bookEnds);
  const parts = bookEnds.map((end, k): SplitPart => {
    const from = k === 0 ? ZERO : bookEnds[k - 1]!;
    const { ranked, ok } = cuts[k]!;
    return finalPart(from, end, choicesOf(from, end, ranked.filter((c) => cmp(c, from) > 0), (c) => fits(from, c) && ok(c)));
  });
  report(songEnd);
  return { parts, needed: !oneBook, forced: oneBook, ignored, stuck };
}

/**
 * 이 자리에서 자르면 끊기는 음 수: 걸쳐 있는 음과 &로 이어지다 끊기는 음.
 * trim이 있으면 at − trim부터 at까지 울리는 음도 짧아지거나 빠지므로 함께 센다
 */
export function cutCount(tracks: readonly (readonly PrintableNote[])[], at: Rat, trim: Rat = ZERO): number {
  const from = sub(at, trim);
  let count = 0;
  for (const notes of tracks) {
    for (const n of notes) {
      const end = add(n.start, n.dur);
      if (cmp(n.start, at) < 0 && cmp(end, from) > 0) count++;
      else if (eq(end, from) && n.tie === "next") count++;
    }
  }
  return count;
}

/**
 * 이 자리에서 메울 지연 길이(온음표). 자르는 자리에서 템포 지도를 거꾸로 따라가 지연 시간만큼 앞선 위치를 찾고
 * (앞 구간 템포가 다르면 그 템포로), 64분음표 단위로 맞춘다. 권보다 길면 메우지 않는다
 */
function gapAt(tempo: readonly TempoEvent[], at: Rat, gapMs: number | null | undefined, start: Rat): Rat {
  if (!gapMs) return ZERO;
  let remaining = gapMs / 1000;
  let cursor = toNumber(at);
  let whole = 0;
  while (remaining > 1e-12) {
    // cursor 바로 앞 구간: cursor보다 앞에서 시작한 마지막 템포
    let bpm = DEFAULT_BPM;
    let from = 0;
    for (const t of tempo) {
      if (toNumber(t.at) < cursor - 1e-12) {
        bpm = t.bpm;
        from = toNumber(t.at);
      }
    }
    const perWhole = 240 / bpm;
    const available = (cursor - from) * perWhole;
    if (available >= remaining || from <= 0) {
      whole += remaining / perWhole;
      break;
    }
    whole += cursor - from;
    remaining -= available;
    cursor = from;
  }
  const gap = rat(Math.round(whole * 64), 64);
  return cmp(sub(at, gap), start) > 0 ? gap : ZERO;
}

interface Cost {
  /** 지연 구간에서 모든 트랙이 쉬는지 */
  readonly clean: boolean;
  /** 지연 구간에서 잘려 나가는 소리 길이 (모든 음 합, 1/100초) */
  readonly lost: number;
  /** 끊기는 음 수 (cutCount) */
  readonly count: number;
}

/** 모든 트랙의 음이 울리는 구간(초)을 합쳐 시작 순으로. 겹치는 구간은 하나로 모은다 */
/**
 * 소리 나는 음만. 재생처럼 &로 바로 이은 사슬은 첫 음의 v로 이어 가므로, 첫 음이 v0인 사슬 전체가 무음이고
 * 사슬 뒤 조각의 v0은 소리를 끊지 않는다
 */
function audibleNotes(notes: readonly PrintableNote[]): PrintableNote[] {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const out: PrintableNote[] = [];
  let prev: PrintableNote | undefined;
  let silent = false;
  for (const n of sorted) {
    const joined = prev !== undefined && prev.tie === "next" && eq(add(prev.start, prev.dur), n.start);
    if (!joined) silent = n.vol <= 0;
    if (!silent) out.push(n);
    prev = n;
  }
  return out;
}

function busySpans(tracks: readonly (readonly PrintableNote[])[], sec: (r: Rat) => number): { spans: [number, number][]; notes: [number, number][] } {
  const notes = tracks.flatMap((ns) => ns.map((n): [number, number] => [sec(n.start), sec(add(n.start, n.dur))])).sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  for (const [s, e] of notes) {
    const last = spans[spans.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else spans.push([s, e]);
  }
  return { spans, notes };
}

/** [from, to) 안에 소리가 나는 곳이 있는지 */
function overlaps(busy: ReturnType<typeof busySpans>, from: number, to: number): boolean {
  const { spans } = busy;
  // to 앞에서 시작한 마지막 구간이 from 뒤까지 가는지 본다
  let lo = 0;
  let hi = spans.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (spans[mid]![0] < to - 1e-9) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found >= 0 && spans[found]![1] > from + 1e-9;
}

/** [from, to) 안에서 울리는 소리 길이의 합(초, 음마다 따로 센다) */
function lostSeconds(busy: ReturnType<typeof busySpans>, from: number, to: number): number {
  let total = 0;
  for (const [s, e] of busy.notes) {
    if (s >= to) break;
    if (e > from) total += Math.min(e, to) - Math.max(s, from);
  }
  return total;
}

/** [from, to) 안에서 하나라도 울리는 시간(초, 겹친 음은 한 번만) */
function spanSeconds(busy: ReturnType<typeof busySpans>, from: number, to: number): number {
  let total = 0;
  for (const [s, e] of busy.spans) {
    if (s >= to) break;
    if (e > from) total += Math.min(e, to) - Math.max(s, from);
  }
  return total;
}

/** [start, end) 구간의 채널별 텍스트. 구간 밖으로 걸친 음은 잘라서 넣는다 */
function render(
  song: Song,
  scores: readonly (readonly number[])[],
  ends: readonly Rat[],
  tracks: readonly (readonly PrintableNote[])[],
  tempo: readonly TempoEvent[],
  start: Rat,
  end: Rat,
  quick = false,
  padEnd = false,
  verify = false,
  minCarry = 0,
  /** 트랙당 글자 한도. 마지막 권 끝 채움을 붙인 뒤에도 한도 안인 글에 먼저 붙인다 */
  limit = Infinity,
  /** 곡 프로필 (끝 쉼표와 글을 쓸 음길이·옥타브 한도) */
  profile: GameProfile = DEFAULT_PROFILE,
): { texts: { trackId: string; text: string }[]; tempoTracks: Map<string, string>; moved: number; lossy: string[] } {
  // 앞 권에서 넘어온 음의 남은 부분이 아주 짧으면 다시 치지 않는다 (곡 처음부터 쓰는 권은 넘어온 음이 없다).
  // 마지막 권(padEnd가 아님)은 버리지 않는다: 버리면 곡 길이가 줄고, 남은 것이 그것뿐이면 빈 권(t만)이 생긴다
  const lengths = profile.length;
  const shortCarry = (n: PrintableNote, noteEnd: Rat) =>
    n.tie !== "next" && positionToSeconds(tempo, noteEnd) - positionToSeconds(tempo, start) < minCarry - 1e-9;
  const chunks = tracks.map((notes) => clip(notes, start, end, minCarry > 0 && padEnd && cmp(start, ZERO) > 0 ? shortCarry : undefined));
  const moves: TempoMove[] = [];
  const lossy: string[] = [];
  const out = song.tracks.map((t) => ({ trackId: t.id, text: "" }));
  const tempoTracks = new Map<string, string>();
  const length = sub(end, start);
  const placedBy: (readonly (readonly TempoEvent[])[])[] = [];
  // 악보마다 따로: 게임은 악보 하나씩 붙여넣으므로 템포를 악보마다 넣어야 그 연주자가 그 빠르기로 친다
  for (const [s, score] of scores.entries()) {
    // 마지막 권(padEnd가 아님)은 그 악보 길이까지만 쓴다: 악보가 끝난 뒤 템포는 넣지 않는다.
    // 음이 있는 악보는 모두 곡 끝까지 간다 (ends). 음이 하나도 없는 악보만 자기 길이에서 끝난다
    const until = padEnd ? end : max(start, min(end, ends[s]!));
    const local = tempoIn(tempo, start, until);
    /** 템포를 prefer 자리에 먼저 두고 쓴 글 */
    const write = (prefer?: readonly boolean[], extra = false) => {
      const moved: TempoMove[] = [];
      const placed = placeTempo([...score.map((k) => chunks[k]!), ...(extra ? [[]] : [])], local, moved, undefined, undefined, lengths, undefined, prefer);
      const simple = score.map((k, i) => printMml(chunks[k]!, { tempo: placed[i] ?? [], profile, leftover: "drop" }).text);
      const texts = quick ? simple : score.map((k, i) => optimizeMml(chunks[k]!, { tempo: placed[i] ?? [], profile, leftover: "drop" }).text);
      return { moved, placed, simple, texts, tempoTrack: extra ? tempoTrackText(placed[score.length] ?? [], profile) : undefined };
    };
    let written = write(tempoSeats(score.map((_, i) => i), profile));
    // 템포를 뒤 자리에 모아 한도를 넘었으면 흩어 써 본다 (gameScores와 같이. 그래야 템포 자리 때문에 권이 늘지 않는다)
    if (!quick && worthScattering(written.texts, written.placed, score.map(() => limit), profile)) {
      const scattered = write();
      if (scattered.texts.every((text) => text.length <= limit)) written = scattered;
    }
    const first = song.tracks[score[0]!];
    // 넘친 글자가 템포 몫보다 많은 자르는 자리는 템포 트랙으로도 들어가지 않으므로 다시 써 보지 않는다
    if (!quick && first && overByTempo(written.texts, written.placed, score.map(() => limit)) && canAddTempoTrack(song, first.playerId, score.length, profile)) {
      const lighter = write([...score.map(() => false), true], true);
      if (lighter.tempoTrack !== undefined && tempoTrackHelps(written.texts, lighter.texts, score.map(() => limit), lighter.tempoTrack, limit)) {
        written = lighter;
        tempoTracks.set(first.id, lighter.tempoTrack);
      }
    }
    const { placed, simple } = written;
    moves.push(...written.moved);
    placedBy[s] = placed;
    score.forEach((k, i) => {
      out[k] = { trackId: song.tracks[k]!.id, text: written.texts[i]! };
    });
    const bookEnd = sub(until, start);
    if (!padEnd) {
      // 마지막 권: 원래 끝 쉼표까지 (모자라면 쉼표와 그 자리 빠르기 템포 하나를 붙인다. 뒤에 명령이 있는 쉼표는 길이에 든다)
      const padded = padScore(score.map((k) => out[k]!.text), bookEnd, bpmBefore(tempo, until), lengths, undefined, limit);
      score.forEach((k, i) => (out[k] = { ...out[k]!, text: padded[i]! }));
      if (verify) check(score, placed, bookEnd);
      continue;
    }
    // 권 길이는 그 악보에서 가장 늦게 끝나는 채널로 정해진다. 게임은 채널마다 맨 끝 쉼표 하나만 길이에서 뺀다
    // (실측: a4r1 = a4, a4r2r2 = a4r2). 어느 채널도 음으로 권 끝까지 가지 않으면 가장 짧은 채널 끝에 모자란 쉼표와
    // 버려질 쉼표(THROWAWAY_REST)를 덧붙여 권 길이를 지킨다 (안 그러면 그 연주자만 다음 권을 일찍 시작한다)
    const noteEnd = score.map((k) => {
      let last: Rat = ZERO;
      for (const n of chunks[k]!) last = max(last, add(n.start, n.dur));
      return last;
    });
    if (noteEnd.some((r) => cmp(r, length) >= 0)) continue;
    // 마지막 음 뒤 템포 자리를 만든 쉼표는 뒤에 템포가 있어 길이에 들어간다(실측). 모자란 만큼만 채운다
    const reach = score.map((_, i) => {
      let last = noteEnd[i]!;
      for (const t of placed[i] ?? []) last = max(last, t.at);
      return last;
    });
    // 쉼표를 붙일 채널은 단순 출력 길이로 고른다. 최적화 출력은 채널마다 단순 출력보다 길지 않으므로,
    // 같은 채널에 붙이면 "단순 출력이 들어가면 최종 출력도 들어간다"가 그대로 성립한다
    let i = 0;
    for (let j = 1; j < simple.length; j++) if (simple[j]!.length < simple[i]!.length) i = j;
    const k = score[i]!;
    const fill = sub(length, reach[i]!);
    out[k] = { ...out[k]!, text: out[k]!.text + (fill.n > 0 ? restText(fill, lengths) : "") + THROWAWAY_REST };
  }
  // padEnd 권은 쉼표를 다 붙인 뒤 검사한다 (위 반복에서 continue로 건너뛰는 악보도 있다)
  if (verify && padEnd) for (const [s, score] of scores.entries()) check(score, placedBy[s] ?? [], length);
  return { texts: out, tempoTracks, moved: moves.length, lossy };

  /**
   * 내보낼 글을 다시 읽어 음과 템포 자리가 그대로인지 본다 (출력기가 못 쓰는 길이는 버려진다).
   * 악보 길이도 본다: 게임 길이(맨 끝 쉼표 뺀)가 권 길이와 다르면 그 악보의 다음 권이나 곡 끝이 어긋난다
   */
  function check(score: readonly number[], placed: readonly (readonly TempoEvent[])[], bookEnd: Rat) {
    const parsed = score.map((k) => parseMml(out[k]!.text, { lengths }));
    const gameEnd = parsed.reduce<Rat>((m, p) => max(m, p.gameEnd), ZERO);
    score.forEach((k, i) => {
      if (!eq(gameEnd, bookEnd) || !writesExactly(parsed[i]!, chunks[k]!, placed[i] ?? [], bookEnd, lengths)) lossy.push(song.tracks[k]!.id);
    });
  }
}

/** 다시 읽은 글의 음과 템포(권 길이 앞, 끝을 지키려고 붙인 템포는 빼고)가 notes·tempo와 같은지 */
function writesExactly(parsed: ReturnType<typeof parseMml>, notes: readonly PrintableNote[], tempo: readonly TempoEvent[], bookEnd: Rat, lengths: LengthLimit | undefined): boolean {
  if (!textMatches(parsed.notes, notes, lengths)) return false;
  const a = normalizeTempo(parsed.tempo.filter((e) => cmp(e.at, bookEnd) < 0));
  const b = normalizeTempo(gameTempo(tempo, lengths).filter((e) => cmp(e.at, bookEnd) < 0));
  return a.length === b.length && a.every((e, i) => e.bpm === b[i]!.bpm && eq(e.at, b[i]!.at));
}

/** 악보마다 곡 트랙 번호 (연주자가 없는 트랙은 맨 끝 악보 하나로) */
function scoreIndexes(song: Song, maxChords: number | ((playerId: string) => number)): number[][] {
  const index = new Map(song.tracks.map((t, k) => [t.id, k]));
  const out = scoreChunks(song, maxChords).map((c) => c.trackIds.map((id) => index.get(id)!));
  const seen = new Set(out.flat());
  const rest = song.tracks.map((_, k) => k).filter((k) => !seen.has(k));
  return rest.length > 0 ? [...out, rest] : out;
}

/** [start, end)에 드는 음. drop은 start 앞에서 넘어온 음 중 버릴 음 (&로 이어지는 음은 버리지 않는다) */
function clip(notes: readonly PrintableNote[], start: Rat, end: Rat, drop?: (n: PrintableNote, noteEnd: Rat) => boolean): PrintableNote[] {
  const out: PrintableNote[] = [];
  for (const n of notes) {
    const noteEnd = add(n.start, n.dur);
    if (cmp(noteEnd, start) <= 0 || cmp(n.start, end) >= 0) continue;
    if (drop && cmp(n.start, start) < 0 && drop(n, noteEnd)) continue;
    const s = max(n.start, start);
    const e = min(noteEnd, end);
    // 끝에서 잘린 음, 또는 이어질 음이 다음 권에 있는 음은 & 를 풀어 준다
    const tie = cmp(noteEnd, end) >= 0 ? "none" : n.tie;
    out.push({ start: sub(s, start), dur: sub(e, s), pitch: n.pitch, vol: n.vol, tie });
  }
  return out;
}

/** 구간 안의 템포. 시작 시점에 걸린 템포도 다시 적는다 */
function tempoIn(tempo: readonly TempoEvent[], start: Rat, end: Rat): TempoEvent[] {
  const out: TempoEvent[] = [];
  let current: TempoEvent | undefined;
  for (const t of tempo) {
    if (cmp(t.at, start) <= 0) current = t;
    else if (cmp(t.at, end) < 0) out.push({ at: sub(t.at, start), bpm: t.bpm });
  }
  return current ? [{ at: ZERO, bpm: current.bpm }, ...out] : out;
}

/**
 * 다음 권으로 넘겨 다시 칠 만한 가장 짧은 길이(초). 이보다 짧게 남은 음은 다시 치면 끝 소리(실측 약 0.15초)만
 * 들려 "툭" 하므로 넘기지 않는다
 */
export const MIN_CARRY_SEC = 0.15;
/** 잘려 나가는 소리가 이만큼(초)까지 다른 자리는 값이 같다고 보고 마디선을 먼저 고른다 */
export const BAR_SLACK_SEC = 0.05;
/** 이분 탐색 뒤에 더 훑어볼 후보 수 */
const LOOK_PAST = 32;
/** 정확한 최소 권 수를 구할 때 그려 볼 구간 수의 어림 상한 (후보 수² ÷ 권 수) */
const EXACT_BUDGET = 6000;
/** 꼼꼼히 나누기(큰 곡): 권마다 함께 따라가는 자리 수, 한 자리에서 이어 보는 경계 근처 자리 수, 자리 다듬기에서 그려 보는 수 */
const BEAM_WIDTH = 8;
const BEAM_BRANCH = 8;
const BEAM_ADJUST = 12;
/** 권 끝마다 보여 줄 다른 자리 수 */
const MAX_CHOICES = 6;
/** 다른 자리를 찾을 때 검사해 보는 자리 수 */
const MAX_CHOICE_TRIES = 24;
/** 마지막 권 (지연이 없다) */
const LAST = { clean: true, lost: 0, gone: 0, fixed: false, pause: false, wait: 0, ring: 0, choices: [] as readonly SplitChoice[] } as const;

const max = (a: Rat, b: Rat) => (cmp(a, b) >= 0 ? a : b);
const min = (a: Rat, b: Rat) => (cmp(a, b) <= 0 ? a : b);
const toNumber = (r: Rat) => r.n / r.d;
