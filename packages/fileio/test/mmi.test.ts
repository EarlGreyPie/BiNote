import { describe, expect, it } from "vitest";
import { rat } from "@mmlce/core";
import { groupMmiPlayers, mmiLayout, readMmi, readProject, recommendedMmiGroups, writeMmi, writeProject } from "../src/index.js";

const SAMPLE = [
  "[mml-score]",
  "version=1",
  "title=연습곡",
  "author=EarlGreyPie",
  "time=4/4",
  "tempo=0T140,384T100",
  "mml-track=MML@l8cdefgab>c,",
  "  o3c1,",
  "  o3g1;",
  "name=피아노",
  "program=21",
  "songProgram=-1",
  "panpot=64",
  "visible=true",
  "mml-track=MML@r1c1,,,;",
  "name=류트",
  "program=0",
  "songProgram=-1",
  "startDelta=96",
  "[marker]",
  "384=B",
].join("\n");

describe("readMmi", () => {
  it("멜로디·화음1·화음2를 화음별 트랙으로 푼다", () => {
    const { song, diagnostics } = readMmi(SAMPLE);
    expect(diagnostics).toEqual([]);
    expect(song.players.map((p) => [p.name, p.instrument.program])).toEqual([
      ["피아노", 21],
      ["류트", 0],
    ]);
    expect(song.tracks.map((t) => t.name)).toEqual([
      "피아노 멜로디", "피아노 화음1", "피아노 화음2", "류트 멜로디",
    ]);
    expect(song.tracks[1]!.notes[0]!.pitch).toBe(48);
  });

  it("마비꼬 트랙 표시(mmlDialect): 어긋난 길이 찾기가 마비꼬 규칙을 쓰게. 프로젝트로 저장해도 남는다", () => {
    const { song } = readMmi(SAMPLE);
    expect(song.tracks.map((t) => t.mmlDialect)).toEqual(["mabiicco", "mabiicco", "mabiicco", "mabiicco"]);
    expect(readProject(writeProject(song)).song.tracks.map((t) => t.mmlDialect)).toEqual(["mabiicco", "mabiicco", "mabiicco", "mabiicco"]);
    // 모르는 값은 받지 않는다
    const raw = JSON.parse(writeProject(song));
    raw.song.tracks[0].mmlDialect = "3mle";
    expect(readProject(JSON.stringify(raw)).song.tracks[0]!.mmlDialect).toBeUndefined();
  });

  it("tempo= 줄(96TPQN)과 마커, startDelta", () => {
    const { song } = readMmi(SAMPLE);
    expect(song.tempo).toEqual([
      { at: rat(0), bpm: 140 },
      { at: rat(1), bpm: 100 },
    ]);
    expect(song.markers).toEqual([{ id: "m1", at: rat(1), label: "B" }]);
    // startDelta=96 = 4분음표 하나만큼 늦게 시작
    expect(song.tracks[3]!.notes[0]!.start).toEqual(rat(5, 4));
  });

  it("쓰고 다시 읽으면 같은 음과 템포", () => {
    const a = readMmi(SAMPLE).song;
    const { text } = writeMmi(a);
    const b = readMmi(text).song;
    const notes = (s: typeof a) =>
      s.tracks.map((t) => t.notes.map((n) => [n.start, n.dur, n.pitch, n.vol, n.tie]));
    expect(notes(b)).toEqual(notes(a));
    expect(b.tempo).toEqual(a.tempo);
    expect(b.markers).toEqual(a.markers);
  });
});

