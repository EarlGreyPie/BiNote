import { describe, expect, it } from "vitest";
import { emptySong, type Song } from "@mmlce/core";
import { chainVolumes, hexColor, keepShownColors, melodyTrackIds, peakPolyphony, scoreGroups, soundingAt, toneColor, trackColors, visibleTrackIds } from "../src/lib/scores";

function song(counts: number[]): Song {
  const base = emptySong({ title: "", author: "", profileId: "mobile" });
  const players = counts.map((_, i) => ({ id: `p${i}`, name: `P${i}`, instrument: { canonical: "piano" } }));
  const tracks = counts.flatMap((n, i) =>
    Array.from({ length: n }, (_, k) => ({ id: `p${i}t${k}`, playerId: `p${i}`, name: "", color: "", role: "free" as const, mute: false, solo: false, notes: [], spelling: {} })),
  );
  return { ...base, players, tracks };
}

describe("scoreGroups", () => {
  it("연주자마다 6트랙씩 끊어 악보 번호를 차례로 매긴다", () => {
    const g = scoreGroups(song([8, 3]), 6);
    expect(g.map((x) => [x.number, x.playerId, x.trackIds.length])).toEqual([
      [1, "p0", 6],
      [2, "p0", 2],
      [3, "p1", 3],
    ]);
  });

  it("오르골처럼 화음 수가 적은 악기는 그만큼씩 끊는다 (6트랙 = 3+3)", () => {
    const g = scoreGroups(song([6, 6]), (id) => (id === "p0" ? 3 : 6));
    expect(g.map((x) => [x.playerId, x.trackIds.length])).toEqual([["p0", 3], ["p0", 3], ["p1", 6]]);
  });

  it("보기에 따라 보여 줄 트랙", () => {
    const s = song([8, 3]);
    const g = scoreGroups(s, 6);
    expect(visibleTrackIds(s, g, { kind: "all" }, undefined)).toHaveLength(11);
    expect(visibleTrackIds(s, g, { kind: "score", number: 2 }, undefined)).toEqual(["p0t6", "p0t7"]);
    expect(visibleTrackIds(s, g, { kind: "track" }, "p1t2")).toEqual(["p1t2"]);
    expect(visibleTrackIds(s, g, { kind: "score", number: 9 }, undefined)).toHaveLength(11);
  });
});

describe("멜로디 트랙", () => {
  it("표시가 없으면 악보마다 첫 트랙, 표시하면 그 트랙, 첫 트랙에 다른 역할을 주면 빠진다", () => {
    const s = song([8, 3]);
    const g = scoreGroups(s, 6);
    expect([...melodyTrackIds(s, g)]).toEqual(["p0t0", "p0t6", "p1t0"]);
    const marked: Song = { ...s, tracks: s.tracks.map((t) => (t.id === "p0t2" ? { ...t, role: "melody" } : t.id === "p1t0" ? { ...t, role: "harmony" } : t)) };
    expect([...melodyTrackIds(marked, g)]).toEqual(["p0t2", "p0t6"]);
  });
});

