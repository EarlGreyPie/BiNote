import {
  add,
  cmp,
  planBends,
  planGate,
  planGhost,
  planHarmonic,
  planSlide,
  planTrill,
  rat,
  recordMade,
  toFloat,
  trackIndex,
  trackInstrument,
  NATURAL_HARMONICS,
  positionToSeconds,
  pruneMade,
  type BendShape,
  type BendSpeed,
  type GameProfile,
  type MadeRecord,
  type MadeTool,
  type Note,
  type Rat,
  type Song,
} from "@mmlce/core";
import { canWriteExactly } from "@mmlce/mml";
import type { MidiPart, RawTech } from "../analyze.js";
import type { GridNote } from "../quantize.js";
import { applyGraces } from "../scoreMarks.js";

/**
 * 기타 프로의 주법을 앱의 주법 도구로 옮긴다 (실험실 gpImport 2단계). 화음 압축·성부 나누기까지 끝난 곡에 건다: 그래야 이을 음이
 * 어느 트랙에 갔는지 안다. 창에서 손으로 만든 것과 같은 만든 기록(Song.made)이 남아 되돌리거나 다시 고칠 수 있다.
 * 기록의 설정(choice)은 창이 읽는 모양이다 (apps/web의 bendOptions.ts·slideOptions.ts·trillOptions.ts·gateOptions.ts·graceOptions.ts)
 */

/** 옮길 수 있는 주법 (창이 이 순서로 보인다) */
export const GP_CONVERTS = ["bend", "slide", "hammer", "harmonic", "palmMute", "staccato", "ghost", "grace", "trill", "tremolo", "accent"] as const;
export type GpConvert = (typeof GP_CONVERTS)[number];

export interface GpTechniqueResult {
  /** 옮긴 주법. GpMark.id와 같은 이름: 음의 주법은 "RawTech.id:종류", 꾸밈음은 RawGrace.id */
  readonly placed: ReadonlySet<string>;
  /** 반음보다 좁아 옮기지 못한 벤딩 수 */
  readonly narrowBends: number;
  /** 음색 경계를 &로 넘는 곳 수와 샘플 끝에 닿아 일찍 끊길 수 있는 사슬 수 (벤딩·슬라이드 창과 같은 알림) */
  readonly zoneCrossings: number;
  /** 그 가운데 게임에서 틀린 높이로 난다고 잰 곳 수 (tie-crossing.ts) */
  readonly zoneWrong: number;
  readonly sampleCut: number;
}

type Sources = ReadonlyMap<string, GridNote>;
const end = (n: { readonly start: Rat; readonly dur: Rat }) => add(n.start, n.dur);

/** 악센트·마르카토로 올리는 세기 (MusicXML 가져오기와 같다) */
const ACCENT = { normal: 16, heavy: 32 } as const;

/** 악센트를 세기에 더한 파트. 화음 압축과 화음 감쇠가 올린 세기를 보도록 곡을 만들기 전에 건다 */
export function accentParts(parts: readonly MidiPart[]): MidiPart[] {
  return parts.map((p) => ({
    ...p,
    notes: p.notes.map((n) => (n.tech?.accent ? { ...n, velocity: Math.min(127, n.velocity + ACCENT[n.tech.accent]) } : n)),
  }));
}

/** 벤딩 창이 받는 머무는 길이·내리는 자리 */
const HOLDS: readonly (readonly [string, Rat])[] = [
  ["32", rat(1, 32)],
  ["16", rat(1, 16)],
  ["16.", rat(3, 32)],
  ["8", rat(1, 8)],
  ["8.", rat(3, 16)],
  ["4", rat(1, 4)],
  ["4.", rat(3, 8)],
  ["2", rat(1, 2)],
];
const RELEASES: readonly (readonly [string, Rat])[] = [
  ["1/3", rat(1, 3)],
  ["1/2", rat(1, 2)],
  ["2/3", rat(2, 3)],
];
const nearest = (list: readonly (readonly [string, Rat])[], x: number) =>
  list.reduce((best, e) => (Math.abs(toFloat(e[1]) - x) < Math.abs(toFloat(best[1]) - x) ? e : best));

