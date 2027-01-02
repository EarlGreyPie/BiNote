import { defaultKeymap } from "@codemirror/commands";
import { describe, expect, it } from "vitest";
import { DROPPED_EDITOR_KEYS, mmlEditorKeymap } from "../src/lib/mmlEditorKeys";

describe("MML 칸의 기본 키", () => {
  // CodeMirror를 올렸을 때 키 표기가 바뀌면 빼는 일이 말없이 풀리므로, 뺄 키가 실제로 있는지도 본다
  it("줄 복제와 줄 지우기만 뺀다", () => {
    for (const key of DROPPED_EDITOR_KEYS) {
      expect(defaultKeymap.some((b) => b.key === key), key).toBe(true);
      expect(mmlEditorKeymap.some((b) => b.key === key), key).toBe(false);
    }
    expect(mmlEditorKeymap.length).toBe(defaultKeymap.length - DROPPED_EDITOR_KEYS.length);
  });
});
