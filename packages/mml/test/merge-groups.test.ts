import { describe, expect, it } from "vitest";
import {
  add,
  cmp,
  emptySong,
  MOBILE_PROFILE,
  planArpeggio,
  planGrace,
  planLegato,
  planTrill,
  rat,
  recordMade,
  restoreMade,
  sub,
  techniqueGroups,
  tieChains,
  type ArpOptions,
  type GraceOptions,
  type MadeTool,
  type Note,
  type Rat,
  type Song,
  type TrillOptions,
} from "@mmlce/core";
import { mergeTracksResult, parseTrackText, planTrackMerge, type MergeTracksOptions, type MergeTracksResult } from "../src/index.js";

/** 트랙마다 MML 글로 적은 합성 곡 (피아노 한 악보) */
function song(tracks: Record<string, string>): Song {
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks: Object.entries(tracks).map(([id, text]) => ({ id, playerId: "p1", name: id, color: "#000", role: "free" as const, mute: false, solo: false, notes: parseTrackText(id, { text }).notes, spelling: {} })),
  };
}
const canWrite = (r: Rat) => (r.n * 192) % r.d === 0 && cmp(r, rat(1, 64)) >= 0;
let seq = 0;
const newId = () => `x${++seq}`;
const notesOf = (s: Song, ...ids: string[]) => s.tracks.filter((t) => ids.includes(t.id)).flatMap((t) => t.notes);
function made(s: Song, tool: MadeTool, choice: object, changes: readonly { readonly trackId: string; readonly notes: readonly Note[] }[]): Song {
  const next = { ...s, tracks: s.tracks.map((t) => ({ ...t, notes: [...(changes.find((c) => c.trackId === t.id)?.notes ?? t.notes)] })) };
  return recordMade(s, next, { tool, options: { choice, excluded: [] }, picked: [] });
}
function roll(s: Song, first: string, options: Partial<ArpOptions> = {}): Song {
  const o: ArpOptions = { source: "together", chord: "major", style: "roll", order: "up", step: rat(1, 32), octaves: 1, repeat: false, clearChordTracks: false, range: { low: 0, high: 127 }, maxTracks: 6, ...options };
  return made(s, "arpeggio", { style: o.style, order: o.order, fold: 0 }, planArpeggio(s, first, notesOf(s, first), o, newId).changes);
}
function grace(s: Song, picked: readonly Note[], options: Partial<GraceOptions> = {}): Song {
  const o: GraceOptions = { offsets: [-2, -1], length: rat(1, 64), timing: "on", tie: false, canWrite, ...options };
  return made(s, "grace", { offsets: o.offsets }, planGrace(s, picked, o, MOBILE_PROFILE, newId).changes);
}
function trill(s: Song, picked: readonly Note[], options: Partial<TrillOptions> = {}): Song {
  const o: TrillOptions = { kind: "trill", offset: 2, length: rat(1, 32), startOther: false, endOnMain: false, tie: false, canWrite, ...options };
  return made(s, "trill", { kind: o.kind, offset: o.offset, tie: o.tie }, planTrill(s, picked, o, MOBILE_PROFILE, newId).changes);
}

const base = { level: 3, choose: "score", groups: true } as const;
function merge(s: Song, remove: string, options: Partial<MergeTracksOptions> = {}): MergeTracksResult {
  const r = mergeTracksResult(s, MOBILE_PROFILE, { ...base, remove: [remove], keep: s.tracks.map((t) => t.id).filter((id) => id !== remove), ...options });
  // 게임 출력까지 다시 읽어 받아들인 결과만 본다
  expect(r.kept).toBeUndefined();
  return r;
}
const pitches = (list: readonly { readonly note: Note }[]) => list.map((d) => d.note.pitch).sort((a, b) => a - b);
const text = (r: Rat) => `${r.n}/${r.d}`;
const starts = (s: Song) => s.tracks.flatMap((t) => t.notes.map((n) => `${n.pitch}@${text(n.start)}-${text(add(n.start, n.dur))}`)).sort();
/** 소리가 시작하는 자리 (& 뒤 조각은 뺀다) */
function onsets(s: Song): { at: string; pitch: number; end: string }[] {
  return s.tracks
    .flatMap((t) => tieChains(t.notes))
    .sort((a, b) => cmp(a[0]!.start, b[0]!.start))
    .map((c) => ({ at: text(c[0]!.start), pitch: c[0]!.pitch, end: text(add(c.at(-1)!.start, c.at(-1)!.dur)) }));
}
const hows = (r: MergeTracksResult) => r.techniques!.changes.map((c) => `${c.kind}:${c.how}`);