export interface GpBendShape {
  readonly shape: BendShape;
  readonly semitones: number;
  /** 올리기 시작·다 올린 자리·내리기 시작 (음 시작부터, 온음표 단위) */
  readonly riseFrom: number;
  readonly riseTo: number;
  readonly fallFrom: number;
}

/**
 * 벤딩 곡선이 앱의 세 모양 가운데 무엇인지. narrow: 반음보다 좁음, other: 올린 채 머물기, 두 번 올리기, 반음 사이(1.5 등), 다 내리지 않음.
 * 타브의 벤딩은 반음 단위로 적으므로 가까운 반음과 0.25 넘게 다르면 옮기지 않는다 (다른 높이로 바꾸지 않게)
 */
export function bendShapeOf(curve: NonNullable<RawTech["bend"]>): GpBendShape | "narrow" | "other" {
  const peak = Math.max(...curve.map((p) => p.semitones));
  if (peak < 0.75) return "narrow";
  const semitones = Math.round(peak);
  if (semitones > 4 || Math.abs(peak - semitones) > 0.25) return "other";
  const atPeak = (v: number) => Math.abs(v - peak) < 0.1;
  const atBase = (v: number) => Math.abs(v) < 0.1;
  const first = curve.findIndex((p) => atPeak(p.semitones));
  let last = first;
  while (last + 1 < curve.length && atPeak(curve[last + 1]!.semitones)) last++;
  // 꼭대기 앞은 오르기만, 뒤는 내리기만 해야 한 번 올리고 내린 모양이다
  const climbs = (from: number, to: number, sign: number) => curve.slice(from, to + 1).every((p, i, a) => i === 0 || sign * (p.semitones - a[i - 1]!.semitones) >= -0.01);
  if (!climbs(0, first, 1) || !climbs(last, curve.length - 1, -1)) return "other";
  const base = curve.slice(0, first).filter((p) => atBase(p.semitones)).at(-1);
  const bentAtStart = atPeak(curve[0]!.semitones);
  if (!bentAtStart && !atBase(curve[0]!.semitones)) return "other";
  const tail = curve.at(-1)!.semitones;
  const times = { riseFrom: base?.at ?? 0, riseTo: curve[first]!.at, fallFrom: curve[last]!.at };
  if (atPeak(tail)) return bentAtStart ? "other" : { shape: "up", semitones, ...times };
  if (!atBase(tail)) return "other";
  return { shape: bentAtStart ? "prebend" : "release", semitones, ...times };
}

/** 한 걸음이 이보다 짧게 적힌 벤딩은 빠르게로 (보통은 60 ms, 빠르게는 30 ms) */
const FAST_STEP_MS = 45;
/** 슬라이드: 들어가고 나가는 반음 수. 파일에는 거리가 없다 */
const SLIDE_IN = 2;
const SLIDE_OUT = 4;

interface Change {
  readonly trackId: string;
  readonly notes: readonly Note[];
}
/** 도구가 바꾼 트랙과 남길 기록 */
interface Work {
  readonly changes: readonly Change[];
  readonly tool: MadeTool;
  readonly options: unknown;
}
interface Pick {
  readonly trackId: string;
  readonly note: Note;
}

/**
 * 곡에 차례로 거는 일꾼. 주법 하나마다 만든 기록 하나를 남긴다. 도구와 기록 계산은 곡 전체를 훑으므로, 고른 음 둘레만 든 작은 곡에
 * 걸고 결과를 트랙에 끼워 넣는다 (주법 천 개인 곡에서 2초 넘게 걸리던 것을 줄인다)
 */
class Applier {
  readonly placed = new Set<string>();
  narrowBends = 0;
  zoneCrossings = 0;
  zoneWrong = 0;
  sampleCut = 0;
  private ids = 0;
  private readonly lines: Map<string, Note[]>;
  private readonly made: MadeRecord[] = [];
  constructor(
    private readonly song: Song,
    readonly sources: Sources,
    readonly profile: GameProfile,
  ) {
    this.lines = new Map(song.tracks.map((t) => [t.id, [...t.notes].sort((x, y) => cmp(x.start, y.start))]));
  }

