import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { barAt, barBounds, cmp, firstBarNumber, gridLines, measureStart, meterMap, rat, sub, tempoKeepPoints, toFloat, ZERO, type Rat, type TimeSigEvent } from "../src/index.js";
import { METER_FIXTURES, randomTimeSig } from "./meterFixtures.js";

const key = (r: Rat) => `${r.n}/${r.d}`;

/** 본보기 곡에서 물어볼 자리: 0부터 end + 온음표 둘까지 1/64 칸마다 (마지막 마디가 아무리 길어도 끝 뒤를 본다) */
function probes(end: Rat): Rat[] {
  const out: Rat[] = [];
  for (let k = 0; k <= Math.ceil(toFloat(end) * 64) + 128; k += 3) out.push(rat(k, 64));
  return out;
}

function checkAgainstOld(timeSig: readonly TimeSigEvent[], end: Rat) {
  const map = meterMap(timeSig);
  for (const at of probes(end)) {
    const bar = map.barAt(at);
    expect(bar.number).toBe(barAt(timeSig as TimeSigEvent[], at));
    expect(cmp(bar.start, at) <= 0 && cmp(at, bar.end) < 0).toBe(true);
    expect(key(bar.start)).toBe(key(measureStart(timeSig as TimeSigEvent[], at)));
    const [s, e] = barBounds(timeSig as TimeSigEvent[], bar.number);
    expect([key(bar.start), key(bar.end)]).toEqual([key(s), key(e)]);
    const again = map.bar(bar.number)!;
    expect([key(again.start), key(again.end)]).toEqual([key(s), key(e)]);
  }
  expect(map.bar(firstBarNumber(timeSig) - 1)).toBeUndefined();
}

describe("마디·박 지도 (meterMap)", () => {
  for (const f of METER_FIXTURES) {
    it(`${f.name}: 기존 barAt·barBounds·measureStart와 같다`, () => checkAgainstOld(f.timeSig, f.end));

    it(`${f.name}: bars의 마지막 end ≥ to이고 마디가 빈틈없이 이어진다. 박이 마디를 빈틈없이 덮는다`, () => {
      const map = meterMap(f.timeSig);
      for (const to of [f.end, rat(1, 64), rat(0)]) {
        const bars = map.bars(ZERO, to);
        expect(cmp(bars[bars.length - 1]!.end, to) >= 0).toBe(true);
        bars.forEach((b, i) => {
          if (i > 0) expect(key(b.start)).toBe(key(bars[i - 1]!.end));
          if (i > 0) expect(b.number).toBe(bars[i - 1]!.number + 1);
          const beats = map.beats(b.start, b.end).filter((x) => cmp(x.start, b.end) < 0);
          expect(key(beats[0]!.start)).toBe(key(b.start));
          expect(key(beats[beats.length - 1]!.end)).toBe(key(b.end));
          beats.forEach((x, j) => {
            if (j > 0) expect(key(x.start)).toBe(key(beats[j - 1]!.end));
            expect(x.bar.number).toBe(b.number);
            // 조각 박은 마디 끝에만 있다 (못갖춘마디는 처음에)
            if (cmp(sub(x.end, x.start), x.unit) < 0) expect(key(b.number === 0 ? x.start : x.end)).toBe(key(b.number === 0 ? b.start : b.end));
          });
        });
      }
    });

    it(`${f.name}: lines는 [from, to] 안의 마디 시작이고 gridLines의 마디선과 같다`, () => {
      const map = meterMap(f.timeSig);
      const to = f.end;
      const lines = map.lines(ZERO, to).map(toFloat);
      const grid = gridLines(f.timeSig as TimeSigEvent[], 0, toFloat(to) + 1e-6).filter((g) => g.kind === "measure").map((g) => g.at);
      expect(lines.length).toBe(grid.length);
      lines.forEach((x, i) => expect(x).toBeCloseTo(grid[i]!, 9));
    });
  }

  it("무작위 박자표 300벌에서도 기존 계산과 같다", { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 300; seed++) checkAgainstOld(randomTimeSig(seed), rat(12));
  });

  it("한 박: 4/4는 4분음표, 6/8은 점4분음표(겹박자), 5/8은 8분음표, 분모 16 이상은 4분음표이고 남는 조각이 한 박 (못갖춘마디는 본 마디 박으로 거꾸로)", () => {
    expect(meterMap([{ at: ZERO, beats: 4, unit: 4 }]).beatAt(rat(1, 3))).toMatchObject({ start: rat(1, 4), end: rat(1, 2), compound: false });
    expect(meterMap([{ at: ZERO, beats: 6, unit: 8 }]).beatAt(rat(1, 2))).toMatchObject({ start: rat(3, 8), end: rat(3, 4), unit: rat(3, 8), compound: true });
    expect(meterMap([{ at: ZERO, beats: 5, unit: 8 }]).beats(ZERO, rat(5, 8)).length).toBe(5);
    const pickup = meterMap([{ at: ZERO, beats: 39, unit: 64, pickup: true }, { at: rat(39, 64), beats: 4, unit: 4 }]);
    // 못갖춘마디는 본 마디(4/4)의 4분음표 박을 본 마디선에서 거꾸로 센다: 조각 7/64가 처음에
    expect(pickup.beats(ZERO, rat(39, 64)).map((b) => key(b.end))).toEqual(["7/64", "23/64", "39/64"]);
    const waltz = meterMap([{ at: ZERO, beats: 21, unit: 32, pickup: true }, { at: rat(21, 32), beats: 6, unit: 8 }]);
    expect(waltz.beats(ZERO, rat(21, 32)).map((b) => [key(b.start), b.compound])).toEqual([
      ["0/1", true],
      ["9/32", true],
    ]);
    expect(pickup.barAt(rat(39, 64)).number).toBe(1);
    expect(pickup.barAt(ZERO).number).toBe(0);
  });

  it("마디선 위의 자리는 뒤 마디·뒤 박에 든다 (반열림)", () => {
    const map = meterMap([{ at: ZERO, beats: 3, unit: 4 }]);
    expect(map.barAt(rat(3, 4)).number).toBe(2);
    expect(key(map.beatAt(rat(1, 2)).start)).toBe("1/2");
    expect(map.bars(ZERO, rat(3, 4)).length).toBe(1);
  });

  it("16/4·64/4처럼 긴 마디도 끝까지 센다", () => {
    const map = meterMap([{ at: ZERO, beats: 16, unit: 4 }]);
    expect(map.barAt(rat(9)).number).toBe(3);
    expect(map.beats(ZERO, rat(5)).length).toBe(20);
    expect(meterMap([{ at: ZERO, beats: 64, unit: 4 }]).lines(ZERO, rat(40)).map(key)).toEqual(["0/1", "16/1", "32/1"]);
  });
});