/** 2분음표 4음 화음 (도 솔 미 도) */
const chord = { bass: "o3 c2", low: "o3 g2", high: "o4 e2", top: "o5 c2" };

describe("굴린 화음", () => {
  for (const order of ["up", "down"] as const)
    for (const remove of ["bass", "low", "top"]) {
      it(`${order === "up" ? "위로" : "아래로"} 굴린 4음에서 ${remove} 트랙을 비워도 맨 위와 맨 아래 음이 남는다`, () => {
        const s = roll(song(chord), "bass", { order });
        const r = merge(s, remove);
        expect(r.dropped).toHaveLength(1);
        expect([55, 64]).toContain(r.dropped[0]!.note.pitch);
        // 끝 줄이기를 켜면 가운데 음 하나를 접어 넣어 시작음이 모두 남는다
        const folded = merge(s, remove, { trim: true });
        expect(folded.dropped).toEqual([]);
        expect(folded.trimmed).toHaveLength(1);
        expect([55, 64]).toContain(folded.trimmed[0]!.notes[0]!.pitch);
        expect(hows(folded)).toEqual(["roll:tucked"]);
        expect(onsets(folded.song).map(({ at, pitch }) => [at, pitch])).toEqual(onsets(s).map(({ at, pitch }) => [at, pitch]));
      });
    }

  it("음이 빠지면 뒤 음들을 당겨 같은 간격으로 이어지게 하고 끝은 그대로 둔다", () => {
    const s = roll(song(chord), "bass");
    const r = merge(s, "low");
    expect(hows(r)).toEqual(["roll:spaced"]);
    const left = onsets(r.song);
    expect(left.map((n) => n.at)).toEqual(["0/1", "1/32", "1/16"]);
    expect(left.every((n) => n.end === "1/2")).toBe(true);
    expect([left[0]!.pitch, left[2]!.pitch]).toEqual([48, 72]);
  });

  it("앞이 막혀 있으면 간격을 다시 맞추지 않고 그대로 둔다", () => {
    // 맨 위 트랙은 앞 음이 화음 바로 앞까지 울린다. 굴린 뒤 당길 자리를 다른 음이 막게 앞 음을 굴린 자리까지 늘인다
    const s0 = roll(song(chord), "bass");
    const at = notesOf(s0, "top")[0]!.start;
    const s = { ...s0, tracks: s0.tracks.map((t) => (t.id === "top" ? { ...t, notes: [{ id: "block", start: rat(0), dur: at, pitch: 79, vol: 8, tie: "none" as const }, ...t.notes] } : t)) };
    const r = merge(s, "low");
    expect(r.reshaped).toEqual([]);
    expect(hows(r)).toEqual(["roll:part"]);
  });

  it("기록이 없으면 모양으로 알아보고, 간격은 다시 맞추지 않는다", () => {
    const { made: _made, ...plain } = roll(song(chord), "bass");
    const s = { ...plain, tracks: plain.tracks.map((t) => ({ ...t, notes: t.notes.map(({ made: _m, ...n }) => n) })) };
    const r = merge(s, "bass");
    expect([55, 64]).toContain(r.dropped[0]!.note.pitch);
    expect(r.reshaped).toEqual([]);
    expect(hows(r)).toEqual(["roll:part"]);
  });

  it("접어 넣지 못하게 지킨 트랙의 음은 빼지도 줄이지도 당기지도 않는다", () => {
    const s = roll(song(chord), "bass");
    const guard = { low: "guard", high: "guard" } as const;
    const r = merge(s, "top", { trim: true, weights: guard });
    for (const id of ["low", "high"]) expect(r.song.tracks.find((t) => t.id === id)!.notes[0]).toMatchObject({ dur: notesOf(s, id)[0]!.dur });
  });

  it("2단계는 화음 전체에서 겹친 음만 뺀다", () => {
    const r = merge(roll(song(chord), "bass"), "low", { level: 2 });
    expect(r.dropped.every((d) => d.note.pitch === 48 || d.note.pitch === 72)).toBe(true);
  });
});

