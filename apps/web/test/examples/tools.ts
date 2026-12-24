import {
  maxChordsOf,
  planArpeggio,
  planBends,
  planGate,
  planGhost,
  planGrace,
  planHarmonic,
  planSlides,
  planTrill,
  recordMade,
  songProfile,
  type MadeTool,
  type Note,
  type Song,
} from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";
import { DEFAULT_ARP, type ArpChoice, type ArpMade } from "../../src/lib/arpeggioOptions";
import { bendPlanOptions, DEFAULT_BEND, type BendChoice, type BendMade } from "../../src/lib/bendOptions";
import { DEFAULT_GATE, type GateChoice } from "../../src/lib/gateOptions";
import { DEFAULT_GRACE, type GraceChoice, type GraceMade } from "../../src/lib/graceOptions";
import { trackSoundingRange } from "../../src/lib/instrumentRange";
import { noteLengthOf } from "../../src/lib/roll";
import { DEFAULT_SLIDE, type SlideChoice } from "../../src/lib/slideOptions";
import { DEFAULT_TRILL, type TrillChoice, type TrillMade } from "../../src/lib/trillOptions";

/**
 * 예제 곡 만들기에서 주법 도구를 거는 함수: 앱의 창(아르페지오·꾸밈음·슬라이드·트릴·짧게 끊기·벤딩·고스트·하모닉스)이
 * 고른 것(…Choice)을 core 계산 설정으로 바꾸는 방식과 같게 걸고, 만든 기록도 창과 같은 모양으로 남긴다.
 * 그래서 예제 완성본의 음에서 "다시 고치기"를 열면 걸음 글에 적힌 설정이 그대로 보인다.
 * 걸음 글에 적힌 설정 = 이 파일에 넘기는 값. 도구 동작이 바뀌면 예제 파일 검사(examples.test.ts)가 알린다
 */

/**
 * 트랙마다 원문을 뺀 곡. newSong·addTrack이 만드는 빈 트랙에는 빈 원문(mml.text "")이 있어, 음을 바로 넣으면
 * "음은 있는데 원문은 빈" 트랙이 된다. 그러면 MML 칸이 비고 .mmi·.mml에도 빈 글이 나간다. 원문이 없으면 음에서 코드를 쓴다
 */
export function withoutSource(song: Song): Song {
  return { ...song, tracks: song.tracks.map(({ mml: _mml, ...t }) => t) };
}

const profileOf = (song: Song) => songProfile(song);
const canWrite = (song: Song) => (r: Parameters<typeof canWriteExactly>[0]) => canWriteExactly(r, profileOf(song).length);
const instrumentOf = (song: Song) => (trackId: string) => {
  const track = song.tracks.find((t) => t.id === trackId);
  return song.players.find((p) => p.id === track?.playerId)?.instrument.canonical;
};
/** 새 음 id: 도구마다 앞글자를 달고, 곡에 이미 있는 id는 건너뛴다 */
function ids(song: Song, prefix: string): (trackId?: string) => string {
  const used = new Set(song.tracks.flatMap((t) => t.notes.map((n) => n.id)));
  let k = 0;
  return (trackId?: string) => {
    let id: string;
    do id = `${trackId ? `${trackId}.` : ""}${prefix}${++k}`;
    while (used.has(id));
    used.add(id);
    return id;
  };
}
/** 타브 줄이 적힌 음의 줄 (창이 타브에서 열렸을 때 보이는 줄) */
const stringOf = (n: Note) => n.tabString;
const stringsOf = (picked: readonly Note[]) => picked.flatMap((n) => (n.tabString ? [[n.id, n.tabString] as const] : []));

function put(song: Song, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[]): Song {
  const by = new Map(changes.map((c) => [c.trackId, c.notes]));
  return { ...song, tracks: song.tracks.map((t) => (by.has(t.id) ? { ...t, notes: [...by.get(t.id)!] } : t)) };
}

function made(before: Song, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[], tool: MadeTool, options: unknown, picked: readonly Note[], trackId?: string): Song {
  if (changes.length === 0) throw new Error(`${tool}: 바뀐 음 없음`);
  return recordMade(before, put(before, changes), { tool, options, picked: picked.map((n) => n.id), ...(trackId ? { trackId } : {}) });
}

export function applyGate(song: Song, picked: readonly Note[], over: Partial<GateChoice> = {}): Song {
  const choice: GateChoice = { ...DEFAULT_GATE, ...over };
  const r = planGate(
    song,
    picked,
    {
      length: choice.mode === "fixed" ? { kind: "fixed", value: noteLengthOf(choice.fixed, 1) } : { kind: "ratio", percent: choice.percent },
      scope: choice.scope,
      ...(choice.ghost ? { ghostSteps: choice.ghostSteps } : {}),
      canWrite: canWrite(song),
    },
    profileOf(song),
  );
  return made(song, r.changes, "gate", { choice }, picked);
}

export function applyGrace(song: Song, picked: readonly Note[], over: Partial<GraceChoice> = {}): Song {
  const choice: GraceChoice = { ...DEFAULT_GRACE, ...over };
  const r = planGrace(
    song,
    picked,
    { offsets: choice.offsets, length: noteLengthOf(choice.length, 1), timing: choice.timing, tie: choice.tie, canWrite: canWrite(song), instrumentOf: instrumentOf(song), stringOf },
    profileOf(song),
    ids(song, "gr"),
  );
  if (r.made === 0) throw new Error(`꾸밈음: 만든 것 없음 ${JSON.stringify(r.skipped)}`);
  const options: GraceMade = { choice, strings: stringsOf(picked), excluded: [] };
  return made(song, r.changes, "grace", options, picked);
}

