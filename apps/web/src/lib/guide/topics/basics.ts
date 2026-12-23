import type { MessageKey } from "@mmlce/i18n";
import type { CommandId } from "../../keymap";
import type { ViewMode } from "../../viewRules";
import type { GuideFacts, GuideNeed, GuideStep, GuideTopic } from "../types";

/**
 * 주제 "기본 기능 써 보기" (설계_단축키_튜토리얼.md 3-4장): 예제 곡보다 앞에서 기본 조작을 단축키와 함께 한 걸음씩.
 * - 걸음 id는 세 보기가 같고, 글만 보기마다 나눈다(textBy). 하다가 보기를 바꾸면 그 보기 글로 바뀌고 진행은 이어진다
 * - 걸음 글의 키는 자리표({edit_selectAll})로 적고 앱이 지금 키 설정에서 넣는다 (keys.ts keyParams)
 * - 키가 없는 명령의 걸음은 없는 걸음 (ui.bound). 끝난 것은 그 명령을 **키로** 실행했는지(ui.keys)로 본다
 * 연습 곡은 예제 곡의 연습 전 모습: 피아노롤·오선보는 환희의 송가, 타브는 대니 보이 (새 곡 파일 없음)
 */

type PerView = Partial<Readonly<Record<ViewMode, readonly CommandId[]>>>;

/** 이 주제가 키를 읽는 명령 (사실 모음 ui.bound와 글 자리표가 이 목록에서 나온다) */
export const BASICS_COMMANDS: readonly CommandId[] = [
  "play.toggle",
  "play.start",
  "place.left",
  "place.right",
  "tab.cursorLeft",
  "tab.cursorRight",
  "tab.cursorUp",
  "tab.cursorDown",
  "tab.extendLeft",
  "tab.extendRight",
  "note.selectPrev",
  "note.selectNext",
  "staff.input",
  "staffIn.extend",
  "edit.lengthDouble",
  "edit.lengthHalf",
  "note.pitchUp",
  "note.pitchDown",
  "note.octaveUp",
  "note.octaveDown",
  "note.delete",
  "edit.undo",
  "edit.redo",
  "view.keymap",
  "edit.extendLeft",
  "edit.extendRight",
  "edit.selectAll",
  "edit.selectBefore",
  "edit.selectAfter",
  "edit.selectTracks",
  "edit.escape",
  "edit.copy",
  "edit.paste",
  "edit.duplicate",
  "note.nudgeLeft",
  "note.nudgeRight",
  "note.volumeUp",
  "note.volumeDown",
  "note.tie",
  "note.split",
  "note.glue",
  "play.toStart",
  "play.toEnd",
  "play.prevBar",
  "play.nextBar",
  "track.prev",
  "track.next",
  "view.tab",
  "view.commandFind",
];

const count = (r: Readonly<Record<string, number>> | undefined, id: string) => r?.[id] ?? 0;
/** 키로 실행한 횟수가 기준보다 얼마나 늘었는지 (옛 진행에 ui.keys가 없어도 0으로) */
const keyed = (now: GuideFacts, base: GuideFacts, ids: readonly string[]) => ids.reduce((n, id) => n + count(now.ui.keys, id) - count(base.ui.keys, id), 0);

/** 보기마다 그 명령 가운데 하나를 키로 실행했으면 끝 */
function byKey(ids: PerView | readonly CommandId[], times = 1) {
  return (now: GuideFacts, base: GuideFacts) => {
    const list = Array.isArray(ids) ? (ids as readonly CommandId[]) : ((ids as PerView)[now.ui.view] ?? []);
    return keyed(now, base, list) >= times;
  };
}

/** 보기마다 그 명령 가운데 하나라도 키가 있으면 있는 걸음 (보기가 목록에 없으면 없는 걸음) */
function bound(ids: PerView | readonly CommandId[]) {
  return (f: GuideFacts) => {
    const list = Array.isArray(ids) ? (ids as readonly CommandId[]) : ((ids as PerView)[f.ui.view] ?? []);
    return list.some((c) => f.ui.bound.includes(c));
  };
}

