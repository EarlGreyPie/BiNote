import { describe, expect, it } from "vitest";
import { assignTab, bendTabText, harmonicLabel, rat, STANDARD_TUNING, type Note } from "@mmlce/core";
import { parseMml } from "@mmlce/mml";
import { layoutTabMarks, struckNotes, tabStringsOf, tieLinks, type TabBend } from "../src/lib/tabMarks";

/** MML 트랙들 → 음 (트랙마다 id 앞글자를 달리한다) */
function tracksOf(mmls: readonly string[]): Note[][] {
  return mmls.map((mml, k) => parseMml(mml).notes.map((n, i) => ({ id: `${k}.${i}`, start: n.start, dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie })));
}

/** 그리는 쪽과 같은 길: 이어 울리는 뒷음을 빼고 줄 배정 → 숫자·괄호·× 자리 */
function marksOf(tracks: readonly Note[][], pxPerWhole: number) {
  return marksAt(tracks, [pxPerWhole])[0]!;
}

/** 확대(온음표 px)마다 한 번씩. 줄 배정은 확대와 상관없어 한 번만 한다 */
function marksAt(tracks: readonly Note[][], zooms: readonly number[], tight = 18) {
  const links = tieLinks(tracks);
  const slides = new Map(links.flatMap((l) => (l.kind === "slide" ? [[l.to, l.from] as const] : [])));
  const events = assignTab(tracks.flatMap((t) => struckNotes(t)), STANDARD_TUNING, new Map(), slides);
  return zooms.map((z) => layoutTabMarks(events, links, (t) => t * z, (text) => text.length * 7, tight));
}

/** 확대마다 화면에 아무 표시도 없는 음 id */
function unseen(tracks: readonly Note[][], zooms: readonly number[]): string[] {
  return marksAt(tracks, zooms).flatMap((m, k) => {
    const seen = new Set([...m.frets, ...m.holds, ...m.missing].flatMap((x) => x.ids));
    return tracks.flat().map((n) => n.id).filter((id) => !seen.has(id)).map((id) => `${id}@${zooms[k]}`);
  });
}

const LENGTHS = ["1", "2", "2.", "3", "4", "4.", "5", "6", "7", "8", "8.", "9", "11", "12", "13", "16", "16.", "20", "24", "28", "32", "32.", "48", "64", "4..", "64."];
const DEFAULTS = ["4", "16", "20", "28", "64"];
const ZOOMS = [40, 220, 900];

describe("모아 둔 음 자리를 다시 쓴다", () => {
  const setup = (mmls: readonly string[]) => {
    const tracks = tracksOf(mmls);
    const links = tieLinks(tracks);
    const slides = new Map(links.flatMap((l) => (l.kind === "slide" ? [[l.to, l.from] as const] : [])));
    return { links, events: assignTab(tracks.flatMap((t) => struckNotes(t)), STANDARD_TUNING, new Map(), slides) };
  };
  const width = (text: string) => text.length * 7;

  it("확대와 보이는 구간을 바꿔도 처음부터 셈한 것과 같고, 음 자리는 다시 만들지 않는다", () => {
    const { events, links } = setup(["o4l16cd&e&f8g&g4r8a&b32c", "o3l8c&c2.g&a"]);
    const first = layoutTabMarks(events, links, (t) => t * 220, width, 18);
    for (const z of ZOOMS)
      for (const [from, to] of [[0, 0.5], [0.4, 1], [-Infinity, Infinity]] as const) {
        const again = layoutTabMarks(events, links, (t) => (t - 0.1) * z, width, 18, from, to);
        expect(again).toEqual(layoutTabMarks([...events], [...links], (t) => (t - 0.1) * z, width, 18, from, to));
        expect(again.placed).toBe(first.placed);
      }
  });

  it("이음줄이나 숫자 대신 쓸 글자가 바뀌면 다시 모은다", () => {
    const { events, links } = setup(["o4l16c&d&e&f"]);
    const at = (l: typeof links, label?: () => string) => layoutTabMarks(events, l, (t) => t * 40, width, 18, -Infinity, Infinity, label).frets.map((f) => f.text);
    const joined = at(links);
    expect(at([])).not.toEqual(joined);
    expect(at([], () => "<12>")).toEqual(["<12>", "<12>", "<12>", "<12>"]);
    expect(at(links)).toEqual(joined);
  });
});