export function applyTrill(song: Song, picked: readonly Note[], over: Partial<TrillChoice> = {}): Song {
  const choice: TrillChoice = { ...DEFAULT_TRILL, ...over };
  const r = planTrill(
    song,
    picked,
    {
      kind: choice.kind,
      offset: choice.offset,
      length: noteLengthOf(choice.length, 1),
      startOther: choice.startOther,
      endOnMain: choice.endOnMain,
      tie: choice.tie,
      staccato: choice.staccato,
      ...(choice.volumePattern !== "same" || choice.volumeLower !== 0 ? { volume: { pattern: choice.volumePattern, depth: choice.volumeDepth, lower: choice.volumeLower } } : {}),
      canWrite: canWrite(song),
      instrumentOf: instrumentOf(song),
      stringOf,
    },
    profileOf(song),
    ids(song, "tr"),
  );
  if (r.made === 0) throw new Error(`트릴: 만든 것 없음 ${JSON.stringify(r.skipped)}`);
  const options: TrillMade = { choice, strings: stringsOf(picked), excluded: [] };
  return made(song, r.changes, "trill", options, picked);
}

/** 아르페지오 (굴려 치기 등): trackId = 창을 연 트랙, tracks = 같은 시간 음에 넣을 트랙 (나머지는 창에서 뺀 트랙) */
export function applyArpeggio(song: Song, trackId: string, picked: readonly Note[], tracks: readonly string[], over: Partial<ArpChoice> = {}): Song {
  const choice: ArpChoice = { ...DEFAULT_ARP, ...over };
  const track = song.tracks.find((t) => t.id === trackId)!;
  const profile = profileOf(song);
  const same = song.tracks.filter((t) => t.playerId === track.playerId).map((t) => t.id);
  const chordTracks = new Set([trackId, ...tracks]);
  const r = planArpeggio(
    song,
    trackId,
    picked,
    {
      source: choice.source,
      chord: choice.chord,
      style: choice.style,
      order: choice.order,
      step: noteLengthOf(choice.length as never, 1),
      octaves: choice.octaves,
      repeat: choice.repeat,
      clearChordTracks: choice.clear,
      range: trackSoundingRange(profile, song, track),
      maxTracks: maxChordsOf(profile, song.players.find((p) => p.id === track.playerId)?.instrument.canonical),
      ...(choice.source === "together" ? { tracks: chordTracks } : {}),
    },
    ((next) => () => next(trackId))(ids(song, "arp")),
  );
  if (r.newTracks.length > 0) throw new Error("아르페지오: 새 트랙은 예제에서 쓰지 않는다");
  const options: ArpMade = { choice, excluded: same.filter((id) => !chordTracks.has(id)) };
  return made(song, r.changes, "arpeggio", options, picked, trackId);
}

export function applySlide(song: Song, picked: readonly Note[], over: Partial<SlideChoice> = {}): Song {
  const choice: SlideChoice = { ...DEFAULT_SLIDE, ...over };
  const side =
    choice.kind === "out"
      ? { direction: choice.outDirection, semitones: choice.outSemitones, length: noteLengthOf(choice.outLength, 1) }
      : { direction: choice.direction, semitones: choice.semitones, length: noteLengthOf(choice.length, 1) };
  const r = planSlides(
    song,
    picked,
    {
      kind: choice.kind,
      path: choice.path,
      ...side,
      out: { direction: choice.outDirection, semitones: choice.outSemitones, length: noteLengthOf(choice.outLength, 1) },
      timing: choice.timing,
      breakAtZones: choice.breakAtZones,
      ...(choice.step === "auto" ? {} : { step: noteLengthOf(choice.step, 1) }),
      instrumentOf: instrumentOf(song),
      canWrite: canWrite(song),
      stringOf,
    },
    profileOf(song),
    ids(song, "sl"),
  );
  if (r.made === 0) throw new Error(`슬라이드: 만든 것 없음 ${JSON.stringify(r.skipped)}`);
  return made(song, r.changes, "slide", { choice, strings: stringsOf(picked), excluded: [] }, picked);
}

export function applyBend(song: Song, picked: readonly Note[], over: Partial<BendChoice> = {}): Song {
  const choice: BendChoice = { ...DEFAULT_BEND, ...over };
  const r = planBends(song, picked, { ...bendPlanOptions(choice), instrumentOf: instrumentOf(song), canWrite: canWrite(song), stringOf }, profileOf(song), ids(song, "bd"));
  if (r.made === 0) throw new Error(`벤딩: 만든 것 없음 ${JSON.stringify(r.skipped)}`);
  const options: BendMade = { choice, strings: stringsOf(picked), excluded: [] };
  return made(song, r.changes, "bend", options, picked);
}

/** 실험실 고스트 노트 (만든 기록이 아니라 음 표시 note.lab) */
export function applyGhost(song: Song, picked: readonly Note[], steps: number): Song {
  const r = planGhost(song, picked, { steps }, profileOf(song));
  if (r.changes.length === 0) throw new Error("고스트: 바뀐 음 없음");
  return put(song, r.changes);
}

/** 실험실 하모닉스: 타브 줄은 음에 적힌 줄(tabString), 프렛은 그 줄 개방현(open)과의 차 */
export function applyHarmonic(song: Song, picked: readonly Note[], type: "natural" | "artificial", quieter: number, open: (string: number) => number): Song {
  const r = planHarmonic(
    song,
    picked,
    {
      type,
      quieter,
      positionOf: (n) => (n.tabString ? { string: n.tabString, fret: n.pitch - open(n.tabString), open: open(n.tabString) } : undefined),
    },
    profileOf(song),
  );
  if (r.changes.length === 0) throw new Error("하모닉스: 바뀐 음 없음");
  return put(song, r.changes);
}
