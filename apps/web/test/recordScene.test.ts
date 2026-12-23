import { describe, expect, it } from "vitest";
import { emptySong, type Song } from "@mmlce/core";
import { keptFields, parseEditorState } from "../src/lib/projectEditor";
import { latestByName, staleBackdrops, KEEP_BACKDROPS } from "../src/lib/backdropStore";
import {
  backdropProblem,
  bodyPosition,
  vizScale,
  bakeBackdrop,
  BACKDROP_MAX_BYTES,
  coverRect,
  cubicBezier,
  DEFAULT_LOOK,
  drawBackdrop,
  FADE_IN,
  fitLongSide,
  parseRecordScene,
  parseSceneLook,
  behindRoll,
  vizTint,
  sceneCover,
  sceneFit,
  zoomAt,
  zoomSource,
  ZOOM_END,
  type SceneCanvas,
} from "../src/lib/recordScene";
import { RECORD_SIZES, RECORD_TAIL } from "../src/lib/rollRecord";

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

describe("coverRect", () => {
  const images: [string, number, number][] = [
    ["가로", 4000, 2000],
    ["세로", 1000, 3000],
    ["정사각", 800, 800],
  ];
  for (const [kind, iw, ih] of images) {
    for (const out of RECORD_SIZES) {
      it(`${kind} 이미지가 ${out.id}를 빈틈없이 덮고 비율을 지킨다`, () => {
        const r = coverRect(iw, ih, out.width, out.height);
        expect(r.x).toBeLessThanOrEqual(1e-9);
        expect(r.y).toBeLessThanOrEqual(1e-9);
        expect(r.x + r.w).toBeGreaterThanOrEqual(out.width - 1e-9);
        expect(r.y + r.h).toBeGreaterThanOrEqual(out.height - 1e-9);
        expect(close(r.w / r.h, iw / ih)).toBe(true);
        // 한 축은 꼭 맞는다 (더 키우지 않는다)
        expect(close(r.w, out.width) || close(r.h, out.height)).toBe(true);
        // 가운데 맞춤
        expect(close(r.x, (out.width - r.w) / 2)).toBe(true);
        expect(close(r.y, (out.height - r.h) / 2)).toBe(true);
      });
    }
  }

  it("세로로 남는 이미지는 focus 쪽을 남긴다", () => {
    expect(coverRect(1000, 3000, 1280, 720, "top").y).toBe(0);
    const bottom = coverRect(1000, 3000, 1280, 720, "bottom");
    expect(close(bottom.y + bottom.h, 720)).toBe(true);
  });
});

describe("zoomAt·zoomSource", () => {
  it("처음 1배, 끝 1.06배, 사이는 곧게", () => {
    expect(zoomAt(0, true)).toBe(1);
    expect(close(zoomAt(1, true), ZOOM_END)).toBe(true);
    expect(close(zoomAt(0.5, true), 1 + (ZOOM_END - 1) / 2)).toBe(true);
    expect(zoomAt(2, true)).toBe(ZOOM_END);
    expect(zoomAt(Number.NaN, true)).toBe(1);
    expect(zoomAt(0.7, false)).toBe(1);
  });

  it("배율 1이면 구운 그림 전체, 끝 배율이면 출력 크기만큼", () => {
    const bw = 1280 * ZOOM_END;
    const bh = 720 * ZOOM_END;
    expect(zoomSource(bw, bh, 1)).toEqual({ sx: 0, sy: 0, sw: bw, sh: bh });
    const end = zoomSource(bw, bh, ZOOM_END);
    expect(close(end.sw, 1280)).toBe(true);
    expect(close(end.sh, 720)).toBe(true);
    expect(close(end.sx, (bw - 1280) / 2)).toBe(true);
    expect(zoomSource(bw, bh, ZOOM_END, "top").sy).toBe(0);
  });
});

describe("sceneCover (서서히 나타남·어두워짐)", () => {
  const span = { fromSeconds: 10, toSeconds: 20 };
  it("앞머리는 다 덮는다", () => {
    expect(sceneCover(undefined, span)).toBe(1);
    expect(sceneCover(9.9, span)).toBe(1);
  });
  it("본 구간 처음 0.4초에 1에서 0으로 (감속 곡선), 그 뒤로는 0", () => {
    expect(sceneCover(10, span)).toBe(1);
    const mid = sceneCover(10 + FADE_IN / 2, span);
    // 감속(빨리 걷힌다): 반쯤 지나면 반보다 많이 걷혀 있다
    expect(mid).toBeLessThan(0.5);
    expect(mid).toBeGreaterThan(0);
    expect(sceneCover(10 + FADE_IN, span)).toBe(0);
    expect(sceneCover(15, span)).toBe(0);
    expect(sceneCover(20, span)).toBe(0);
  });
  it("꼬리 마지막 1초에 0에서 1로", () => {
    const tailEnd = 20 + RECORD_TAIL;
    expect(sceneCover(tailEnd - 1, span)).toBe(0);
    expect(close(sceneCover(tailEnd - 0.5, span), 0.5)).toBe(true);
    expect(sceneCover(tailEnd, span)).toBe(1);
    expect(sceneCover(tailEnd + 3, span)).toBe(1);
  });
  it("나타남 곡선은 끝값이 0과 1이고 늘어나기만 한다", () => {
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const y = cubicBezier(0.22, 1, 0.36, 1, i / 20);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = y;
    }
    expect(cubicBezier(0.22, 1, 0.36, 1, 0)).toBe(0);
    expect(cubicBezier(0.22, 1, 0.36, 1, 1)).toBe(1);
    // 선형 곡선은 그대로
    expect(close(cubicBezier(0, 0, 1, 1, 0.3), 0.3, 1e-6)).toBe(true);
  });
});

