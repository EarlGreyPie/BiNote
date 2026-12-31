import { isSilentPitch,
  joinsPitches, drumPartAt, duoPlays, instrumentInGame, isKit, staffGrandSides, staffKindOf, add, barAt, chainTail, cmp, crossesTimbre, dbOfVolume, decayDbAt, eq, foldPitch, isSoloInstrument, normalizeTempo, soundingRangeOf, trackInstrument, volumeForDb, type PitchRange, type GameProfile, type Note, type Rat, type Song, type Track, type LengthLimit, gameNotes, usesTicks } from "@mmlce/core";
import { chainsOf, instrumentResolver } from "./chains.js";
import { type Diagnostic, type ParseResult } from "./parser.js";
import { canWriteExactly, mmlPitchRange } from "./printer.js";
import { tempoMismatch } from "./tempo-text.js";
import { widestLimit } from "./track-limits.js";
import { planTuplets } from "./tuplet-restore.js";
import { voiceDrops } from "./voice-limit.js";
import { trackUnwritableSpots, unwritableNotes, unwritableSpots, type UnwritableSpot } from "./unwritable.js";

const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];

/** MIDI 번호를 MML 표기로 (60 → o4c) */
function noteName(midi: number): string {
  return `o${Math.floor(midi / 12) - 1}${NAMES[midi % 12]}`;
}

/**
 * 채널 하나를 프로필 한도로 검사한다. 문법 오류는 파서가 이미 냈으므로 여기서는
 * 게임 한도(글자 수, 값 범위, MML로 쓸 수 있는 음 높이)만 본다. 범위 밖 값은 편집기 안에서는 쓸 수 있으므로 경고다.
 * limit: 이 트랙 자리의 글자 수 한도 (부르는 쪽이 trackLimits에서 넘긴다. 생략하면 가장 큰 자리 한도)
 */
export function validateChannel(text: string, parsed: ParseResult, profile: GameProfile, limit = widestLimit(profile)): Diagnostic[] {
  const out: Diagnostic[] = [];
  if (text.length > limit) {
    out.push({ level: "error", code: "char-limit", params: { count: text.length, limit }, span: [limit, text.length] });
  }

  /**
   * 게임 범위 밖 길이 숫자·점이라도 그 음(빈틈)이 앞뒤 토막과 합쳐 게임 길이가 되면(c64&c128, r64r128, c4..) 내보낼 때 게임 길이로 적힌다.
   * l 명령처럼 여러 음에 걸린 숫자는 글 전체에 게임 밖 길이가 없을 때만 그렇다
   */
  let spots: UnwritableSpot[] | undefined;
  const mergesInto = (span: readonly [number, number]): boolean => {
    spots ??= unwritableSpots(parsed.notes, profile.length);
    const inside = (p: { readonly span: readonly [number, number] }) => p.span[0] <= span[0] && p.span[1] >= span[1];
    const host = parsed.notes.find(inside) ?? parsed.rests.find(inside);
    if (!host) return spots.length === 0;
    return !spots.some((s) => cmp(s.at, end(host)) < 0 && cmp(add(s.at, s.len), host.start) > 0);
  };

  for (const v of parsed.values) {
    const range =
      v.kind === "tempo"
        ? profile.tempo
        : v.kind === "length"
          ? profile.length
          : v.kind === "dots"
            ? { min: 0, max: profile.length.dots }
            : v.kind === "octave"
              ? profile.octave
              : profile.volume;
    // 길이 0은 파서가 오류로 냈다
    if (v.kind === "length" && v.value < 1) continue;
    if (v.value < range.min || v.value > range.max) {
      if ((v.kind === "length" || v.kind === "dots") && !usesTicks(profile.length) && mergesInto(v.span)) {
        out.push({ level: "info", code: "length-merged", span: v.span });
        continue;
      }
      out.push({
        level: "warning",
        code: `${v.kind}-range`,
        params: { value: v.value, min: range.min, max: range.max },
        span: v.span,
      });
    }
  }

  // o0<c처럼 <·>나 n으로 닿은 높이는 o 범위 안에서 c-·b+로도 쓸 수 없으면 다시 쓸 때 옥타브가 옮겨진다
  const writable = mmlPitchRange(profile.octave);
  for (const n of parsed.notes) {
    if (n.pitch >= writable.low && n.pitch <= writable.high) continue;
    out.push({ level: "warning", code: "pitch-unwritable", params: { min: profile.octave.min, max: profile.octave.max }, span: n.span });
  }

  return out;
}

