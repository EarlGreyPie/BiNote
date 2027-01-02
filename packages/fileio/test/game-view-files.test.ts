import { describe, expect, it } from "vitest";
import { add, cmp, emptySong, gameNotes, PC_PROFILE, rat, withTicks, MOBILE_PROFILE, type Note, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import { findOffgrid, fixOffgrid, mergeTies, parseMml, sameSound } from "@mmlce/mml";
import { MMI_TICKS_DEFAULT, readMmi, readProject, writeMmi, writeProject } from "../src/index.js";

/** 설계 묶음 2-16(프로젝트 열기)과 묶음 5(마비꼬로 저장할 때 틱 셈으로 쓰기) */
const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano", program: 0 } };
const note = (id: string, start: Rat, dur: Rat, pitch = 60): Note => ({ id, start, dur, pitch, vol: 8, tie: "none" });
const track = (id: string, notes: Note[], mml?: Track["mml"]): Track => ({ id, playerId: "p1", name: id, color: "#000", role: "free", mute: false, solo: false, notes, spelling: {}, ...(mml ? { mml } : {}) });
const song = (tracks: Track[], profileId = "mobile"): Song => ({ ...emptySong({ title: "t", author: "", profileId }), players: [piano], tracks, tempo: [{ at: rat(0), bpm: 120 }] });
const quintuplet = () => Array.from({ length: 5 }, (_, k) => note(`q${k}`, rat(k, 20), rat(1, 20), 60));
const septuplet = () => Array.from({ length: 7 }, (_, k) => note(`s${k}`, add(rat(1, 4), rat(k, 28)), rat(1, 28), 64));
const TICK = withTicks(MOBILE_PROFILE.length);
/** .mmi 첫 mml-track의 멜로디 칸 글 */
const melody = (mmi: string) => /mml-track=MML@([^,;]*)/.exec(mmi)![1]!;
/** 템포 글자를 뺀 글 */
const bare = (text: string) => text.replace(/t\d+/g, "");

describe("2-16 PC 프로젝트 열기", () => {
  it("칸 밖 음과 끝 쉼표 원문이 있는 PC 곡을 저장·열면 곡이 같고, 바로 다시 저장해도 파일 내용이 같다", () => {
    const s = song([track("a", quintuplet()), track("b", [note("x", rat(1, 5), rat(1, 4))], { text: "r5c4r1t120" })], "pc");
    const text = writeProject(s);
    const back = readProject(text).song;
    expect(back.tracks.map((t) => t.notes)).toEqual(s.tracks.map((t) => t.notes));
    expect(back.tracks[1]!.mml).toEqual(s.tracks[1]!.mml);
    // 저장 시각 줄만 다르다
    const noTime = (t: string) => t.replace(/"savedAt": "[^"]*"/, "");
    expect(noTime(writeProject(back))).toBe(noTime(text));
  });
});

describe("묶음 5: 마비꼬로 저장할 때 틱 셈으로 쓰기", () => {
  it("기본값은 켜짐 (설정 한 줄)", () => {
    expect(MMI_TICKS_DEFAULT).toBe(true);
  });

  it("5-1 모바일 곡의 4분 5잇단을 켜고 저장: 글 l20ccc19cc, 틱 셈으로 96틱. 곡은 1/20 다섯 그대로", () => {
    const s = song([track("a", quintuplet())]);
    const { text, diagnostics } = writeMmi(s, { ticks: true });
    expect(bare(melody(text))).toBe("l20v8ccc19cc");
    expect(parseMml(melody(text), { lengths: TICK }).end).toEqual(rat(96, 384));
    expect(s.tracks[0]!.notes[1]!.dur).toEqual(rat(1, 20));
    expect(diagnostics.map((d) => d.code)).toContain("mmi-ticked");
    expect(diagnostics.map((d) => d.code)).not.toContain("mmi-off-grid");
  });

  it("5-2 끄고 저장하면 지금과 같은 파일 (선택지를 주지 않은 것과 한 글자도 같다)", () => {
    const s = song([track("a", [...quintuplet(), ...septuplet()])]);
    expect(writeMmi(s, { ticks: false }).text).toBe(writeMmi(s).text);
    expect(writeMmi(s, { ticks: false }).diagnostics.map((d) => d.code)).toContain("mmi-off-grid");
  });

  it("5-3 틱 칸 위에만 음이 있는 곡은 켜고 끈 두 파일을 틱 셈으로 읽은 음이 같다", () => {
    const s = song([track("a", [note("a", rat(0), rat(1, 4)), note("b", rat(1, 4), rat(3, 16)), note("c", rat(7, 16), rat(1, 16), 67)])]);
    const on = melody(writeMmi(s, { ticks: true }).text);
    const off = melody(writeMmi(s, { ticks: false }).text);
    expect(sameSound(parseMml(on, { lengths: TICK }).notes, parseMml(off, { lengths: TICK }).notes)).toBe(true);
  });

  it("5-4 켜고 저장한 .mmi를 다시 열고 어긋난 길이를 모두 고치면 5잇단·7잇단이 정확한 분수로 돌아온다", () => {
    const original = [...quintuplet(), ...septuplet()];
    const saved = writeMmi(song([track("a", original)]), { ticks: true }).text;
    const opened = readMmi(saved).song;
    const fixed = fixOffgrid(findOffgrid(opened)).apply(opened);
    const notes = mergeTies(fixed.tracks.flatMap((t) => t.notes).sort((a, b) => cmp(a.start, b.start)));
    expect(notes.map((n) => [n.start, n.dur])).toEqual(original.map((n) => [n.start, n.dur]));
  });

  it("5-5 6틱보다 짧은 음이 있는 곡도 저장되고 알림에 짧은 음 수가 나온다", () => {
    const s = song([track("a", [note("a", rat(0), rat(1, 128)), note("b", rat(1, 128), rat(1, 4))])]);
    expect(gameNotes(s.tracks[0]!.notes, TICK).issues.length).toBeGreaterThan(0);
    const r = writeMmi(s, { ticks: true });
    expect(r.text).toContain("mml-track=");
    expect(r.diagnostics.find((d) => d.code === "mmi-tick-short")?.params).toEqual({ count: 1 });
  });

  it("곡이 이미 PC 게임이면 선택지는 아무 일도 하지 않는다 (곡 셈이 이미 틱)", () => {
    const s = song([track("a", quintuplet())], "pc");
    expect(writeMmi(s, { ticks: true }).text).toBe(writeMmi(s, { ticks: false }).text);
    expect(PC_PROFILE.length.ticks?.perWhole).toBe(384);
  });

  it("l5 원문이 있는 모바일 곡은 켜면 원문 대신 틱 셈 글로 다시 쓴다 (끄면 원문 그대로)", () => {
    const notes = Array.from({ length: 5 }, (_, k) => note(`n${k}`, rat(k, 5), rat(1, 5)));
    const s = song([track("a", notes, { text: "l5ccccc" })]);
    expect(bare(melody(writeMmi(s, { ticks: false }).text))).toBe("l5ccccc");
    const on = melody(writeMmi(s, { ticks: true }).text);
    expect(bare(on)).not.toBe("l5ccccc");
    expect(parseMml(on, { lengths: TICK }).end).toEqual(rat(1));
  });

  it("Codex: 마지막 음 뒤 l5 쉼표 다음 템포가 틱 셈에서 밀리는 원문은 다시 쓴다 (tempo= 줄과 본문 템포 자리가 같다)", () => {
    // c4r5t150r1: t150은 곡 셈으로 9/20 (172.8틱 → tempo= 줄 173), 마비꼬 셈 원문 그대로면 172틱
    const s = { ...song([track("a", [note("a", rat(0), rat(1, 4))], { text: "c4r5t150r1" })]), tempo: [{ at: rat(0), bpm: 120 }, { at: rat(9, 20), bpm: 150 }] };
    const text = writeMmi(s, { ticks: true }).text;
    expect(text).toContain("tempo=0T120,173T150");
    const body = parseMml(melody(text), { lengths: TICK });
    expect(body.tempo.map((e) => [Math.round(e.at.n * 384 / e.at.d), e.bpm])).toContainEqual([173, 150]);
  });

  it("Codex: 틱 셈으로 다시 쓴 트랙도 원문 끝 쉼표 길이를 지킨다", () => {
    const notes = Array.from({ length: 5 }, (_, k) => note(`n${k}`, rat(k, 5), rat(1, 5)));
    const s = song([track("a", notes, { text: "l5ccccc r1" })]);
    // 끄면 원문 그대로 두 온음표 길이
    expect(parseMml(melody(writeMmi(s, { ticks: false }).text)).end).toEqual(rat(2));
    const on = melody(writeMmi(s, { ticks: true }).text);
    expect(bare(on)).not.toContain("l5ccccc");
    expect(parseMml(on, { lengths: TICK }).end).toEqual(rat(2));
    // 게임 길이도 원문과 같다: 원문 맨 끝 쉼표는 게임이 빼므로, 덧붙인 끝 쉼표도 템포 없이 둔다
    const off = melody(writeMmi(s, { ticks: false }).text);
    expect(parseMml(on, { lengths: TICK }).gameEnd).toEqual(parseMml(off).gameEnd);
  });

  it("틱 셈으로 다시 쓴 트랙: 끝 쉼표 사이 템포 뒤 맨 끝 쉼표도 원문처럼 게임 길이에서 빠진다", () => {
    const notes = Array.from({ length: 5 }, (_, k) => note(`n${k}`, rat(k, 5), rat(1, 5)));
    const s = { ...song([track("a", notes, { text: "l5ccccc t80 r4 r4" })]), tempo: [{ at: rat(0), bpm: 120 }, { at: rat(1), bpm: 80 }] };
    const on = parseMml(melody(writeMmi(s, { ticks: true }).text), { lengths: TICK });
    const off = parseMml(melody(writeMmi(s, { ticks: false }).text));
    expect(on.end).toEqual(off.end);
    expect(on.gameEnd).toEqual(off.gameEnd);
    expect(on.tempo.map((e) => [e.at, e.bpm])).toContainEqual([rat(1), 80]);
  });
});
