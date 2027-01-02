import { describe, expect, it } from "vitest";
import { buildSchedule, velocityForVolume } from "@mmlce/audio";
import { changeVolumes, chainVolumes, emptySong, instrumentsOf, isSilentPitch, MOBILE_PROFILE, PC_PROFILE, rat, removeNotes, replaceNotes, songJoins, soundedSong, soundingRangeOf, soundingShift, splitNote, staffBars, toFloat, volumeBars, type GameProfile, type Note, type Song } from "@mmlce/core";
import { read3mle, readBack, readMmi, write3mle, writeMmi } from "@mmlce/fileio";
import { analyzeMidi, readMusicXml, readSmf, songToMusicXml, songToSmf, writeSmf, type MidiAnalysis } from "@mmlce/midi";
import { gameScores, optimizeMml, parseMml, printMml } from "@mmlce/mml";
import { soundingAt } from "../src/lib/scores";
import { staffRows } from "../src/lib/staffRows";
import { volumeLabelNotes } from "../src/lib/volumeLabels";

/** PC는 높이가 다른 음의 &를 새로 친다. 재생(buildSchedule)과 내보낸 것(MIDI, MusicXML, 게임 글, 파일)이 같은 음을 같은 볼륨으로 내는지 견준다 */
const note = (id: string, at: number, pitch: number, vol: number, tie = false): Note => ({ id, start: rat(at, 4), dur: rat(1, 4), pitch, vol, tie: tie ? "next" : "none" });
const song = (profile: GameProfile, notes: Note[], canonical = "lute"): Song => ({
  ...emptySong({ title: "", author: "", profileId: profile.id }),
  tempo: [{ at: rat(0), bpm: 60 }],
  players: [{ id: "p1", name: "p", instrument: { canonical } }],
  tracks: [{ id: "t1", playerId: "p1", name: "t", color: "#000000", role: "free", mute: false, solo: false, notes, spelling: {} }],
});
/** [시작(4분음), 높이, v] */
type Heard = [number, number, number];
const played = (s: Song, profile: GameProfile): Heard[] => {
  const volOf = new Map(Array.from({ length: 16 }, (_, v) => [velocityForVolume(profile, v), v]));
  return buildSchedule(s, profile)
    .events.filter((e) => e.type === "on" && e.velocity > 0)
    .map((e): Heard => [Math.round(e.time * 1000) / 1000, e.note, volOf.get(e.velocity)!])
    .sort((a, b) => a[0] - b[0]);
};
const exported = (a: MidiAnalysis, profile: GameProfile): Heard[] =>
  a.parts
    .flatMap((p) => p.notes)
    .map((n): Heard => [toFloat(n.start) * 4, n.pitch - soundingShift(profile, "lute"), Math.round((n.velocity * 15) / 127)])
    .sort((x, y) => x[0] - y[0]);
const midi = (s: Song) => analyzeMidi(readSmf(writeSmf(songToSmf(s))));
const xml = (s: Song) => readMusicXml(songToMusicXml(s)).analysis;
const written = (notes: readonly { start: Note["start"]; pitch: number; vol: number }[]): Heard[] => notes.map((n) => [toFloat(n.start) * 4, n.pitch, n.vol]);

/** 씨앗이 정해진 무작위 곡: 높이·볼륨(v0 포함)·&·쉼표를 섞는다 */
function randomNotes(seed: number, low = 60): Note[] {
  let x = seed * 7919 + 1;
  const next = (n: number) => (x = (x * 48271) % 2147483647) % n;
  const out: Note[] = [];
  for (let at = 0; at < 24; at++) if (next(6) > 0) out.push(note(`n${at}`, at, low + next(3), [0, 3, 8, 12, 15][next(5)]!, next(2) === 0));
  return out;
}