  readonly canWrite = (d: Rat) => canWriteExactly(d, this.profile.length);
  readonly newId = () => `gp${++this.ids}`;
  readonly instrumentOf = (trackId: string) => {
    const t = this.song.tracks.find((x) => x.id === trackId);
    return t ? trackInstrument(this.song, t).canonical : undefined;
  };
  get tempo() {
    return this.song.tempo;
  }
  line(trackId: string): readonly Note[] {
    return this.lines.get(trackId)!;
  }

  /** 그 주법이 적힌 음 (트랙마다 시작 순) */
  tagged(has: (t: RawTech) => unknown): { trackId: string; notes: Note[] }[] {
    return taggedIn([...this.lines].map(([id, notes]) => ({ id, notes })), this.sources, has);
  }

  /** 고른 음 둘레만 든 작은 곡. 앞뒤 세 음과, 거기 걸친 & 사슬 전체 */
  private around(trackId: string, ids: ReadonlySet<string>): [number, number] {
    const line = this.lines.get(trackId)!;
    let lo = line.findIndex((n) => ids.has(n.id));
    let hi = line.length - [...line].reverse().findIndex((n) => ids.has(n.id));
    lo = Math.max(0, lo - 3);
    hi = Math.min(line.length, hi + 3);
    while (lo > 0 && line[lo - 1]!.tie === "next") lo--;
    while (hi < line.length && line[hi - 1]!.tie === "next") hi++;
    return [lo, hi];
  }

  /** 고른 음에 도구를 걸고 기록을 남긴다. run이 undefined를 돌려주면 그대로 둔다 */
  apply(picks: readonly Pick[], run: (song: Song, notes: readonly Note[]) => Work | undefined): boolean {
    const ids = new Set(picks.map((p) => p.note.id));
    const spans = new Map([...new Set(picks.map((p) => p.trackId))].map((id) => [id, this.around(id, ids)] as const));
    const tracks = this.song.tracks.filter((t) => spans.has(t.id)).map((t) => ({ ...t, notes: this.lines.get(t.id)!.slice(...spans.get(t.id)!) }));
    const marks = new Set(tracks.flatMap((t) => t.notes.map((n) => n.made)));
    const small: Song = { ...this.song, tracks, made: this.made.filter((m) => marks.has(m.id)) };
    const work = run(small, tracks.flatMap((t) => t.notes.filter((n) => ids.has(n.id))));
    if (!work) return false;
    const by = new Map(work.changes.map((c) => [c.trackId, c.notes]));
    const next: Song = { ...small, tracks: small.tracks.map((t) => (by.has(t.id) ? { ...t, notes: by.get(t.id)! } : t)) };
    const done = recordMade(small, next, { tool: work.tool, options: work.options, trackId: picks[0]!.trackId, picked: [...ids] });
    const record = done.made?.at(-1);
    // 작은 곡에서 지은 기록 id는 다른 자리의 기록과 겹칠 수 있어 곡 전체에서 쓰지 않은 것으로 바꾼다
    const id = `mk${this.made.length + 1}`;
    if (record) this.made.push({ ...record, id });
    for (const t of done.tracks) {
      const [lo, hi] = spans.get(t.id)!;
      const fresh = t.notes.map((n) => (record && n.made === record.id ? { ...n, made: id } : n)).sort((x, y) => cmp(x.start, y.start));
      this.lines.get(t.id)!.splice(lo, hi - lo, ...fresh);
    }
    return true;
  }

  finish(): Song {
    const tracks = this.song.tracks.map((t) => ({ ...t, notes: this.lines.get(t.id)! }));
    return this.made.length > 0 ? pruneMade({ ...this.song, tracks, made: this.made }) : { ...this.song, tracks };
  }
}

function taggedIn(tracks: readonly { readonly id: string; readonly notes: readonly Note[] }[], sources: Sources, has: (t: RawTech) => unknown): { trackId: string; notes: Note[] }[] {
  return tracks
    .map((t) => ({
      trackId: t.id,
      notes: t.notes.filter((n) => {
        const tech = sources.get(n.id)?.tech;
        return tech && has(tech);
      }),
    }))
    .filter((t) => t.notes.length > 0);
}
const withChanges = (song: Song, changes: readonly Change[]): Song => {
  const by = new Map(changes.map((c) => [c.trackId, c.notes]));
  return changes.length === 0 ? song : { ...song, tracks: song.tracks.map((t) => (by.has(t.id) ? { ...t, notes: by.get(t.id)! } : t)) };
};

