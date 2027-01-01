import { afterEach, describe, expect, it, vi } from "vitest";
import { clipNotes, History, songProfile } from "@mmlce/core";
import { readMmlAt } from "@mmlce/fileio";
import { setSongProfile } from "@mmlce/mml";

vi.stubGlobal("$state", Object.assign((v: unknown) => v, { raw: (v: unknown) => v }));
const { noteClipboard, withGame } = await import("../src/lib/noteClipboard.svelte");

const song = () => readMmlAt("MML@o5c;").song;
const copy = (s: ReturnType<typeof song>) => {
  const track = s.tracks[0]!;
  noteClipboard.clip = withGame(clipNotes(track.notes)!, s, [track.id]);
};
const pasted = (s: ReturnType<typeof song>) => noteClipboard.take(s, () => s.tracks[0])!.notes.map((n) => n.pitch);

afterEach(() => (noteClipboard.clip = undefined));

describe("복사한 음과 곡의 게임 이름표", () => {
  it("게임 바꾸기를 실행 취소하고 다시 실행해도 복사한 음은 늘 곡에 적힌 그대로 붙는다", () => {
    const history = new History(song());
    copy(history.song);
    const was = pasted(history.song);
    const command = setSongProfile("pc");
    const from = songProfile(history.song).id;
    history.run(command);
    noteClipboard.switched(command, from, "pc");
    expect(pasted(history.song)).toEqual(was);
    const undone = history.undoCommand;
    history.undo();
    noteClipboard.stepped(undone, "undo");
    expect(pasted(history.song)).toEqual(was);
    const again = history.redoCommand;
    history.redo();
    noteClipboard.stepped(again, "redo");
    expect(pasted(history.song)).toEqual(was);
  });

  it("바꾼 뒤에 새로 복사한 음이나 다른 게임 곡에서 복사해 둔 음의 이름표는 건드리지 않는다", () => {
    const mobile = song();
    const command = setSongProfile("pc");
    const pc = command.apply(mobile);
    copy(mobile);
    noteClipboard.switched(command, "mobile", "pc");
    copy(pc);
    noteClipboard.stepped(command, "undo");
    expect(noteClipboard.clip?.game?.profileId).toBe("pc");
    // PC 곡에서 복사한 음을 든 채 모바일 곡의 게임을 바꿔도 PC 음 그대로다
    noteClipboard.switched(command, "mobile", "pc");
    noteClipboard.stepped(command, "undo");
    expect(noteClipboard.clip?.game?.profileId).toBe("pc");
  });
});