describe("PC 곡의 슬러(높이가 다른 음의 &): 재생과 내보내기가 같다", () => {
  it("v0 음 뒤에 &로 이은 다른 높이 음도 제 볼륨으로 나간다", () => {
    const s = song(PC_PROFILE, [note("a", 0, 60, 0, true), note("b", 1, 64, 12, true), note("c", 2, 62, 5)]);
    const want: Heard[] = [[1, 64, 12], [2, 62, 5]];
    expect(played(s, PC_PROFILE)).toEqual(want);
    expect(exported(midi(s), PC_PROFILE)).toEqual(want);
    expect(exported(xml(s), PC_PROFILE).map((n) => n.slice(0, 2))).toEqual(want.map((n) => n.slice(0, 2)));
  });

  it("모바일은 그대로 첫 음 볼륨으로 이어진다", () => {
    const s = song(MOBILE_PROFILE, [note("a", 0, 60, 9, true), note("b", 1, 62, 3), note("c", 2, 60, 0, true), note("d", 3, 62, 12)]);
    expect(exported(midi(s), MOBILE_PROFILE)).toEqual([[0, 60, 9], [1, 62, 9]]);
    expect(printMml(s.tracks[0]!.notes, { lengths: MOBILE_PROFILE.length }).text).not.toContain("v3");
  });

  it("무작위 곡 200개: MIDI·MusicXML·게임 글·.mmi·3MLE가 모두 재생과 같다", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = song(PC_PROFILE, randomNotes(seed));
      const want = played(s, PC_PROFILE);
      expect(exported(midi(s), PC_PROFILE), `MIDI ${seed}`).toEqual(want);
      expect(exported(xml(s), PC_PROFILE), `MusicXML ${seed}`).toEqual(want);
      const again = (notes: readonly Omit<Note, "id">[]) => played(song(PC_PROFILE, notes.map((n, i) => ({ ...n, id: `r${i}` }))), PC_PROFILE);
      const lengths = PC_PROFILE.length;
      expect(again(parseMml(printMml(s.tracks[0]!.notes, { lengths }).text, { lengths }).notes), `글 ${seed}`).toEqual(want);
      expect(again(parseMml(optimizeMml(s.tracks[0]!.notes, { profile: PC_PROFILE }).text, { lengths }).notes), `줄인 글 ${seed}`).toEqual(want);
      const game = gameScores(s, 3)[0]!;
      expect(game.asIs, `게임 글 ${seed}`).toEqual([]);
      expect(again(parseMml(game.texts[0]!.text, { lengths }).notes), `게임 글 ${seed}`).toEqual(want);
      for (const back of [readMmi(writeMmi(s).text, undefined, { profileId: "pc" }).song, read3mle(write3mle(s).text, { profileId: "pc" }).song]) {
        expect(played({ ...back, tempo: s.tempo, players: back.players.map((p) => ({ ...p, instrument: { canonical: "lute" } })) }, PC_PROFILE), `파일 ${seed}`).toEqual(want);
        expect(readBack(s, back, { slack: 0.001, tempoMoved: true }).count).toBe(0);
      }
    }
  });
});

describe("소리 나는 대로의 곡 (soundedSong)", () => {
  it("PC는 높이가 다른 음의 &만 풀고, 같은 곡이면 늘 같은 객체를 돌려준다", () => {
    const s = song(PC_PROFILE, [note("a", 0, 60, 9, true), note("b", 1, 60, 9, true), note("c", 2, 62, 5)]);
    expect(soundedSong(s).tracks[0]!.notes.map((n) => n.tie)).toEqual(["next", "none", "none"]);
    expect(soundedSong(s)).toBe(soundedSong(s));
    expect(s.tracks[0]!.notes[1]!.tie).toBe("next");
  });

  it("모바일 곡과 풀 &가 없는 PC 곡은 받은 그대로다", () => {
    const m = song(MOBILE_PROFILE, [note("a", 0, 60, 9, true), note("b", 1, 62, 5)]);
    const p = song(PC_PROFILE, [note("a", 0, 60, 9, true), note("b", 1, 60, 9)]);
    expect(soundedSong(m)).toBe(m);
    expect(soundedSong(p)).toBe(p);
  });
});

