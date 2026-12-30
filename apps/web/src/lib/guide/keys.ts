import type { MessageKey } from "@mmlce/i18n";
import { keyLabel, keysIn, type Bindings, type CommandId } from "../keymap";
import type { ViewMode } from "../viewRules";
import type { GuideStep } from "./types";

/**
 * 걸음 줄 글 옆에 붙이는 단축키 (EarlGreyPie 2026-12-11: 튜토리얼에서 쓰는 기능의 단축키를 걸음 글에 함께).
 * 키는 글에 박지 않고 지금 키 설정(사용자가 바꾼 키, 맥 ⌘)과 보고 있는 보기(피아노롤·타브·오선보)에서 셈한다.
 * - step.select: 음을 고르는 걸음이면 그 보기에서 여러 음을 한 번에 고르는 법
 * - step.keys: 걸음이 쓰는 명령의 키 (보기 키가 있으면 그것 먼저, 없으면 공통 키). 키가 없는 명령은 빼고 보인다
 */
export interface GuideKeyHint {
  readonly label: string;
  readonly keys: readonly string[];
}

/** 걸음 줄에 쓰는 짧은 이름 (명령 이름은 단축키 창용이라 길다) */
export const GUIDE_KEY_LABELS: Partial<Record<CommandId, MessageKey>> = {
  "note.tie": "guide.keys.tie",
  "edit.copy": "guide.keys.copy",
  "edit.paste": "guide.keys.paste",
  "edit.undo": "guide.keys.undo",
  "play.toggle": "guide.keys.play",
  "play.start": "guide.keys.play",
  "record.toggle": "guide.keys.record",
  "file.open": "guide.keys.open",
  "track.add": "guide.keys.trackAdd",
  "score.add": "guide.keys.scoreAdd",
  "view.commandFind": "guide.keys.finder",
};

const ARROWS: Record<string, string> = {
  Left: "←",
  Right: "→",
  Up: "↑",
  Down: "↓",
};

/** 키 글 → 보이는 글 (맥 ⌘·⌥, 화살표) */
export function showKey(key: string, mac: boolean): string {
  return keyLabel(key, mac).replace(
    /(^|\+)(Left|Right|Up|Down)$/,
    (_, a: string, b: string) => a + ARROWS[b]!,
  );
}

/** 그 보기에서 명령의 첫 키 (보기 키 먼저, 그다음 공통) */
export function viewKey(
  bindings: Bindings,
  command: CommandId,
  view: ViewMode,
): string | undefined {
  return (
    keysIn(bindings, command, view)[0] ?? keysIn(bindings, command, "common")[0]
  );
}

/** "Shift+←" + "Shift+→" → "Shift+←/→" (앞이 같을 때만 합친다) */
export function pair(
  a: string | undefined,
  b: string | undefined,
): string | undefined {
  if (!a || !b) return a ?? b;
  const cut = (s: string) => {
    const i = s.lastIndexOf("+");
    return i < 0 ? ["", s] : [s.slice(0, i + 1), s.slice(i + 1)];
  };
  const [pa, ka] = cut(a);
  const [pb, kb] = cut(b);
  return pa === pb ? `${pa}${ka}/${kb}` : `${a} ${b}`;
}

export function guideKeys(
  step: Pick<GuideStep, "select" | "keys">,
  view: ViewMode,
  bindings: Bindings,
  mac: boolean,
  t: (key: MessageKey, params?: Record<string, string>) => string,
): GuideKeyHint[] {
  const out: GuideKeyHint[] = [];
  const key = (c: CommandId) => {
    const k = viewKey(bindings, c, view);
    return k === undefined ? undefined : showKey(k, mac);
  };
  if (step.select) {
    const mod = mac ? "⌘" : "Ctrl";
    const extend =
      view === "tab"
        ? (pair(key("tab.extendLeft"), key("tab.extendRight")) ??
          pair(key("edit.extendLeft"), key("edit.extendRight")))
        : pair(key("edit.extendLeft"), key("edit.extendRight"));
    const all = key("edit.selectAll");
    const mouse =
      view === "roll"
        ? [t("guide.keys.click", { mod }), t("guide.keys.boxDrag", { mod })]
        : view === "tab"
          ? [t("guide.keys.shiftDrag")]
          : [t("guide.keys.click", { mod })];
    out.push({
      label: t("guide.keys.select"),
      keys: [
        ...mouse,
        ...(extend ? [extend] : []),
        ...(all ? [t("guide.keys.all", { key: all })] : []),
      ],
    });
  }
  // 같은 이름은 한 번만 (재생·멈춤 키가 없으면 재생 키를 보이는 식으로 차례대로 적는다)
  const shown = new Set<MessageKey>();
  for (const c of step.keys ?? []) {
    const k = key(c);
    const label = GUIDE_KEY_LABELS[c];
    if (k === undefined || !label || shown.has(label)) continue;
    shown.add(label);
    out.push({ label: t(label), keys: [k] });
  }
  return out;
}

/**
 * 걸음 글의 키 자리표 (설계_단축키_튜토리얼 4.2). 글에는 `{edit_selectAll}`처럼 명령 id의 점을 밑줄로 바꾼 이름을 쓰고,
 * 지금 키 설정과 보고 있는 보기에서 그 명령의 첫 키를 넣는다 (메뉴 힌트의 keyOf와 같은 길: 보기 키 먼저, 그다음 공통).
 * 오선보는 음 넣기 범위(staffIn) 키도 본다. 키가 없는 명령은 fallback(명령 이름 등)을 넣는다
 */
/**
 * 명령 하나로 적을 수 없는 자리표: 정지는 바이노트 단축키 v2에서 "정지"(play.stop) 대신 "Esc 한 겹씩"(edit.escape)이 받는다.
 * 앞에서부터 키가 있는 명령을 쓴다
 */
export const KEY_ALIASES: Readonly<Record<string, readonly CommandId[]>> = { stop_any: ["play.stop", "edit.escape"] };

export const placeholderOf = (command: CommandId): string => command.replace(/\./g, "_");

/** 그 보기에서 명령의 첫 키 (오선보는 음 넣기 범위도) */
export function guideKeyOf(bindings: Bindings, command: CommandId, view: ViewMode): string | undefined {
  return viewKey(bindings, command, view) ?? (view === "staff" ? keysIn(bindings, command, "staffIn")[0] : undefined);
}

/** 걸음 글에 끼울 값: 자리표 이름 → 보이는 키 */
export function keyParams(
  commands: readonly CommandId[],
  bindings: Bindings,
  view: ViewMode,
  mac: boolean,
  fallback: (command: CommandId) => string,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of commands) {
    const k = guideKeyOf(bindings, c, view);
    out[placeholderOf(c)] = k === undefined ? fallback(c) : showKey(k, mac);
  }
  for (const [name, list] of Object.entries(KEY_ALIASES)) {
    const k = list.map((c) => guideKeyOf(bindings, c, view)).find((x) => x !== undefined);
    out[name] = k === undefined ? fallback(list[0]!) : showKey(k, mac);
  }
  return out;
}

/** 명령 가운데 그 보기에서 키가 있는 것 (사실 모음 ui.bound) */
export function boundIn(commands: readonly CommandId[], bindings: Bindings, view: ViewMode): CommandId[] {
  return commands.filter((c) => guideKeyOf(bindings, c, view) !== undefined);
}

/** 글 속 자리표 이름들 ("{edit_copy}" → edit.copy). 테스트와 검사에서 쓴다 */
export function placeholdersIn(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
}
