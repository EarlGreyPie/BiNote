import { describe, expect, it } from "vitest";
import {
  add,
  emptySong,
  fuseSounds,
  MOBILE_PROFILE,
  planArpeggio,
  planBends,
  planGate,
  planGhost,
  planGrace,
  planHarmonic,
  planLabClear,
  planSlides,
  planTrill,
  rat,
  recordMade,
  restoreMade,
  soundsOf,
  type FusedSounds,
  type MadeNotes,
  type Note,
  type Rat,
  type Song,
} from "../src/index.js";

/** 1/192 칸 가운데 1/64 이상만 쓸 수 있는 길이로 본다 (gate.test.ts와 같음) */
const canWrite = (r: Rat) => r.n === 0 || ((r.n * 192) % r.d === 0 && (r.n * 64) / r.d >= 1);

const note = (id: string, start: Rat, dur: Rat, pitch: number, extra: Partial<Note> = {}): Note => ({ id, start, dur, pitch, vol: 10, tie: "none", ...extra });

function songOf(...tracks: Note[][]): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "p", instrument: { canonical: "folk-guitar" } }],
    tracks: tracks.map((notes, i) => ({ id: `t${i + 1}`, playerId: "p1", name: "t", color: "", role: "free" as const, mute: false, solo: false, notes, spelling: {} })),
  };
}

/** 8분음표 단위로 적은 선율. ties는 음마다 나눌 조각 길이 (한 음이면 하나) */
interface Tone {
  readonly pitch: number;
  readonly pieces: readonly number[];
  readonly vol: number;
  /** 다음 음으로 & (높이가 다르면 슬러) */
  readonly slur?: boolean;
  readonly rest?: number;
}
function melody(prefix: string, tones: readonly Tone[], split: boolean): Note[] {
  const out: Note[] = [];
  let at = rat(0);
  tones.forEach((x, i) => {
    const pieces = split ? x.pieces : [x.pieces.reduce((a, b) => a + b, 0)];
    pieces.forEach((len, k) => {
      const last = k === pieces.length - 1;
      out.push(note(k === 0 ? `${prefix}${i}` : `${prefix}${i}.${k}`, at, rat(len, 8), x.pitch, { vol: k === 0 ? x.vol : 3, tie: !last || x.slur ? "next" : "none" }));
      at = add(at, rat(len, 8));
    });
    if (x.rest) at = add(at, rat(x.rest, 8));
  });
  return out;
}

/** 들리는 소리: 이은 조각을 붙여 적는다 (뒤 조각의 v는 나지 않으므로 이어 받은 음은 v를 적지 않는다) */
function heard(song: Song): string[][] {
  return fuseSounds(song, []).song.tracks.map((t) => {
    let held = false;
    return [...t.notes]
      .sort((a, b) => a.start.n / a.start.d - b.start.n / b.start.d)
      .map((n) => {
        const s = `${n.pitch}@${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}${held ? "" : `v${n.vol}`}${n.tie === "next" ? "&" : ""}`;
        held = n.tie === "next";
        return s;
      });
  });
}

