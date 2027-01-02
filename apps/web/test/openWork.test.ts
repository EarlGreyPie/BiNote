import { describe, expect, it } from "vitest";
import { clearOpenWork, markOpenWork, openWorksLeft, resumeOffer } from "../src/lib/openWork";

function store() {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}
const open = (id: string, at: number) => ({ id, at, staff: false, hidden: false });

describe("열고 있던 작업 표시", () => {
  it("닫을 때 지우면 남지 않고, 지우지 못한 것은 최근 것부터 나온다", () => {
    const s = store();
    markOpenWork(open("a", 1), s);
    markOpenWork({ ...open("b", 3), staff: true, hidden: true }, s);
    markOpenWork(open("c", 2), s);
    clearOpenWork("c", s);
    expect(openWorksLeft(s)).toEqual([{ id: "b", at: 3, staff: true, hidden: true }, open("a", 1)]);
  });

  it("깨진 표시는 지우고, 저장소를 못 쓰면 묻지 않는다", () => {
    const s = store();
    s.map.set("mmlce-open-work:x", "{");
    s.map.set("mmlce-work-stash:y", "{}");
    expect(openWorksLeft(s)).toEqual([]);
    expect([...s.map.keys()]).toEqual(["mmlce-work-stash:y"]);
    const blocked = { ...store(), length: 1, key: () => { throw new Error("막힘"); }, setItem: () => { throw new Error("막힘"); } };
    expect(() => markOpenWork(open("a", 1), blocked)).not.toThrow();
    expect(openWorksLeft(blocked)).toEqual([]);
  });

  it("다른 탭이 열고 있는 곡과 기록이 없는 곡은 묻지 않는다", () => {
    const left = [open("elsewhere", 5), open("unsaved", 4), open("a", 3), open("b", 2)];
    const works = [{ id: "elsewhere" }, { id: "a" }, { id: "b" }];
    const offer = resumeOffer(left, works, new Set(["elsewhere"]));
    expect(offer?.work.id).toBe("a");
    // 다른 탭의 표시는 지우지 않는다
    expect(offer?.marks).toEqual(["unsaved", "a", "b"]);
    expect(resumeOffer([open("elsewhere", 5)], works, new Set(["elsewhere"]))).toBeUndefined();
  });
});
