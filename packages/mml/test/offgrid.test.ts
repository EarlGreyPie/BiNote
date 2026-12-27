import { describe, expect, it } from "vitest";
import { emptySong, eq, getProfile, History, rat, type Song } from "@mmlce/core";
import { cleanPieces, customOffgrid, findOffgrid, findTrackOffgrid, findTrackOffgridMabiicco, findTrackOffgridTicks, fixOffgrid, mabiiccoTicks, offgridMixed, offgridLengthText, parseOffgridLength, parseTrackText, spliceOffgrid } from "../src/index.js";

const limit = getProfile("mobile").length;
const find = (text: string) => findTrackOffgrid(text, limit).map((f) => f.edits.map((e) => `${e.from}→${e.to}`).join(" "));

function song(...texts: string[]): Song {
  const tracks = texts.map((text, k) => {
    const id = `t${k + 1}`;
    const parsed = parseTrackText(id, { text });
    return { id, playerId: "p1", name: id, color: "#000", role: "free" as const, mute: false, solo: false, notes: parsed.notes, spelling: {}, mml: { text } };
  });
  return {
    ...emptySong({ title: "", author: "", profileId: "mobile" }),
    tempo: texts.flatMap((text, k) => parseTrackText(`t${k + 1}`, { text }).tempo),
    players: [{ id: "p1", name: "피아노", instrument: { canonical: "piano" } }],
    tracks,
  };
}

describe("깔끔한 길이 토막", () => {
  it("한 토막이 있으면 그것, 없으면 두 토막", () => {
    expect(cleanPieces(rat(3, 64), limit)).toEqual(["32."]);
    expect(cleanPieces(rat(5, 64), limit)).toEqual(["16", "64"]);
    expect(cleanPieces(rat(1, 4), limit)).toEqual(["4"]);
    expect(cleanPieces(rat(1, 21), limit)).toBeUndefined();
  });
});

describe("어긋난 길이 찾기", () => {
  it("r21 + l64 슬라이드 → r32.", () => {
    expect(find("l64c4r21cdefgg8")).toEqual(["r21→r32."]);
  });

  it("b19. + l64 세 개 → b16&b64", () => {
    expect(find("l64b+4b19.abcd4")).toEqual(["b19.→b16&b64"]);
  });

  it("l28 여섯 + l27 → 7잇단 (d27 → d28)", () => {
    expect(find("t90l28a>cev12gfed27 c4")).toEqual(["d27→d28"]);
  });

  it("l56 여섯 + l53·l54 묶음 셋을 차례로 고친다", () => {
    expect(find("l8gv10e l56ega>v13cdee53 ga>t70cdeeg54 ab->cdeea53 b+8")).toEqual(["e53→e56", "g54→g56", "a53→a56"]);
  });

  it("앞 자리를 고쳤다고 치고 뒤를 찾는다", () => {
    expect(find("l64c4r21cdefgg8 b+4b19.abcd4")).toEqual(["r21→r32.", "b19.→b16&b64"]);
  });

  it("쉼표는 두 토막을 r로 잇는다", () => {
    expect(find("l64c4r19.abcd4")).toEqual(["r19.→r16r64"]);
  });

  it("뒤에서 l9 셋이 1/3로 돌아와도, 그 앞 c9+l64가 박에 먼저 닿으면 고친다 (promise 곡)", () => {
    expect(find("l8c>c9v10l64c+v15d4.v13c8v14<b8&b9v9bv13>c9v9cv13<b8a4.")).toEqual(["c9→c16&c32.", "b9→b16&b32.", "c9→c16&c32."]);
  });

  it("점 붙은 길이는 3MLE가 점마다 한 번 더 버려 1틱 넘게 빗나가도 찾는다 (r14.)", () => {
    expect(find("l16c4r14.l48ererl16er4")).toEqual(["r14.→r16r24"]);
  });

  it("바로 붙은 쉼표 둘(r5.r9)과 &로 이은 같은 음(b5.&b9)은 한 덩어리로 고친다", () => {
    expect(find("l16erere32r5.r9e4.")).toEqual(["r5.r9→r4.r32"]);
    expect(find("r2r16.b1&b5.&b9")).toEqual(["b5.&b9→b4.&b32"]);
  });

  it("l 기본값으로 쓴 음은 숫자를 붙여 고친다", () => {
    expect(find("c4l21rl64cdefg8")).toEqual(["r→r32."]);
  });
});

