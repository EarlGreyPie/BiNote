import { describe, expect, it } from "vitest";
import { defaultLengthLimit, History, MOBILE_PROFILE, PC_PROFILE, rat, ZERO, type Note, type Song } from "@mmlce/core";
import { addPlayer, addTrack, newSong, parseMml, setNotesAndKeys, setPlayerTab, trackSource } from "@mmlce/mml";
import { keyModeEnd, keyModeSegments, keyModeTargets, keyModeWarnings, planKeyMode, type KeyModeOptions } from "../src/lib/keyMode";
import { newUnwritableTrack } from "../src/lib/writable";

const limit = defaultLengthLimit();
const guarded = (song: Song) => new History(song, (before, after) => newUnwritableTrack(before, after, limit) === undefined);
/** MML 글에서 음 (id = 트랙.차례) */
const notesOf = (mml: string, id: string): Note[] => parseMml(mml).notes.map((n, i) => ({ id: `${id}.${i}`, start: n.start, dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie }));
/** 트랙 두 개(t1, t2) 곡 */
function song(t1: string, t2 = ""): Song {
  const s = addTrack("p1", "트랙 2").apply(newSong({ playerName: "피아노", trackName: "트랙 1" }));
  return { ...s, tracks: s.tracks.map((tr) => ({ ...tr, notes: notesOf(tr.id === "t1" ? t1 : t2, tr.id) })) };
}
const all = (s: Song) => s.tracks.map((track) => ({ track, notes: track.notes }));
const pitches = (s: Song) => s.tracks.map((t) => t.notes.map((n) => n.pitch));
const toMinor = (tonics: number[], minorKind: KeyModeOptions["minorKind"] = "natural"): KeyModeOptions => ({ mode: "major", minorKind, tonics, withKeys: true });