describe("타브에 안 나오는 음이 없다", () => {
  it("16분음표 뒤에 &로 이은 점4분음표(EarlGreyPie 제보: l16 … f+c+&c+4.)도 괄호로 보인다", () => {
    const tracks = tracksOf(["o5l16f+c+&c+4.d8"]);
    const m = marksOf(tracks, 220);
    const tail = tracks[0]![2]!.id;
    const hold = m.holds.find((h) => h.ids.includes(tail));
    expect(hold).toBeDefined();
    // 앞 숫자(c+ 14)를 덮지 않고 그 오른쪽에 쓴다
    const head = m.frets.find((f) => f.ids.includes(tracks[0]![1]!.id))!;
    expect(hold!.left).toBeGreaterThanOrEqual(head.left + head.width);
    expect(unseen(tracks, ZOOMS)).toEqual([]);
  });

  it("모든 길이 × 기본 길이 × 같은 음·다른 음 잇기 × 마디 넘기 × 확대", () => {
    const bad: string[] = [];
    for (const def of DEFAULTS)
      for (const a of LENGTHS)
        for (const b of [...LENGTHS, ""])
          for (const lead of ["", "r2.", "c16"])
            for (const second of ["c", "d", "c&c", "<c", "c&d&c"]) {
              const mml = `o4l${def}${lead}e${a}&${second}${b}g`;
              const tracks = tracksOf([mml]);
              const miss = unseen(tracks, ZOOMS);
              if (miss.length) bad.push(`${mml} ${miss.join(" ")}`);
            }
    expect(bad.slice(0, 10)).toEqual([]);
  }, 60_000);

  it("화음(여러 트랙) 안에서 잇기, 칠 수 없는 음에 잇기", () => {
    const bad: string[] = [];
    const parts = ["l16cc&c4.e", "l8e&e16.g&a32", "l4c&>c<c", "l16o8c&c4", "l20d&d&d&d&d", "l28c&c&c&c&c&c&c"];
    for (const x of parts)
      for (const y of parts)
        for (const z of ["", "l16e&e4.", "o2l8a&a"]) {
          const tracks = tracksOf([`o4${x}`, `o3${y}`, ...(z ? [z] : [])]);
          const miss = unseen(tracks, ZOOMS);
          if (miss.length) bad.push(`${x} | ${y} | ${z} ${miss.join(" ")}`);
        }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it("화면 왼쪽 밖에서 친 칠 수 없는 음에 이어 울리는 뒷음은 화면 안 첫 자리에 ×", () => {
    const tracks = tracksOf(["o8l16c&c4&c2"]);
    const links = tieLinks(tracks);
    const events = assignTab(tracks.flatMap((t) => struckNotes(t)), STANDARD_TUNING, new Map(), new Map());
    const m = layoutTabMarks(events, links, (t) => t * 220, (text) => text.length * 7, 18, 0.25, 1);
    const last = tracks[0]![2]!.id;
    const mark = m.missing.find((x) => x.ids.includes(last));
    expect(mark).toBeDefined();
    // 가운데 c4(1/16-5/16)가 화면 첫 자리(1/4)에서 아직 울리므로 화면 왼쪽 끝에
    expect(mark!.t).toBeCloseTo(1 / 4);
    // 뒷음도 화면 밖이면 ×를 쓰지 않는다
    expect(layoutTabMarks(events, links, (t) => t * 220, (text) => text.length * 7, 18, 1, 2).missing).toEqual([]);
    // 뒷음이 화면 왼쪽 밖에서 시작해도 화면 안에서 아직 울리면 화면 왼쪽 끝에 ×
    const inside = layoutTabMarks(events, links, (t) => t * 220, (text) => text.length * 7, 18, 0.5, 1).missing.find((x) => x.ids.includes(last));
    expect(inside?.t).toBeCloseTo(0.5);
  });

  it("붙은 괄호는 같은 사슬 앞 괄호가 함께 맡고, 떨어진 괄호는 호를 긋는다", () => {
    const tracks = tracksOf(["o4l64c&c&c&c"]);
    const m = marksOf(tracks, 220);
    expect(m.holds).toHaveLength(1);
    expect(m.holds[0]!.ids).toHaveLength(3);
    expect(m.holds[0]!.arc).toBeUndefined();
    const wide = marksOf(tracksOf(["o4l4c&c"]), 220);
    expect(wide.holds[0]!.arc).toBeDefined();
  });
});

describe("실험실 하모닉스 글자", () => {
  it("하모닉스 표시가 맞는 줄·프렛이면 숫자 대신 <7>, 이음줄 괄호도 같은 글자", () => {
    const lab = { kind: "harmonic", type: "natural", pitch: 47, vol: 10, string: 6, fret: 7 } as const;
    const notes: Note[] = [
      { id: "a", start: rat(0), dur: rat(1, 4), pitch: 59, vol: 8, tie: "next", tabString: 6, lab },
      { id: "b", start: rat(1, 4), dur: rat(1, 4), pitch: 59, vol: 8, tie: "none", tabString: 6, lab },
      { id: "c", start: rat(1, 2), dur: rat(1, 4), pitch: 59, vol: 8, tie: "none" },
    ];
    const links = tieLinks([notes]);
    const events = assignTab(struckNotes(notes), STANDARD_TUNING);
    const m = layoutTabMarks(events, links, (t) => t * 400, (text) => text.length * 7, 18, -Infinity, Infinity, harmonicLabel);
    expect(m.frets.find((f) => f.ids.includes("a"))?.text).toBe("<7>");
    expect(m.holds[0]?.text).toBe("(<7>)");
    // 표시 없는 같은 높이 음은 보통 숫자
    expect(m.frets.find((f) => f.ids.includes("c"))?.text).not.toContain("<");
  });
});

describe("실험실 벤딩 글자", () => {
  // g32&g+32&a8.&a4 (2번 줄 근처): 벤딩 사슬 a·b·c + 같은 높이로 이어 받은 d
  const notes: Note[] = [
    { id: "a", start: rat(0), dur: rat(1, 32), pitch: 67, vol: 8, tie: "next", tabString: 3 },
    { id: "b", start: rat(1, 32), dur: rat(1, 32), pitch: 68, vol: 8, tie: "next", tabString: 3 },
    { id: "c", start: rat(1, 16), dur: rat(3, 16), pitch: 69, vol: 8, tie: "next", tabString: 3 },
    { id: "d", start: rat(1, 4), dur: rat(1, 4), pitch: 69, vol: 8, tie: "none", tabString: 3 },
  ];
  const layout = (zoom: number, bends?: Map<string, TabBend>) => {
    const links = tieLinks([notes]);
    const slides = new Map(links.flatMap((l) => (l.kind === "slide" ? [[l.to, l.from] as const] : [])));
    const events = assignTab(struckNotes(notes), STANDARD_TUNING, new Map(), slides);
    return layoutTabMarks(events, links, (t) => t * zoom, (text) => text.length * 7, 18, -Infinity, Infinity, undefined, bends);
  };
  const bend = new Map<string, TabBend>([["a", { ids: ["a", "b", "c"], text: (f) => bendTabText("up", f, 2) }]]);

  it("넓게 벌려도 사슬을 첫 음 칸 하나에 7b9처럼 쓰고, 뒤 음 선은 긋지 않는다", () => {
    for (const zoom of [220, 2000]) {
      const m = layout(zoom, bend);
      const box = m.frets.find((f) => f.ids.includes("a"))!;
      expect(box.text).toMatch(/^\d+b\d+$/);
      const [base, top] = box.text.split("b").map(Number);
      expect(top! - base!).toBe(2);
      expect(box.ids).toEqual(["a", "b", "c"]);
      expect(m.frets.filter((f) => f.ids.includes("b") || f.ids.includes("c"))).toHaveLength(1);
      expect(m.grouped.has("b") && m.grouped.has("c")).toBe(true);
      // 사슬 뒤로 이어 받은 d는 괄호로 남는다
      expect(m.holds.some((h) => h.ids.includes("d"))).toBe(true);
    }
  });

  it("첫 음 칸이 화면 밖이면 모으지 않고 화면 안 뒤 음을 숫자로 보인다", () => {
    const links = tieLinks([notes]);
    const slides = new Map(links.flatMap((l) => (l.kind === "slide" ? [[l.to, l.from] as const] : [])));
    const events = assignTab(struckNotes(notes), STANDARD_TUNING, new Map(), slides);
    // 첫 음(0)이 from − 0.5보다 앞이 되도록 시간을 민 화면: 0.6부터
    const shifted = events.map((e) => ({ ...e, start: e.notes.some((x) => x.note.id === "a") ? rat(-1, 2) : e.start }));
    const m = layoutTabMarks(shifted, links, (t) => t * 2000, (text) => text.length * 7, 18, 0.01, 1, undefined, bend);
    expect(m.frets.some((f) => f.ids.includes("c") && !f.text.includes("b"))).toBe(true);
  });

  it("벤딩 표시가 없으면 예전처럼 슬라이드 숫자", () => {
    const m = layout(2000);
    expect(m.frets.find((f) => f.ids.includes("a"))!.text).not.toContain("b");
    expect(m.frets.some((f) => f.ids.includes("c"))).toBe(true);
  });
});

describe("tabStringsOf (아르페지오 줄 순서에 넘기는 보이는 줄)", () => {
  it("적어 둔 줄(tabString)과 자동 배정한 줄을 음 id마다, 이음줄 뒷음은 빼고", () => {
    const e: Note = { id: "e", start: rat(0), dur: rat(1, 4), pitch: 64, vol: 8, tie: "none", tabString: 1 };
    const g: Note = { id: "g", start: rat(0), dur: rat(1, 4), pitch: 67, vol: 8, tie: "next", tabString: 2 };
    const held: Note = { id: "h", start: rat(1, 4), dur: rat(1, 4), pitch: 67, vol: 8, tie: "none" };
    const map = tabStringsOf([{ notes: [e] }, { notes: [g, held] }], STANDARD_TUNING);
    expect([map.get("e"), map.get("g"), map.has("h")]).toEqual([1, 2, false]);
  });
});