/** 새 음을 놓은 타브 줄 (만든 기록에 남긴다) */
const stringsOf = (notes: readonly Note[]) => notes.flatMap((n) => (n.tabString !== undefined ? [[n.id, n.tabString] as const] : []));

/** 하모닉스: 자연(12·7·5·19·24프렛)과 인공(누른 음 +12)만. 나는 높이가 도구의 결과와 다르면 옮기지 않는다 */
function harmonics(song: Song, sources: Sources, profile: GameProfile, placed: Set<string>): Song {
  const techOf = (n: Note) => sources.get(n.id)?.tech;
  let out = song;
  for (const type of ["natural", "artificial"] as const) {
    const fits = (n: Note) => {
      const h = techOf(n)!.harmonic!;
      const up = h.pitch - n.pitch;
      if (type === "artificial") return up === 12;
      return h.fret !== undefined && n.tabString !== undefined && NATURAL_HARMONICS.get(h.fret) === up + h.fret;
    };
    const notes = taggedIn(out.tracks, sources, (t) => t.harmonic?.type === type).flatMap((t) => t.notes.filter(fits));
    if (notes.length === 0) continue;
    const r = planHarmonic(out, notes, {
      type,
      quieter: 0,
      positionOf: (n) => {
        const fret = techOf(n)?.harmonic?.fret;
        return fret === undefined || n.tabString === undefined ? undefined : { string: n.tabString, fret, open: n.pitch - fret };
      },
    }, profile);
    out = withChanges(out, r.changes);
    for (const id of r.ids) placed.add(`${sources.get(id)!.tech!.id}:harmonic`);
  }
  return out;
}

/** 고스트 노트: 주변 보통 음보다 4단계 작게 (고스트 노트 창의 처음 값) */
function ghosts(song: Song, sources: Sources, profile: GameProfile, placed: Set<string>): Song {
  const notes = taggedIn(song.tracks, sources, (t) => t.ghost).flatMap((t) => t.notes);
  if (notes.length === 0) return song;
  const r = planGhost(song, notes, { steps: 4 }, profile);
  for (const id of r.ids) placed.add(`${sources.get(id)!.tech!.id}:ghost`);
  return withChanges(song, r.changes);
}

function bends(a: Applier): void {
  for (const { trackId, notes } of a.tagged((t) => t.bend))
    for (const n of notes) {
      const tech = a.sources.get(n.id)!.tech!;
      const b = bendShapeOf(tech.bend!);
      if (b === "narrow") a.narrowBends++;
      // 하모닉스로 바꾼 음은 벤딩하지 않는다: 벤딩하면 하모닉스 표시가 가리키는 높이가 달라진다
      if (typeof b === "string" || n.lab?.kind === "harmonic") continue;
      const secondsAt = (x: number) => positionToSeconds(a.tempo, add(n.start, rat(Math.round(x * 4096), 4096)));
      const stepMs = ((b.shape === "prebend" ? 0.12 : secondsAt(b.riseTo) - secondsAt(b.riseFrom)) * 1000) / b.semitones;
      const speeds: BendSpeed[] = stepMs < FAST_STEP_MS ? ["fast"] : ["normal", "fast"];
      const hold = b.shape !== "prebend" && b.riseFrom > 1 / 64 ? nearest(HOLDS, b.riseFrom) : undefined;
      const fraction = nearest(RELEASES, b.fallFrom / toFloat(n.dur));
      const early = b.fallFrom < toFloat(n.dur) / 4 && b.fallFrom >= 1 / 48 ? nearest(HOLDS, b.fallFrom) : undefined;
      // 적힌 모양에 가까운 것부터: 음이 짧아 들어가지 않으면 머물기를 빼고, 그래도 안 되면 빠르게
      const tries = speeds.flatMap((speed) => (hold ? [{ speed, hold }, { speed, hold: undefined }] : [{ speed, hold: undefined }]));
      for (const t of tries) {
        const choice = {
          shape: b.shape, semitones: b.semitones, picked: "base", speed: t.speed, step: "32", delayed: !!t.hold, hold: t.hold?.[0] ?? "8",
          releaseAt: b.shape === "up" ? "1/2" : early ? "length" : fraction[0], releaseLength: early?.[0] ?? "8", zones: "keep",
        };
        const done = a.apply([{ trackId, note: n }], (song, notes) => {
          const r = planBends(song, notes, {
            shape: b.shape,
            semitones: b.semitones,
            picked: "base",
            speed: t.speed,
            ...(t.hold ? { hold: t.hold[1] } : {}),
            release: early ? { length: early[1] } : { fraction: fraction[1] },
            zones: "keep",
            instrumentOf: a.instrumentOf,
            canWrite: a.canWrite,
          }, a.profile, a.newId);
          if (r.made === 0) return undefined;
          a.zoneCrossings += r.zoneCrossings;
          a.zoneWrong += r.zoneWrong;
          a.sampleCut += r.sampleCut;
          return { changes: r.changes, tool: "bend", options: { choice, strings: stringsOf(notes), excluded: [] } };
        });
        if (!done) continue;
        a.placed.add(`${tech.id}:bend`);
        break;
      }
    }
}