describe("꾸밈음", () => {
  // 가: 2박째에 본음. 나: 1박만 울린다. 꾸밈음은 본음 앞에서 나와 나의 끝을 막는다
  const before = () => {
    const s = song({ mel: "r4 o5 e4", mid: "o4 e4 r4", bass: "o3 c2" });
    return grace(s, notesOf(s, "mel"), { timing: "before" });
  };

  it("꾸밈음 자리만 막히면 꾸밈음을 떼고 본음만 남긴다: 꾸밈음 때문에 다른 음이 빠지지 않는다", () => {
    const r = merge(before(), "mel");
    expect(pitches(r.dropped)).toEqual([74, 75]);
    expect(hows(r)).toEqual(["grace:main"]);
    expect(r.louder).toEqual([]);
    // 묶음을 끄면 꾸밈음을 넣으려고 긴 음을 뺀다
    expect(pitches(merge(before(), "mel", { groups: false }).dropped).some((p) => p < 70)).toBe(true);
  });

  it("끝 줄이기를 켜면 앞 음 끝을 조금 줄여 꾸밈음까지 통째로 넣는다", () => {
    const r = merge(before(), "mel", { trim: true });
    expect(r.dropped).toEqual([]);
    expect(pitches(r.trimmed.map((t) => ({ note: t.notes[0]! })))).toEqual([64]);
  });

  it("박 위 꾸밈음을 떼면 본음이 제 박 자리에서 시작한다", () => {
    const s0 = song({ mel: "o5 e2", bass: "o3 c1", late: "r2 o4 c2" });
    const s = grace({ ...s0, tracks: s0.tracks.map((t) => (t.id === "bass" ? { ...t, notes: t.notes.map((n) => ({ ...n, start: rat(1, 8), dur: rat(7, 8) })) } : t)) }, notesOf(s0, "mel"));
    const group = techniqueGroups(s, ["mel", "bass"]).groups[0]!;
    expect(group.kind).toBe("grace");
    expect(group.folded).toHaveLength(1);
    expect(text(group.folded![0]!.start)).toBe("0/1");
    expect(text(group.folded![0]!.dur)).toBe("1/2");
  });

  it("본음이 빠지면 꾸밈음도 함께 빠진다", () => {
    const s0 = song({ top: "o5 g2", mid: "o4 e2", bass: "o3 c2" });
    const r = merge(grace(s0, notesOf(s0, "mid")), "mid", { trim: true });
    expect(pitches(r.dropped)).toEqual([62, 63, 64]);
    expect(hows(r)).toEqual(["grace:gone"]);
  });
});

describe("트릴과 트레몰로", () => {
  it("일부만 남기지 않는다: 자리가 없으면 통째로 뺀다", () => {
    const s0 = song({ top: "o5 g4 r4", mid: "o4 e2", bass: "o3 c2" });
    const s = trill(s0, notesOf(s0, "mid"));
    expect(merge(s, "mid", { groups: false }).dropped).toHaveLength(8);
    expect([0, 16]).toContain(merge(s, "mid").dropped.length);
  });

  it("조각을 넣을 수 없고 본음 하나는 다른 음의 끝을 줄여 넣을 수 있으면 본음으로 접는다", () => {
    const s0 = song({ mid: "o4 e2", bass: "o3 c2" });
    const group = techniqueGroups(trill(s0, notesOf(s0, "mid")), ["mid", "bass"]).groups[0]!;
    expect(group.kind).toBe("run");
    expect(group.members).toHaveLength(16);
    expect(group.folded).toEqual([expect.objectContaining({ pitch: 64, start: rat(0), dur: rat(1, 2) })]);
  });

  it("쉬는 자리가 있으면 통째로 옮긴다", () => {
    const s0 = song({ top: "o5 g2 r2", mid: "r2 o4 e2", bass: "o3 c1" });
    const r = merge(trill(s0, notesOf(s0, "mid")), "mid");
    expect(r.dropped).toEqual([]);
    expect(new Set(r.moves.map((m) => m.to))).toEqual(new Set(["top"]));
    expect(r.moved).toBe(16);
  });
});