describe("장조·단조 바꾸기 창 계산", () => {
  it("다장조 곡을 추정하고 자연단음계로 바꾸면 미·라·시만 내려가고, 곡 처음에 다단조 조표가 들어간다", () => {
    const s = song("l4 o4 cdefgab>c", "l2 o3 ce");
    const segments = keyModeSegments(s, all(s));
    expect(segments).toHaveLength(1);
    expect(segments[0]!.guess).toEqual({ tonic: 0, mode: "major" });
    expect(segments[0]!.fromKey).toBe(false);
    const plan = planKeyMode(s, all(s), segments, toMinor([0]), { bars: undefined, end: rat(2) });
    expect(pitches(plan.after)).toEqual([
      [60, 62, 63, 65, 67, 68, 70, 72],
      [48, 51],
    ]);
    expect(plan.keys).toEqual([{ at: ZERO, fifths: -3 }]);
    expect(plan.changedIds).toHaveLength(4);
    expect(plan.outOfScale).toBe(0);
    expect(plan.shares).toEqual([1]);
  });

  it("조표가 있으면 그 조표의 두 조 가운데서 고른다 (사용자가 정한 조표를 뒤집지 않는다)", () => {
    // 마단조 가락(e g b)에 조표 #1 (사장조/마단조)
    const s = { ...song("l4 o4 egbe gbe"), keys: [{ at: ZERO, fifths: 1 }] };
    const [seg] = keyModeSegments(s, all(s));
    expect(seg!.fromKey).toBe(true);
    expect(seg!.guess).toEqual({ tonic: 4, mode: "minor" });
    // 마단조 → 마장조: G(3음) → G#, 조표는 #4
    const plan = planKeyMode(s, all(s), [seg!], { mode: "minor", minorKind: "natural", tonics: [4], withKeys: true }, { bars: undefined, end: rat(2) });
    expect(plan.after.tracks[0]!.notes.map((n) => n.pitch)).toEqual([64, 68, 71, 64, 68, 71, 64]);
    expect(plan.keys).toEqual([{ at: ZERO, fifths: 4 }]);
  });

  it("조표 구간이 여럿이면 구간마다 따로 추정하고 바꾼다", () => {
    // 1마디 C장조, 2마디 G장조(조표 #1)
    const s = { ...song("l4 o4 cegc< b>dgd"), keys: [{ at: rat(1), fifths: 1 }] };
    const segments = keyModeSegments(s, all(s));
    expect(segments.map((x) => [x.guess.tonic, x.bars])).toEqual([
      [0, [1, 1]],
      [7, [2, 2]],
    ]);
    const plan = planKeyMode(s, all(s), segments, toMinor([0, 7]), { bars: undefined, end: rat(2) });
    // C장조 E → E♭ / G장조 B → B♭
    expect(plan.after.tracks[0]!.notes.map((n) => n.pitch)).toEqual([60, 63, 67, 60, 58, 62, 67, 62]);
    expect(plan.keys).toEqual([
      { at: ZERO, fifths: -3 },
      { at: rat(1), fifths: -2 },
    ]);
  });

  it("조표를 함께 바꾸지 않으면(일부 범위) keys는 undefined", () => {
    const s = song("l4 o4 e");
    const plan = planKeyMode(s, all(s), keyModeSegments(s, all(s)), toMinor([0]));
    expect(plan.keys).toBeUndefined();
  });

  it("타악기 트랙은 뺀다 (GameProfile.pitchlessInstruments)", () => {
    const base = song("l4 o4 e", "l4 o4 e");
    const withDrum = addPlayer("bass-drum", "큰북", "트랙 3").apply(base);
    const drumTrack = withDrum.tracks[withDrum.tracks.length - 1]!;
    const s = { ...withDrum, tracks: withDrum.tracks.map((t) => (t.id === drumTrack.id ? { ...t, notes: notesOf("l4 o4 e", t.id) } : t)) };
    const { targets, percussion } = keyModeTargets(MOBILE_PROFILE, s, all(s));
    expect(percussion).toBe(1);
    expect(targets.map((x) => x.track.id)).not.toContain(drumTrack.id);
  });

  it("음계 밖 음은 그대로 두고 세며, 이웃한 음과 같은 높이가 된 자리를 센다", () => {
    const s = song("l4 o4 d+e");
    const plan = planKeyMode(s, all(s), keyModeSegments(s, all(s)), toMinor([0]));
    expect(plan.after.tracks[0]!.notes.map((n) => n.pitch)).toEqual([63, 63]);
    expect(plan.outOfScale).toBe(1);
    expect(plan.unisons).toBe(1);
    // 음 개수·시작·길이·볼륨·이음줄은 그대로
    expect(plan.after.tracks[0]!.notes.map(({ pitch: _p, ...rest }) => rest)).toEqual(s.tracks[0]!.notes.map(({ pitch: _p, ...rest }) => rest));
  });

  it("타브에서 칠 수 없게 되는 음을 세고, 그 음은 곡에 그대로 남는다", () => {
    // 표준 튜닝 6번 줄 개방 E(40)는 다장조 → 다단조에서 E♭(39)가 되어 칠 줄이 없다
    const s = setPlayerTab("p1", { tuning: "standard", capo: 0 }).apply(song("l4 o2 e g"));
    const plan = planKeyMode(s, all(s), keyModeSegments(s, all(s)), toMinor([0]));
    const warn = keyModeWarnings(MOBILE_PROFILE, s, plan.after, plan.changedIds);
    expect(warn.tabMissing).toBe(1);
    expect(plan.after.tracks[0]!.notes.map((n) => n.pitch)).toEqual([39, 43]);
    // 타브 튜닝을 정하지 않은 악보는 세지 않는다
    const plain = song("l4 o2 e g");
    const p2 = planKeyMode(plain, all(plain), keyModeSegments(plain, all(plain)), toMinor([0]));
    expect(keyModeWarnings(MOBILE_PROFILE, plain, p2.after, p2.changedIds).tabMissing).toBe(0);
  });
});