/** 같은 줄의 다음 음 (슬라이드·해머링이 이을 음). 같은 트랙에서 바로 이어 붙어 있어야 한다 */
function targetOf(a: Applier, trackId: string, n: Note): Note | undefined {
  const from = a.sources.get(n.id);
  if (!from?.tech?.nextAt) return undefined;
  const line = a.line(trackId);
  const next = line[line.findIndex((x) => x.id === n.id) + 1];
  const to = next && a.sources.get(next.id);
  return to && cmp(to.start, from.tech.nextAt) === 0 && to.part === from.part && to.string === from.string && cmp(end(n), next.start) === 0 ? next : undefined;
}

interface SlideHow {
  readonly kind: "between" | "in" | "out" | "both";
  readonly path: "chromatic" | "direct";
  readonly direction: "down" | "up";
  readonly semitones: number;
  readonly outDirection: "down" | "up";
  readonly outSemitones: number;
}

/** 슬라이드 창과 같은 계산을 처음 값(16분음표 길이, 음색 바뀌는 곳에서 끊기)으로 건다. from: 미끄러지는 음, to: 이을 음 */
function slide(a: Applier, trackId: string, from: Note, to: Note | undefined, how: SlideHow): boolean {
  const picks = [from, ...(to ? [to] : [])].map((note) => ({ trackId, note }));
  return a.apply(picks, (song, notes) => {
    const r = planSlide(song, trackId, notes, {
      kind: how.kind,
      path: how.path,
      direction: how.direction,
      semitones: how.semitones,
      length: rat(1, 16),
      ...(how.kind === "both" ? { out: { direction: how.outDirection, semitones: how.outSemitones, length: rat(1, 16) } } : {}),
      timing: "on",
      breakAtZones: true,
      instrument: a.instrumentOf(trackId) ?? "",
      canWrite: a.canWrite,
    }, a.profile, a.newId);
    if (r.made === 0 || !r.notes) return undefined;
    a.sampleCut += r.sampleCut;
    const choice = { ...how, length: "16", outLength: "16", timing: "on", breakAtZones: true, step: "auto" };
    return { changes: [{ trackId, notes: r.notes }], tool: "slide", options: { choice, strings: stringsOf([from]), excluded: [] } };
  });
}