describe("건드리지 않는 곳", () => {
  it.each([
    ["5잇단", "l20ccccc c4"],
    ["7잇단", "l28ccccccc c4"],
    ["10·20·40 섞인 잇단", "l40cc+d20l10fgf c4"],
    ["셋잇단·스윙·점음표", "l12ccc l6c c12 c8.c16 l24cccccc c4"],
    ["박 근처에 안 닿는 자유 리듬", "l7ccc l11cc c4"],
    ["처음부터 칸에 맞는 곡", "t120 o4 l8 cdefgab>c4 r2"],
    ["점 붙은 11잇단 (l44. 열하나 = 3/8)", "l44c.d.e.f.g.a.b.c.d.e.f.c4"],
    ["점 붙은 5잇단 쉼표 (l20. 다섯 = 3/8)", "l20r.r.r.r.r.c4"],
    ["7잇단 + 4분", "l28cdefgab4"],
  ])("%s", (_name, text) => {
    expect(find(text)).toEqual([]);
  });

  it("n 음표는 길이를 붙일 수 없어 고치자고 하지 않는다", () => {
    expect(find("l21n60l64cdefg8")).toEqual([]);
  });

  it("박이 크게 밀린 뒤(l7 하나)에는 짐작해서 고치지 않는다", () => {
    expect(find("l7c l64c4r21cdefgg8")).toEqual([]);
  });
});

describe("고치기", () => {
  it("고른 자리만 고치고 실행 취소 한 번에 돌아간다", () => {
    const s = song("l64c4r21cdefgg8b+4b19.abcd4", "c1");
    const fixes = findOffgrid(s);
    expect(fixes.map((f) => f.trackId)).toEqual(["t1", "t1"]);
    const h = new History(s);
    h.run(fixOffgrid([fixes[0]!]));
    expect(h.song.tracks[0]!.mml!.text).toBe("l64c4r32.cdefgg8b+4b19.abcd4");
    // 남은 자리는 다시 찾으면 그대로 나온다
    expect(findOffgrid(h.song).map((f) => f.edits[0]!.to)).toEqual(["b16&b64"]);
    h.run(fixOffgrid(findOffgrid(h.song)));
    expect(h.song.tracks[0]!.mml!.text).toBe("l64c4r32.cdefgg8b+4b16&b64abcd4");
    expect(findOffgrid(h.song)).toEqual([]);
    // 음은 지우지 않는다 (b19. 하나가 b16&b64 두 토막으로 이어질 뿐)
    expect(h.song.tracks[0]!.notes.length).toBe(s.tracks[0]!.notes.length + 1);
    h.undo();
    h.undo();
    expect(h.song).toBe(s);
  });

  it("모두 고치면 뒤 음이 다시 칸에 맞는다", () => {
    const s = song("l64c4r21cdefgg8 c4 d4");
    const h = new History(s);
    h.run(fixOffgrid(findOffgrid(s)));
    const last = h.song.tracks[0]!.notes.at(-1)!;
    expect(eq(last.start, rat(3, 4))).toBe(true);
  });

  it("트랙 원문의 템포도 고친 자리를 따라간다", () => {
    const s = song("l64c4r21cdefg t90 g8");
    const h = new History(s);
    h.run(fixOffgrid(findOffgrid(s)));
    expect(h.song.tempo.some((e) => e.bpm === 90 && eq(e.at, rat(3, 8)))).toBe(true);
  });

  it("원문이 바뀌어 맞지 않는 고침은 그 트랙을 그대로 둔다", () => {
    const s = song("l64c4r21cdefgg8");
    const fixes = findOffgrid(s);
    const changed = song("l64c4r20cdefgg8");
    expect(fixOffgrid(fixes).apply(changed)).toBe(changed);
  });
});

