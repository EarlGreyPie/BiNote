import { History, PC_PROFILE, songProfile, type Song } from "@mmlce/core";
import { groupMmiPlayers, read3mle, readMmi, readMmlAt, recommendedMmiGroups } from "@mmlce/fileio";
import { appendSong, setTrackText, setTracksNotes, trackSource } from "@mmlce/mml";
import { describe, expect, it } from "vitest";
import { appendedIds, noVolumePlan, replacedIds } from "../src/lib/noVolume";

// v 없이 시작하는 글 알림: v8로 읽은 음 가운데 v가 나오기 전의 것만 게임 크기(모바일 v15)로 바꾼다

const vols = (song: Song) => song.tracks.map((tr) => tr.notes.map((n) => n.vol));
const raise = (song: Song, ids: readonly string[]) => {
  const plan = noVolumePlan(song, ids);
  return plan ? setTracksNotes(plan.changes, "v15").apply(song) : song;
};

describe("v 없이 시작하는 글", () => {
  it("첫 v 앞의 음만 세고, v가 있는 트랙과 음 없는 트랙은 세지 않는다", () => {
    const { song, noVolume } = readMmlAt("MML@cdv12e,v8cde,l4r1v3c,cde,r1;");
    expect(vols(song)).toEqual([[8, 8, 12], [8, 8, 8], [3], [8, 8, 8], []]);
    const plan = noVolumePlan(song, noVolume)!;
    expect([plan.read, plan.game, plan.changes.map((c) => c.trackId)]).toEqual([8, 15, ["t1", "t4"]]);
    expect(vols(raise(song, noVolume))).toEqual([[15, 15, 12], [8, 8, 8], [3], [15, 15, 15], []]);
  });

  it("바꾸면 화면 글의 첫 음에 v15가 적히고, 실행 취소 한 번에 돌아온다", () => {
    const { song, noVolume } = readMmlAt("MML@cdv12e,cde;");
    const history = new History(song);
    history.run(setTracksNotes(noVolumePlan(song, noVolume)!.changes, "v15"));
    for (const tr of history.song.tracks) expect(trackSource(history.song, tr).text).toMatch(/^[^cde]*v15/);
    history.undo();
    expect(vols(history.song)).toEqual(vols(song));
  });

  it("& 사슬은 첫 음을 따라 함께 바뀐다", () => {
    const { song, noVolume } = readMmlAt("MML@c&dv10e;");
    expect(vols(raise(song, noVolume))).toEqual([[15, 15, 10]]);
  });

  it("그 사이 다른 크기로 고친 음은 건드리지 않고, 다 바꿨으면 알릴 것이 없다", () => {
    const { song, noVolume } = readMmlAt("MML@cde;");
    const edited = { ...song, tracks: song.tracks.map((tr) => ({ ...tr, notes: tr.notes.map((n, i) => (i === 0 ? { ...n, vol: 5 } : n)) })) };
    expect(vols(raise(edited, noVolume))).toEqual([[5, 15, 15]]);
    expect(noVolumePlan(raise(song, noVolume), noVolume)).toBeUndefined();
  });

  it("마비노기(PC)는 게임의 값을 재지 않아 알리지 않는다", () => {
    const { song, noVolume } = readMmlAt("MML@cde;", { profileId: PC_PROFILE.id });
    expect(songProfile(song).startVolume).toBeNull();
    expect(noVolume).toHaveLength(3);
    expect(noVolumePlan(song, noVolume)).toBeUndefined();
  });

  it("권으로 이으면 권마다 v 앞의 음을 센다 (이은 트랙에는 원문이 없다)", () => {
    const { song, noVolume } = readMmlAt("MML@v8cd;\nMML@efv9g;", { mode: "book", gapMs: null });
    expect(vols(raise(song, noVolume))).toEqual([[8, 8, 15, 15, 9]]);
  });

  it("3MLE와 마비꼬 파일도 같은 규칙이고, 마비꼬 악보를 모아도 그대로다", () => {
    const three = read3mle("[Settings]\nTitle=a\n[Channel1]\ncdv5e\n[Channel2]\nv8c\n");
    expect(vols(raise(three.song, three.noVolume))).toEqual([[15, 15, 5], [8]]);
    const mmi = readMmi("[mml-score]\nversion=1\ntitle=a\nmml-track=MML@cd,v8e,f;\nname=a\nprogram=0\nsongProgram=-1\npanpot=64\n");
    const grouped = groupMmiPlayers(mmi.song, recommendedMmiGroups(mmi.song, () => 3));
    expect(vols(raise(grouped, mmi.noVolume))).toEqual([[15, 15], [8], [15]]);
  });

  it("지금 곡에 추가하거나 트랙을 덮어쓴 뒤에도 그 음만 찾는다", () => {
    const base = readMmlAt("MML@v8gg;").song;
    const pasted = readMmlAt("MML@v7c,cdv9e;");
    const after = appendSong(pasted.song).apply(base);
    expect(vols(raise(after, appendedIds(pasted.song, pasted.noVolume, after)))).toEqual([[8, 8], [7], [15, 15, 9]]);
    const replaced = setTrackText("t1", "abv4c").apply(base);
    expect(vols(raise(replaced, replacedIds(replaced, "t1", "abv4c")))).toEqual([[15, 15, 4]]);
  });
});