/** 슬라이드와 해머링·풀링을 시작 순으로 (해머링한 음에서 다시 미끄러지는 것처럼 이어 쓴 것을 차례로 잇는다) */
function slides(a: Applier, on: ReadonlySet<GpConvert>): void {
  for (const { trackId, notes } of a.tagged((t) => (on.has("slide") && (t.slideIn || t.slideOut)) || (on.has("hammer") && t.hammer)))
    for (const { id } of notes) {
      const fresh = () => a.line(trackId).find((n) => n.id === id)!;
      const tech = a.sources.get(id)!.tech!;
      const between = (path: "chromatic" | "direct") => {
        const n = fresh();
        const to = targetOf(a, trackId, n);
        return !!to && slide(a, trackId, n, to, { kind: "between", path, direction: "down", semitones: 2, outDirection: "down", outSemitones: 2 });
      };
      if (on.has("hammer") && tech.hammer && between("direct")) a.placed.add(`${tech.id}:hammer`);
      if (!on.has("slide") || !(tech.slideIn || tech.slideOut)) continue;
      const done = tech.slideOut === "next" && between("chromatic");
      const n = fresh();
      // 내려가는 슬라이드는 짚은 프렛보다 멀리 갈 수 없다 (개방현이면 옮기지 않는다)
      const fret = tech.fret;
      const reach = (direction: "down" | "up", want: number) => (direction === "down" && fret !== undefined ? Math.min(want, fret) : want);
      const inward = tech.slideIn === undefined ? undefined : tech.slideIn === "below" ? ("down" as const) : ("up" as const);
      const outward = tech.slideOut === "up" ? ("up" as const) : tech.slideOut === "down" ? ("down" as const) : undefined;
      const semitones = inward ? reach(inward, SLIDE_IN) : 0;
      const outSemitones = outward ? reach(outward, SLIDE_OUT) : 0;
      let edge = false;
      if (semitones > 0 && outSemitones > 0) edge = slide(a, trackId, n, undefined, { kind: "both", path: "chromatic", direction: inward!, semitones, outDirection: outward!, outSemitones });
      else if (semitones > 0) edge = slide(a, trackId, n, undefined, { kind: "in", path: "chromatic", direction: inward!, semitones, outDirection: "down", outSemitones: 2 });
      else if (outSemitones > 0) edge = slide(a, trackId, n, undefined, { kind: "out", path: "chromatic", direction: outward!, semitones: outSemitones, outDirection: "down", outSemitones: 2 });
      // 한 음에 들어가기와 다음 음으로가 함께 적혀 있으면 둘 다 되어야 옮긴 것으로 센다 (남은 것을 알리게)
      if (tech.slideOut === "next" ? done && (!inward || edge) : edge && (!outward || outSemitones > 0) && (!inward || semitones > 0)) a.placed.add(`${tech.id}:slide`);
    }
}

const TRILL_LENGTHS: readonly (readonly [string, Rat])[] = [64, 48, 32, 24, 16, 12, 8].map((n) => [String(n), rat(1, n)] as const);

/** 트릴·트레몰로 피킹. 한 연주자가 함께 되풀이하는 화음은 한 번에 건다 (화음이면 더 작게 치는 자동 낮추기가 맞게) */
function trills(a: Applier, song: Song, kind: "trill" | "tremolo"): void {
  const playerOf = new Map(song.tracks.map((t) => [t.id, t.playerId]));
  const groups = new Map<string, { picks: Pick[]; offset: number; written: number }>();
  for (const { trackId, notes } of a.tagged((t) => t[kind]))
    for (const n of notes) {
      const from = a.sources.get(n.id)!;
      const written = kind === "trill" ? from.tech!.trill!.length : from.tech!.tremolo!;
      const offset = kind === "trill" ? from.tech!.trill!.pitch - from.pitch : 2;
      if (offset === 0 || Math.abs(offset) > 12) continue;
      const key = `${playerOf.get(trackId)}|${n.start.n}/${n.start.d}|${n.dur.n}/${n.dur.d}|${offset}|${written}`;
      const g = groups.get(key) ?? { picks: [], offset, written };
      groups.set(key, g);
      g.picks.push({ trackId, note: n });
    }
  for (const { picks, offset, written } of groups.values()) {
    const first = nearest(TRILL_LENGTHS, 1 / written);
    // 적힌 빠르기로 나눌 수 없으면(가장 짧은 길이보다 짧은 끝 토막 등) 한 단계씩 느리게
    for (const [name, length] of TRILL_LENGTHS.slice(TRILL_LENGTHS.indexOf(first))) {
      const choice = {
        kind, offset, length: name, startOther: false, endOnMain: false, tie: false, volumePattern: "same", volumeDepth: 5, volumeLower: "auto",
        staccato: false, shape: "alternate", endPart: 2, restrike: 0,
      };
      const done = a.apply(picks, (small, notes) => {
        const r = planTrill(small, notes, {
          kind,
          offset,
          length,
          startOther: false,
          endOnMain: false,
          tie: false,
          volume: { pattern: "same", depth: 5, lower: "auto" },
          canWrite: a.canWrite,
          instrumentOf: a.instrumentOf,
        }, a.profile, a.newId);
        // 화음 음 가운데 하나라도 안 되면 더 느린 길이로 함께
        return r.made === notes.length ? { changes: r.changes, tool: "trill", options: { choice, strings: stringsOf(notes), excluded: [] } } : undefined;
      });
      if (!done) continue;
      for (const p of picks) a.placed.add(`${a.sources.get(p.note.id)!.tech!.id}:${kind}`);
      break;
    }
  }
}

