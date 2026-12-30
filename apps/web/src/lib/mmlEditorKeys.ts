import { defaultKeymap } from "@codemirror/commands";
import type { KeyBinding } from "@codemirror/view";

/**
 * MML 칸에서 쓰지 않는 CodeMirror 기본 키. 앱의 단축키와 겹치거나 코드를 말없이 바꾸는 것이다.
 * - Shift+Alt+↑↓: 줄 복제. 앱에서는 트랙 순서 바꾸기라, MML 칸에 커서를 둔 채 누르면 음이 두 벌이 됐다
 * - Shift+Ctrl+K: 줄 지우기. 트랙 하나가 보통 한 줄이라 코드가 통째로 지워졌다
 */
export const DROPPED_EDITOR_KEYS: readonly string[] = ["Shift-Alt-ArrowUp", "Shift-Alt-ArrowDown", "Shift-Mod-k"];

export const mmlEditorKeymap: readonly KeyBinding[] = defaultKeymap.filter((b) => !b.key || !DROPPED_EDITOR_KEYS.includes(b.key));