/** 곡 단위 검사 결과. 어느 트랙(또는 연주자)의 어느 음인지 함께 준다 */
export interface SongDiagnostic {
  readonly level: Diagnostic["level"];
  readonly code: string;
  readonly params?: Readonly<Record<string, string | number>>;
  readonly trackId?: string;
  readonly playerId?: string;
  readonly noteId?: string;
}

function end(n: Pick<Note, "start" | "dur">): Rat {
  return add(n.start, n.dur);
}

/** 악기 음역 밖이라 게임에서 옥타브째 접혀 나는 음과 실제로 나는 높이 */
export function foldedNotes(notes: readonly Note[], range: PitchRange): { readonly note: Note; readonly sounds: number }[] {
  const out: { note: Note; sounds: number }[] = [];
  for (const note of notes) {
    const sounds = foldPitch(note.pitch, range);
    if (sounds !== note.pitch) out.push({ note, sounds });
  }
  return out;
}

/** 소리가 나지 않는 음이면 가장 가까운 소리 나는 범위. 소리가 나는 음이면 undefined */
function silentSpan(pitch: number, range: PitchRange): { readonly low: number; readonly high: number } | undefined {
  const { keys } = range;
  if (!keys || !isSilentPitch(pitch, range)) return undefined;
  const heard = (p: number) => p >= keys.low && p <= keys.high && !isSilentPitch(p, range);
  let near = pitch;
  for (let d = 1; d < 128; d++) {
    if (heard(pitch - d) || heard(pitch + d)) {
      near = heard(pitch - d) ? pitch - d : pitch + d;
      break;
    }
  }
  let low = near;
  let high = near;
  while (heard(low - 1)) low--;
  while (heard(high + 1)) high++;
  return { low, high };
}

/** 쉼표 없이 이어진 두 음이 음색 경계를 사이에 둔 자리. tied면 &로 이은 자리다(곡 검사가 경고하는 자리). 음은 시작 순이어야 한다 */
export function timbreCrossings(profile: GameProfile, instrument: string, sorted: readonly Note[], tiedOnly = false): { readonly from: Note; readonly to: Note; readonly tied: boolean }[] {
  const out: { from: Note; to: Note; tied: boolean }[] = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const from = sorted[i]!;
    const to = sorted[i + 1]!;
    const tied = from.tie === "next";
    if ((tiedOnly && !tied) || from.pitch === to.pitch || cmp(end(from), to.start) !== 0) continue;
    if (crossesTimbre(profile, instrument, from.pitch, to.pitch)) out.push({ from, to, tied });
  }
  return out;
}

/** 샘플이 음보다 먼저 끝나 뒷부분이 들리지 않는 음(붙임 사슬)의 수. 곡 검사의 sample-cut과 같은 수다 */
export function sampleCuts(song: Song, track: Track, profile: GameProfile, instrument: string): number {
  return chainsOf(song, track, soundingRangeOf(profile, instrument), profile.tieBendLimit).filter((c) => chainTail(profile, instrument, c.steps, c.startAt, c.length)?.kind === "cut").length;
}

/** 이만큼(초) 이상 울리는 음만 묻힘을 본다 */
const BURIED_MIN_SECONDS = 1;
/** 다른 트랙이 새로 치는 음보다 평균 이만큼(dB) 작으면 묻혔다고 본다 */
const BURIED_GAP_DB = 12;
/** 제안 v는 이만큼(dB) 작은 데까지 올린다 */
const BURIED_TARGET_DB = 6;

export interface ValidateSongOptions {
  /**
   * 번호로만 아는 악기(추가 사운드팩의 #42.3 등)의 실제 악기를 알려 준다(재생의 buildSchedule과 같은 모양).
   * pack은 트랙에서 고른 사운드팩(파일 이름, 없으면 자동)이다. 같은 번호도 팩마다 다른 악기일 수 있다.
   * 주면 음역·샘플 길이를 그 악기로 잰다. 모르면 undefined를 돌려주고, 그때는 원래 ID로 잰다
   */
  readonly canonicalOf?: (instrument: string, program: number | undefined, pack?: string) => string | undefined;
  /**
   * 주면 붙임 사슬이 가장 클 때보다 이만큼(dB) 작아진 뒤에도 이어지는 음을 알린다 (sample-faded, 실험실 "소리 줄어듦").
   * 샘플이 먼저 끝나는 음은 sample-cut만 낸다
   */
  readonly fadeDb?: number;
  /** true면 연주 누락음(voice-drop, 아슬아슬한 자리는 voice-near)을 본다. 기준은 profile.voiceLimit (실측 전, pending voiceLimit) */
  readonly voiceDrop?: boolean;
  /**
   * true면 실험실 "범위 밖 템포를 길이로 풀기": 게임 템포 끝값(profile.tempo의 min·max)과 같은 템포를 정보로 알린다 (tempo-at-limit).
   * 탭 템포 등이 범위 밖 값을 끝값으로 막아 실제 값이 사라진 자리일 수 있어 찾기 쉽게 한다 (곡 끝 뒤 템포는 세지 않는다)
   */
  readonly tempoAtLimit?: boolean;
}