type Tool = (song: Song, picked: readonly Note[], newId: () => string) => { readonly changes: readonly MadeNotes[]; readonly newTracks?: readonly (readonly Note[])[]; readonly ids?: readonly string[]; readonly chain?: readonly string[] };
const instrumentOf = () => "folk-guitar";
const TOOLS: Record<string, Tool> = {
  "슬라이드 들어가기": (s, p, id) => planSlides(s, p, { kind: "in", path: "chromatic", direction: "down", semitones: 2, length: rat(1, 16), instrumentOf, canWrite }, MOBILE_PROFILE, id),
  "슬라이드 사이": (s, p, id) => planSlides(s, p, { kind: "between", path: "chromatic", direction: "down", semitones: 2, length: rat(1, 16), instrumentOf, canWrite }, MOBILE_PROFILE, id),
  꾸밈음: (s, p, id) => planGrace(s, p, { offsets: [2], length: rat(1, 32), timing: "on", tie: false, canWrite, instrumentOf }, MOBILE_PROFILE, id),
  "꾸밈음 박 앞": (s, p, id) => planGrace(s, p, { offsets: [-1, 2], length: rat(1, 32), timing: "before", tie: true, canWrite, instrumentOf }, MOBILE_PROFILE, id),
  트릴: (s, p, id) => planTrill(s, p, { kind: "trill", offset: 2, length: rat(1, 16), startOther: false, endOnMain: true, tie: false, canWrite, instrumentOf }, MOBILE_PROFILE, id),
  트레몰로: (s, p, id) => planTrill(s, p, { kind: "tremolo", offset: 0, length: rat(1, 16), startOther: false, endOnMain: true, tie: false, canWrite, instrumentOf }, MOBILE_PROFILE, id),
  "짧게 끊기": (s, p) => planGate(s, p, { length: { kind: "ratio", percent: 60 }, scope: "all", canWrite }, MOBILE_PROFILE),
  "짧게 끊고 작게": (s, p) => planGate(s, p, { length: { kind: "fixed", value: rat(1, 16) }, scope: "phraseEnd", ghostSteps: 3, canWrite }, MOBILE_PROFILE),
  벤딩: (s, p, id) => planBends(s, p, { shape: "up", semitones: 2, picked: "bent", speed: rat(1, 32), release: { fraction: rat(1, 4) }, zones: "keep", instrumentOf, canWrite }, MOBILE_PROFILE, id),
  "고스트 노트": (s, p) => planGhost(s, p, { steps: 4 }, MOBILE_PROFILE),
  하모닉스: (s, p) => planHarmonic(s, p, { type: "artificial", quieter: 2 }, MOBILE_PROFILE),
  "아르페지오 펼치기": (s, p, id) => planArpeggio(s, "t1", p, { source: "together", chord: "major", style: "spread", order: "up", step: rat(1, 16), octaves: 1, repeat: true, clearChordTracks: true, range: { low: 0, high: 127 }, maxTracks: 6 }, id),
  "아르페지오 굴려 치기": (s, p, id) => planArpeggio(s, "t1", p, { source: "together", chord: "major", style: "roll", order: "up", step: rat(1, 32), octaves: 1, repeat: false, clearChordTracks: true, range: { low: 0, high: 127 }, maxTracks: 6 }, id),
};

/** 앱이 도구를 쓰는 길과 같다: 붙인 곡에서 계산하고 결과를 조각으로 돌려 넣는다 */
function apply(song: Song, picked: readonly Note[], tool: Tool): { song: Song; ids: string[]; fused: FusedSounds; changed: number } {
  const fused = fuseSounds(song, picked);
  let k = 0;
  // 숨은 조각과 같은 id를 짓는 가장 나쁜 경우를 함께 본다
  const r = tool(fused.song, fused.picked, () => (k++ === 0 ? "a0.1" : `new${k}`));
  const changes = new Map(fused.changes(r.changes).map((c) => [c.trackId, c.notes]));
  const more = (r.newTracks ?? []).map((n) => fused.notes(n));
  const tracks = song.tracks.map((t) => (changes.has(t.id) ? { ...t, notes: changes.get(t.id)! } : t));
  more.forEach((notes, i) => tracks.push({ ...song.tracks[0]!, id: `x${i}`, notes }));
  return { song: { ...song, tracks }, ids: fused.ids(r.ids ?? r.chain ?? []), fused, changed: r.changes.length };
}
const allNotes = (s: Song) => s.tracks.flatMap((t) => t.notes);
const byIds = (s: Song, ids: ReadonlySet<string>) => allNotes(s).filter((n) => ids.has(n.id));

