/**
 * 명령 찾기(실험실 commandFind, Ctrl+K)에 넘길 명령 목록.
 *
 * 따로 명령 표를 두지 않고 지금 화면의 메뉴(파일·편집·곡·보기·실험실·재생 선택·? 메뉴·설정)를 그대로 펼친다. 그래서
 * - 실행은 메뉴를 누른 것과 같은 함수(run)를 부른다. 새 길이 없으니 곡을 바꾸는 명령은 메뉴와 똑같이 History를 지난다.
 * - 흐림(disabled)·켜짐(✓)·단축키·숨김(실험실 끔, 보기에 없는 항목)도 메뉴와 늘 같다.
 * 다른 언어 이름은 화면 글에서 문구 키를 되찾아(지금 언어로 같은 글인 키) 다섯 언어 글을 모은다. 글에 숫자 등을 끼운 항목은
 * 되찾지 못해 지금 언어 이름으로만 찾는다.
 */

import { LOCALES, messageKeys, translate, type Locale, type MessageKey } from "@mmlce/i18n";
import type { CommandEntry } from "@mmlce/ui/commandSearch";
import type { MenuAction, MenuItem } from "./menuLayout";

/** 메뉴 한 덩이: 맨 위 메뉴 이름(없으면 빈 글)과 항목 */
export interface MenuSource {
  readonly label: string;
  readonly items: readonly MenuItem[];
}

const trimLabel = (s: string) => s.replace(/(…|\.\.\.)\s*$/, "").trim();

/** 언어마다: 화면 글 → 그 글을 내는 문구 키들 (처음 찾을 때 한 번 만든다) */
const byText = new Map<Locale, Map<string, MessageKey[]>>();

function keysFor(locale: Locale, label: string): readonly MessageKey[] {
  let map = byText.get(locale);
  if (!map) {
    map = new Map();
    for (const key of messageKeys()) {
      const text = trimLabel(translate(locale, key));
      // 끼울 자리({n})가 남은 글이나 긴 풀이 글은 메뉴 이름이 아니다
      if (!text || text.length > 60 || text.includes("{")) continue;
      const list = map.get(text);
      if (list) list.push(key);
      else map.set(text, [key]);
    }
    byText.set(locale, map);
  }
  return map.get(trimLabel(label)) ?? [];
}

/**
 * 이름을 바꾼 메뉴의 옛 이름 (옛 이름으로 쳐도 찾히게). 1.1.0-beta.5에서 입력 판 이름을 "입력기"로 바꿨다(EarlGreyPie 확정).
 * 문구 키로도, 새 이름 글로도 건다: 이름을 바꾸며 키가 바뀌거나 그대로여도 걸리게
 */
const OLD_BY_KEY: Partial<Record<MessageKey, readonly string[]>> = {
  "ui.mmlPad": ["MML 키판", "키판"],
  "ui.tabPad": ["타브 숫자판", "프렛 숫자판", "숫자판"],
  "ui.fretPad": ["프렛 숫자판", "숫자판"],
  "ui.fretPadOpen": ["숫자판"],
  "ui.lengthPad": ["음표 입력판"],
  "ui.menuWindows": ["창·판"],
  "ui.menuInputs": ["창·판"],
};
const OLD_BY_TEXT: readonly (readonly [RegExp, readonly string[]])[] = [
  [/음 입력기/, ["MML 키판", "키판"]],
  [/숫자 입력기/, ["타브 숫자판", "프렛 숫자판", "숫자판"]],
  [/음표 입력기/, ["음표 입력판"]],
  [/^(입력기|창)$/, ["창·판"]],
];

/** 화면 글(지금 언어)의 다른 언어 이름과 옛 이름들. 되찾지 못하면 빈 목록 */
export function otherNames(label: string, locale: Locale): string[] {
  const own = trimLabel(label);
  const out = new Set<string>();
  for (const key of keysFor(locale, label)) {
    for (const l of LOCALES) {
      const text = trimLabel(translate(l, key));
      if (text && text !== own) out.add(text);
    }
    for (const old of OLD_BY_KEY[key] ?? []) out.add(old);
  }
  for (const name of [own, ...out]) for (const [now, old] of OLD_BY_TEXT) if (now.test(name)) for (const o of old) out.add(o);
  out.delete(own);
  return [...out];
}

export interface CommandListOptions {
  readonly locale: Locale;
  /** 흐린 명령 줄 아래 쓸 까닭 (없으면 흐리게만) */
  readonly reason?: string | undefined;
}

/** 메뉴 덩이들을 명령 목록으로 펼친다 (메뉴 차례 그대로) */
export function menuCommands(sources: readonly MenuSource[], options: CommandListOptions): CommandEntry[] {
  const out: CommandEntry[] = [];
  const names = new Map<string, string[]>();
  const aliases = (label: string) => {
    let got = names.get(label);
    if (!got) names.set(label, (got = otherNames(label, options.locale)));
    return got;
  };
  const push = (action: MenuAction, path: readonly string[], parentDisabled: boolean) => {
    const disabled = parentDisabled || !!action.disabled;
    out.push({
      id: `c${out.length}`,
      label: action.label,
      path,
      hint: action.hint,
      disabled,
      reason: disabled ? options.reason : undefined,
      checked: action.checked,
      title: action.title,
      keywords: aliases(action.label),
      pathKeywords: path.flatMap(aliases),
      run: action.run,
    });
  };
  for (const source of sources) {
    const top = source.label ? [source.label] : [];
    for (const item of source.items) {
      if ("separator" in item) continue;
      if ("items" in item) {
        for (const child of item.items) if (!("separator" in child)) push(child, [...top, item.label], !!item.disabled);
        continue;
      }
      push(item, top, false);
    }
  }
  return out;
}