/**
 * 곡 전체 검사: 연주자별 채널 수, 악기 범위 밖이라 접혀 나는 음, 음색 경계를 넘는 &, 같은 연주자 트랙끼리 같은 음 겹침.
 */
export function validateSong(song: Song, profile: GameProfile, options: ValidateSongOptions = {}): SongDiagnostic[] {
  const out: SongDiagnostic[] = [];

  for (const player of song.players) {
    const tracks = song.tracks.filter((t) => t.playerId === player.id);
    if (tracks.length > profile.maxChordsPerPlayer) {
      out.push({
        level: "error",
        code: "player-channel-limit",
        params: { count: tracks.length, limit: profile.maxChordsPerPlayer },
        playerId: player.id,
      });
    }

    // 오르골·축음기는 장식품이 악보의 모든 트랙을 그 악기 하나로 친다. 다른 트랙 악기는 게임에서 그 소리가 나지 않는다
    for (const track of tracks) {
      const own = track.instrument?.canonical;
      if (own === undefined || own === player.instrument.canonical) continue;
      if (isSoloInstrument(profile, player.instrument.canonical)) {
        out.push({ level: "warning", code: "solo-score-own-instrument", trackId: track.id, playerId: player.id });
      } else if (isSoloInstrument(profile, own)) {
        out.push({ level: "warning", code: "solo-instrument-track", trackId: track.id, playerId: player.id });
      }
    }

    for (const track of tracks) {
      const { canonical } = trackInstrument(song, track);
      // 이 게임에 없는 악기 (PC 곡의 드럼을 모바일 곡으로 바꾼 경우 등). 곡은 그대로 두고 알린다
      if (!instrumentInGame(profile, canonical)) out.push({ level: "warning", code: "instrument-not-in-game", trackId: track.id, playerId: player.id });
      else if (isKit(canonical)) {
        for (const n of track.notes) {
          if (drumPartAt(n.pitch) === undefined) out.push({ level: "warning", code: "drum-other-pitch", params: { note: noteName(n.pitch) }, trackId: track.id, noteId: n.id });
        }
      } else {
        const range = soundingRangeOf(profile, canonical);
        for (const n of track.notes) {
          const span = silentSpan(n.pitch, range);
          if (span) out.push({ level: "warning", code: "silent-pitch", params: { min: noteName(span.low), max: noteName(span.high) }, trackId: track.id, noteId: n.id });
        }
      }
    }

    // 둘이 나눠 연주하는 악보의 큰보표 한 단에 두 사람 몫이 섞였다. 오선보만 보고 치면 누구 음인지 알 수 없다
    if (duoPlays(song, player.id, profile) && staffKindOf(player.instrument.canonical) === "grand") {
      const size = profile.ensembleSeats!.firstMax;
      const sides = staffGrandSides(tracks.map((t) => t.notes));
      const mixed = (at: readonly number[]) => at.some((i) => i < size) && at.some((i) => i >= size);
      if (!sides || mixed(sides.upper) || mixed(sides.lower)) out.push({ level: "info", code: "duo-grand-staff", trackId: tracks[size]!.id, playerId: player.id });
    }

    // 범위 밖 음도 게임은 받아 주지만 옥타브째 접어 다른 높이로 낸다 (악기는 트랙마다).
    // 재생과 같이 음역·샘플 길이는 트랙에서 고른 팩의 실제 악기로 정한다
    const instrumentOf = instrumentResolver(song, options);
    const rangeOf = (track: Track) => soundingRangeOf(profile, instrumentOf(track));
    for (const track of tracks) {
      const range = rangeOf(track);
      for (const { note: n, sounds } of foldedNotes(track.notes, range)) {
        out.push({
          level: "info",
          code: "pitch-fold",
          params: { octaves: (sounds - n.pitch) / 12, sounds: noteName(sounds), min: noteName(range.low), max: noteName(range.high) },
          trackId: track.id,
          noteId: n.id,
        });
      }
    }

    // 샘플은 반복 없이 끝나므로, 붙임 사슬이 샘플 끝보다 길면 뒷부분이 안 들린다.
    // 다른 음 붙임은 샘플 위치를 이어 가므로 재생과 같은 식(chainSampleEnd)으로 잰다
    const chainsByTrack = new Map(tracks.map((track) => [track.id, chainsOf(song, track, rangeOf(track), profile.tieBendLimit)]));
    for (const track of tracks) {
      for (const { first, steps, startAt, length } of chainsByTrack.get(track.id)!) {
        const tail = chainTail(profile, instrumentOf(track), steps, startAt, length, options.fadeDb !== undefined ? { db: options.fadeDb } : undefined);
        if (tail?.kind === "cut") {
          out.push({
            level: "info",
            code: "sample-cut",
            params: { seconds: Math.round(tail.heard * 10) / 10, length: Math.round(length * 10) / 10 },
            trackId: track.id,
            noteId: first.id,
          });
        } else if (tail?.kind === "faded") {
          out.push({
            level: "info",
            code: "sample-faded",
            params: { seconds: Math.round(tail.heard * 10) / 10, length: Math.round(length * 10) / 10, db: options.fadeDb! },
            trackId: track.id,
            noteId: first.id,
          });
        }
      }
    }

    // 실험실 소리 줄어듦: 긴 음이 울리는 동안 같은 악보의 다른 트랙이 새로 치는 음보다 한참 작아져 묻히면 알린다
    if (options.fadeDb !== undefined) {
      const fadeDb = options.fadeDb;
      for (const track of tracks) {
        const instrument = instrumentOf(track);
        for (const chain of chainsByTrack.get(track.id)!) {
          // v0으로 시작한 사슬은 소리가 없다 (묻힐 것도 없다)
          if (chain.length < BURIED_MIN_SECONDS || chain.first.vol <= 0) continue;
          const pitch = chain.steps[0]!.pitch;
          const own = dbOfVolume(profile, chain.first.vol);
          const gaps: number[] = [];
          for (const other of tracks) {
            if (other.id === track.id) continue;
            for (const o of chainsByTrack.get(other.id)!) {
              const after = o.startAt - chain.startAt;
              // 다른 트랙의 무음(v0) 음은 덮지 않는다
              if (after <= 0 || after >= chain.length || o.first.vol <= 0) continue;
              const fade = decayDbAt(profile, instrument, pitch, after);
              // 이미 거의 안 들리는 때는 sample-faded가 알린다
              if (fade <= -fadeDb) continue;
              gaps.push(dbOfVolume(profile, o.first.vol) - (own + fade));
            }
          }
          if (gaps.length < 2) continue;
          const gap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
          if (gap < BURIED_GAP_DB) continue;
          const vol = volumeForDb(profile, own + gap - BURIED_TARGET_DB);
          // 이미 가장 큰 v라 더 올릴 수 없으면 올리라고 하지 않는다 (다른 트랙을 줄이라고 알린다)
          out.push({
            level: "info",
            code: vol > chain.first.vol ? "fade-buried" : "fade-buried-max",
            params: { db: Math.round(gap), up: Math.max(0, vol - chain.first.vol), vol },
            trackId: track.id,
            noteId: chain.first.id,
          });
        }
      }
    }

    for (const track of tracks) {
      const notes = [...track.notes].sort((a, b) => cmp(a.start, b.start));
      // 슬러가 먹지 않는 게임(PC)은 뒤 음을 새로 치므로 음색 경계를 넘는지는 상관없다
      if (!joinsPitches(profile)) {
        for (const [i, n] of notes.entries()) {
          const next = notes[i + 1];
          if (n.tie === "next" && next && next.pitch !== n.pitch && eq(end(n), next.start)) out.push({ level: "warning", code: "slur-restrike", trackId: track.id, noteId: n.id });
        }
        continue;
      }
      for (const { from, to } of timbreCrossings(profile, instrumentOf(track), notes, true)) {
        out.push({
          level: "warning",
          code: "tie-across-boundary",
          params: { from: from.pitch, to: to.pitch },
          trackId: track.id,
          noteId: from.id,
        });
      }
    }

    // 같은 음을 두 채널이 동시에 내면 게임에서 한쪽이 묻히거나 끊길 수 있다
    for (let i = 0; i < tracks.length; i++) {
      for (let j = i + 1; j < tracks.length; j++) {
        const other = tracks[j]!;
        for (const a of sameNoteOverlaps(tracks[i]!.notes, other.notes)) {
          out.push({
            level: "info",
            code: "same-note-overlap",
            params: { track: other.name },
            trackId: tracks[i]!.id,
            noteId: a.id,
          });
        }
      }
    }
  }
  // 연주 누락음: 자리마다 하나, 빠질 음 가운데 맨 앞 음을 짚는다 (곡 검사 목록에 남겨 그 자리로 가고 고치기를 붙인다)
  if (options.voiceDrop) {
    for (const p of voiceDrops(song, profile, options)) {
      const first = p.notes[0]!;
      out.push({
        level: p.level === "drop" ? "warning" : "info",
        code: p.level === "drop" ? "voice-drop" : "voice-near",
        params: { instrument: p.instrument, limit: profile.voiceLimit!.voices, count: p.count },
        trackId: first.trackId,
        ...(p.playerId !== undefined ? { playerId: p.playerId } : {}),
        noteId: first.noteId,
      });
    }
  }
  if (options.tempoAtLimit) {
    const last = song.tracks.reduce<Rat | undefined>((e, t) => t.notes.reduce((m, n) => (m === undefined || cmp(end(n), m) > 0 ? end(n) : m), e), undefined);
    const hits = normalizeTempo(song.tempo).filter((e) => (e.bpm === profile.tempo.min || e.bpm === profile.tempo.max) && last !== undefined && cmp(e.at, last) < 0);
    if (hits.length > 0) {
      const bars = [...new Set(hits.map((e) => barAt(song.timeSig, e.at)))];
      const shown = bars.slice(0, 8).join(", ") + (bars.length > 8 ? ", …" : "");
      out.push({ level: "info", code: "tempo-at-limit", params: { count: hits.length, min: profile.tempo.min, max: profile.tempo.max, bars: shown } });
    }
  }
  // 원문의 t와 곡 템포가 어긋나면 3MLE 저장 때 원문 대신 다시 쓴 글이 나간다
  if (tempoMismatch(song)) out.push({ level: "warning", code: "tempo-mismatch" });

  // 정확한 분수로 연주하는 게임(모바일)인데 틱 칸에서 온 길이(19/384 등)라 출력기가 정확히 쓸 수 없는 음: 잇단음 되살리기로 고친다
  for (const track of song.tracks) {
    for (const n of unwritableNotes(track, profile.length)) out.push({ level: "warning", code: "length-unwritable", trackId: track.id, noteId: n.id });
  }
  // 틱으로 내림한 잇단음 길이 (l7 = 54틱 등): 묶음마다 한 줄. 옮기기 창과 메뉴의 잇단음 되살리기가 찾는 묶음과 같다
  for (const run of planTuplets(song).runs) out.push({ level: "info", code: "tuplet-floored", trackId: run.trackId, noteId: run.noteIds[0]! });
  // 틱 셈 게임(PC)에 넣을 모양으로 옮기면 생기는 문제: 가장 짧은 길이보다 짧은 음·틈, 한 틱에 모여 민 음 (곡은 그대로 두고 알린다)
  out.push(...gameIssues(song, profile.length));
  return out;
}

