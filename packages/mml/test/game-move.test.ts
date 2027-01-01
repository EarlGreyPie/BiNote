import { describe, expect, it } from "vitest";
import {
  add, cmp, emptySong, eq, hasFixedPitch, heardPitch, instrumentInGame, instrumentsOf, isKit, MOBILE_PROFILE, PC_PROFILE, rat, sub, foldPitch, soundingRangeOf, trackInstrument, writtenFor, ZERO,
  History, joinsPitches, type GameProfile, type Note, type Player, type Rat, type Song, type Track,
} from "@mmlce/core";
import { gameMove, gameMovePlan, promiseBreak, promiseGuard, songProfileChange, trackEnd, validateSong, type GameMoveChoices, type GameMovePlan } from "../src/index.js";

/** 시험마다 같은 순서로 나오는 난수 */
function random(seed: number): (n: number) => number {
  let s = (seed * 2654435761) >>> 0;
  return (n) => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) % n;
  };
}
const pick = <T>(r: (n: number) => number, list: readonly T[]): T => list[r(list.length)]!;
const track = (id: string, notes: readonly Note[], more: Partial<Track> = {}): Track => ({ id, playerId: "p1", name: id, color: "#000000", role: "free", mute: false, solo: false, spelling: {}, notes, ...more });
const song = (profileId: string, instrument: string, tracks: readonly Track[], player: Partial<Player> = {}): Song => ({
  ...emptySong({ title: "곡", author: "", profileId }),
  tempo: [{ at: ZERO, bpm: 120 }],
  players: [{ id: "p1", name: "악보 1", instrument: { canonical: instrument }, ...player }],
  tracks,
});
const note = (id: string, start: Rat, dur: Rat, pitch: number, more: Partial<Note> = {}): Note => ({ id, start, dur, pitch, vol: 12, tie: "none", ...more });
const line = (pitches: readonly number[]): Note[] => pitches.map((p, k) => note(`n${k}`, rat(k, 4), rat(1, 4), p));

const LENGTHS = [rat(1, 4), rat(1, 8), rat(1, 16), rat(3, 16), rat(1, 12), rat(1, 5), rat(1, 7)];
/** 무작위 음: 쉼표, 같은 높이·다른 높이의 &, 볼륨이 다른 & 뒤 음, 음역 밖 음, 소리 나지 않는 음 */
function randomNotes(r: (n: number) => number, id: string, low: number, high: number): Note[] {
  const out: Note[] = [];
  let at: Rat = ZERO;
  let pitch = low + r(high - low + 1);
  for (let k = 0; k < 4 + r(20); k++) {
    if (r(4) === 0) at = add(at, pick(r, LENGTHS));
    if (r(3) > 0) pitch = low + r(high - low + 1);
    const dur = pick(r, LENGTHS);
    out.push(note(`${id}.${k}`, at, dur, pitch, { vol: 4 + r(12), tie: r(3) === 0 ? "next" : "none" }));
    at = add(at, dur);
  }
  return out;
}