describe("장조·단조 바꾸기 명령 (setNotesAndKeys)", () => {
  it("음과 조표가 실행 취소·다시 실행 한 칸으로 함께 움직이고, 편집 검사를 지난다", () => {
    const s = song("l4 o4 cdefgab>c", "l2 o3 ce");
    const h = guarded(s);
    const plan = planKeyMode(s, all(s), keyModeSegments(s, all(s)), toMinor([0]), { bars: undefined, end: rat(2) });
    h.run(setNotesAndKeys(plan.changes, plan.keys, "장조·단조 바꾸기"));
    expect(h.refused).toBe(false);
    expect(pitches(h.song)).toEqual(pitches(plan.after));
    expect(h.song.keys).toEqual([{ at: ZERO, fifths: -3 }]);
    expect(h.undo()).toEqual(s);
    const again = h.redo()!;
    expect(pitches(again)).toEqual(pitches(plan.after));
    expect(again.keys).toEqual([{ at: ZERO, fifths: -3 }]);
  });

  it("같은 변환을 다시 하면 바뀔 음이 0개다 (조표를 두 번 옮기지 않는다)", () => {
    const s = song("l4 o4 cdefgab>c");
    const plan = planKeyMode(s, all(s), keyModeSegments(s, all(s)), toMinor([0]), { bars: undefined, end: rat(2) });
    const once = setNotesAndKeys(plan.changes, plan.keys).apply(s);
    const again = planKeyMode(once, all(once), [{ ...keyModeSegments(s, all(s))[0]!, guess: { tonic: 0, mode: "major" } }], toMinor([0]), { bars: undefined, end: rat(2) });
    expect(again.changedIds).toEqual([]);
  });

  it("바꾼 곡을 MML로 써서 다시 읽으면 같은 음이다", () => {
    const s = song("l8 o4 cdefgab>c<bagfedc");
    const plan = planKeyMode(s, all(s), keyModeSegments(s, all(s)), toMinor([0], "harmonic"));
    const after = setNotesAndKeys(plan.changes, undefined).apply(s);
    const track = after.tracks[0]!;
    const back = parseMml(trackSource(after, track).text).notes;
    expect(back.map((n) => n.pitch)).toEqual(track.notes.map((n) => n.pitch));
    expect(back.map((n) => n.pitch)).toEqual([60, 62, 63, 65, 67, 68, 71, 72, 71, 68, 67, 65, 63, 62, 60]);
  });

  it("Codex: 곡 끝은 지켜 둔 끝 쉼표까지 보아, 1마디만 바꾸면 뒤 조표는 그대로 둔다", () => {
    const text = "e1r1r1r1t120";
    const base = song("e1");
    const s: Song = { ...base, tracks: base.tracks.map((t) => (t.id === "t1" ? { ...t, notes: notesOf(text, "t1"), mml: { text } } : t)), keys: [{ at: rat(2), fifths: 1 }] };
    expect(keyModeEnd(s)).toEqual(rat(4));
    const segments = keyModeSegments(s, all(s));
    const plan = planKeyMode(s, all(s), segments, toMinor(segments.map((x) => x.guess.tonic)), { bars: [[1, 1]], end: keyModeEnd(s) });
    expect(plan.keys!.find((k) => k.at.n === 2 && k.at.d === 1)).toEqual({ at: rat(2), fifths: 1 });
  });
});

describe("PC 드럼", () => {
  it("장조·단조 바꾸기 대상에서 드럼 트랙을 뺀다", () => {
    const s = song("l4 o2fa", "l4 o4ce");
    const drum: Song = { ...s, players: s.players.map((p) => ({ ...p, instrument: { canonical: "drum" } })) };
    expect(keyModeTargets(PC_PROFILE, s, all(s)).percussion).toBe(0);
    expect(keyModeTargets(PC_PROFILE, drum, all(drum))).toEqual({ targets: [], percussion: 2 });
  });
});