/** 곡 검사에 보일 게임 모양 문제 (gameNotes의 issues). 틱이 없는 게임이면 없다 */
export function gameIssues(song: Song, limit: LengthLimit): SongDiagnostic[] {
  if (!usesTicks(limit)) return [];
  const out: SongDiagnostic[] = [];
  for (const track of song.tracks) {
    for (const issue of gameNotes(track.notes, limit).issues) {
      const note = track.notes[issue.index];
      if (note) out.push({ level: "warning", code: `game-${issue.kind}`, params: { min: limit.max }, trackId: track.id, noteId: note.id });
    }
  }
  return out;
}

/** a의 음 중 b에서 같은 높이 음과 시간이 겹치는 것. 두 트랙 모두 음이 겹치지 않으므로 한 번 훑으면 된다 */
function sameNoteOverlaps(aNotes: readonly Note[], bNotes: readonly Note[]): Note[] {
  const a = [...aNotes].sort((x, y) => cmp(x.start, y.start));
  const b = [...bNotes].sort((x, y) => cmp(x.start, y.start));
  const hits: Note[] = [];
  let j = 0;
  for (const n of a) {
    while (j < b.length && cmp(end(b[j]!), n.start) <= 0) j++;
    for (let k = j; k < b.length && cmp(b[k]!.start, end(n)) < 0; k++) {
      if (b[k]!.pitch === n.pitch) {
        hits.push(n);
        break;
      }
    }
  }
  return hits;
}

const ratKey = (r: Rat) => `${r.n}/${r.d}`;