const and =
  (...fs: ((f: GuideFacts) => boolean)[]) =>
  (f: GuideFacts) =>
    fs.every((x) => x(f));

/** 글 열쇠: guide.basics.{걸음}, 보기마다 다르면 guide.basics.{걸음}.{보기} */
const k = (id: string): MessageKey => `guide.basics.${id}` as MessageKey;
const byView = (id: string, views: readonly ViewMode[]): Partial<Record<ViewMode, MessageKey>> => Object.fromEntries(views.map((v) => [v, k(`${id}.${v}`)]));

/** 곡이 열려 있어야 하는 걸음 (닫혀 있으면 보기에 맞는 연습 곡을 연다) */
const NEED_SONG: GuideNeed = { ok: (f) => f.song.open, text: "guide.basics.needSong", command: "basics.practice", rebase: true };
/** 음을 먼저 골라야 하는 걸음: 고르면 기준을 다시 잡는다 (고르기 전에 들어서도 고른 뒤의 일을 센다) */
const needPicked = (back?: string): GuideNeed => ({ ok: (f) => f.ui.picked > 0, text: "guide.basics.needPicked", ...(back ? { back } : { command: "basics.practice" as const }), rebase: true });

// ---- 기본 조각 (8걸음) ----

const PLACE: PerView = { roll: ["place.left", "place.right"], tab: ["tab.cursorLeft", "tab.cursorRight", "tab.cursorUp", "tab.cursorDown"], staff: ["note.selectPrev", "note.selectNext"] };
const LENGTH: PerView = { roll: ["edit.lengthDouble", "edit.lengthHalf"], tab: ["edit.lengthDouble", "edit.lengthHalf"], staff: ["edit.lengthDouble", "edit.lengthHalf", "staffIn.extend"] };
const PITCH: PerView = { roll: ["note.pitchUp", "note.pitchDown", "note.octaveUp", "note.octaveDown"], tab: ["note.octaveUp", "note.octaveDown"], staff: ["note.pitchUp", "note.pitchDown", "note.octaveUp", "note.octaveDown"] };

const CORE: readonly GuideStep[] = [
  {
    id: "keys",
    text: k("keys"),
    more: k("keysMore"),
    command: "keymap.useV2",
    actionLabel: "guide.basics.useV2",
    when: (f) => f.ui.preset !== "binote2",
    done: (now) => now.ui.preset === "binote2",
  },
  { id: "play", text: k("play"), more: k("playMore"), target: "play.start", when: bound(["play.toggle", "play.start"]), done: byKey(["play.toggle", "play.start"]), needs: [NEED_SONG] },
  { id: "place", text: k("place"), textBy: byView("place", ["roll", "tab", "staff"]), when: bound(PLACE), done: byKey(PLACE), needs: [NEED_SONG] },
  {
    id: "enter",
    text: k("enter"),
    textBy: byView("enter", ["roll", "tab", "staff"]),
    moreBy: byView("enterMore", ["roll", "tab", "staff"]),
    // 타브는 있는 음 자리에 프렛을 쳐도 된다 (음 수는 그대로, 높이가 바뀜)
    done: (now, base) => now.song.notes > base.song.notes || (now.ui.view === "tab" && now.song.pitchSum !== base.song.pitchSum),
    needs: [NEED_SONG],
  },
  { id: "length", text: k("length"), textBy: byView("length", ["tab", "staff"]), when: bound(LENGTH), done: byKey(LENGTH), needs: [NEED_SONG] },
  {
    id: "pitch",
    text: k("pitch"),
    textBy: byView("pitch", ["tab"]),
    when: bound(PITCH),
    // 타브는 프렛을 다시 쳐도 끝 (높이 합이 바뀜)
    done: (now, base) => byKey(PITCH)(now, base) || (now.ui.view === "tab" && now.song.pitchSum !== base.song.pitchSum),
    needs: [NEED_SONG],
  },
  { id: "undo", text: k("undo"), more: k("undoMore"), when: bound(["edit.undo"]), done: byKey(["edit.undo"]), needs: [NEED_SONG] },
  { id: "end", text: k("end"), more: k("endMore"), command: "keymap.open", actionLabel: "guide.basics.openKeymap" },
];