/** 실제로 들리는 것: 친 자리, 이어진 길이마다의 높이, 친 음의 볼륨 (게임이 &를 잇는 방법까지) */
function heard(s: Song, profile: GameProfile): string[] {
  return s.tracks.map((t) => {
    const { canonical } = trackInstrument(s, t);
    const joins = joinsPitches(profile);
    let vol = 0;
    let head = 0;
    const range = soundingRangeOf(profile, canonical);
    const parts: string[] = [];
    const sorted = [...t.notes].sort((a, b) => cmp(a.start, b.start));
    sorted.forEach((n, k) => {
      const prev = sorted[k - 1];
      const joined = prev !== undefined && prev.tie === "next" && eq(add(prev.start, prev.dur), n.start) && (joins ? Math.abs(foldPitch(n.pitch, range) - foldPitch(head, range)) <= profile.tieBendLimit : prev.pitch === n.pitch);
      if (!joined) {
        vol = n.vol;
        head = n.pitch;
      }
      const fixed = profile.pitchlessInstruments.includes(canonical);
      const h = heardPitch(profile, canonical, n.pitch);
      parts.push(`${joined ? "&" : "!"}${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}:${h === undefined ? "-" : fixed ? "x" : h}v${vol}`);
    });
    return `${t.id} ${parts.join(" ")}`;
  });
}
const strikes = (lines: readonly string[]) => lines.map((l) => l.split("!").length - 1);
const times = (s: Song) => new Map(s.tracks.map((t) => [t.id, [...t.notes].sort((a, b) => cmp(a.start, b.start)).map((n) => `${n.id}@${n.start.n}/${n.start.d}+${n.dur.n}/${n.dur.d}`)]));
const move = (s: Song, to: GameProfile, choices: GameMoveChoices = {}, from: GameProfile = to === PC_PROFILE ? MOBILE_PROFILE : PC_PROFILE): { plan: GameMovePlan; song: Song } => {
  const plan = gameMovePlan(s, from, to, choices);
  expect(plan.ready).toBe(true);
  // 앱처럼 명령으로 기록을 거친다
  const history = new History(s, promiseGuard);
  const next = history.run(gameMove(plan, "옮기기"));
  expect(history.refused ? `${history.refusal} ${promiseBreak(s, plan.song!, {})}` : "").toBe("");
  expect(history.undo()).toEqual(s);
  return { plan, song: next };
};
const count = (plan: GameMovePlan, key: "octaves" | "sounding" | "other") => plan.slots.reduce((n, s) => n + s.counts[key], 0);

describe("들리는 높이와 적을 음", () => {
  it.each([MOBILE_PROFILE, PC_PROFILE])("$label: 소리 나는 모든 음은 그 높이가 나게 다시 적을 수 있다", (profile) => {
    for (const { id } of instrumentsOf(profile)) {
      for (let p = 12; p <= 119; p++) {
        const h = heardPitch(profile, id, p);
        if (h === undefined) continue;
        const w = writtenFor(profile, id, h, p);
        expect(w, `${id} ${p}`).toEqual({ pitch: p, octaves: 0 });
        const plain = writtenFor(profile, id, h)!;
        expect(heardPitch(profile, id, plain.pitch), `${id} ${p}`).toBe(h);
      }
    }
  });
});

describe("모바일 샬루모는 한 옥타브 낮게 난다", () => {
  it("마비노기로 옮기면 한 옥타브 내려 적고, 돌아오면 처음 그대로다", () => {
    expect(heardPitch(MOBILE_PROFILE, "chalumeau", 60)).toBe(48);
    const start = song("mobile", "chalumeau", [track("t", line([60, 64, 67]))]);
    const there = move(start, PC_PROFILE).song;
    expect(there.tracks[0]!.notes.map((n) => n.pitch)).toEqual([48, 52, 55]);
    expect(move(there, MOBILE_PROFILE).song.tracks[0]!.notes.map((n) => n.pitch)).toEqual([60, 64, 67]);
  });
});