describe("한 소리", () => {
  it("같은 높이로 맞닿은 & 조각만 한 소리다 (높이가 다른 &, 떨어진 &, 그냥 붙은 음은 따로)", () => {
    const notes = [
      note("a", rat(0), rat(1, 4), 60, { tie: "next" }),
      note("b", rat(1, 4), rat(1, 4), 60, { tie: "next" }),
      note("c", rat(1, 2), rat(1, 4), 62, { tie: "next" }),
      note("d", rat(3, 4), rat(1, 4), 62),
      note("e", rat(1), rat(1, 4), 62, { tie: "next" }),
      note("f", rat(3, 2), rat(1, 4), 62),
    ];
    expect(soundsOf(notes).map((s) => s.map((n) => n.id).join(""))).toEqual(["ab", "cd", "e", "f"]);
    const f = fuseSounds(songOf(notes), [notes[1]!, notes[5]!]);
    expect(f.song.tracks[0]!.notes.map((n) => `${n.id}${n.dur.n}/${n.dur.d}${n.tie}`)).toEqual(["a1/2next", "c1/2none", "e1/4next", "f1/4none"]);
    expect([f.picked.map((n) => n.id), f.joined]).toEqual([["a", "f"], 2]);
  });

  it("이은 조각이 없으면 곡도 음 목록도 그대로, 거듭 불러도 같은 음 객체", () => {
    const plain = songOf([note("a", rat(0), rat(1, 4), 60)], [note("b", rat(0), rat(1, 4), 64, { tie: "next" }), note("c", rat(1, 4), rat(1, 4), 65)]);
    expect(fuseSounds(plain, plain.tracks[0]!.notes).song).toBe(plain);
    const tied = songOf([note("a", rat(0), rat(1, 4), 60, { tie: "next" }), note("b", rat(1, 4), rat(1, 4), 60)], [note("z", rat(0), rat(1), 48)]);
    const [x, y] = [fuseSounds(tied, []), fuseSounds(tied, [])];
    expect(x.song.tracks[1]).toBe(tied.tracks[1]);
    expect(x.song.tracks[0]!.notes[0]).toBe(y.song.tracks[0]!.notes[0]);
  });

  it("손대지 않은 소리는 조각으로, 표시만 바뀐 소리는 조각마다 표시를 입혀 돌려준다", () => {
    const s = songOf([note("a", rat(0), rat(1, 4), 60, { tie: "next" }), note("b", rat(1, 4), rat(1, 4), 60, { vol: 5 }), note("c", rat(1, 2), rat(1, 4), 60, { tie: "next" }), note("d", rat(3, 4), rat(1, 4), 60)]);
    const f = fuseSounds(s, [s.tracks[0]!.notes[3]!]);
    const [, c] = f.song.tracks[0]!.notes;
    const out = f.changes([{ trackId: "t1", notes: [{ ...f.song.tracks[0]!.notes[0]! }, { ...c!, vol: 7, tie: "next" }] }])[0]!.notes;
    expect(out.slice(0, 2)).toEqual(s.tracks[0]!.notes.slice(0, 2));
    expect(out.slice(2).map((n) => [n.id, n.vol, n.tie])).toEqual([["c", 7, "next"], ["d", 7, "next"]]);
    expect(f.ids(["c"])).toEqual(["c", "d"]);
  });
});