describe("PC 곡의 슬러: 음역 밖으로 접히는 음과 드럼보", () => {
  it("접으면 같은 높이가 되는 두 음(휘슬 24와 36)도 두 번 친다", () => {
    const notes = [note("a", 0, 24, 4, true), note("b", 1, 36, 12)];
    expect(played(song(PC_PROFILE, notes, "whistle"), PC_PROFILE).map(([at, , vol]) => [at, vol])).toEqual([[0, 4], [1, 12]]);
    expect(played(song(PC_PROFILE, [notes[0]!, { ...notes[1]!, pitch: 24 }], "whistle"), PC_PROFILE).map(([at, , vol]) => [at, vol])).toEqual([[0, 4]]);
  });

  it("모든 PC 악기에서 친 자리와 볼륨이 규칙과 같다: 같은 높이의 &만 이어지고 나머지는 제 볼륨으로 친다", () => {
    for (const { id } of instrumentsOf(PC_PROFILE)) {
      const range = soundingRangeOf(PC_PROFILE, id);
      for (let seed = 1; seed <= 40; seed++) {
        // 한 옥타브씩 떨어진 높이를 섞어 접으면 같아지는 음이 많이 나오게
        const notes = randomNotes(seed, 0).map((n) => ({ ...n, pitch: 24 + n.pitch * 12 + (seed % 12) }));
        const want: [number, number][] = [];
        let vol = 0;
        notes.forEach((n, i) => {
          const prev = notes[i - 1];
          if (prev && prev.tie === "next" && prev.pitch === n.pitch && toFloat(prev.start) + 0.25 === toFloat(n.start)) return;
          vol = n.vol;
          if (vol > 0 && !isSilentPitch(n.pitch, range)) want.push([toFloat(n.start) * 4, vol]);
        });
        expect(played(song(PC_PROFILE, notes, id), PC_PROFILE).map(([at, , v]) => [at, v]), `${id} ${seed}`).toEqual(want);
      }
    }
  });

  it("드럼보: 다른 트랙과 동시에 새로 친 음의 머리가 빠지지 않는다", () => {
    const kit = song(PC_PROFILE, [note("a", 0, 45, 12, true), note("b", 1, 57, 12)], "drum");
    const both: Song = {
      ...kit,
      players: [...kit.players, { id: "p2", name: "q", instrument: { canonical: "snare-drum" } }],
      tracks: [...kit.tracks, { ...kit.tracks[0]!, id: "t2", playerId: "p2", notes: [note("s", 1, 60, 12)] }],
    };
    const heads = (s: Song) =>
      staffRows(s, ["t1", "t2"], staffBars(s), new Map(), PC_PROFILE.volume, undefined, undefined, undefined, undefined, { name: "드럼" })
        .flatMap((r) => r.voices)
        .flatMap((v) => JSON.stringify(v).match(/"noteId":"[a-z]+"|"id":"[a-z]+"/g) ?? [])
        .join();
    expect(heads(both)).toContain('"b"');
    expect(heads(both)).toContain('"s"');
  });
});

describe("PC 타악기의 &: 게임 글에서 한 높이로 모아도 친 횟수와 볼륨이 같다", () => {
  const text = (profile: GameProfile, notes: Note[]) => gameScores(song(profile, notes, "bass-drum"), 3)[0]!.texts[0]!.text;
  const hits = (profile: GameProfile, notes: Note[]) => played(song(profile, notes, "bass-drum"), profile).map(([at, , vol]) => [at, vol]);

  it("높이가 달랐던 두 음은 두 번 치고, 같은 높이의 &는 한 음으로 잇는다", () => {
    const moved = [note("a", 0, 48, 12, true), note("b", 1, 60, 7)];
    const same = [note("a", 0, 48, 12, true), note("b", 1, 48, 7)];
    for (const notes of [moved, same]) {
      const back = parseMml(text(PC_PROFILE, notes), { lengths: PC_PROFILE.length }).notes.map((n, i) => ({ ...n, id: `r${i}` }));
      expect(hits(PC_PROFILE, back)).toEqual(hits(PC_PROFILE, notes));
    }
    expect(hits(PC_PROFILE, moved)).toEqual([[0, 12], [1, 7]]);
    expect(hits(PC_PROFILE, same)).toEqual([[0, 12]]);
  });

  it("모바일은 전처럼 이어 적는다", () => {
    expect(text(MOBILE_PROFILE, [note("a", 0, 48, 12, true), note("b", 1, 60, 7)])).toContain("c2");
  });

  it("무작위 곡 200개 (심벌즈의 징 소리 자리 39 앞뒤도)", () => {
    for (const canonical of PC_PROFILE.pitchlessInstruments) {
      for (let seed = 1; seed <= 200; seed++) {
        const s = song(PC_PROFILE, randomNotes(seed, seed % 2 ? 60 : 38), canonical);
        const back = parseMml(gameScores(s, 3)[0]!.texts[0]!.text, { lengths: PC_PROFILE.length }).notes.map((n, i) => ({ ...n, id: `r${i}` }));
        const strip = (h: Heard[]) => h.map(([at, , vol]) => [at, vol]);
        expect(strip(played(song(PC_PROFILE, back, canonical), PC_PROFILE)), `${canonical} ${seed}`).toEqual(strip(played(s, PC_PROFILE)));
      }
    }
  });
});