describe("악기마다 다른 게임으로", () => {
  const both = instrumentsOf(MOBILE_PROFILE).map((i) => i.id).filter((id) => instrumentInGame(PC_PROFILE, id));

  it.each(both)("%s: 건반 양 끝과 그 바깥, 빈 음까지 옮긴 뒤에도 같은 높이나 가장 가까운 옥타브", (id) => {
    for (const [from, to] of [[MOBILE_PROFILE, PC_PROFILE], [PC_PROFILE, MOBILE_PROFILE]] as const) {
      const range = soundingRangeOf(from, id);
      const edges = [range.low, range.high, range.keys?.low, range.keys?.high, ...(range.gaps ?? [])].filter((p): p is number => p !== undefined);
      const pitches = [...new Set(edges.flatMap((p) => [p - 1, p, p + 1]).concat(Array.from({ length: 100 }, (_, k) => 14 + k)))].filter((p) => p >= 12 && p <= 119).sort((a, b) => a - b);
      const s = song(from.id, id, [track("t", line(pitches))]);
      const { plan, song: next } = move(s, to, {}, from);
      expect(next.players[0]!.instrument.canonical).toBe(id);
      const notes = next.tracks[0]!.notes;
      let off = 0;
      notes.forEach((n, k) => {
        const was = heardPitch(from, id, pitches[k]!);
        const now = heardPitch(to, id, n.pitch);
        if (was === undefined) return expect(n.pitch).toBe(pitches[k]);
        expect(now, `${id} ${pitches[k]}`).toBeDefined();
        if (hasFixedPitch(to, id)) return;
        expect(Math.abs(now! - was) % 12).toBe(0);
        if (now === was) return;
        off++;
        // 더 가까운 옥타브로는 낼 수 없다
        const near = Math.abs(now! - was) / 12;
        const up = 12 * (to.soundingOctave[id] ?? 0);
        for (let o = 1 - near; o < near; o++) expect(heardPitch(to, id, was + 12 * o - up)).not.toBe(was + 12 * o);
      });
      expect(count(plan, "octaves")).toBe(off);
    }
  });

  it.each(both)("%s: 무작위 곡을 오가도 친 횟수, 볼륨, 자리와 길이가 그대로", (id) => {
    for (let seed = 1; seed <= 70; seed++) {
      const r = random(seed * 131 + id.length);
      const { low, high } = soundingRangeOf(seed % 3 === 0 ? PC_PROFILE : MOBILE_PROFILE, id);
      const wide = seed % 4 === 0 ? 9 : 0;
      const start = song("mobile", id, [track("t", randomNotes(r, "t", Math.max(14, low - wide), Math.min(118, high + wide)))]);
      const there = move(start, PC_PROFILE);
      const back = move(there.song, MOBILE_PROFILE);
      expect(times(there.song)).toEqual(times(start));
      expect(times(back.song)).toEqual(times(start));
      const [a, b, c] = [heard(start, MOBILE_PROFILE), heard(there.song, PC_PROFILE), heard(back.song, MOBILE_PROFILE)];
      // 볼륨은 음마다 그대로다 (높이가 다른 &를 다시 치는 것은 게임의 차이라 창이 따로 센다)
      const vols = (lines: readonly string[]) => lines.map((l) => [...l.matchAll(/v(\d+)/g)].map((m) => m[1]));
      expect(vols(b)).toEqual(vols(a));
      expect(vols(c)).toEqual(vols(a));
      if (hasFixedPitch(PC_PROFILE, id)) expect(strikes(b)).toEqual(strikes(a));
      if (count(there.plan, "octaves") === 0) expect(c).toEqual(a);
    }
  });

  it.each(instrumentsOf(PC_PROFILE).map((i) => i.id).filter((id) => instrumentInGame(MOBILE_PROFILE, id)))("%s: 마비노기 무작위 곡은 모바일에서 볼륨을 잃지 않는다", (id) => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = random(seed * 977 + id.length);
      const start = song("pc", id, [track("t", randomNotes(r, "t", 24, 100))]);
      const { plan, song: next } = move(start, MOBILE_PROFILE);
      const vols = (lines: readonly string[]) => lines.map((l) => [...l.matchAll(/v(\d+)/g)].map((m) => m[1]));
      expect(vols(heard(next, MOBILE_PROFILE))).toEqual(vols(heard(start, PC_PROFILE)));
      // 소리 없던 음은 그대로 두고 새로 들리게 되는 음으로 센다
      const range = soundingRangeOf(PC_PROFILE, id);
      expect(count(plan, "sounding")).toBe(start.tracks[0]!.notes.filter((n) => heardPitch(PC_PROFILE, id, n.pitch) === undefined).length);
      expect(range).toBeDefined();
    }
  });
});