describe("사용자가 적은 길이로 고치기", () => {
  it("길이 글 읽기: 음 이름·r은 있어도 없어도, 토막은 &로", () => {
    expect(parseOffgridLength("32.", limit)?.pieces).toEqual(["32."]);
    expect(parseOffgridLength("r32.", limit)?.pieces).toEqual(["32."]);
    expect(parseOffgridLength(" b16&b64 ", limit)?.pieces).toEqual(["16", "64"]);
    expect(parseOffgridLength("r16r64", limit)?.pieces).toEqual(["16", "64"]);
    expect(eq(parseOffgridLength("16&64", limit)!.value, rat(5, 64))).toBe(true);
  });

  it("숫자 없는 토막·게임 한도 밖·이상한 글은 받지 않는다", () => {
    for (const bad of ["", "r", "c.", "128", "0", "16..", "x16", "16&", "16 32"]) expect(parseOffgridLength(bad, limit)).toBeUndefined();
  });

  it("처음 값은 제안한 길이", () => {
    const [r21, b19] = findOffgrid(song("l64c4r21cdefgg8 b+4b19.abcd4"));
    expect(offgridLengthText(r21!.edits[0]!)).toBe("32.");
    expect(offgridLengthText(b19!.edits[0]!)).toBe("16&64");
  });

  it("제안과 같은 길이면 어긋남 0, 깔끔한 칸", () => {
    const [fix] = findOffgrid(song("l64c4r21cdefgg8"));
    const c = customOffgrid(fix!, "r32.", limit)!;
    expect(c.fix.edits[0]!.to).toBe("r32.");
    expect(eq(c.miss, rat(0))).toBe(true);
    expect(c.clean).toBe(true);
  });

  it("다른 길이면 그만큼 어긋남을 알려 주고, 고치면 그 글이 들어간다", () => {
    const s = song("l64c4r21cdefgg8 c4");
    const [fix] = findOffgrid(s);
    const c = customOffgrid(fix!, "32", limit)!;
    // r32. 대신 r32: 64분음표 하나만큼 일찍 끝남 (16분 칸이 아니어도 1/384 칸에는 맞음)
    expect(eq(c.miss, rat(-1, 64))).toBe(true);
    expect(c.clean).toBe(true);
    const h = new History(s);
    h.run(fixOffgrid([c.fix]));
    expect(h.song.tracks[0]!.mml!.text).toBe("l64c4r32cdefgg8 c4");
    const off = customOffgrid(fix!, "21", limit)!;
    expect(off.clean).toBe(false);
  });

  it("음은 &로, 쉼표는 이어 쓴다. 잇단음 묶음은 바꾸는 음 모두에", () => {
    const [b19] = findOffgrid(song("l64b+4b19.abcd4"));
    expect(customOffgrid(b19!, "16&64", limit)!.fix.edits[0]!.to).toBe("b16&b64");
    const [rest] = findOffgrid(song("l64c4r19.abcd4"));
    expect(customOffgrid(rest!, "16&64", limit)!.fix.edits[0]!.to).toBe("r16r64");
    const tuplets = findOffgrid(song("l8gv10e l56ega>v13cdee53 ga>t70cdeeg54 ab->cdeea53 b+8"));
    expect(customOffgrid(tuplets[0]!, "56", limit)!.fix.edits.map((e) => e.to)).toEqual(["e56"]);
  });

  it("쓸 수 없는 길이면 undefined", () => {
    const [fix] = findOffgrid(song("l64c4r21cdefgg8"));
    expect(customOffgrid(fix!, "r", limit)).toBeUndefined();
  });
});