describe("템포 지킬 자리 (tempoKeepPoints)", () => {
  for (const f of METER_FIXTURES) {
    it(`${f.name}: [0, end] 마디선 + 받은 템포 자리 + 끝, 위치순으로 하나씩`, () => {
      const received = [
        { at: ZERO, bpm: 120.2 },
        { at: rat(1, 2), bpm: 90.5 },
        { at: f.end, bpm: 80 },
        { at: rat(100), bpm: 70 },
      ];
      const points = tempoKeepPoints(meterMap(f.timeSig), received, f.end);
      expect(points.map(key)).toEqual([...new Set([...meterMap(f.timeSig).lines(ZERO, f.end), rat(1, 2), f.end].filter((x) => cmp(x, f.end) <= 0).sort(cmp).map(key))]);
      expect(key(points[points.length - 1]!)).toBe(key(f.end));
    });
  }
});

/** 저장소 안 .ts·.svelte 파일 (node_modules·dist 빼고) */
function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (/\.(ts|svelte)$/.test(name)) out.push(path);
  }
  return out;
}

describe("마디선은 지도 밖에서 세지 않는다 (금지 시험)", () => {
  const root = join(__dirname, "..", "..", "..");
  const files = [...sources(join(root, "packages")), ...sources(join(root, "apps", "web", "src"))].filter((f) => !f.endsWith("meterMap.test.ts"));

  it("끝을 정해 둔 마디선 목록(barLinesUntil·barLinesThrough)이 없다", () => {
    const pattern = new RegExp(["barLines", "Until|barLines", "Through"].join(""));
    expect(files.filter((f) => pattern.test(readFileSync(f, "utf8")))).toEqual([]);
  });

  it("박 격자·마디선 도구·템포 지킬 자리가 끝 뒤에 온음표를 덧붙여 세지 않는다", () => {
    const watched = files.filter((f) => /(beatGrid|barLines|tempo-fit|snapGrid)\.ts$/.test(f) && !f.includes("/test/"));
    expect(watched.length).toBeGreaterThanOrEqual(4);
    expect(watched.filter((f) => /add\([^()]*,\s*rat\(2\)\)/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