describe("writeMmi 왕복 보존", () => {
  it("음수 startDelta로 당겨진 음을 잃지 않는다", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@c1,,;\nname=t\nprogram=0\nstartDelta=-96\n").song;
    expect(a.tracks[0]!.notes[0]!.start).toEqual(rat(-1, 4));
    const { text } = writeMmi(a);
    expect(text).toContain("startDelta=-96");
    const b = readMmi(text).song;
    expect(b.tracks[0]!.notes.map((n) => [n.start, n.dur, n.pitch])).toEqual(a.tracks[0]!.notes.map((n) => [n.start, n.dur, n.pitch]));
  });

  it("음수 startDelta로 당겨진 음과 원문 시작 자리는 .mme로 두 번 저장했다 열어도 남는다 (점검 S03)", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@c4d4,,;\nname=t\nprogram=0\nstartDelta=-96\n").song;
    expect(a.tracks[0]!.notes.map((n) => n.start)).toEqual([rat(-1, 4), rat(0)]);
    expect(a.tracks[0]!.mml?.offset).toEqual(rat(-1, 4));
    // 자동 보존과 복구도 같은 writeProject·readProject 길을 쓴다
    const once = readProject(writeProject(a));
    expect(once.diagnostics).toEqual([]);
    const twice = readProject(writeProject(once.song));
    expect(twice.diagnostics).toEqual([]);
    expect(twice.song).toEqual(once.song);
    expect(twice.song.tracks).toEqual(a.tracks);
    // 다시 .mmi로 써도 startDelta로 되돌아간다
    const text = writeMmi(twice.song).text;
    expect(text).toContain("startDelta=-96");
    expect(readMmi(text).song.tracks[0]!.notes.map((n) => [n.start, n.dur, n.pitch])).toEqual(a.tracks[0]!.notes.map((n) => [n.start, n.dur, n.pitch]));
  });

  it("음수 startDelta 트랙 맨 앞의 템포도 .mme로 저장했다 열면 남는다 (점검 S03 재점검)", () => {
    const a = readMmi("[mml-score]\ntempo=0T150\nmml-track=MML@t150c4d4,,;\nname=t\nprogram=0\nstartDelta=-96\n").song;
    expect(a.tempo).toEqual([{ at: rat(-1, 4), bpm: 150 }]);
    const once = readProject(writeProject(a));
    expect(once.diagnostics).toEqual([]);
    expect(once.song.tempo).toEqual(a.tempo);
    expect(readProject(writeProject(once.song)).song.tempo).toEqual(a.tempo);
    expect(writeMmi(once.song).text).toContain("MML@t150");
  });

  it("음수 startDelta를 되돌려 쓸 때 템포 자리도 같이 옮긴다", () => {
    const a = readMmi("[mml-score]\ntime=4/4\ntempo=96T90\nmml-track=MML@c1,,;\nprogram=0\nstartDelta=-96\n").song;
    const b = readMmi(writeMmi(a).text).song;
    expect(b.tempo).toEqual(a.tempo);
  });

  it("[time-signature]에 곡 처음 박자가 있으면 머리의 time= 대신 그 박자만 둔다", () => {
    const a = readMmi("[mml-score]\ntime=4/4\nmml-track=MML@c1c1,,;\nname=t\nprogram=0\n[time-signature]\n0=3/4\n").song;
    expect(a.timeSig).toEqual([{ at: rat(0), beats: 3, unit: 4 }]);
  });

  it("글을 분수로 읽어 밀린 되풀이 템포가 지나간 템포를 다시 켜지 않는다", () => {
    // c5&c20 = 95틱(분수로는 96)이 네 번: 마비꼬 자리는 380틱, 404틱인데 분수로 읽으면 384틱, 408틱이다
    const text = "t162c5&c20d5&d20e5&e20f5&f20t100g16t162a4";
    const file = `[mml-score]\ntempo=0T162,380T100,404T162\nmml-track=MML@${text},,;\nname=t\nprogram=0\n`;
    expect(readMmi(file).song.tempo.map((e) => [(e.at.n * 384) / e.at.d, e.bpm])).toEqual([[0, 162], [380, 100], [404, 162]]);
    // tempo= 줄에 없는 템포는 그대로 읽는다
    const more = readMmi(file.replace("a4,,", "a4t90b4,,")).song.tempo;
    expect(more.map((e) => e.bpm)).toEqual([162, 100, 162, 90]);
  });

  it("곡 중간 박자 변화를 [time-signature]로 남긴다", () => {
    const a = readMmi("[mml-score]\ntime=4/4\nmml-track=MML@c1c1,,;\nname=t\nprogram=0\n[time-signature]\n384=3/4\n").song;
    const b = readMmi(writeMmi(a).text).song;
    expect(b.timeSig).toEqual([
      { at: rat(0), beats: 4, unit: 4 },
      { at: rat(1), beats: 3, unit: 4 },
    ]);
  });
});