describe("무작위 곡 2,000개", () => {
  it("모바일 → 마비노기 → 모바일: 옥타브가 달라지는 음이 없으면 음, 악기, 튜닝이 처음 그대로", () => {
    // 타악기는 이어지던 다른 높이의 음을 한 음으로 적으므로 위의 시험이 들리는 것으로 견준다
    const ids = instrumentsOf(MOBILE_PROFILE).map((i) => i.id).filter((id) => instrumentInGame(PC_PROFILE, id) && !hasFixedPitch(PC_PROFILE, id));
    let same = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      const r = random(seed);
      const id = pick(r, ids);
      const { low, high } = soundingRangeOf(MOBILE_PROFILE, id);
      const lo = low + r(12);
      const tracks = Array.from({ length: 1 + r(3) }, (_, k) => {
        const notes = randomNotes(r, `t${k}`, Math.min(lo, high - 12), Math.min(high, lo + 24));
        // &로 이은 음의 뒤 볼륨은 들리지 않으므로 처음부터 들리는 볼륨으로 맞춘다
        let vol = 12;
        return track(`t${k}`, notes.map((n, i) => {
          const prev = notes[i - 1];
          if (!(prev && prev.tie === "next" && eq(add(prev.start, prev.dur), n.start))) vol = n.vol;
          return { ...n, vol, ...(r(3) === 0 ? { tabString: 1 + r(6) } : {}) };
        }));
      });
      const s = song("mobile", id, tracks, { tab: { tuning: "custom", capo: r(3), strings: [64, 59, 55, 50, 45, 40] } });
      const there = move(s, PC_PROFILE, { seats: false });
      if (count(there.plan, "octaves") > 0) continue;
      const back = move(there.song, MOBILE_PROFILE);
      expect({ ...back.song, tracks: back.song.tracks.map((t) => t.notes) }).toEqual({ ...s, tracks: s.tracks.map((t) => t.notes) });
      same++;
    }
    expect(same).toBeGreaterThan(400);
  }, 60_000);
});

