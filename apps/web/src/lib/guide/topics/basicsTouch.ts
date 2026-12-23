import type { MessageKey } from "@mmlce/i18n";
import type { ViewMode } from "../../viewRules";
import type { GuideFacts, GuideNeed, GuideStep, GuideTopic } from "../types";

/**
 * 주제 "기본 기능 써 보기 (터치)" (설계_단축키_튜토리얼.md 5장): 키보드용(basics.ts)과 따로 둔 별개의 주제.
 * 숫자 입력기·입력판·손가락 끌기처럼 조작이 달라서 걸음을 숨기는 대신 처음부터 따로 적는다.
 * 끝난 것은 명령을 실행했는지(ui.commands: 단추·메뉴·키 모두) 또는 곡·화면 상태가 바뀌었는지로 본다.
 * 연습 곡·보기 단추·틀은 키보드용과 같다 (피아노롤·오선보 환희의 송가, 타브 대니 보이)
 */

const count = (r: Readonly<Record<string, number>> | undefined, id: string) => r?.[id] ?? 0;
/** 명령 가운데 하나를 실행했으면 끝 (단추·메뉴·키) */
const ran =
  (...ids: string[]) =>
  (now: GuideFacts, base: GuideFacts) =>
    ids.some((id) => count(now.ui.commands, id) > count(base.ui.commands, id));

/** 글 열쇠: guide.basicsTouch.{걸음}, 보기마다 다르면 .{보기} */
const k = (id: string): MessageKey => `guide.basicsTouch.${id}` as MessageKey;
const byView = (id: string, views: readonly ViewMode[]): Partial<Record<ViewMode, MessageKey>> => Object.fromEntries(views.map((v) => [v, k(`${id}.${v}`)]));

const NEED_SONG: GuideNeed = { ok: (f) => f.song.open, text: "guide.basics.needSong", command: "basics.practice", rebase: true };
const NEED_PICKED = (back: string): GuideNeed => ({ ok: (f) => f.ui.picked > 0, text: "guide.basics.needPicked", back, rebase: true });

/** 편집 메뉴 자리: 항목 → 묶음 → 편집 → 접힌 메뉴 */
const EDIT_MENU = (slot: string, group?: string) => [`cmd:${slot}`, ...(group ? [`group:${group}`] : []), "menu.edit", "menu.folded"];

const CORE: readonly GuideStep[] = [
  // 읽기 걸음: 화면 옮기기·키우기. 펜 모드면 손가락은 편집하지 않는다는 것을 펼친 글에
  { id: "look", text: k("look"), more: k("lookMore") },
  { id: "play", text: k("play"), target: "play.start", done: ran("play.start", "play.toggle"), needs: [NEED_SONG] },
  {
    id: "enter",
    text: k("enter"),
    textBy: byView("enter", ["roll", "tab", "staff"]),
    targetBy: { tab: ["tab.padOpen", "tab.padLengths"], staff: ["staff.padKeys", "toolbar.staffEntry"] },
    done: (now, base) => now.song.notes > base.song.notes || (now.ui.view === "tab" && now.song.pitchSum !== base.song.pitchSum),
    needs: [NEED_SONG],
  },
  {
    id: "length",
    text: k("length"),
    textBy: byView("length", ["roll", "tab", "staff"]),
    targetBy: { roll: "toolbar.noteLength", tab: "tab.padLengths", staff: "staff.padLengths" },
    done: (now, base) => now.ui.newLength !== base.ui.newLength || now.song.lengthSum !== base.song.lengthSum,
    needs: [NEED_SONG],
  },
  {
    id: "pick",
    text: k("pick"),
    textBy: byView("pick", ["roll", "tab", "staff"]),
    targetBy: { tab: "tab.padSelect", staff: "toolbar.staffEntry" },
    done: (now) => now.ui.picked > 0,
    needs: [NEED_SONG],
  },
  { id: "undo", text: k("undo"), target: "edit.undoButton", done: ran("edit.undo"), needs: [NEED_SONG] },
  { id: "end", text: k("end"), target: "finder.button" },
];

const SELECT: readonly GuideStep[] = [
  // 피아노롤: 고르기 도구로 끌어 상자 안의 음을 한꺼번에 (설계 5.3에서 확인한 조작)
  {
    id: "box",
    text: k("box"),
    target: "toolbar.select",
    when: (f) => f.ui.view === "roll",
    done: (now, base) => now.ui.picked >= 2 && now.ui.picked !== base.ui.picked,
    needs: [NEED_SONG],
  },
  { id: "all", text: k("all"), textBy: byView("all", ["roll", "tab", "staff"]), target: EDIT_MENU("edit.selectAll", "edit.select"), done: (now, base) => count(now.ui.commands, "edit.selectAll") - count(base.ui.commands, "edit.selectAll") >= (now.ui.view === "roll" ? 2 : 1), needs: [NEED_SONG] },
  { id: "side", text: k("side"), target: EDIT_MENU("edit.selectBefore", "edit.select"), done: ran("edit.selectBefore", "edit.selectAfter"), needs: [NEED_SONG] },
  { id: "clear", text: k("clear"), done: (now, base) => base.ui.picked > 0 && now.ui.picked === 0, needs: [NEED_PICKED("all")] },
];

const EDIT: readonly GuideStep[] = [
  { id: "copy", text: k("copy"), target: EDIT_MENU("edit.copy"), done: ran("edit.paste", "edit.duplicate"), needs: [NEED_PICKED("copy")] },
  { id: "volume", text: k("volume"), more: k("volumeMore"), target: EDIT_MENU("edit.volumeUp", "edit.noteEdit"), done: (now, base) => now.song.volSum !== base.song.volSum, needs: [NEED_PICKED("volume")] },
  {
    id: "tie",
    text: k("tie"),
    textBy: { tab: k("tie.tab") },
    target: EDIT_MENU("edit.tie", "edit.noteEdit"),
    targetBy: { tab: ["tab.padTie", "toolbar.tabTie"] },
    done: (now, base) => (now.song.techniques.tie ?? 0) !== (base.song.techniques.tie ?? 0),
    needs: [NEED_SONG],
  },
];

export const BASICS_TOUCH_TOPIC: GuideTopic = {
  id: "basicsTouch",
  title: "guide.basicsTouch.title",
  about: "guide.basicsTouch.about",
  minutes: 5,
  group: "start",
  available: () => true,
  exampleBy: { roll: "odeToJoy", staff: "odeToJoy", tab: "dannyBoy" },
  parts: [
    { id: "basic", title: "guide.partBasic", core: true, steps: CORE },
    { id: "select", title: "guide.basics.partSelect", steps: SELECT },
    { id: "edit", title: "guide.basics.partEdit", steps: EDIT },
  ],
};