describe("writeMmi 격자 경고", () => {
  it("96TPQN에 안 맞는 음이 있으면 경고", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@c7c7,,;\nname=t\nprogram=0\n").song;
    const { diagnostics } = writeMmi(a);
    expect(diagnostics).toMatchObject([{ code: "mmi-off-grid", params: { count: 2 } }]);
  });

  it("마비꼬 추가 팩 번호(팩 × 512 + 번호)는 팩 안 번호로 악기를 찾고, 저장할 때 같은 번호로 쓴다", () => {
    const text = [
      "[mml-score]",
      "mml-track=MML@c4,,;",
      "name=하프",
      "program=1048",
      "mml-track=MML@d4,,;",
      "name=북",
      "program=1090",
      "mml-track=MML@e4,,;",
      "name=기타",
      "program=1566",
    ].join("\n");
    const { song } = readMmi(text);
    // 24.2 하프, 66.2 북. 30.3은 팩마다 다른 모바일 악기라 번호 그대로 둔다
    expect(song.players.map((p) => p.instrument)).toEqual([
      { canonical: "harp", program: 1048 },
      { canonical: "bass-drum", program: 1090 },
      { canonical: "mabi:1566", program: 1566 },
    ]);
    expect([...writeMmi(song).text.matchAll(/^program=(\d+)$/gm)].map((m) => m[1])).toEqual(["1048", "1090", "1566"]);
  });
});