describe("&와 볼륨", () => {
  const two = (a: Partial<Note>, b: Partial<Note>) => [note("a", ZERO, rat(1, 4), 60, { tie: "next", ...a }), note("b", rat(1, 4), rat(1, 4), 64, b)];

  it("모바일의 슬러는 마비노기에서 다시 치므로, 뒤 음에 들리던 볼륨을 적는다", () => {
    const { song: next } = move(song("mobile", "lute", [track("t", two({ vol: 13 }, { vol: 5 }))]), PC_PROFILE);
    expect(next.tracks[0]!.notes.map((n) => [n.vol, n.tie])).toEqual([[13, "next"], [13, "none"]]);
  });

  it("모바일에서도 너무 멀어 다시 치던 음(사슬 첫 음에서 tieBendLimit 초과)은 제 볼륨을 지킨다", () => {
    const far = 48 + MOBILE_PROFILE.tieBendLimit;
    const there = move(song("mobile", "piano", [track("t", two({ pitch: 48, vol: 5 }, { pitch: far + 12, vol: 15 }))]), PC_PROFILE).song;
    expect(there.tracks[0]!.notes.map((n) => [n.vol, n.tie])).toEqual([[5, "next"], [15, "none"]]);
    // 돌아올 때도 모바일이 어차피 다시 치므로 볼륨이 달라도 &를 풀지 않는다
    expect(move(there, MOBILE_PROFILE).song.tracks[0]!.notes.map((n) => [n.pitch, n.vol, n.tie])).toEqual([[48, 5, "next"], [far + 12, 15, "none"]]);
    const edge = move(song("mobile", "piano", [track("t", two({ pitch: 48, vol: 5 }, { pitch: far, vol: 15 }))]), PC_PROFILE).song;
    expect(edge.tracks[0]!.notes.map((n) => n.vol)).toEqual([5, 5]);
    // 한도는 바로 앞 음이 아니라 사슬 첫 음에서 잰다
    const chain = [note("a", ZERO, rat(1, 4), 48, { tie: "next", vol: 5 }), note("b", rat(1, 4), rat(1, 4), 66, { tie: "next", vol: 9 }), note("c", rat(2, 4), rat(1, 4), 78, { vol: 15 })];
    expect(move(song("mobile", "piano", [track("t", chain)]), PC_PROFILE).song.tracks[0]!.notes.map((n) => n.vol)).toEqual([5, 5, 15]);
  });

  it("마비노기의 &는 볼륨이 같으면 그대로, 다르면 풀어서 두 볼륨을 지킨다", () => {
    const same = move(song("pc", "lute", [track("t", two({ vol: 9 }, { vol: 9 }))]), MOBILE_PROFILE).song;
    expect(same.tracks[0]!.notes.map((n) => [n.vol, n.tie])).toEqual([[9, "next"], [9, "none"]]);
    const other = move(song("pc", "lute", [track("t", two({ vol: 9 }, { vol: 14 }))]), MOBILE_PROFILE).song;
    expect(other.tracks[0]!.notes.map((n) => [n.vol, n.tie])).toEqual([[9, "none"], [14, "none"]]);
  });

  it("다시 치던 두 음이 옮긴 뒤 같은 높이가 되면 &를 푼다 (플루트 양 끝, 큰북)", () => {
    for (const [id, a, b] of [["flute", 40, 52], ["bass-drum", 48, 60]] as const) {
      const s = song("pc", id, [track("t", two({ pitch: a }, { pitch: b }))]);
      const { song: next } = move(s, MOBILE_PROFILE);
      const h = next.tracks[0]!.notes.map((n) => heardPitch(MOBILE_PROFILE, id, n.pitch));
      if (h[0] === h[1] || id === "bass-drum") expect(next.tracks[0]!.notes[0]!.tie, id).toBe("none");
    }
  });
});

describe("타악기", () => {
  it("모바일 심벌즈 39는 마비노기에서 징이 되지 않게 기준 음으로 옮긴다", () => {
    const { song: next } = move(song("mobile", "cymbal", [track("t", line([39, 60, 50]))]), PC_PROFILE);
    expect(next.tracks[0]!.notes.map((n) => n.pitch)).toEqual([60, 60, 50]);
  });

  it("마비노기의 징은 모바일에 없다: 음은 두고 소리가 달라지는 음으로 센다", () => {
    const { plan, song: next } = move(song("pc", "cymbal", [track("t", line([39, 60]))]), MOBILE_PROFILE);
    expect(next.tracks[0]!.notes.map((n) => n.pitch)).toEqual([39, 60]);
    expect(count(plan, "other")).toBe(1);
  });

  it("마비노기 드럼은 모바일에 없는 악기라 정할 때까지 옮기지 않고, 그대로 둘 수 있다", () => {
    const kit = instrumentsOf(PC_PROFILE).find((i) => isKit(i.id))!.id;
    const s = song("pc", kit, [track("t", line([36, 38, 42]))]);
    const plan = gameMovePlan(s, PC_PROFILE, MOBILE_PROFILE);
    expect(plan.ready).toBe(false);
    expect(plan.slots[0]!.candidates.every((c) => hasFixedPitch(MOBILE_PROFILE, c.canonical))).toBe(true);
    const kept = move(s, MOBILE_PROFILE, { instruments: { [plan.slots[0]!.key]: "keep" } }).song;
    expect(kept.players[0]!.instrument.canonical).toBe(kit);
    expect(kept.tracks[0]!.notes).toEqual(s.tracks[0]!.notes);
  });
});