describe("PC 곡의 슬러: 볼륨 표시와 편집", () => {
  const notes = [note("a", 0, 60, 0, true), note("b", 1, 64, 12, true), note("c", 2, 64, 3)];
  const s = song(PC_PROFILE, notes);
  const vols = (list: readonly Note[]) => written(list).map((n) => n[2]);

  it("볼륨 숫자·막대·울리는 음 수가 음마다 제 볼륨을 본다 (같은 높이는 한 소리)", () => {
    expect([...volumeLabelNotes(notes, "all", undefined, undefined, undefined, songJoins(s))]).toEqual([["a", 0], ["b", 12]]);
    expect(volumeBars(notes, songJoins(s)).map((b) => [b.head.id, b.vol])).toEqual([["a", 0], ["b", 12]]);
    expect(volumeBars(notes, true).map((b) => b.head.id)).toEqual(["a"]);
    expect(soundingAt(s, 0.3)).toBe(1);
    expect(soundingAt({ ...s, meta: { ...s.meta, profileId: "mobile" } }, 0.3)).toBe(0);
  });

  it("볼륨을 올려도 뒤 음을 앞 음 볼륨으로 덮지 않는다", () => {
    const up = { kind: "shift", by: 1 } as const;
    expect(vols(changeVolumes(notes, up, PC_PROFILE).notes)).toEqual([1, 13, 13]);
    expect(vols(changeVolumes(notes, up, MOBILE_PROFILE).notes)).toEqual([1, 1, 1]);
  });

  it("앞 음을 지우거나 뒤 음을 잘라도 제 볼륨을 지킨다", () => {
    expect(vols(removeNotes(notes, new Set(["a"]), false))).toEqual([12, 3]);
    expect(vols(removeNotes(notes, new Set(["a"]), true))).toEqual([0, 3]);
    expect(splitNote(notes, "b", rat(3, 8), "x", false)![2].vol).toBe(12);
    expect(splitNote(notes, "b", rat(3, 8), "x", true)![2].vol).toBe(0);
  });

  it("같은 높이로 이은 음 가운데 하나의 높이를 바꾸면, 새로 치게 된 음은 들리던 볼륨을 지킨다", () => {
    const tied = [note("a", 0, 60, 4, true), note("b", 1, 60, 12)];
    const up = new Map([["a", { ...tied[0]!, pitch: 62 }]]);
    expect(vols(replaceNotes(tied, up, undefined, false))).toEqual([4, 4]);
    expect(vols(replaceNotes(tied, up, undefined, true))).toEqual([4, 12]); // 모바일은 여전히 이어지므로 적힌 v를 두어도 4로 난다
    expect([...chainVolumes(replaceNotes(tied, up, undefined, true), true).values()]).toEqual([4, 4]);
  });

  it("무작위 곡 200개: 음 하나의 높이를 바꾸거나 지워도 나머지 음의 들리는 볼륨은 그대로다", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const list = randomNotes(seed);
      const was = chainVolumes(list, false);
      const at = seed % list.length;
      const picked = list[at]!;
      // 아무 음과도 같지 않은 높이로 옮긴다 (같아지면 앞 음에 이어져 볼륨이 바뀌는 것이 맞다)
      for (const edited of [replaceNotes(list, new Map([[picked.id, { ...picked, pitch: 70 }]]), undefined, false), removeNotes(list, new Set([picked.id]), false)]) {
        const now = chainVolumes(edited, false);
        for (const n of edited) expect(now.get(n.id), `${seed} ${n.id}`).toBe(was.get(n.id));
      }
    }
  });
});