describe("writeMmi 노래 파트·mml-track 설정·원문 보존 (점검 S07)", () => {
  const SONG_PART = [
    "[mml-score]",
    "tempo=0T120",
    "mml-track=MML@t120l8cdef,e,g,o5c;",
    "name=A",
    "program=21",
    "songProgram=5",
    "panpot=20",
    "visible=false",
  ].join("\n");

  it("노래 칸은 같은 mml-track의 4번째 칸으로, songProgram·panpot·visible도 그대로 돌려 쓴다", () => {
    const a = readMmi(SONG_PART).song;
    expect(a.players.map((p) => [p.name, p.instrument.program])).toEqual([
      ["A", 21],
      ["A 노래", 5],
    ]);
    expect(a.tracks.map((t) => [t.name, t.mix, t.mmiSong])).toEqual([
      ["A 멜로디", { pan: 20, visible: false }, undefined],
      ["A 화음1", { pan: 20, visible: false }, undefined],
      ["A 화음2", { pan: 20, visible: false }, undefined],
      ["A 노래", { pan: 20, visible: false }, true],
    ]);
    const { text } = writeMmi(a);
    expect(text.match(/^mml-track=.*$/gm)).toEqual(["mml-track=MML@t120l8cdef,e,g,o5c;"]);
    expect(text).toContain("name=A\nprogram=21\nsongProgram=5\npanpot=20\nvisible=false\n");
    const b = readMmi(text).song;
    expect(b.players).toEqual(a.players);
    expect(b.tracks).toEqual(a.tracks);
  });

  it("노래 악기가 연주 악기와 같으면(songProgram=-1로 읽은 곡) -1로 쓴다", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@c4,,,d4;\nname=A\nprogram=21\nsongProgram=-1\n").song;
    const { text } = writeMmi(a);
    expect(text).toContain("mml-track=MML@c4,,,d4;\nname=A\nprogram=21\nsongProgram=-1\npanpot=64\nvisible=true");
  });

  it("다시 출력할 때도(원문이 없을 때) 노래 칸·노래 시작 자리를 지킨다", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@c4d4,,,e4;\nname=A\nprogram=0\nstartDelta=-96\nstartSongDelta=0\n").song;
    expect(a.tracks.map((t) => t.notes[0]!.start)).toEqual([rat(-1, 4), rat(0)]);
    const edited = { ...a, tracks: a.tracks.map(({ mml: _mml, ...t }) => t) };
    const { text } = writeMmi(edited);
    expect(text.match(/^mml-track=.*$/gm)).toHaveLength(1);
    expect(text).toContain("startDelta=-96\nstartSongDelta=0\n");
    const b = readMmi(text).song;
    const notes = (s: typeof a) => s.tracks.map((t) => [t.mmiSong, t.notes.map((n) => [n.start, n.dur, n.pitch])]);
    expect(notes(b)).toEqual(notes(a));
  });

  it("노래 트랙과 mml-track 설정은 .mme로 저장했다 열어도 남는다", () => {
    const a = readMmi(SONG_PART).song;
    const once = readProject(writeProject(a));
    expect(once.diagnostics).toEqual([]);
    expect(once.song.tracks).toEqual(a.tracks);
    expect(writeMmi(once.song).text).toBe(writeMmi(a).text);
  });

  it("원문이 있으면 l·o 습관을 지켜 그대로 쓰고, 고친 트랙이 있으면 출력기로 새로 쓴다", () => {
    const a = readMmi("[mml-score]\ntempo=0T120\nmml-track=MML@t120l8o5cdef,,;\nname=A\nprogram=0\n").song;
    expect(writeMmi(a).text).toContain("mml-track=MML@t120l8o5cdef,,;");
    const edited = { ...a, tracks: a.tracks.map(({ mml: _mml, ...t }) => t) };
    const text = writeMmi(edited).text;
    expect(text).not.toContain("l8o5cdef");
    expect(readMmi(text).song.tracks[0]!.notes.map((n) => [n.start, n.pitch])).toEqual(a.tracks[0]!.notes.map((n) => [n.start, n.pitch]));
  });

  it("원문에 템포가 없으면(tempo= 줄에만 있는 곡) 첫 파트 원문의 음 경계에 템포를 끼우고, 양수 startDelta도 그대로 쓴다", () => {
    const a = readMmi(SAMPLE).song;
    const { text } = writeMmi(a);
    expect(text).toContain("mml-track=MML@l8t140cdefgab>ct100,o3c1,o3g1;");
    expect(text).toContain("mml-track=MML@r1c1,,;\nname=류트\nprogram=0\nsongProgram=-1\nstartDelta=96\n");
    const b = readMmi(text).song;
    const notes = (s: typeof a) => s.tracks.map((t) => t.notes.map((n) => [n.start, n.dur, n.pitch, n.vol, n.tie]));
    expect(notes(b)).toEqual(notes(a));
    expect(b.tempo).toEqual(a.tempo);
  });

  it("음수 startDelta 원문은 시작 자리와 맨 앞 템포를 그대로 쓰고, tempo= 줄에는 음수 tick을 쓰지 않는다", () => {
    const a = readMmi("[mml-score]\ntempo=0T150\nmml-track=MML@t150o5c4d4,,;\nname=t\nprogram=0\nstartDelta=-96\n").song;
    const { text } = writeMmi(a);
    expect(text).toContain("tempo=0T150\n");
    expect(text).toContain("mml-track=MML@t150o5c4d4,,;\nname=t\nprogram=0\nsongProgram=-1\nstartDelta=-96\n");
    const b = readMmi(text).song;
    expect(b.tempo).toEqual(a.tempo);
    expect(b.tracks[0]!.notes.map((n) => [n.start, n.pitch])).toEqual(a.tracks[0]!.notes.map((n) => [n.start, n.pitch]));
  });

  it("칸 구분자(, ;)나 줄바꿈이 든 원문(3MLE 주석 등), 멜로디·화음의 시작 자리가 다른 mml-track은 출력기로 쓴다", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@l8o5cdef,,;\nname=A\nprogram=0\n").song;
    const commented = { ...a, tracks: a.tracks.map((t) => ({ ...t, mml: { text: "l8o5cd/* 가, 나 */ef" } })) };
    expect(writeMmi(commented).text).not.toContain("/*");
    const b = readMmi("[mml-score]\nmml-track=MML@o5c4,o5e4,;\nname=A\nprogram=0\n").song;
    const shifted = { ...b, tracks: b.tracks.map((t, i) => (i === 1 ? { ...t, mml: { ...t.mml!, offset: rat(1, 4) } } : t)) };
    expect(writeMmi(shifted).text).not.toContain("o5c4");
  });
});