describe("늘인 음과 울림", () => {
  /** 8분음표 셋을 마디 끝까지 늘인다 */
  const held = () => {
    const s = song({ a: "o4 e8 r8 r2.", b: "o3 c1", mel: "r2 o5 c2" });
    const r = planLegato(s, notesOf(s, "a"), { canWrite, until: () => rat(1) });
    return made(s, "legato", {}, r.changes);
  };

  it("다음 음까지 늘인 음은 원래 길이까지 되돌려 자리를 낸다", () => {
    const s = held();
    expect(text(notesOf(s, "a")[0]!.dur)).toBe("1/1");
    const r = merge(s, "mel", { trim: true, weights: { b: "guard" } });
    expect(r.dropped).toEqual([]);
    expect(r.trimmed).toHaveLength(1);
    expect(text(r.trimmed[0]!.at)).toBe("1/2");
  });

  it("남는 길이가 짧아도 원래 길이 이상이면 된다", () => {
    const s0 = song({ a: "o4 e8 r8 r2.", b: "o3 c1", mel: "r8 o5 c2.." });
    const s = made(s0, "legato", {}, planLegato(s0, notesOf(s0, "a"), { canWrite, until: () => rat(1) }).changes);
    const weights = { b: "guard" } as const;
    expect(merge(s, "mel", { trim: true, weights }).dropped).toEqual([]);
    expect(merge(s, "mel", { trim: true, weights, groups: false }).dropped).toHaveLength(1);
  });

  it("1단계는 소리를 바꾸지 않고, 자리를 막은 늘인 음 수를 알린다", () => {
    const s = held();
    const r = merge(s, "mel", { level: 1 });
    expect(r.song).toBe(s);
    expect(r.techniques!.blocking).toBe(1);
  });

  it("울림 조각을 넣으려고 다른 음을 빼지 않고, 조각이 맨 위여도 먼저 빠진다", () => {
    const s = song({ mel: "o5 v15 e2 v6 e8 v3 e8 v2 e8 v1 e8", bass: "o3 v12 c1", mid: "r2 o4 v12 c4 d4" });
    const r = merge(s, "mid");
    expect(r.dropped.every((d) => d.note.pitch === 76 && d.note.vol <= 6)).toBe(true);
    expect(r.dropped).toHaveLength(4);
  });

  it("천천히 작아지는 되풀이 음은 울림으로 보지 않는다", () => {
    const s = song({ mel: "o5 v15 e4 v13 e4 v11 e4 v9 e4" });
    expect(techniqueGroups(s, ["mel"]).tails.size).toBe(0);
  });

  it("고스트 노트는 화음 음이 빠져도 v를 올리지 않는다", () => {
    const s0 = song({ top: "o5 v10 c4", ghost: "o4 v8 a4", mid: "o4 v10 e4", bass: "o3 v10 c4" });
    const s = { ...s0, tracks: s0.tracks.map((t) => (t.id === "ghost" ? { ...t, notes: t.notes.map((n) => ({ ...n, lab: { kind: "ghost" as const, vol: 12 } })) } : t)) };
    const options = { weights: { ghost: "guard" } } as const;
    expect(merge(s, "mid", { ...options, groups: false }).louder!.map((l) => l.note.pitch)).toContain(69);
    expect(merge(s, "mid", options).louder!.map((l) => l.note.pitch)).not.toContain(69);
  });
});