/** 팜 뮤트·스타카토를 절반 길이로. 트랙에서 이어진 음은 기록 하나로 묶는다 (한 악구를 한 번에 되돌리게) */
function gates(a: Applier, on: ReadonlySet<GpConvert>): void {
  const kinds = (["palmMute", "staccato"] as const).filter((k) => on.has(k));
  for (const { trackId } of a.tagged((t) => kinds.some((k) => t[k]))) {
    const { sorted, isHeld } = trackIndex(a.line(trackId));
    const runs: Note[][] = [];
    let open = false;
    for (const n of sorted) {
      const tech = a.sources.get(n.id)?.tech;
      // 벤딩·슬라이드·해머링으로 이은 음은 끊지 않는다 (사슬의 마지막 음이 잘린다)
      const take = !!tech && kinds.some((k) => tech[k]) && n.tie !== "next" && !isHeld(n);
      if (!take) {
        open = false;
        continue;
      }
      if (open) runs.at(-1)!.push(n);
      else runs.push([n]);
      open = true;
    }
    const choice = { mode: "ratio", percent: 50, fixed: "32", scope: "all", ghost: false, ghostSteps: 4 };
    for (const run of runs)
      a.apply(run.map((note) => ({ trackId, note })), (song, notes) => {
        const r = planGate(song, notes, { length: { kind: "ratio", percent: 50 }, scope: "all", canWrite: a.canWrite }, a.profile);
        for (const id of r.ids) {
          const tech = a.sources.get(id)?.tech;
          for (const k of kinds) if (tech?.[k]) a.placed.add(`${tech.id}:${k}`);
        }
        return r.made > 0 ? { changes: r.changes, tool: "gate", options: { choice } } : undefined;
      });
  }
}

/** 고른 주법을 곡에 건다. sources: 곡의 음 id → 그 음이 된 악보 음 (모든 음) */
export function applyTechniques(song: Song, sources: Sources, techniques: readonly GpConvert[], profile: GameProfile): { song: Song; result: GpTechniqueResult } {
  const on = new Set(techniques);
  const placed = new Set<string>();
  let out = song;
  if (on.has("harmonic")) out = harmonics(out, sources, profile, placed);
  if (on.has("ghost")) out = ghosts(out, sources, profile, placed);
  const a = new Applier(out, sources, profile);
  // 악센트는 세기로 이미 들어가 있다 (accentParts). 압축에서 빠지지 않은 음만 센다
  if (on.has("accent")) for (const t of a.tagged((x) => x.accent)) for (const n of t.notes) placed.add(`${sources.get(n.id)!.tech!.id}:accent`);
  if (on.has("bend")) bends(a);
  if (on.has("slide") || on.has("hammer")) slides(a, on);
  if (on.has("trill")) trills(a, out, "trill");
  if (on.has("tremolo")) trills(a, out, "tremolo");
  if (on.has("palmMute") || on.has("staccato")) gates(a, on);
  out = a.finish();
  for (const id of a.placed) placed.add(id);
  if (on.has("grace")) {
    const g = applyGraces(out, sources, profile, { keepTies: true });
    out = g.song;
    for (const id of g.placed) placed.add(id);
  }
  return { song: out, result: { placed, narrowBends: a.narrowBends, zoneCrossings: a.zoneCrossings, zoneWrong: a.zoneWrong, sampleCut: a.sampleCut } };
}