describe("writeMmi 노래 칸만 쓴 mml-track (점검 S07 재점검)", () => {
  const notes = (s: ReturnType<typeof readMmi>["song"]) => s.tracks.map((t) => [t.mmiSong, t.notes.map((n) => [n.start, n.dur, n.pitch])]);

  it("앞 mml-track이 따로 있어도 노래 칸만 쓴 mml-track을 그 앞 mml-track에 붙이지 않고 그대로 쓴다", () => {
    const a = readMmi("[mml-score]\ntempo=0T120\nmml-track=MML@t120c4,,;\nname=B\nprogram=0\nmml-track=MML@,,,d4;\nname=A\nprogram=21\nsongProgram=5\npanpot=10\n").song;
    const { text } = writeMmi(a);
    expect(text.match(/^mml-track=.*$/gm)).toEqual(["mml-track=MML@t120c4,,;", "mml-track=MML@,,,d4;"]);
    expect(text).toContain("name=B\nprogram=0\nsongProgram=-1\npanpot=64\nvisible=true\n");
    expect(text).toContain("name=A\nprogram=21\nsongProgram=5\npanpot=10\nvisible=true\n");
    const b = readMmi(text).song;
    expect(b.players).toEqual(a.players);
    expect(b.tracks).toEqual(a.tracks);
  });

  it("곡 첫 mml-track이 노래 칸만 쓰면 템포를 노래 칸에 끼우고, 시작 자리는 startSongDelta로, 다시 출력할 때도 노래 칸을 지킨다", () => {
    const tempoOnly = readMmi("[mml-score]\ntempo=0T120\nmml-track=MML@,,,d4;\nname=A\nprogram=21\nsongProgram=5\n").song;
    expect(writeMmi(tempoOnly).text).toContain("mml-track=MML@,,,t120d4;\nname=A\nprogram=21\nsongProgram=5\npanpot=64\n");
    const a = readMmi("[mml-score]\nmml-track=MML@,,,d4;\nname=A\nprogram=21\nsongProgram=5\nstartDelta=96\n").song;
    const { text } = writeMmi(a);
    expect(text).toContain("mml-track=MML@,,,d4;\nname=A\nprogram=21\nsongProgram=5\nstartSongDelta=96\n");
    expect(notes(readMmi(text).song)).toEqual(notes(a));
    const edited = { ...a, tracks: a.tracks.map(({ mml: _mml, ...t }) => t) };
    const printed = writeMmi(edited).text;
    expect(printed.match(/^mml-track=MML@,,,[^,]+;$/gm)).toHaveLength(1);
    expect(printed).toContain("name=A\nprogram=21\nsongProgram=5\n");
    expect(notes(readMmi(printed).song)).toEqual(notes(a));
  });

  it("값이 빈 panpot=은 가운데(64)로 본다", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@c4,,;\nname=A\nprogram=0\npanpot=\n").song;
    expect(a.tracks[0]!.mix).toBeUndefined();
    expect(writeMmi(a).text).toContain("panpot=64\n");
  });
});