describe("도구 결과는 긴 음 하나였을 때와 같다", () => {
  const front: Tone = { pitch: 62, pieces: [2], vol: 12 };
  const back: Tone = { pitch: 65, pieces: [2], vol: 9 };
  for (const [name, tool] of Object.entries(TOOLS))
    it(name, () => {
      // c1 = c2&c2 = c4&c4&c2. 어느 조각을 골라도 같다
      const build = (pieces: readonly number[]) => songOf(melody("a", [front, { pitch: 60, pieces, vol: 10 }, back], true), melody("b", [front, { pitch: 64, pieces, vol: 10 }, back], true));
      const pick = (s: Song, k: number) => s.tracks.flatMap((t) => [t.notes[1 + k]!, t.notes[t.notes.length - 1]!]);
      const one = build([8]);
      const want = apply(one, pick(one, 0), tool);
      expect(want.changed).toBeGreaterThan(0);
      for (const pieces of [[4, 4], [2, 2, 4]])
        pieces.forEach((_, k) => {
          const s = build(pieces);
          const got = apply(s, pick(s, k), tool);
          expect(heard(got.song), `${pieces} ${k}`).toEqual(heard(want.song));
        });
    });

  it("고스트 노트를 풀면 조각으로 적은 처음 소리로 돌아간다", () => {
    const s = songOf(melody("a", [front, { pitch: 60, pieces: [4, 4], vol: 10 }, back], true));
    const ghost = apply(s, [s.tracks[0]!.notes[2]!], TOOLS["고스트 노트"]!).song;
    expect(heard(ghost)).not.toEqual(heard(s));
    expect(ghost.tracks[0]!.notes).toHaveLength(4);
    expect(heard(apply(ghost, [ghost.tracks[0]!.notes[2]!], (x, p) => planLabClear(x, p)).song)).toEqual(heard(s));
  });

  it("무작위 곡 300개: 소리가 같고, id가 겹치지 않고, 알려 준 id가 모두 곡에 있고, 되돌리면 조각까지 원래대로", () => {
    let seed = 20261222;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    let worked = 0;
    let joined = 0;
    for (let i = 0; i < 300; i++) {
      const tones = (base: number): Tone[] =>
        Array.from({ length: 3 + rnd(5) }, () => ({ pitch: base + rnd(6), pieces: Array.from({ length: 1 + rnd(3) }, () => 1 + rnd(4)), vol: 6 + rnd(9), slur: rnd(4) === 0, rest: rnd(3) === 0 ? 1 : 0 })).map((x, k, all) =>
          // 끝 음의 &, 쉼표 앞 &, 같은 높이로 이어지는 &는 만들지 않는다 (음 하나하나를 견줄 수 있게)
          x.slur && (x.rest || !all[k + 1] || all[k + 1]!.pitch === x.pitch) ? { ...x, slur: false } : x,
        );
      const [a, b] = [tones(60), tones(55)];
      const single = songOf(melody("a", a, false), melody("b", b, false));
      const tied = songOf(melody("a", a, true), melody("b", b, true));
      expect(heard(tied)).toEqual(heard(single));
      // 소리마다 조각 하나를 아무거나 고른다
      const heads = allNotes(single).filter(() => rnd(2) === 0).map((n) => n.id);
      if (heads.length === 0) continue;
      const some = heads.map((h) => {
        const own = allNotes(tied).filter((n) => n.id === h || n.id.startsWith(`${h}.`));
        return own[rnd(own.length)]!;
      });
      const [name, tool] = Object.entries(TOOLS)[i % Object.keys(TOOLS).length]!;
      const want = apply(single, byIds(single, new Set(heads)), tool);
      const got = apply(tied, some, tool);
      expect(heard(got.song), `${i} ${name}`).toEqual(heard(want.song));
      joined += got.fused.joined;
      const ids = allNotes(got.song).map((n) => n.id);
      expect(new Set(ids).size, `${i} ${name} id`).toBe(ids.length);
      for (const id of got.ids) expect(ids, `${i} ${name}`).toContain(id);
      // 바뀌지 않은 소리의 조각은 그대로 남는다
      if (got.changed === 0) expect(got.song.tracks).toEqual(tied.tracks);
      const made = recordMade(tied, got.song, { tool: "gate", options: {}, picked: some.map((n) => n.id) });
      if (made === got.song) continue;
      worked++;
      const back = restoreMade(made, [made.made!.at(-1)!.id]);
      if (!back.ok) throw new Error(`${i} ${name} ${back.reason}`);
      const changes = new Map(back.changes.map((c) => [c.trackId, c.notes]));
      expect(tied.tracks.map((t) => changes.get(t.id) ?? t.notes), `${i} ${name} 되돌리기`).toEqual(tied.tracks.map((t) => t.notes));
    }
    expect(worked).toBeGreaterThan(150);
    expect(joined).toBeGreaterThan(300);
  });
});
