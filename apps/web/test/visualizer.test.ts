import { describe, expect, it } from "vitest";
import {
  CENTER_REACH,
  createVizState,
  drawCenterWave,
  drawViz,
  followLevel,
  makePalette,
  parseColor,
  stripHeight,
  targetLevel,
  vizDemoState,
  vizFrame,
  vizLevel,
  vizStep,
  VIZ_STYLES,
  type VizContext,
  type VizState,
  type VizStyle,
} from "../src/lib/visualizer/visualizer";

const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

describe("소리 크기 → 높이 (넘김 문서 2절)", () => {
  it("무음 문턱 0.002 밑은 0", () => {
    expect(targetLevel(0.0019, "subtle")).toBe(0);
    expect(targetLevel(0.0019, "strong")).toBe(0);
  });
  it("은은하게 = √peak, 강하게 = 0.18 + 0.82 × min(1, √peak × 1.6)", () => {
    expect(targetLevel(0.25, "subtle")).toBe(0.5);
    expect(close(targetLevel(0.25, "strong"), 0.18 + 0.82 * 0.8)).toBe(true);
    expect(targetLevel(1, "strong")).toBe(1);
    expect(targetLevel(2, "subtle")).toBe(1);
    expect(targetLevel(Number.NaN, "subtle")).toBe(0);
  });
  it("오를 때 τ 0.08초, 내릴 때 τ 0.32초", () => {
    expect(close(followLevel(0, 0.25, 0.1, "subtle"), 0.5 * (1 - Math.exp(-0.1 / 0.08)))).toBe(true);
    expect(close(followLevel(0.5, 0.01, 0.1, "subtle"), 0.5 + (0.1 - 0.5) * (1 - Math.exp(-0.1 / 0.32)))).toBe(true);
    // 0.001 밑은 0
    expect(followLevel(0.0012, 0, 0.1, "subtle")).toBe(0);
  });
});