// ---- 더 해 보기: 한꺼번에 고르기 (4걸음) ----

const EXTEND: PerView = { roll: ["edit.extendLeft", "edit.extendRight"], tab: ["tab.extendLeft", "tab.extendRight", "edit.extendLeft", "edit.extendRight"], staff: ["edit.extendLeft", "edit.extendRight"] };
const SIDE = ["edit.selectBefore", "edit.selectAfter"] as const;

const SELECT: readonly GuideStep[] = [
  { id: "extend", text: k("extend"), textBy: byView("extend", ["tab"]), when: bound(EXTEND), done: byKey(EXTEND), needs: [NEED_SONG] },
  {
    id: "all",
    text: k("all"),
    textBy: byView("all", ["roll", "tab", "staff"]),
    more: k("allMore"),
    when: bound(["edit.selectAll"]),
    // 피아노롤은 거듭 눌러 넓히기까지 (두 번), 타브·오선보는 한 번에 끝 단계
    done: (now, base) => byKey(["edit.selectAll"], now.ui.view === "roll" ? 2 : 1)(now, base),
    needs: [NEED_SONG],
  },
  { id: "side", text: k("side"), moreBy: { roll: k("sideMore.roll") }, when: bound(SIDE), done: byKey(SIDE), needs: [NEED_SONG] },
  {
    id: "clear",
    text: k("clear"),
    more: k("clearMore"),
    done: (now, base) => base.ui.picked > 0 && now.ui.picked === 0,
    needs: [needPicked("all")],
  },
];

// ---- 더 해 보기: 고른 음 고치기 (4걸음) ----

const COPY = ["edit.paste", "edit.duplicate"] as const;
const NUDGE = ["note.nudgeLeft", "note.nudgeRight"] as const;
const VOLUME = ["note.volumeUp", "note.volumeDown"] as const;
const TIE = ["note.tie", "note.split", "note.glue"] as const;

const EDIT: readonly GuideStep[] = [
  { id: "copy", text: k("copy"), when: bound(COPY), done: byKey(COPY), needs: [NEED_SONG] },
  { id: "nudge", text: k("nudge"), when: bound(NUDGE), done: byKey(NUDGE), needs: [NEED_SONG] },
  { id: "volume", text: k("volume"), more: k("volumeMore"), when: bound(VOLUME), done: byKey(VOLUME), needs: [NEED_SONG] },
  { id: "tie", text: k("tie"), when: bound(TIE), done: byKey(TIE), needs: [NEED_SONG] },
];

// ---- 더 해 보기: 곡 돌아다니기 (3걸음) ----

const JUMP = ["play.toStart", "play.toEnd", "play.prevBar", "play.nextBar"] as const;
const TRACK = ["track.prev", "track.next"] as const;

const MOVE: readonly GuideStep[] = [
  { id: "jump", text: k("jump"), when: bound(JUMP), done: byKey(JUMP), needs: [NEED_SONG] },
  { id: "track", text: k("track"), when: and(bound(TRACK), (f) => f.song.tracks > 1), done: byKey(TRACK), needs: [NEED_SONG] },
  { id: "view", text: k("view"), more: k("viewMore"), done: (now, base) => now.ui.view !== base.ui.view, needs: [NEED_SONG] },
];

export const BASICS_TOPIC: GuideTopic = {
  id: "basics",
  title: "guide.basics.title",
  about: "guide.basics.about",
  minutes: 5,
  group: "start",
  // 키로 하는 주제: 글쇠판이 없을 법한 기기에서도 열 수는 있다 (카드는 터치용을 앞에 보인다. 아이패드+키보드)
  available: () => true,
  exampleBy: { roll: "odeToJoy", staff: "odeToJoy", tab: "dannyBoy" },
  parts: [
    { id: "basic", title: "guide.partBasic", core: true, steps: CORE },
    { id: "select", title: "guide.basics.partSelect", steps: SELECT },
    { id: "edit", title: "guide.basics.partEdit", steps: EDIT },
    { id: "move", title: "guide.basics.partMove", steps: MOVE },
  ],
};
