/**
 * 설명 글 속 단축키 (1.1.5). 글에는 키를 박지 않고 `{edit_undo}`처럼 명령 id의 점을 밑줄로 바꾼 자리표를 쓰고,
 * 보일 때 지금 키 설정에서 채운다 (메뉴의 keyOf처럼. i18n.svelte.ts t가 부른다). 튜토리얼 걸음 글과 같은 자리표다(guide/keys.ts).
 * - 자리표는 늘 괄호 안에 둔다. 키가 없는 명령이면 그 괄호를 통째로 뺀다
 * - `{a}/{b}`는 "Shift+↑/↓"처럼 앞이 같은 두 키를 합쳐 적는다
 * - 자리표를 쓴 글에는 키를 바꿀 수 없는 고정 키(Alt+숫자, 창 안의 Enter 등)만 그대로 적는다
 */
import { COMMANDS, keysOf, shownKeys, splitKey, type Bindings, type CommandId } from "./keymap";
import { KEY_ALIASES, pair, placeholderOf, showKey } from "./guide/keys";

const BY_NAME = new Map<string, readonly CommandId[]>([...COMMANDS.map((c) => [placeholderOf(c), [c]] as const), ...Object.entries(KEY_ALIASES)]);

/** 단축키 자리표가 가리키는 명령들 (자리표가 아니면 undefined) */
export function keyPlaceholder(name: string): readonly CommandId[] | undefined {
  return name.includes("_") ? BY_NAME.get(name) : undefined;
}

/** 명령의 첫 키: 공통 키 먼저, 없으면 보기·입력 방식의 키 */
function firstKey(bindings: Bindings, command: CommandId, mac: boolean): string | undefined {
  const keys = shownKeys(keysOf(bindings, command), mac);
  const key = keys.find((k) => splitKey(k).scope === "common") ?? keys[0];
  return key === undefined ? undefined : showKey(key, mac).replace(/Escape$/, "Esc");
}

/** 키가 없는 자리표가 든 자리를 표시해 두는 글자 (화면 글에 쓰지 않는 글자) */
const NONE = "\u0000";

export function fillKeys(text: string, bindings: Bindings, mac: boolean): string {
  if (!text.includes("{")) return text;
  const keyFor = (name: string) => {
    const commands = keyPlaceholder(name);
    if (!commands) return undefined;
    for (const c of commands) {
      const k = firstKey(bindings, c, mac);
      if (k !== undefined) return k;
    }
    return NONE;
  };
  return text
    .replace(/\{(\w+)\}\/\{(\w+)\}/g, (whole, a: string, b: string) => {
      const ka = keyFor(a);
      const kb = keyFor(b);
      if (ka === undefined || kb === undefined) return whole;
      return ka === NONE || kb === NONE ? NONE : pair(ka, kb)!;
    })
    .replace(/\{(\w+)\}/g, (whole, name: string) => keyFor(name) ?? whole)
    .replace(/ ?[(（][^()（）]*\u0000[^()（）]*[)）]/g, "")
    .replaceAll(NONE, "");
}