describe("없는 악기와 후보", () => {
  it("모바일에만 있는 악기는 비워 두고, 같은 높이로 나는 음이 많은 순으로 후보를 준다", () => {
    const s = song("mobile", "folk-guitar", [track("t", line([40, 52, 64, 76]))]);
    const plan = gameMovePlan(s, MOBILE_PROFILE, PC_PROFILE);
    expect(plan.ready).toBe(false);
    expect(plan.song).toBeUndefined();
    const c = plan.slots[0]!.candidates;
    expect(c.filter((x) => x.recommended).length).toBe(3);
    expect(c.map((x) => x.octaves)).toEqual([...c.map((x) => x.octaves)].sort((a, b) => a - b));
    expect(c.every((x) => instrumentInGame(PC_PROFILE, x.canonical))).toBe(true);
  });

  it("같은 이름의 악기보다 높이가 더 잘 맞는 악기를 알려 준다 (낮은 플루트 → 튜닝·축제 플루트)", () => {
    const s = song("mobile", "flute", [track("t", line([50, 52, 55, 57, 62, 72]))]);
    const plan = gameMovePlan(s, MOBILE_PROFILE, PC_PROFILE);
    expect(plan.slots[0]!.to).toBe("flute");
    expect(plan.slots[0]!.counts.octaves).toBeGreaterThan(0);
    expect(plan.slots[0]!.better?.octaves).toBe(0);
    const better = gameMovePlan(s, MOBILE_PROFILE, PC_PROFILE, { instruments: { [plan.slots[0]!.key]: plan.slots[0]!.better!.canonical } });
    expect(better.slots[0]!.counts.octaves).toBe(0);
  });
});