describe("writeMmi 트랙 고르기", () => {
  const FOUR = [
    "[mml-score]",
    "tempo=0T120",
    "mml-track=MML@t120c4,e4,g4;",
    "name=A",
    "program=21",
    "mml-track=MML@c1,,,d1;",
    "name=B",
    "program=0",
    "songProgram=5",
  ].join("\n");

  it("고른 트랙만 쓰고, 묶는 모양은 고른 트랙으로 다시 정한다 (mmiLayout과 같다)", () => {
    const a = readMmi(FOUR).song;
    const ids = a.tracks.map((t) => t.id);
    expect(mmiLayout(a).map((e) => [e.name, e.parts.length, !!e.song])).toEqual([
      ["A", 3, false],
      ["B", 1, true],
    ]);
    // A의 화음1을 빼면 화음2가 화음1 칸으로 당겨진다
    const picked = [ids[0]!, ids[2]!, ids[3]!];
    const { text } = writeMmi(a, { trackIds: picked });
    const back = readMmi(text).song;
    expect(back.tracks.map((t) => t.notes.map((n) => n.pitch))).toEqual([[60], [67], [60]]);
    expect(mmiLayout(a, picked).map((e) => [e.name, e.parts.length, !!e.song])).toEqual([
      ["A", 2, false],
      ["B", 1, false],
    ]);
  });

  it("연주자 트랙을 모두 빼도 그 노래 트랙은 그 연주자 이름의 빈 mml-track 노래 칸으로 간다", () => {
    const a = readMmi(FOUR).song;
    const songTrack = a.tracks.find((t) => t.mmiSong)!;
    const { text } = writeMmi(a, { trackIds: [songTrack.id] });
    expect(text.match(/^mml-track=.*$/gm)).toEqual(["mml-track=MML@,,,t120d1;"]);
    expect(text).toContain("name=B\n");
  });

  it("옥타브째 옮긴 음 알림은 트랙마다 한 번", () => {
    const a = readMmi("[mml-score]\nmml-track=MML@o0c<c<c<c;\nname=A\nprogram=21\n").song;
    const lowered = { ...a, tracks: a.tracks.map(({ mml: _mml, ...t }) => ({ ...t, notes: t.notes.map((n) => ({ ...n, pitch: 5 })) })) };
    const { diagnostics } = writeMmi(lowered);
    expect(diagnostics.filter((d) => d.code === "pitch-unwritable")).toHaveLength(1);
  });
});

describe("writeMmi 직접 묶기 (layout)", () => {
  const SIX = [
    "[mml-score]",
    "tempo=0T120",
    "mml-track=MML@t120c4,d4,e4;",
    "name=A",
    "program=21",
    "mml-track=MML@f4,g4,a4;",
    "name=B",
    "program=0",
  ].join("\n");

  it("이름·순서·칸을 고른 대로 쓰고, 고르지 않은 트랙은 뺀다", () => {
    const a = readMmi(SIX).song;
    const [c, d, e, f, , gA] = a.tracks.map((t) => t.id) as [string, string, string, string, string, string];
    const { text } = writeMmi(a, { layout: [{ name: "둘째", parts: [f, c] }, { name: "첫째", parts: [e], song: d }] });
    expect(text.match(/^name=.*$/gm)).toEqual(["name=둘째", "name=첫째"]);
    const back = readMmi(text).song;
    expect(back.tracks.map((t) => [t.name, t.notes.map((n) => n.pitch)])).toEqual([
      ["둘째 멜로디", [65]],
      ["둘째 화음1", [60]],
      ["첫째 멜로디", [64]],
      ["첫째 노래", [62]],
    ]);
    // 첫 칸 트랙의 악기(류트 0)를 쓰고, 악기가 다른 트랙(피아노 c)을 함께 넣었다고 알린다
    expect(text).toContain("name=둘째\nprogram=0\n");
    expect(writeMmi(a, { layout: [{ name: "둘째", parts: [f, c] }] }).diagnostics.filter((x) => x.code === "mmi-mixed-track")).toEqual([
      { level: "warning", code: "mmi-mixed-track", params: { count: 1 }, span: [0, 0], where: "둘째" },
    ]);
    expect(gA).toBeDefined();
  });

  it("노래 칸 트랙의 팬이 첫 칸과 다르면 알린다 (악기는 노래 악기로 따로 쓰므로 견주지 않는다)", () => {
    const a = readMmi(SIX).song;
    const [c, d] = a.tracks.map((t) => t.id) as [string, string];
    const withPan = { ...a, tracks: a.tracks.map((t) => (t.id === c ? { ...t, mix: { ...t.mix, pan: 10 } } : t.id === d ? { ...t, mix: { ...t.mix, pan: 110 } } : t)) };
    const mixedOf = (song: typeof a) => writeMmi(song, { layout: [{ name: "X", parts: [c], song: d }] }).diagnostics.filter((x) => x.code === "mmi-mixed-track");
    expect(mixedOf(withPan)).toEqual([{ level: "warning", code: "mmi-mixed-track", params: { count: 1 }, span: [0, 0], where: "X" }]);
    expect(mixedOf(a)).toEqual([]);
  });

  it("칸 3개를 넘는 트랙·두 번 넣은 트랙·빈 mml-track은 쓰지 않는다", () => {
    const a = readMmi(SIX).song;
    const ids = a.tracks.map((t) => t.id);
    const { text } = writeMmi(a, { layout: [{ name: "X", parts: [ids[0]!, ids[1]!, ids[2]!, ids[3]!] }, { name: "Y", parts: [ids[0]!] }, { name: "Z", parts: [] }] });
    expect(text.match(/^name=.*$/gm)).toEqual(["name=X"]);
    expect(readMmi(text).song.tracks).toHaveLength(3);
  });
});