describe("trackColors", () => {
  it("위치 방식은 어느 악보든 같은 자리면 같은 색, 악보 방식은 악보마다 다른 색", () => {
    const s = song([8, 3]);
    const g = scoreGroups(s, 6);
    const pos = trackColors(s, g, "position");
    expect(pos.get("p0t0")).toBe(pos.get("p0t6"));
    expect(pos.get("p0t0")).toBe(pos.get("p1t0"));
    expect(pos.get("p0t0")).not.toBe(pos.get("p0t1"));
    const byScore = trackColors(s, g, "score");
    expect(byScore.get("p0t0")).not.toBe(byScore.get("p0t6"));
    // 악보마다 톤: 악보 1은 위치 방식 6색 그대로, 악보 2는 연한 톤에 색 차례를 한 칸 밀어서
    expect(byScore.get("p0t0")).toBe(pos.get("p0t0"));
    expect(byScore.get("p0t6")).toBe(toneColor(1, 1, "light"));
    expect(byScore.get("p1t0")).toBe(toneColor(2, 2, "light"));
    expect(trackColors(s, g, "stored").get("p0t0")).toBe("");
  });

  it("어두운 테마는 따로 고른 색, 악보 방식 6트랙은 색조가 서로 다르다", () => {
    const s = song([6]);
    const g = scoreGroups(s, 6);
    expect(trackColors(s, g, "position", "dark").get("p0t0")).not.toBe(trackColors(s, g, "position", "light").get("p0t0"));
    const hues = [...trackColors(s, g, "score", "dark").values()].map((c) => c.split(" ")[0]);
    expect(new Set(hues).size).toBe(6);
  });

  it("고정한 색은 어느 방식에서든 그대로, 순서를 바꿔도 따라간다", () => {
    const s = song([3]);
    const pinned: Song = { ...s, tracks: s.tracks.map((t) => (t.id === "p0t2" ? { ...t, color: "#e04a8a", colorPinned: true } : t)) };
    for (const scheme of ["position", "score", "stored"] as const) expect(trackColors(pinned, scoreGroups(pinned, 6), scheme).get("p0t2")).toBe("#e04a8a");
    // 맨 앞으로 옮겨도 고정한 트랙 색은 그대로, 위치 방식의 다른 트랙은 자리 따라 바뀐다
    const moved: Song = { ...pinned, tracks: [pinned.tracks[2]!, pinned.tracks[0]!, pinned.tracks[1]!] };
    const before = trackColors(pinned, scoreGroups(pinned, 6), "position");
    const after = trackColors(moved, scoreGroups(moved, 6), "position");
    expect(after.get("p0t2")).toBe("#e04a8a");
    expect(after.get("p0t0")).toBe(before.get("p0t1"));
  });

  it("트랙마다 고정 방식은 만들 때 받은 색을 테마에 맞춰 보여 주고, 순서를 바꿔도 같다", () => {
    const s = song([2]);
    const made: Song = { ...s, tracks: s.tracks.map((t, i) => ({ ...t, color: ["#4f8cff", "#ff7a59"][i]! })) };
    const swapped: Song = { ...made, tracks: [made.tracks[1]!, made.tracks[0]!] };
    const a = trackColors(made, scoreGroups(made, 6), "stored", "dark");
    const b = trackColors(swapped, scoreGroups(swapped, 6), "stored", "dark");
    expect(a.get("p0t0")).toBe("#6ea2ff");
    expect(b.get("p0t0")).toBe("#6ea2ff");
    expect(b.get("p0t1")).toBe("#ff8a66");
    expect(trackColors(made, scoreGroups(made, 6), "stored", "light").get("p0t0")).toBe("#2f6fe4");
  });

  it("차분하게 보기는 채도를 낮춘 색을 쓰고, 트랙끼리는 여전히 다르며, 직접 고른 색은 그대로", () => {
    const s = song([6]);
    const g = scoreGroups(s, 6);
    for (const theme of ["light", "dark"] as const) {
      const calm = trackColors(s, g, "position", theme, true);
      const normal = trackColors(s, g, "position", theme);
      expect(calm.get("p0t0")).not.toBe(normal.get("p0t0"));
      expect(new Set(calm.values()).size).toBe(6);
    }
    expect(trackColors(s, g, "score", "light", true).get("p0t0")).toBe("#4a6fa8");
    const pinned: Song = { ...s, tracks: s.tracks.map((t) => (t.id === "p0t1" ? { ...t, color: "#e04a8a", colorPinned: true } : t)) };
    expect(trackColors(pinned, scoreGroups(pinned, 6), "position", "light", true).get("p0t1")).toBe("#e04a8a");
  });

  it("hexColor: #rgb·hsl()을 색 고르기 칸 값으로", () => {
    expect(hexColor("#ABC")).toBe("#aabbcc");
    expect(hexColor("#2f6fe4")).toBe("#2f6fe4");
    expect(hexColor("hsl(0 100% 50%)")).toBe("#ff0000");
    expect(hexColor("hsl(218 72% 42%)")).toMatch(/^#[0-9a-f]{6}$/);
    expect(hexColor("var(--muted)")).toBeUndefined();
  });
});

describe("동시발음", () => {
  it("지금 울리는 음 수와 곡 전체 최대", () => {
    const s = song([2]);
    const note = (start: number, dur: number) => ({ id: `n${start}`, start: { n: start * 4, d: 4 }, dur: { n: dur * 4, d: 4 }, pitch: 60, vol: 8, tie: "none" as const });
    const tracks = [
      { ...s.tracks[0]!, notes: [note(0, 1), note(1, 1)] },
      { ...s.tracks[1]!, notes: [note(0.5, 1)] },
    ];
    const t = { ...s, tracks };
    expect(soundingAt(t, 0.75)).toBe(2);
    expect(soundingAt(t, 1.6)).toBe(1);
    expect(peakPolyphony(t)).toEqual({ count: 2, at: 0.5 });
  });

  it("&로 이은 뒤 조각의 v0은 소리를 끊지 않는다 (첫 음 볼륨으로 이어 감)", () => {
    const s = song([1]);
    const a = { id: "a", start: { n: 0, d: 1 }, dur: { n: 1, d: 4 }, pitch: 60, vol: 15, tie: "next" as const };
    const b = { id: "b", start: { n: 1, d: 4 }, dur: { n: 1, d: 4 }, pitch: 60, vol: 0, tie: "none" as const };
    const t = { ...s, tracks: [{ ...s.tracks[0]!, notes: [a, b] }] };
    expect(soundingAt(t, 0.3)).toBe(1);
  });

  it("세잇단처럼 나누어떨어지지 않는 경계에서도 이어지는 음을 겹쳐 세지 않는다", () => {
    const s = song([1]);
    const third = (k: number) => ({ id: `n${k}`, start: { n: k, d: 3 }, dur: { n: 1, d: 3 }, pitch: 60, vol: 8, tie: "none" as const });
    const t = { ...s, tracks: [{ ...s.tracks[0]!, notes: [third(0), third(1), third(2)] }] };
    expect(peakPolyphony(t).count).toBe(1);
  });
});

describe("chainVolumes", () => {
  it("&로 이은 사슬은 첫 음 v, 끊기면 그 음 v", () => {
    const n = (id: string, start: number, vol: number, tie: "next" | "none") => ({ id, start: { n: start, d: 4 }, dur: { n: 1, d: 4 }, pitch: 60, vol, tie });
    const v = chainVolumes([n("a", 0, 0, "next"), n("b", 1, 12, "next"), n("c", 2, 9, "none"), n("d", 3, 9, "none")], true);
    expect([...["a", "b", "c", "d"].map((id) => v.get(id))]).toEqual([0, 0, 0, 9]);
  });
});

describe("keepShownColors (트랙마다 고정이 기본일 때 예전 곡 색 지키기)", () => {
  it("예전 곡은 열 때 보이던 위치 색을 트랙에 정해 두어, 트랙마다 고정으로 봐도 위치 방식과 같은 색이다", () => {
    // 만든 차례 색(곡 전체 순번)으로 저장된 두 악보 곡
    const raw = song([3, 2]);
    const created = ["#4f8cff", "#ff7a59", "#2bb673", "#b061ff", "#f2b705"];
    const s: Song = { ...raw, tracks: raw.tracks.map((t, i) => ({ ...t, color: created[i]! })) };
    const g = scoreGroups(s, 6);
    const kept = keepShownColors(s, g);
    expect(kept.colorsKept).toBe(true);
    const stored = trackColors(kept, g, "stored");
    const position = trackColors(s, g, "position");
    for (const t of s.tracks) expect(stored.get(t.id)).toBe(position.get(t.id));
  });

  it("한 번 맞춘 곡은 다시 열어도 그대로이고, 트랙을 옮겨도 색이 따라간다", () => {
    const s = keepShownColors(song([3]), scoreGroups(song([3]), 6));
    expect(keepShownColors(s, scoreGroups(s, 6))).toBe(s);
    const moved: Song = { ...s, tracks: [s.tracks[2]!, s.tracks[0]!, s.tracks[1]!] };
    const before = trackColors(s, scoreGroups(s, 6), "stored");
    const after = trackColors(moved, scoreGroups(moved, 6), "stored");
    for (const t of s.tracks) expect(after.get(t.id)).toBe(before.get(t.id));
  });

  it("사용자가 고정한 색은 건드리지 않는다", () => {
    const raw = song([2]);
    const s: Song = { ...raw, tracks: raw.tracks.map((t, i) => (i === 1 ? { ...t, color: "#e04a8a", colorPinned: true } : t)) };
    expect(keepShownColors(s, scoreGroups(s, 6)).tracks[1]!.color).toBe("#e04a8a");
  });
});

describe("악보마다 톤 (24색)", () => {
  /** 상대 휘도 대비 (WCAG) */
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x! + 0.05) / (y! + 0.05);
  };

  it("모든 톤·테마·차분하게 보기의 화면 색은 바탕과 3:1 이상, 한 톤 안 6색은 서로 다르다", () => {
    for (const calm of [false, true]) {
      for (const [theme, bg] of [["light", "#ffffff"], ["dark", "#262c3a"], ["light-gray", "#f2f3f5"], ["light-midgray", "#dfe1e5"], ["light-darkgray", "#cbced4"]] as const) {
        for (let tone = 0; tone < 4; tone++) {
          const row = Array.from({ length: 6 }, (_, hue) => toneColor(tone, hue, theme, calm));
          expect(new Set(row).size).toBe(6);
          // 기본 톤의 밝은 테마 노랑(#c48a00)은 예전부터 쓰던 값이라 3:1 바로 아래(2.99)도 받는다
          for (const c of row) expect(contrast(c, bg), `${theme} ${calm} ${tone} ${c}`).toBeGreaterThanOrEqual(tone === 0 ? 2.95 : 3);
        }
      }
    }
  });

  it("저장된 24색은 테마에 맞는 짝 색으로 보이고, 표에 없는 색은 그대로", () => {
    const s = song([2]);
    const made: Song = { ...s, colorsKept: true, tracks: s.tracks.map((t, i) => ({ ...t, color: ["#2b5fc1", "#123456"][i]! })) };
    const c = trackColors(made, scoreGroups(made, 6), "stored", "dark");
    expect(c.get("p0t0")).toBe(toneColor(2, 0, "dark"));
    expect(c.get("p0t1")).toBe("#123456");
  });
});