describe("악보 나누기", () => {
  const six = () => song("mobile", "piano", Array.from({ length: 6 }, (_, k) => track(`t${k}`, line([60 + k, 62 + k]))), { name: "피아노 1" });

  it("세 트랙씩 나누고, 모든 트랙과 음이 남는다", () => {
    const { song: next } = move(six(), PC_PROFILE);
    expect(next.players.map((p) => p.name)).toEqual(["피아노 1", "피아노 1 (2)"]);
    expect(next.players.map((p) => next.tracks.filter((t) => t.playerId === p.id).map((t) => t.id))).toEqual([["t0", "t1", "t2"], ["t3", "t4", "t5"]]);
    expect(validateSong(next, PC_PROFILE).some((d) => d.code === "player-channel-limit")).toBe(false);
    const kept = move(six(), PC_PROFILE, { split: false }).song;
    expect(kept.players.length).toBe(1);
  });

  it("악기를 따로 정한 트랙은 자기 악보가 되고, 맡을 사람도 따라간다", () => {
    const s = six();
    const tracks = s.tracks.slice(0, 4).map((t, k) => (k === 3 ? { ...t, instrument: { canonical: "violin" } } : t));
    const { song: next } = move({ ...s, tracks, roles: [{ seat: "p1", who: "가" }, { seat: "t3", who: "나" }] }, PC_PROFILE);
    expect(next.players.map((p) => p.instrument.canonical)).toEqual(["piano", "violin"]);
    expect(next.tracks.every((t) => t.instrument === undefined)).toBe(true);
    expect(next.roles).toEqual([{ seat: "p1", who: "가" }, { seat: next.players[1]!.id, who: "나" }]);
  });

  it("글자 수가 넘칠 때만 긴 트랙을 큰 자리로 옮긴다", () => {
    const long = Array.from({ length: 500 }, (_, k) => note(`x${k}`, rat(k, 8), rat(1, 8), 50 + ((k * 7) % 23), { vol: 3 + (k % 12) }));
    const s = song("mobile", "piano", [track("a", line([60])), track("b", line([62])), track("c", long)]);
    expect(move(s, PC_PROFILE).song.tracks.map((t) => t.id)).toEqual(["c", "a", "b"]);
    expect(move(s, PC_PROFILE, { seats: false }).song.tracks.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(move(six(), PC_PROFILE).song.tracks.map((t) => t.id)).toEqual(["t0", "t1", "t2", "t3", "t4", "t5"]);
  });
});

describe("따라가는 값", () => {
  it("하모닉스 처음 음과 만든 기록의 앞뒤 음도 같은 만큼 옮긴다", () => {
    const n = note("a", ZERO, rat(1, 4), 76, { made: "mk1", lab: { kind: "harmonic", type: "natural", pitch: 64, vol: 12 } });
    const { made: _m, ...plain } = n;
    const s: Song = { ...song("mobile", "piano", [track("t", [n])]), made: [{ id: "mk1", tool: "gate", options: {}, picked: ["a"], before: [{ trackId: "t", notes: [note("a", ZERO, rat(1, 2), 76)] }], after: [{ trackId: "t", notes: [plain] }] }] };
    const { song: next } = move(s, PC_PROFILE);
    expect(next.tracks[0]!.notes[0]).toMatchObject({ pitch: 64, lab: { pitch: 52 } });
    expect(next.made![0]!.before[0]!.notes[0]!.pitch).toBe(64);
    expect(next.made![0]!.after[0]!.notes[0]).toMatchObject({ pitch: 64, lab: { pitch: 52 } });
  });

  it("타브 튜닝을 같은 옥타브만큼 옮겨 줄과 프렛이 그대로", () => {
    const s = song("mobile", "piano", [track("t", [note("a", ZERO, rat(1, 4), 67, { tabString: 1 })])]);
    const { song: next, plan } = move(s, PC_PROFILE);
    expect(next.players[0]!.tab).toEqual({ tuning: "custom", capo: 0, strings: [52, 47, 43, 38, 33, 28] });
    expect(next.tracks[0]!.notes[0]).toMatchObject({ pitch: 55, tabString: 1 });
    expect(plan.retuned).toEqual([]);
  });

  it("원문 끝의 쉼표로 지키던 트랙 끝을 지킨다", () => {
    for (const [profile, to] of [[MOBILE_PROFILE, PC_PROFILE], [PC_PROFILE, MOBILE_PROFILE]] as const) {
      const text = { text: "o4c4r1r5", ...(profile === PC_PROFILE ? { count: 384 } : {}) };
      const s = song(profile.id, "piano", [track("t", [note("t.1", ZERO, rat(1, 4), 60)], { mml: text })]);
      const before = trackEnd(s.tracks[0]!, profile.length);
      const { song: next } = move(s, to);
      expect(next.tracks[0]!.mml?.text).not.toBe(text.text);
      // 게임의 셈(틱)으로 옮긴 만큼만 다르다
      const off = sub(before, trackEnd(next.tracks[0]!, to.length));
      expect(Math.abs(off.n / off.d)).toBeLessThan(1 / 384);
    }
  });

  it("이름표만 먼저 바꾼 곡도 원래 게임을 알려 주면 같은 결과가 된다", () => {
    const s = song("mobile", "piano", [track("t", line([60, 72, 84]))]);
    const plain = move(s, PC_PROFILE).song;
    const labelled = move(songProfileChange(s, "pc").song, PC_PROFILE, {}, MOBILE_PROFILE).song;
    expect(labelled).toEqual(plain);
  });

  it("옮긴 뒤 확인할 수는 곡 검사가 센 수와 같다", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = random(seed);
      const s = song("mobile", pick(r, ["piano", "flute", "lute", "whistle", "violin"]), Array.from({ length: 1 + r(6) }, (_, k) => track(`t${k}`, randomNotes(r, `t${k}`, 40, 90))));
      const { plan, song: next } = move(s, PC_PROFILE);
      const all = validateSong(next, PC_PROFILE);
      expect(plan.song).toEqual(next);
      for (const c of plan.checks) expect(c.count, c.code).toBe(all.filter((d) => d.code === c.code).length);
      expect(plan.checks.some((c) => c.code === "slur-restrike")).toBe(all.some((d) => d.code === "slur-restrike"));
    }
  });
});