describe("마비꼬 가져오기 악보 묶기", () => {
  // BiNote가 6트랙 악보 하나를 저장한 꼴: 피아노 3 + 피아노 1 + 류트 1 + 노래
  const SAVED = [
    "[mml-score]",
    "tempo=0T120",
    "mml-track=MML@t120c4,d4,e4;",
    "name=악보 1 1",
    "program=21",
    "mml-track=MML@f4,,,g4;",
    "name=악보 1 2",
    "program=21",
    "songProgram=5",
    "mml-track=MML@a4,,;",
    "name=악보 1 3",
    "program=0",
    "mml-track=MML@b4,c4,d4;",
    "name=다른 곡",
    "program=21",
  ].join("\n");

  it("권장: 차례로 화음 수까지 한 악보로 모으고, 노래 칸은 따로, 번호만 다른 이름은 원래 이름으로", () => {
    const a = readMmi(SAVED).song;
    const groups = recommendedMmiGroups(a, 6);
    expect(groups.map((g) => [g.name, g.players.length])).toEqual([
      ["악보 1", 3],
      ["악보 1 2 노래", 1],
      ["다른 곡", 1],
    ]);
    const b = groupMmiPlayers(a, groups);
    expect(b.players.map((p) => [p.name, p.instrument.canonical])).toEqual([
      ["악보 1", "piano"],
      ["악보 1 2 노래", a.players.find((p) => p.name === "악보 1 2 노래")!.instrument.canonical],
      ["다른 곡", "piano"],
    ]);
    const first = b.tracks.filter((t) => t.playerId === b.players[0]!.id);
    expect(first.map((t) => t.notes[0]!.pitch)).toEqual([60, 62, 64, 65, 69]);
    // 류트 마비꼬 트랙에서 온 트랙만 트랙 악기를 둔다
    expect(first.map((t) => t.instrument?.canonical)).toEqual([undefined, undefined, undefined, undefined, "lute"]);
  });

  it("화음 수를 넘으면 새 악보, 악기별 화음 수 함수도 받는다", () => {
    const a = readMmi(SAVED).song;
    expect(recommendedMmiGroups(a, 3).map((g) => g.players.length)).toEqual([1, 2, 1, 1]);
    expect(recommendedMmiGroups(a, (inst) => (inst === "piano" ? 4 : 6)).map((g) => g.players.length)).toEqual([2, 1, 2]);
  });

  it("고른 묶음대로: 빠진 마비꼬 트랙은 가져오지 않고, 다시 저장하면 같은 음", () => {
    const a = readMmi(SAVED).song;
    const ids = a.players.map((p) => p.id);
    const b = groupMmiPlayers(a, [{ name: "둘", players: [ids.at(-1)!, ids[0]!] }]);
    expect(b.players.map((p) => p.name)).toEqual(["둘"]);
    expect(b.tracks.map((t) => t.notes[0]!.pitch)).toEqual([71, 60, 62, 60, 62, 64]);
    const back = readMmi(writeMmi(b).text).song;
    expect(back.tracks.map((t) => t.notes[0]!.pitch)).toEqual([71, 60, 62, 60, 62, 64]);
  });
});