describe("자리가 많을 때", () => {
  it("같은 꼴이 되풀이되면 자리마다 따로 나오고, 앞 자리 오차가 뒤로 쌓여 생긴 자리는 없다", () => {
    const text = Array.from({ length: 12 }, () => "l64c4r21cdefgg8").join(" ");
    const s = song(text);
    const fixes = findOffgrid(s);
    expect(fixes.length).toBe(12);
    const h = new History(s);
    h.run(fixOffgrid([fixes[0]!]));
    // 앞 하나만 고쳐도 남은 자리는 그대로 11곳 (앞 오차 때문에 생긴 자리가 아니다)
    expect(findOffgrid(h.song).length).toBe(11);
    h.run(fixOffgrid(findOffgrid(h.song)));
    expect(findOffgrid(h.song)).toEqual([]);
  });
});

describe("마비꼬 .mmi 트랙 (마비꼬가 다시 적은 길이를 원래 값으로)", () => {
  const findM = (text: string) => findTrackOffgridMabiicco(text, limit).map((f) => f.edits.map((e) => `${e.from}→${e.to}`).join(" "));
  const mabiicco = (...texts: string[]): Song => {
    const s = song(...texts);
    return { ...s, tracks: s.tracks.map((t) => ({ ...t, mmlDialect: "mabiicco" as const })) };
  };

  it("32분 점음표(18틱)를 적은 e21, 42틱을 적은 d9", () => {
    expect(findM("l64d+e21g8c4")).toEqual(["e21→e32."]);
    expect(findM("l64c+d9c16<b8")).toEqual(["d9→d16&d32."]);
  });

  it("/* */ 주석 안의 l은 길이로 읽지 않는다 (파서와 같게)", () => {
    const plain = findM("l19c");
    expect(plain).not.toEqual([]);
    expect(findM("l19/* l21 */c")).toEqual(plain);
    expect(findM("l19/* l21 */c").join()).not.toContain("32.");
    expect(findM("l64d+e21g8c4/* l7")).toEqual(["e21→e32."]);
  });

  it("l40 둘 + l20 + l10 넷 = 2분음표를 적은 l42 c c+ (예전 규칙은 l14 일곱으로 틀리게 고쳤다)", () => {
    expect(findM("l42cc+d20l10fgfg c4")).toEqual(["c→c40 c+→c+40"]);
    expect(find("l42cc+d20l10fgfg c4")).toEqual(["c→c14 c+→c+14 d20→d14 f→f14 g→g14 f→f14 g→g14"]);
  });

  it("l28 일곱을 적은 l29, 3MLE가 쓴 l27도 같이 l28로", () => {
    expect(findM("l29dc+dc+dc+d27 c4")).toEqual(["d→d28 c+→c+28 d→d28 c+→c+28 d→d28 c+→c+28 d27→d28"]);
  });

  it("l36 아홉을 적은 l38은 셋잇단 8분 칸마다 l36으로", () => {
    expect(findM("l38cdecdecde c4")).toEqual(["c→c36 d→d36 e→e36", "c→c36 d→d36 e→e36", "c→c36 d→d36 e→e36"]);
  });

  it("처음 닿는 칸보다 뒤까지 보고 덜 바꾸는 값으로 (r19. + 64분 셋 → r16r64, r12가 아니다)", () => {
    expect(findM("l64a+b9>g8r19.d<bg+l16f")).toEqual(["b9→b16&b32.", "r19.→r16r64"]);
  });

  it("짧게 맞추면 뒤가 맞지 않을 때는 같이 본다 (rrr4.r7 c8&c9)", () => {
    // 사이의 깔끔한 쉼표·음(r r r4. / c8)은 그대로 두고 칸에 안 맞는 토막만 고친다
    // 마비꼬 틱으로 읽으면 r7 = 54틱, c9 = 42틱이라 자리마다 따로 정해진다 (2026-11-16)
    expect(findM("l4c4rrr4.r7c8&c9r4g4rr")).toEqual(["r7→r8r64", "c9→c16&c32."]);
  });

  it("템포가 바뀌는 자리에서 자른 쉼표·음은 명령을 남기고 토막마다 고친다", () => {
    expect(findM("c4r21t100r16.r21r16c2")).toEqual(["r21→r32. r21→r32."]);
    expect(findM("r2c&c22t80&c4.&c54 r2")).toEqual(["c22→c32. c54→c64"]);
  });

  it.each([
    ["5잇단", "l20ccccc c4"],
    ["7잇단", "l28ccccccc c4"],
    ["10·20·40 섞인 잇단", "l40cc+d20l10fgf c4"],
    ["셋잇단·스윙·점음표", "l12ccc l6c c12 c8.c16 l24cccccc c4"],
    ["9잇단", "l36ccccccccc c4"],
    ["처음부터 칸에 맞는 곡", "t120 o4 l8 cdefgab>c4 r2"],
    ["점 붙은 11잇단", "l44c.d.e.f.g.a.b.c.d.e.f.c4"],
  ])("건드리지 않는 곳: %s", (_name, text) => {
    expect(findM(text)).toEqual([]);
  });

  it("어느 값인지 하나로 정해지지 않으면 짐작하지 않는다", () => {
    expect(findM("l7ccc l11cc c4")).toEqual([]);
  });

  describe("마비꼬 틱 그대로 되살리기 (r7·r19·g19.·d21)", () => {
    const fixAll = (text: string) => {
      const s = mabiicco(text);
      return fixOffgrid(findOffgrid(s)).apply(s).tracks[0]!.mml!.text;
    };

    it("길이 숫자 하나를 마비꼬가 읽는 틱: 384 / 숫자를 버리고, 점은 앞에 더한 틱의 절반을 버려 더한다", () => {
      expect([7, 19, 21, 9, 20, 29, 27].map((n) => mabiiccoTicks(n, 0))).toEqual([54, 20, 18, 42, 19, 13, 14]);
      expect(mabiiccoTicks(19, 1)).toBe(30);
      expect(mabiiccoTicks(20, 1)).toBe(28);
      expect(mabiiccoTicks(5, 1)).toBe(114);
      expect(mabiiccoTicks(4, 2)).toBe(168);
    });

    it("g19.g21 = 8분음표, r7 r16 d21 = 4분음표 (마비꼬에서 만든 악보의 한 마디)", () => {
      const text = "l16frfrffrfv0f2v11g19.g21r8v10d+8r7rd21r8f+8";
      expect(findM(text)).toEqual(["g19.→g16&g64", "g21→g32.", "r7→r8r64", "d21→d32."]);
      // 고친 뒤에는 모든 음이 마비꼬 틱 자리(4분음표 96틱)에 놓인다
      const starts = parseTrackText("t1", { text: fixAll(text) }).notes.map((n) => (n.start.n * 384) / n.start.d);
      expect(starts).toEqual([0, 48, 96, 120, 168, 192, 384, 408, 414, 480, 606, 672]);
    });

    it("트랙 끝의 r19(20틱)도 그대로 적는다", () => {
      expect(fixAll(`l16${"c".repeat(40)}c4.r19<a+32`)).toBe(`l16${"c".repeat(40)}c4.r32r48<a+32`);
    });

    it("16분 칸에 드물게 닿는 악보(점 16분 걸음)도 64분 칸마다 되살린다", () => {
      const text = `l16.${"c".repeat(40)}f+5.&f+9c8&c32r5.r9c`;
      expect(findM(text)).toEqual(["f+5.&f+9→f+4.&f+32", "r5.r9→r4.r32"]);
    });

    it("틱을 맞추려고 적은 잇단음은 잇단음으로: l20 넷 + c19 → l20 다섯, l27 다섯 + l29 둘 → l28 일곱", () => {
      expect(findM("l20cdefg19 c4")).toEqual(["g19→g20"]);
      expect(findM("l27cdefgl29ab c4")).toEqual(["c→c28 d→d28 e→e28 f→f28 g→g28 a→a28 b→b28"]);
    });

    it.each([
      ["l7 일곱 (틱으로는 넷째에서 칸에 닿는다)", `l16${"c".repeat(64)}l7ccccccc c4`],
      ["l5·l10 섞인 다섯잇단", `l16${"c".repeat(64)}c5c10c10c5c5c5 c4`],
      ["붙임줄이 든 l10 다섯잇단", `l16${"c".repeat(64)}l10c&ccrc c4`],
    ])("그대로 정확히 돌아오는 잇단음은 건드리지 않는다: %s", (_name, text) => {
      expect(findM(text)).toEqual([]);
    });
  });

  describe("음이 칸에 놓이지 않은 악보는 마비꼬 틱 그대로 (한 박이 95.4틱쯤인 곡)", () => {
    // 세 트랙 모두 마비꼬 틱으로는 한 마디가 286틱이다. 분수로 읽으면 앞 두 트랙은 288틱이고(c5&c20은 꼭 4분음표라 어긋난 줄 모른다),
    // 쉼표 세 마디(858틱)를 적은 r1r1r5r27은 859틱이라 셋째 트랙만 다르게 밀린다
    const bars = 12;
    const melody = "c5&c20d4e5&e20".repeat(bars);
    const long = "g4&g5.&g5".repeat(bars);
    const rests = "r1r1r5r27a4&a5.&a5".repeat(bars / 4);
    const tail = "v12c4d8e8";
    const at = (s: Song, k: number) => s.tracks[k]!.notes.filter((_, i, all) => !(i > 0 && all[i - 1]!.tie === "next" && all[i - 1]!.pitch === all[i]!.pitch)).map((n) => (n.start.n * 384) / n.start.d);
    const fixed = (...texts: string[]) => {
      const s = mabiicco(...texts);
      return fixOffgrid(findOffgrid(s)).apply(s);
    };

    it("트랙마다 다르게 밀리지 않고 모두 마비꼬 틱 자리에 놓인다", () => {
      const s = fixed(melody + tail, long + tail, rests + tail);
      const bar = (k: number) => Array.from({ length: bars }, (_, i) => i * 286 + k);
      const end = [bars * 286, bars * 286 + 96, bars * 286 + 144];
      expect(at(s, 0)).toEqual([...bar(0).flatMap((x) => [x, x + 95, x + 191]), ...end]);
      expect(at(s, 1)).toEqual([...bar(0), ...end]);
      expect(at(s, 2)).toEqual([...bar(0).filter((_, i) => i % 4 === 3), ...end]);
      // 다시 찾으면 고칠 곳이 없다
      expect(findOffgrid(s)).toEqual([]);
      for (const t of s.tracks) expect(t.mml!.text.endsWith(tail)).toBe(true);
    });

    it("하나씩 고쳐도 모두 고친 것과 같다", () => {
      let s = mabiicco(melody + tail, long + tail, rests + tail);
      for (let left = 200; left > 0; left--) {
        const [first] = findOffgrid(s);
        if (!first) break;
        s = fixOffgrid([first]).apply(s);
      }
      const all = fixed(melody + tail, long + tail, rests + tail);
      expect(s.tracks.map((t) => t.mml!.text)).toEqual(all.tracks.map((t) => t.mml!.text));
    });

    it("먼저 고친 트랙 때문에 견준 수가 비겨도 남은 트랙을 끝까지 틱으로 고친다 (Codex 지적)", () => {
      const start = mabiicco("f19c5c8", "d4f19c8");
      const all = fixOffgrid(findOffgrid(start)).apply(start);
      let s = start;
      for (let left = 10, [first] = findOffgrid(s); first && left > 0; left--, [first] = findOffgrid(s)) s = fixOffgrid([first]).apply(s);
      expect(s.tracks.map((t) => t.mml!.text)).toEqual(all.tracks.map((t) => t.mml!.text));
      expect(s.tracks[1]!.mml!.text).toBe("d4f32&f48c8");
    });

    it("되살린 잇단음은 다시 고치지 않는다. 고치는 차례와도 상관없다 (Codex 지적)", () => {
      const start = mabiicco("f19c5c8l20cdefg19 c4", "d4f19c8");
      const all = fixOffgrid(findOffgrid(start)).apply(start);
      expect(all.tracks[0]!.mml!.text).toContain("l20cdefg20 c4");
      expect(findOffgrid(all)).toEqual([]);
      // 저장했다가 다시 연 곡처럼 새 원문이어도 그대로다
      expect(findOffgrid(mabiicco(...all.tracks.map((t) => t.mml!.text)))).toEqual([]);
      for (const pick of [0, -1]) {
        let s = start;
        for (let left = 20; left > 0; left--) {
          const fix = findOffgrid(s).at(pick);
          if (!fix) break;
          // 옮긴 자리가 지금 곡의 음 자리를 가리킨다
          expect(s.tracks.find((t) => t.id === fix.trackId)!.notes.some((n) => eq(n.start, fix.at))).toBe(true);
          s = fixOffgrid([fix]).apply(s);
        }
        expect(findOffgrid(s)).toEqual([]);
        expect(s.tracks.map((t) => t.mml!.text)).toEqual(all.tracks.map((t) => t.mml!.text));
      }
    });

    it("아주 긴 쉼표가 붙어 있어도 느려지지 않는다 (Codex 지적)", () => {
      const t0 = performance.now();
      const long400 = "r1".repeat(400);
      const found = findOffgrid(mabiicco(melody + tail + long400, long + tail + long400, rests + tail + long400));
      expect(found.length).toBe(findOffgrid(mabiicco(melody + tail, long + tail, rests + tail)).length);
      // 틱마다 토막을 다 풀어 두면 4초가 넘는다
      expect(performance.now() - t0).toBeLessThan(2000);
    });

    it("잇단음이 되지 않는 같은 길이가 길게 이어져도 느려지지 않는다 (Codex 지적)", () => {
      const start = mabiicco("f19c5c8l19" + "cdef".repeat(400), "d4f19c8");
      const t0 = performance.now();
      const found = findOffgrid(start);
      const all = fixOffgrid(found).apply(start);
      expect(found.length).toBeGreaterThan(1600);
      expect(findOffgrid(all)).toEqual([]);
      // 음마다 남은 음을 끝까지 훑으면 몇 초가 걸린다
      expect(performance.now() - t0).toBeLessThan(2000);
    });

    it("견줄 다른 트랙이 없으면 전처럼 칸에 맞춘다", () => {
      const own = findOffgrid(mabiicco(melody + tail)).map((f) => f.edits);
      expect(own).toEqual(findTrackOffgridMabiicco(melody + tail, limit).map((f) => f.edits));
    });

    const ticks = (text: string) => findTrackOffgridTicks(text, limit).map((f) => f.edits.map((e) => `${e.from}→${e.to}`).join(" "));

    it("사이에 명령이 낀 이음과 쉼표는 명령을 그대로 두고 토막마다 고친다", () => {
      const text = spliceOffgrid("g5&t100g20v9c4", findTrackOffgridTicks("g5&t100g20v9c4", limit).flatMap((f) => f.edits));
      expect(text).toMatch(/^g6&g32&t100g\d+/);
      expect(text).toContain("v9c");
    });

    it("토막으로 쓸 수 없는 틱은 가까운 값으로 적고 바로 뒤에서 되돌린다 (13틱)", () => {
      const text = "c29d4e4";
      const out = spliceOffgrid(text, findTrackOffgridTicks(text, limit).flatMap((f) => f.edits));
      const starts = parseTrackText("t1", { text: out }).notes.filter((n) => n.pitch !== 60 || n.start.n === 0).map((n) => [n.pitch, (n.start.n * 384) / n.start.d]);
      expect(starts.find(([p]) => p === 62)![1]).toBeGreaterThanOrEqual(12);
      expect(starts.find(([p]) => p === 62)![1]).toBeLessThanOrEqual(14);
      expect(starts.find(([p]) => p === 64)![1]).toBe(109);
    });

    it("n 음표는 앞에 l을 적어 고치고, 쓰던 l로 돌려놓는다. 길이만 바꿔 적을 수는 없다", () => {
      const text = "l18n60d4";
      const [fix] = findTrackOffgridTicks(text, limit);
      expect(fix!.edits).toEqual([{ span: [3, 6], from: "n60", to: "l32n60&l64.n60l18" }]);
      expect(offgridMixed({ ...fix!, trackId: "t1" })).toBe(true);
    });

    it("합이 잇단 숫자로 떨어지는 이웃 음은 잇단음으로 적는다 (l20 넷 + c19)", () => {
      expect(ticks("l20cdefg19 c4")).toEqual(["g19→g20"]);
    });
  });

  it("마비꼬 트랙만 마비꼬 규칙으로 찾는다", () => {
    expect(findOffgrid(song("l42cc+d20l10fgfg c4"))[0]!.edits.map((e) => e.to)).toEqual(["c14", "c+14", "d14", "f14", "g14", "f14", "g14"]);
    expect(findOffgrid(mabiicco("l42cc+d20l10fgfg c4"))[0]!.edits.map((e) => e.to)).toEqual(["c40", "c+40"]);
  });

  it("템포를 실은 트랙을 고치면 템포가 고친 자리로 옮겨 가고, 다른 트랙에 되풀이한 템포는 지도에 더하지 않는다", () => {
    // 마비꼬처럼 두 트랙에 같은 템포를 서로 다른(어긋난) 자리에 적었다
    const base = mabiicco("t120l64d+e21g8 t90 c4", "l8 rr r21r64 t90 c4");
    const s = { ...base, tempo: [{ at: rat(0), bpm: 120 }, { at: base.tracks[0]!.notes[3]!.start, bpm: 90 }] };
    const h = new History(s);
    h.run(fixOffgrid(findOffgrid(s)));
    expect(h.song.tracks[0]!.mml!.text).toBe("t120l64d+e32.g8 t90 c4");
    expect(h.song.tracks[1]!.mml!.text).toBe("l8 rr r32.r64 t90 c4");
    expect(h.song.tempo.map((e) => [e.bpm, e.at.n, e.at.d])).toEqual([
      [120, 0, 1],
      [90, 3, 16],
    ]);
    h.undo();
    expect(h.song).toBe(s);
    // 템포를 싣지 않은 트랙만 고치면 템포 지도는 그대로
    const second = findOffgrid(s).filter((f) => f.trackId === "t2");
    expect(second.length).toBe(1);
    expect(fixOffgrid(second).apply(s).tempo).toEqual(s.tempo);
  });

  it("사용자가 적은 길이는 묶음 안 고칠 길이가 모두 같을 때만 쓴다", () => {
    // r19(20틱) + c20.(28틱) = 8분음표: 한 묶음 안에서 고칠 길이가 서로 다르다
    const [mixed] = findOffgrid(mabiicco(`l16${"c".repeat(40)}r19c20.c4`));
    expect(mixed!.edits.map((e) => `${e.from}→${e.to}`)).toEqual(["r19→r32r48", "c20.→c24&c32"]);
    expect(offgridMixed(mixed!)).toBe(true);
    expect(customOffgrid(mixed!, "4", limit)).toBeUndefined();
    const [same] = findOffgrid(mabiicco("l42cc+d20l10fgfg c4"));
    expect(offgridMixed(same!)).toBe(false);
    expect(customOffgrid(same!, "40", limit)!.fix.edits.map((e) => e.to)).toEqual(["c40", "c+40"]);
  });
});
