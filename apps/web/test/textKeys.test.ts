import { describe, expect, it } from "vitest";
import { LOCALES, messageKeys, rawMessage } from "@mmlce/i18n";
import { PRESET_BINDINGS, resolve } from "../src/lib/keymap";
import { fillKeys, keyPlaceholder } from "../src/lib/textKeys";

const base = PRESET_BINDINGS.binote2;

describe("설명 글 속 단축키", () => {
  it("지금 키 설정에서 키를 채운다. 맥은 ⌘·⌥, 화살표는 기호로", () => {
    expect(fillKeys("되돌리기 ({edit_undo})", base, false)).toBe("되돌리기 (Ctrl+Z)");
    expect(fillKeys("({track_moveUp}/{track_moveDown})", base, false)).toBe("(Alt+Shift+↑/↓)");
    expect(fillKeys("({track_moveUp}/{track_moveDown})", base, true)).toBe("(⌥Shift+↑/↓)");
    expect(fillKeys("찾아 바꾸기 ({edit_replace})", base, true)).toBe("찾아 바꾸기 (⌘⌥F)");
    const mine = resolve({ preset: "binote2", overrides: { "edit.undo": ["F9"] } });
    expect(fillKeys("되돌리기 ({edit_undo})", mine, false)).toBe("되돌리기 (F9)");
  });

  it("키가 없는 명령이면 괄호째 뺀다 (전각 괄호도, 둘 중 하나만 없어도)", () => {
    const none = resolve({ preset: "binote2", overrides: { "edit.undo": [], "play.prevMarker": [] } });
    expect(fillKeys("고칩니다 ({edit_undo} 키로 되돌리기). 끝", none, false)).toBe("고칩니다. 끝");
    expect(fillKeys("直します（{edit_undo}で元に戻せます）", none, false)).toBe("直します");
    expect(fillKeys("마커로({play_prevMarker}/{play_nextMarker}) 가기", none, false)).toBe("마커로 가기");
  });

  it("단축키가 아닌 자리표는 건드리지 않는다", () => {
    expect(fillKeys("{count}개 {len}", base, false)).toBe("{count}개 {len}");
  });

  it("정지는 두 옛 키 설정과 v2 모두 Esc를 보인다", () => {
    for (const b of Object.values(PRESET_BINDINGS)) expect(fillKeys("정지({stop_any})", b, false)).toBe("정지(Esc)");
  });

  // 튜토리얼 걸음 글(guide.basics)은 키가 없으면 명령 이름을 넣으므로 괄호가 없어도 된다
  it("단축키 자리표는 모든 언어에서 괄호 안에 있다", () => {
    for (const locale of LOCALES)
      for (const key of messageKeys()) {
        if (key.startsWith("guide.")) continue;
        const text = (rawMessage(locale, key) ?? "").replace(/[(（][^()（）]*[)）]/g, "");
        for (const [, name] of text.matchAll(/\{(\w+)\}/g)) expect(keyPlaceholder(name!), `${locale} ${key} {${name}}`).toBeUndefined();
      }
  });
});