describe("parseSceneLook·parseRecordScene", () => {
  it("없는 값은 처음 값으로", () => {
    expect(parseSceneLook(undefined)).toEqual(DEFAULT_LOOK);
    expect(parseSceneLook({ dim: "x", blur: "wild", zoom: 1, focus: "left" })).toEqual(DEFAULT_LOOK);
  });
  it("범위 밖 어둡게는 0-80%로", () => {
    expect(parseSceneLook({ dim: 2 }).dim).toBe(0.8);
    expect(parseSceneLook({ dim: -1 }).dim).toBe(0);
  });
  it("이름은 있을 때만", () => {
    expect(parseRecordScene({ dim: 0.3, blur: "off", zoom: false, focus: "top", name: "노을.jpg" })).toEqual({ ...DEFAULT_LOOK, dim: 0.3, blur: "off", zoom: false, focus: "top", name: "노을.jpg" });
    expect(parseRecordScene({ viz: "waveform", vizPlace: "wide", vizStrength: "strong" })).toEqual({ ...DEFAULT_LOOK, viz: "waveform", vizPlace: "wide", vizStrength: "strong" });
    expect(parseRecordScene({ viz: "spectrum", vizPlace: "side", vizStrength: "off" })).toEqual(DEFAULT_LOOK);
    expect(parseRecordScene({ dim: 0.3, name: "" })).toEqual({ ...DEFAULT_LOOK, dim: 0.3 });
    expect(parseRecordScene("x")).toBeUndefined();
    expect(sceneFit(DEFAULT_LOOK, undefined)).toEqual(DEFAULT_LOOK);
  });
  it("가운데 물결 자리와 색을 읽는다 (옛 값·모르는 값은 강조색)", () => {
    expect(parseSceneLook({ viz: "ribbon", vizPlace: "center", vizColor: "gray" })).toEqual({ ...DEFAULT_LOOK, viz: "ribbon", vizPlace: "center", vizColor: "gray" });
    expect(parseSceneLook({ vizColor: "pink" }).vizColor).toBe("accent");
    expect(parseSceneLook({ vizOpacity: 0.35 }).vizOpacity).toBe(0.35);
    expect(parseSceneLook({ vizOpacity: 0 }).vizOpacity).toBe(0.1);
    expect(parseSceneLook({ vizOpacity: "x" }).vizOpacity).toBe(1);
    expect(parseSceneLook({}).onRoll).toBe(false);
    expect(parseSceneLook({ onRoll: true }).onRoll).toBe(true);
    expect(behindRoll("center")).toBe(true);
    expect(behindRoll("wide")).toBe(true);
    expect(behindRoll("band")).toBe(false);
    expect(vizTint("accent", "#123456")).toBe("#123456");
    expect(vizTint("gray", "#123456")).toBe("#9ca3ad");
  });
});

describe(".mme 화면 상태의 recordScene", () => {
  const song: Song = emptySong({ title: "", author: "", profileId: "mobile" });
  it("옛 파일(값 없음)은 칸 없이 연다", () => {
    expect(parseEditorState({ division: 16 }, song).recordScene).toBeUndefined();
  });
  it("적힌 값을 읽고, 아는 칸이라 모르는 칸으로 다시 적지 않는다", () => {
    const raw = { recordScene: { dim: 0.6, blur: "strong", zoom: true, focus: "bottom", viz: "bars", vizPlace: "band", vizStrength: "subtle", vizColor: "gray", vizOpacity: 0.5, onRoll: true, name: "a.png" } };
    expect(parseEditorState(raw, song).recordScene).toEqual(raw.recordScene);
    expect(keptFields({ editor: raw })).toEqual({});
  });
});

describe("받는 이미지", () => {
  it("형식과 크기를 본다", () => {
    expect(backdropProblem({ type: "image/png", size: 1000 })).toBeUndefined();
    expect(backdropProblem({ type: "image/webp", size: BACKDROP_MAX_BYTES })).toBeUndefined();
    expect(backdropProblem({ type: "image/gif", size: 1000 })).toBe("type");
    expect(backdropProblem({ type: "image/jpeg", size: BACKDROP_MAX_BYTES + 1 })).toBe("bytes");
  });
  it("긴 변을 2560까지 줄인다", () => {
    expect(fitLongSide(6000, 4000)).toEqual({ width: 2560, height: 1707 });
    expect(fitLongSide(3000, 5120)).toEqual({ width: 1500, height: 2560 });
    expect(fitLongSide(1920, 1080)).toEqual({ width: 1920, height: 1080 });
  });
});