describe("색 (넘김 문서 5절 기본)", () => {
  it("#rgb · #rrggbb · rgb() · rgba()를 읽는다", () => {
    expect(parseColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("#EFA39B")).toEqual({ r: 239, g: 163, b: 155, a: 1 });
    expect(parseColor("rgba(1, 2, 3, 0.5)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(parseColor("rgb(1 2 3 / 0.25)")).toEqual({ r: 1, g: 2, b: 3, a: 0.25 });
    expect(parseColor("bogus").r).toBe(128);
  });
  it("light = +흰 30%, dark = +바탕 30%, white = +흰 75%", () => {
    const p = makePalette({ accent: "#000000", canvas: "#646464", track: "#3A4654" });
    expect(close(p.light.r, 255 * 0.3)).toBe(true);
    expect(close(p.dark.g, 100 * 0.3)).toBe(true);
    expect(close(p.white.b, 255 * 0.75)).toBe(true);
    expect(p.track).toBe("#3A4654");
  });
});

describe("상태 한 걸음 (녹화 시계)", () => {
  const input = (clock: number, peak: number | null, style: VizStyle = "ribbon") => ({ clock, peak, position: clock / 10, strength: "subtle" as const, style, width: 370 });

  it("같은 0.1초 칸에서는 최댓값을 모아 칸이 넘어갈 때 한 걸음", () => {
    const s = createVizState();
    vizStep(s, input(0.01, 0.04));
    vizStep(s, input(0.05, 0.16));
    vizStep(s, input(0.08, 0.01));
    expect(s.level).toBe(0);
    vizStep(s, input(0.1, 0));
    expect(close(s.level, followLevel(0, 0.16, 0.1, "subtle"))).toBe(true);
  });

  it("칸을 건너뛰어도 한 칸씩 간 것과 같은 높이", () => {
    const a = createVizState();
    const b = createVizState();
    vizStep(a, input(0, 0.3));
    vizStep(b, input(0, 0.3));
    for (let n = 1; n <= 5; n++) vizStep(a, input(n * 0.1, 0.3));
    vizStep(b, input(0.5, 0.3));
    expect(close(a.level, b.level, 1e-12)).toBe(true);
  });

  it("화면 값은 새 칸 처음부터 0.1초 동안 곧게 따라간다", () => {
    const s = createVizState();
    vizStep(s, input(0, 1));
    vizStep(s, input(0.1, 1));
    const to = s.level;
    expect(vizLevel(s, 0.1)).toBe(0);
    expect(close(vizLevel(s, 0.15), to / 2)).toBe(true);
    expect(vizLevel(s, 0.3)).toBe(to);
  });

  it("소리를 못 읽으면 0.5초 동안 0까지 곧게 내린다", () => {
    const s = createVizState();
    vizStep(s, input(0, 1));
    for (let n = 1; n <= 10; n++) vizStep(s, input(n * 0.1, 1));
    vizStep(s, input(1.1, null));
    const top = vizLevel(s, 1.2);
    expect(top).toBeGreaterThan(0.5);
    vizStep(s, input(1.2, null));
    expect(close(vizLevel(s, 1.2), top)).toBe(true);
    expect(close(vizLevel(s, 1.45), top / 2)).toBe(true);
    expect(vizLevel(s, 1.75)).toBe(0);
  });

  it("위상은 4초에 120칸 한 바퀴", () => {
    expect(vizFrame(0)).toBe(0);
    expect(vizFrame(2)).toBe(60);
    expect(vizFrame(4)).toBe(0);
    expect(vizFrame(-0.01)).toBe(119);
  });

  it("기록 파형은 지나온 칸에 그때 높이를 남긴다", () => {
    const s = createVizState();
    for (let n = 0; n <= 30; n++) vizStep(s, { ...input(n * 0.1, n < 15 ? 0.5 : 0.05, "waveform"), position: n / 30 });
    const recorded = Array.from(s.history).filter((x) => x >= 0);
    expect(recorded.length).toBeGreaterThan(20);
  });
});

/** 그리기 호출을 글로 적는 가짜 컨텍스트 */
function recorder(): { g: VizContext; log: string[] } {
  const log: string[] = [];
  const grad = () => ({ addColorStop: (o: number, c: string) => log.push(`stop ${o} ${c}`) });
  const call =
    (name: string) =>
    (...a: unknown[]) =>
      log.push(`${name} ${a.map((x) => (typeof x === "number" ? x.toFixed(3) : String(x))).join(",")}`);
  const g = {
    save: call("save"),
    restore: call("restore"),
    beginPath: call("begin"),
    closePath: call("close"),
    moveTo: call("move"),
    lineTo: call("line"),
    bezierCurveTo: call("bez"),
    quadraticCurveTo: call("quad"),
    arc: call("arc"),
    roundRect: call("rr"),
    fill: call("fill"),
    stroke: call("stroke"),
    fillRect: call("rect"),
    createLinearGradient: (...a: number[]) => (call("lin")(...a), grad()),
    createRadialGradient: (...a: number[]) => (call("rad")(...a), grad()),
    set fillStyle(v: unknown) {
      log.push(`fill= ${typeof v === "string" ? v : "grad"}`);
    },
    set strokeStyle(v: unknown) {
      log.push(`stroke= ${String(v)}`);
    },
    set globalAlpha(v: number) {
      log.push(`alpha= ${v}`);
    },
    set lineWidth(v: number) {
      log.push(`lw= ${v}`);
    },
    lineJoin: "round",
    lineCap: "round",
  };
  return { g: g as unknown as VizContext, log };
}

describe("그리기", () => {
  const palette = makePalette({ accent: "#EFA39B", canvas: "#090D13", track: "#3A4654" });
  const run = (style: VizStyle, prepare: () => VizState) => {
    const { g, log } = recorder();
    const s = prepare();
    for (const clock of [1, 1.033, 1.066]) drawViz(g, s, { style, palette, width: 370, height: 20, position: 0.6, clock, bar: true });
    return log;
  };
  const sounding = () => {
    const s = createVizState();
    for (let n = 0; n <= 10; n++) vizStep(s, { clock: n * 0.1, peak: 0.3 + 0.2 * Math.sin(n), position: n / 20, strength: "subtle", style: "waveform", width: 370 });
    return s;
  };

  for (const style of VIZ_STYLES) {
    it(`${style}: 같은 입력이면 같은 호출`, () => {
      const a = run(style, sounding);
      const b = run(style, sounding);
      expect(a.length).toBeGreaterThan(5);
      expect(a).toEqual(b);
    });
  }

  it("쉬는 동안: 물결은 진행 막대만, 막대를 대신하는 모양은 쉬는 모양을 그린다", () => {
    const idle = createVizState();
    const ribbon = run("ribbon", () => idle);
    expect(ribbon.some((l) => l.startsWith("bez"))).toBe(false);
    expect(ribbon.filter((l) => l.startsWith("rr")).length).toBe(6);
    const bars = run("bars", createVizState);
    expect(bars.filter((l) => l.startsWith("rr")).length).toBeGreaterThan(100);
  });

  it("미리 보기 상태는 난수 없이 늘 같다", () => {
    expect(Array.from(vizDemoState(0.6, 0.73, 370).history)).toEqual(Array.from(vizDemoState(0.6, 0.73, 370).history));
    expect(vizLevel(vizDemoState(0.6, 0.73, 370), 0)).toBe(0.6);
  });

  it("띠 높이: 물결 12 + 막대 5, 막대 18", () => {
    expect(stripHeight("ribbon")).toBe(17);
    expect(stripHeight("bars")).toBe(18);
  });
});

describe("가운데 물결 (BiNote)", () => {
  const palette = makePalette({ accent: "#9ca3ad", canvas: "#090D13", track: "#3A4654" });
  const sounding = () => {
    const s = createVizState();
    for (let n = 0; n <= 10; n++) vizStep(s, { clock: n * 0.1, peak: 0.5, position: 1, strength: "subtle", style: "ribbon", width: 640 });
    return s;
  };
  const draw = (s: VizState, clock: number) => {
    const { g, log } = recorder();
    drawCenterWave(g, s, { palette, width: 1280, height: 720, clock, unit: 2 });
    return log;
  };
  const points = (log: string[]) =>
    log
      .filter((l) => l.startsWith("line "))
      .map((l) =>
        l
          .slice(5)
          .split(",")
          .map(Number),
      );

  it("소리가 없으면 가운데 선만", () => {
    const log = draw(createVizState(), 1);
    expect(log.filter((l) => l.startsWith("rect"))).toEqual(["rect 0.000,359.000,1280.000,2.000"]);
    expect(log.some((l) => l.startsWith("line"))).toBe(false);
  });

  it("세 겹이 가운데 선 위아래로 거울처럼 대칭이고, 높이의 반 × 0.62를 넘지 않는다", () => {
    const pts = points(draw(sounding(), 1.05));
    expect(pts.length).toBe(3 * 2 * 97);
    for (let layer = 0; layer < 3; layer++) {
      const up = pts.slice(layer * 194, layer * 194 + 97);
      const down = pts.slice(layer * 194 + 97, layer * 194 + 194).reverse();
      up.forEach(([x, y], i) => {
        expect(down[i]![0]).toBeCloseTo(x!, 3);
        expect(360 - y!).toBeCloseTo(down[i]![1]! - 360, 2);
        expect(360 - y!).toBeLessThanOrEqual(360 * CENTER_REACH + 1e-6);
      });
    }
    // 양 끝은 가운데로 모인다
    expect(pts[0]![1]).toBeCloseTo(360, 3);
  });

  it("같은 시각·같은 소리 값이면 같은 그림, 시각이 흐르면 출렁인다", () => {
    expect(draw(sounding(), 1.05)).toEqual(draw(sounding(), 1.05));
    expect(draw(sounding(), 1.05)).not.toEqual(draw(sounding(), 1.5));
  });
});
