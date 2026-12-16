import { describe, expect, it } from "vitest";
import { rawMessage, type MessageKey } from "@mmlce/i18n";
import { PRESET_BINDINGS } from "../src/lib/keymap";
import { GUIDE_KEY_LABELS, guideKeys, showKey } from "../src/lib/guide/keys";
import { EXAMPLE_TOPICS, GUIDE_TOPICS } from "../src/lib/guide/topics/index";

/** 걸음 줄 단축키 (EarlGreyPie 2026-12-11): 키는 글에 박지 않고 키 설정·보기에서 셈한다 */
const t = (key: MessageKey, params: Record<string, string> = {}) =>
  (rawMessage("ko", key) ?? key).replace(
    /\{(\w+)\}/g,
    (_, k: string) => params[k] ?? "",
  );
const steps = [...EXAMPLE_TOPICS, ...GUIDE_TOPICS].flatMap((topic) =>
  topic.parts.flatMap((p) =>
    p.steps.map((s) => ({ topic: topic.id, step: s })),
  ),
);

describe("걸음 줄 단축키", () => {
  it("예제의 음 고르는 걸음은 모두 여러 음 고르기를 보인다", () => {
    for (const { topic, step } of steps.filter((x) => x.step.bars))
      expect(step.select, `${topic}/${step.id}`).toBe(true);
  });

  it("걸음이 적은 명령은 모두 짧은 이름이 있고, 글에 키를 박아 두지 않는다", () => {
    for (const { topic, step } of steps) {
      for (const c of step.keys ?? [])
        expect(GUIDE_KEY_LABELS[c], `${topic}/${step.id}: ${c}`).toBeDefined();
      if (step.keys?.length || step.select)
        expect(rawMessage("ko", step.text), `${topic}/${step.id}`).not.toMatch(
          /\((Ctrl|Alt|F\d)/,
        );
    }
  });

  it("보기마다 여러 음 고르는 법이 다르다 (BiNote 기본)", () => {
    const b = PRESET_BINDINGS.mmlce;
    expect(guideKeys({ select: true }, "roll", b, false, t)).toEqual([
      {
        label: "여러 음 고르기",
        keys: ["Ctrl+클릭", "빈 곳 Ctrl+끌기", "Ctrl+A 모두"],
      },
    ]);
    expect(guideKeys({ select: true }, "tab", b, false, t)).toEqual([
      {
        label: "여러 음 고르기",
        keys: ["Shift+클릭·끌기", "Shift+←/→", "Ctrl+A 모두"],
      },
    ]);
    expect(guideKeys({ select: true }, "staff", b, false, t)).toEqual([
      { label: "여러 음 고르기", keys: ["Ctrl+클릭", "Ctrl+A 모두"] },
    ]);
  });

  it("바이노트 단축키 v2는 세 보기 모두 Shift+←/→, 맥은 ⌘", () => {
    const b = PRESET_BINDINGS.binote2;
    for (const view of ["roll", "tab", "staff"] as const)
      expect(guideKeys({ select: true }, view, b, false, t)[0]!.keys).toContain(
        "Shift+←/→",
      );
    expect(guideKeys({ select: true }, "roll", b, true, t)[0]!.keys).toEqual([
      "⌘+클릭",
      "빈 곳 ⌘+끌기",
      "Shift+←/→",
      "⌘A 모두",
    ]);
  });

  it("명령 키는 보기 키가 먼저, 키가 없거나 같은 이름이면 뺀다", () => {
    const b = PRESET_BINDINGS.mmlce;
    expect(guideKeys({ keys: ["note.tie"] }, "roll", b, false, t)).toEqual([
      { label: "&로 잇기", keys: ["Alt+L"] },
    ]);
    expect(guideKeys({ keys: ["note.tie"] }, "tab", b, false, t)).toEqual([
      { label: "&로 잇기", keys: ["L"] },
    ]);
    expect(
      guideKeys({ keys: ["play.toggle", "play.start"] }, "roll", b, false, t),
    ).toHaveLength(1);
    expect(
      guideKeys(
        { keys: ["note.tie"] },
        "roll",
        { ...b, "note.tie": [] },
        false,
        t,
      ),
    ).toEqual([]);
    expect(showKey("Alt+Shift+Left", false)).toBe("Alt+Shift+←");
  });
});