/** 그리기 호출을 적는 가짜 캔버스 */
function fakeCanvasMaker(log: string[]) {
  let n = 0;
  return (width: number, height: number): SceneCanvas => {
    const id = `c${n++}`;
    const ctx = {
      fillStyle: "",
      globalAlpha: 1,
      imageSmoothingEnabled: false,
      imageSmoothingQuality: "low" as ImageSmoothingQuality,
      fillRect: (...a: number[]) => log.push(`${id} fill ${ctx.fillStyle} ${a.map((x) => Math.round(x)).join(",")}`),
      drawImage: (src: { id?: string }, ...a: number[]) => log.push(`${id} draw ${src.id ?? "img"} a=${ctx.globalAlpha} ${a.map((x) => Math.round(x)).join(",")}`),
    };
    return { id, width, height, getContext: () => ctx as never } as SceneCanvas & { id: string };
  };
}

describe("bakeBackdrop·drawBackdrop", () => {
  const image = { width: 4000, height: 2000 } as unknown as CanvasImageSource & { width: number; height: number };
  it("흐리게 끔: 바탕 위에 1 - 어둡게 알파로 가득 채운 그림 한 장", () => {
    const log: string[] = [];
    const baked = bakeBackdrop(image, { width: 1280, height: 720 }, { ...DEFAULT_LOOK, blur: "off", dim: 0.45 }, "#101010", fakeCanvasMaker(log));
    expect(baked.width).toBe(Math.round(1280 * ZOOM_END));
    expect(baked.height).toBe(Math.round(720 * ZOOM_END));
    expect(log[0]).toBe("c0 fill #101010 0,0,1357,763");
    expect(log[1]).toMatch(/^c0 draw img a=0.55 /);
    expect(log).toHaveLength(2);
  });
  it("흐리게는 줄였다가 키운다 (같은 값이면 같은 호출)", () => {
    const a: string[] = [];
    const b: string[] = [];
    bakeBackdrop(image, { width: 1920, height: 1080 }, { ...DEFAULT_LOOK, blur: "strong" }, "#000", fakeCanvasMaker(a));
    bakeBackdrop(image, { width: 1920, height: 1080 }, { ...DEFAULT_LOOK, blur: "strong" }, "#000", fakeCanvasMaker(b));
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(4);
    // 마지막은 바탕 채움 + 번진 그림을 가득
    expect(a.at(-1)).toMatch(/draw c\d+ a=0.55 0,0,2035,1145$/);
  });
  it("다가가기 배율로 한 번 옮긴다", () => {
    const calls: number[][] = [];
    const g = { drawImage: (_s: unknown, ...a: number[]) => calls.push(a) };
    const baked = { width: 1357, height: 763, getContext: () => null };
    drawBackdrop(g as never, { width: 1280, height: 720, baked, zoom: true, focus: "center" }, 1280, 720, 1);
    expect(calls).toHaveLength(1);
    expect(close(calls[0]![2]!, 1357 / ZOOM_END)).toBe(true);
    expect(calls[0]!.slice(4)).toEqual([0, 0, 1280, 720]);
  });
});

describe("bodyPosition (진행 띠 재생 위치)", () => {
  const span = { fromSeconds: 2, toSeconds: 6 };
  it("앞머리 0, 구간 끝과 꼬리 1", () => {
    expect(bodyPosition(undefined, span)).toBe(0);
    expect(bodyPosition(1, span)).toBe(0);
    expect(bodyPosition(4, span)).toBe(0.5);
    expect(bodyPosition(6, span)).toBe(1);
    expect(bodyPosition(7.4, span)).toBe(1);
  });
  it("배율은 짧은 변 / 360", () => {
    expect(vizScale(1920, 1080)).toBe(3);
    expect(vizScale(720, 1280)).toBe(2);
  });
});

describe("배경 이미지 저장소 정리", () => {
  it("최근 10개 밖만 지우고 지금 넣은 것은 남긴다", () => {
    const records = Array.from({ length: KEEP_BACKDROPS + 3 }, (_, i) => ({ work: `w${i}`, savedAt: i }));
    expect(staleBackdrops(records, "w12").sort()).toEqual(["w0", "w1", "w2"]);
    expect(staleBackdrops(records, "w0").sort()).toEqual(["w1", "w2"]);
  });
  it("같은 이름의 가장 최근 것", () => {
    const records = [
      { name: "a.jpg", savedAt: 1, work: "1" },
      { name: "a.jpg", savedAt: 3, work: "2" },
      { name: "b.jpg", savedAt: 5, work: "3" },
    ];
    expect(latestByName(records, "a.jpg")?.work).toBe("2");
    expect(latestByName(records, "c.jpg")).toBeUndefined();
  });
});