describe("만든 기록", () => {
  it("비운 트랙의 음이 모두 한 트랙으로 옮겨졌으면 되돌리기가 이어진다", () => {
    const s0 = song({ top: "o5 g2 r2", mid: "r2 o4 e2", bass: "o3 c1" });
    const s = trill(s0, notesOf(s0, "mid"));
    const id = s.made![0]!.id;
    const off = merge(s, "mid", { groups: false });
    expect(restoreMade(off.song, [id])).toMatchObject({ ok: false, reason: "track" });
    const r = merge(s, "mid");
    expect(r.brokenMade).toBe(0);
    const back = restoreMade(r.song, [id]);
    expect(back.ok && back.changes.find((c) => c.trackId === "top")!.notes.map((n) => n.pitch)).toEqual([79, 64]);
  });

  it("함께 울리던 원래 음이 한 트랙에 모이면 되돌릴 수 없다고 알리고, 되돌리기로 음이 겹치지 않는다", () => {
    // 도 솔 미 도를 굴려 친 뒤 솔을 맨 위 도 트랙에 접어 넣는다: 원래는 네 음이 동시에 울렸다
    const s = roll(song({ bass: "o3 c2", low: "o3 g2", high: "o4 e2", top: "o5 c2" }), "bass");
    const id = s.made![0]!.id;
    const r = merge(s, "low", { trim: true });
    expect(r.dropped).toEqual([]);
    const back = restoreMade(r.song, [id]);
    if (back.ok) for (const c of back.changes) c.notes.slice(1).forEach((n, i) => expect(cmp(add(c.notes[i]!.start, c.notes[i]!.dur), n.start)).toBeLessThanOrEqual(0));
    expect(back.ok).toBe(false);
    expect(r.brokenMade).toBe(1);
  });

  it("여러 악보를 하나로 모을 때도 되돌리기가 이어지고, 되돌리면 겹칠 기록은 되돌릴 수 없는 것으로 센다", () => {
    const two = (s: Song, second: readonly string[]): Song => ({
      ...s,
      players: [...s.players, { id: "p2", name: "피아노 2", instrument: { canonical: "piano" } }],
      tracks: s.tracks.map((t) => (second.includes(t.id) ? { ...t, playerId: "p2" } : t)),
    });
    const join = { into: "p1", from: ["p2"] };
    // 뒤 악보의 트릴이 앞 악보 트랙으로 옮겨 간다
    const s0 = song({ top: "o5 g2 r2", bass: "o3 c1", mid: "r2 o4 e2" });
    const kept = two(trill(s0, notesOf(s0, "mid")), ["mid"]);
    const r = merge(kept, "mid", { join });
    expect(r.brokenMade).toBe(0);
    const back = restoreMade(r.song, [kept.made![0]!.id]);
    expect(back.ok && back.changes.find((c) => c.trackId === "top")!.notes.map((n) => n.pitch)).toEqual([79, 64]);
    // 굴린 화음이 두 악보에 걸쳐 있고, 뒤 악보의 음을 앞 악보 트랙에 접어 넣는다
    const rolled = two(roll(song({ bass: "o3 c2", high: "o4 e2", top: "o5 c2", low: "o3 g2" }), "bass"), ["low"]);
    const folded = merge(rolled, "low", { join, trim: true });
    expect(folded.dropped).toEqual([]);
    expect(folded.song.players).toHaveLength(1);
    expect(restoreMade(folded.song, [rolled.made![0]!.id]).ok).toBe(false);
    expect(folded.brokenMade).toBe(1);
  });

  it("끊기는 기록 수를 알린다", () => {
    const s0 = song({ top: "o5 g4 r4", mid: "o4 e2", bass: "o3 c2" });
    const r = merge(trill(s0, notesOf(s0, "mid")), "mid");
    expect(r.dropped).toHaveLength(16);
    expect(r.brokenMade).toBe(1);
  });
});

describe("끄면 지금과 같다", () => {
  const songs = () => {
    const s0 = song({ mel: "o5 e4 g4 e2", mid: "o4 e2 g2", bass: "o3 c1", low: "o3 g1" });
    return [roll(song(chord), "bass"), grace(s0, notesOf(s0, "mel")), trill(s0, notesOf(s0, "mid"))];
  };
  it("1단계 결과와 예전 방식은 묶음을 켜도 음 하나까지 같다", () => {
    for (const s of songs())
      for (const options of [{ level: 1 }, { choose: "legacy" }] as const) {
        const remove = [s.tracks[1]!.id];
        const all = { ...base, remove, keep: s.tracks.map((t) => t.id).filter((id) => !remove.includes(id)), ...options };
        expect(starts(planTrackMerge(s, all).song)).toEqual(starts(planTrackMerge(s, { ...all, groups: false }).song));
      }
  });
  it("끄면 주법 묶음을 세지 않는다", () => {
    const plan = planTrackMerge(songs()[0]!, { ...base, groups: false, remove: ["low"], keep: ["bass", "high", "top"] });
    expect(plan.techniques).toBeUndefined();
    expect(plan.reshaped).toBeUndefined();
  });
});

it("줄이거나 접거나 당겨도 뺀 음 말고는 끝나는 자리가 늦어지지 않는다", () => {
  const s = roll(song(chord), "bass");
  for (const trim of [false, true]) {
    const r = merge(s, "bass", { trim });
    for (const t of r.reshaped ?? []) expect(sub(t.at, t.end).n).toBeLessThanOrEqual(0);
  }
});
