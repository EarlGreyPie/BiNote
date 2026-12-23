import { describe, expect, it } from "vitest";
import { emptySong, rat, type Song } from "@mmlce/core";
import { analyzeMidi, readMxl, readSmf, SmfError, songToSmf, songToSmfReport, tickSeconds, writeSmf, type SmfEvent } from "../src/index.js";

// 1.1 MIDI 다지기: 외부 점검 보고서(2026-11-17)의 B01 B02 B03 B04 B07과 틱→초, .mxl 크기 상한

const PPQ = 480;
const on = (tick: number, pitch: number, channel = 0): SmfEvent => ({ tick, type: "noteOn", channel, pitch, velocity: 100 });
const off = (tick: number, pitch: number, channel = 0): SmfEvent => ({ tick, type: "noteOff", channel, pitch });
const program = (tick: number, value: number, channel = 0): SmfEvent => ({ tick, type: "program", channel, program: value });

/** 머리 + 트랙 하나 (ppq, 트랙 수, 형식을 바꿔 볼 수 있게) */
function file(body: number[], opts: { ppq?: number; count?: number; format?: number; length?: number } = {}): Uint8Array {
  const ppq = opts.ppq ?? PPQ;
  const n = opts.length ?? body.length;
  const count = opts.count ?? 1;
  return Uint8Array.from([
    ..."MThd".split("").map((c) => c.charCodeAt(0)), 0, 0, 0, 6, 0, opts.format ?? 0, (count >> 8) & 255, count & 255, (ppq >> 8) & 255, ppq & 255,
    ..."MTrk".split("").map((c) => c.charCodeAt(0)), (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body,
  ]);
}
// 00 90 3C 64 | 83 60 80 3C 00 | 00 FF 2F 00 (35바이트 파일)
const BODY = [0x00, 0x90, 0x3c, 0x64, 0x83, 0x60, 0x80, 0x3c, 0x00, 0x00, 0xff, 0x2f, 0x00];

const codeOf = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof SmfError ? e.code : `other:${String(e)}`;
  }
  return "ok";
};

describe("B02 잘리거나 깨진 MIDI는 까닭을 말하고 멈춘다", () => {
  it("정상 파일은 그대로 읽는다", () => {
    const smf = readSmf(file(BODY));
    expect(smf.tracks[0]!.events.map((e) => [e.type, e.tick])).toEqual([["noteOn", 0], ["noteOff", 480]]);
  });

  it("보고서 재현: 35바이트를 29바이트로 자르면 가짜 pitch 0 음 끄기를 만들지 않고 오류", () => {
    const whole = file(BODY);
    expect(whole.length).toBe(35);
    expect(codeOf(() => readSmf(whole.subarray(0, 29)))).toBe("smf-truncated");
  });

  it("청크 길이 안에서 이벤트 데이터가 모자라면 smf-broken", () => {
    // 길이를 줄여 음 끄기의 데이터 바이트를 청크 밖에 둔다 (파일 끝은 넘지 않음)
    const bytes = file(BODY.slice(0, 8), { length: 8 });
    expect(codeOf(() => readSmf(bytes))).toBe("smf-broken");
  });

  it("끝나지 않는 가변 길이 값, 첫 이벤트가 러닝 스테이터스, 메타 길이 넘침", () => {
    expect(codeOf(() => readSmf(file([0x81, 0x80, 0x80, 0x80, 0x00])))).toBe("smf-broken");
    expect(codeOf(() => readSmf(file([0x00, 0x3c, 0x64])))).toBe("smf-broken");
    expect(codeOf(() => readSmf(file([0x00, 0xff, 0x03, 0x10, 0x41])))).toBe("smf-broken");
    expect(codeOf(() => readSmf(file([0x00, 0xf0, 0x05, 0x01])))).toBe("smf-broken");
  });

  it("러닝 스테이터스와 SysEx 건너뛰기, 모르는 청크 건너뛰기는 그대로", () => {
    // 90 3C 64 | 3C 00 (러닝 스테이터스로 끄기)
    const smf = readSmf(file([0x00, 0xf0, 0x02, 0x7d, 0xf7, 0x00, 0x90, 0x3c, 0x64, 0x83, 0x60, 0x3c, 0x00, 0x00, 0xff, 0x2f, 0x00]));
    expect(smf.tracks[0]!.events.map((e) => e.type)).toEqual(["noteOn", "noteOff"]);
    const junk = [..."XFIH".split("").map((c) => c.charCodeAt(0)), 0, 0, 0, 2, 1, 2];
    const base = file(BODY, { count: 1 });
    const withJunk = Uint8Array.from([...base.subarray(0, 14), ...junk, ...base.subarray(14)]);
    expect(readSmf(withJunk).tracks).toHaveLength(1);
  });

  it("트랙 수를 실제보다 크게 적었어도 청크 경계에서 끝나면 있는 트랙만 읽는다", () => {
    expect(readSmf(file(BODY, { count: 2 })).tracks).toHaveLength(1);
  });

  it("머리 이상: 길이 6 미만, 형식 3, 트랙 0개", () => {
    const bad = file(BODY);
    bad[7] = 5;
    expect(codeOf(() => readSmf(bad))).toBe("smf-header");
    expect(codeOf(() => readSmf(file(BODY, { format: 3 })))).toBe("smf-format");
    expect(codeOf(() => readSmf(file(BODY, { count: 0 })))).toBe("smf-no-tracks");
  });
});

describe("B01 PPQ 0", () => {
  it("분석 전에 smf-ppq-zero로 거절한다", () => {
    expect(codeOf(() => analyzeMidi(readSmf(file(BODY, { ppq: 0 }))))).toBe("smf-ppq-zero");
  });

  it("내보내기도 PPQ 0을 받지 않는다", () => {
    expect(() => songToSmf(emptySong({ title: "", author: "", profileId: "mobile" }), 0)).toThrow(RangeError);
  });
});

describe("B03 트랙 끝 시각", () => {
  it("마지막 이벤트 240, endTick 960이 왕복한다", () => {
    const back = readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [on(0, 60), off(240, 60)], endTick: 960 }] }));
    expect(back.tracks[0]!.endTick).toBe(960);
  });

  it("빈 트랙의 endTick, 마지막 이벤트보다 앞인 endTick", () => {
    expect(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [], endTick: 480 }] })).tracks[0]!.endTick).toBe(480);
    expect(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [on(0, 60), off(240, 60)], endTick: 100 }] })).tracks[0]!.endTick).toBe(240);
  });

  it("끝까지 누른 페달 음은 다시 읽어도 트랙 끝에서 닫힌다", () => {
    const events: SmfEvent[] = [{ tick: 0, type: "control", channel: 0, control: 64, value: 127 }, on(0, 60), off(240, 60)];
    const parts = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events, endTick: 1920 }] }))).parts;
    expect(parts[0]!.notes[0]!.dur).toEqual(rat(1));
  });
});

describe("B04 0틱 음", () => {
  const song = (dur: { n: number; d: number }): Song => {
    const base = emptySong({ title: "", author: "", profileId: "mobile" });
    const player = { id: "p", name: "P", instrument: { canonical: "piano", program: 0 } };
    const track = {
      id: "t", playerId: "p", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {},
      notes: [
        { id: "a", start: rat(0), dur: rat(dur.n, dur.d), pitch: 60, vol: 15, tie: "none" as const },
        { id: "b", start: rat(1, 4), dur: rat(1, 4), pitch: 62, vol: 15, tie: "none" as const },
      ],
    };
    return { ...base, players: [player], tracks: [track] };
  };

  it("보고서 재현: 1/10000 온음표는 1틱으로 남고 개수를 알린다", () => {
    const { smf, notices } = songToSmfReport(song({ n: 1, d: 10000 }));
    expect(notices.filter((n) => n.code === "midi-short-notes").map((n) => n.params.count)).toEqual([1]);
    const parts = analyzeMidi(readSmf(writeSmf(smf))).parts;
    expect(parts[0]!.notes.map((n) => n.pitch)).toEqual([60, 62]);
    expect(parts[0]!.notes[0]!.dur).toEqual(rat(1, PPQ * 4));
  });

  it("보통 길이(64분음표)는 바꾸지 않는다", () => {
    expect(songToSmfReport(song({ n: 1, d: 64 })).notices.filter((n) => n.code === "midi-short-notes")).toEqual([]);
  });
});

describe("B07 곡 중간 악기 바꿈", () => {
  it("보고서 재현: 같은 채널 program 0 → 40이면 파트가 둘로 나뉘고 개수를 알린다", () => {
    const a = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [program(0, 0), on(0, 60), off(480, 60), program(960, 40), on(960, 64), off(1440, 64)] }] })));
    expect(a.parts.map((p) => [p.id, p.program, p.notes.map((n) => n.pitch)])).toEqual([
      ["m1c1", 0, [60]],
      ["m1c1p40", 40, [64]],
    ]);
    expect(a.parts[1]!.suggestion.canonical).toBe("violin");
    expect(a.ignored?.programChange).toBe(1);
  });

  it("바꿈을 가로질러 울리는 음은 칠 때의 악기에 둔다", () => {
    const a = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [on(0, 60), program(240, 40), off(480, 60), on(480, 62), off(960, 62)] }] })));
    expect(a.parts.map((p) => [p.program, p.notes.map((n) => [n.pitch, `${n.dur.n}/${n.dur.d}`])])).toEqual([
      [0, [[60, "1/4"]]],
      [40, [[62, "1/4"]]],
    ]);
  });

  it("악기를 바꿨다가 되돌리면 같은 파트로 모인다. 음 치기 전 바꿈은 세지 않는다", () => {
    const a = analyzeMidi(
      readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [program(0, 5), program(0, 0), on(0, 60), off(240, 60), program(240, 40), on(240, 61), off(480, 61), program(480, 0), on(480, 62), off(720, 62)] }] })),
    );
    expect(a.parts.map((p) => [p.program, p.notes.length])).toEqual([[0, 2], [40, 1]]);
    expect(a.ignored?.programChange).toBe(2);
  });

  it("드럼 채널의 프로그램 변경(드럼 세트)은 나누지 않는다", () => {
    const a = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [on(0, 36, 9), off(240, 36, 9), program(240, 25, 9), on(240, 38, 9), off(480, 38, 9)] }] })));
    expect(a.parts).toHaveLength(1);
    expect(a.ignored).toBeUndefined();
  });

  it("악기 바꿈이 없는 파일은 파트 id가 전과 같다", () => {
    const a = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [program(0, 40, 2), on(0, 60, 2), off(240, 60, 2)] }] })));
    expect(a.parts.map((p) => p.id)).toEqual(["m1c3"]);
  });

  it("반영하지 않는 피치 벤드, CC7, CC11, 뱅크 선택을 센다 (서스테인은 세지 않음)", () => {
    const cc = (control: number): SmfEvent => ({ tick: 0, type: "control", channel: 0, control, value: 100 });
    const events: SmfEvent[] = [cc(0), cc(32), cc(7), cc(7), cc(11), cc(64), { tick: 10, type: "bend", channel: 0, value: 2000 }, on(0, 60), off(480, 60)];
    const a = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    expect(a.ignored).toEqual({ bend: 1, volume: 2, expression: 1, bank: 2 });
  });

  it("피치 벤드 값이 왕복한다", () => {
    const back = readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events: [{ tick: 0, type: "bend", channel: 3, value: -8192 }, { tick: 1, type: "bend", channel: 3, value: 8191 }] }] }));
    expect(back.tracks[0]!.events).toEqual([
      { tick: 0, type: "bend", channel: 3, value: -8192 },
      { tick: 1, type: "bend", channel: 3, value: 8191 },
    ]);
  });
});

describe("틱 → 초 (이분 탐색)", () => {
  /** 예전 방식: 템포 목록을 처음부터 훑는다 */
  const linear = (tempo: { tick: number; us: number }[], ppq: number, tick: number) => {
    let seconds = 0;
    let lastTick = 0;
    let us = 500_000;
    for (const t of tempo) {
      if (t.tick >= tick) break;
      seconds += ((t.tick - lastTick) * us) / ppq / 1e6;
      lastTick = t.tick;
      us = t.us;
    }
    return seconds + ((tick - lastTick) * us) / ppq / 1e6;
  };

  it("템포 400개, 같은 자리 템포, 0 자리 템포에서 예전 값과 같다", () => {
    const tempo: { tick: number; us: number }[] = [{ tick: 0, us: 400_000 }];
    for (let k = 1; k <= 400; k++) tempo.push({ tick: k * 113, us: 300_000 + ((k * 7919) % 400_000) });
    tempo.push({ tick: 113 * 50, us: 999_999 });
    tempo.sort((a, b) => a.tick - b.tick);
    const fast = tickSeconds(tempo, PPQ);
    for (const tick of [0, 1, 112, 113, 114, 113 * 50, 113 * 50 + 1, 45_000, 100_000]) {
      expect(fast(tick)).toBeCloseTo(linear(tempo, PPQ, tick), 9);
    }
  });

  it("템포가 없으면 120", () => {
    expect(tickSeconds([], PPQ)(PPQ * 2)).toBe(1);
  });

  it("템포 2000개 곡의 음 2만 개를 빨리 센다", () => {
    const tempo = Array.from({ length: 2000 }, (_, k) => ({ tick: k * 240, us: 400_000 + k }));
    const events: SmfEvent[] = tempo.map((t) => ({ tick: t.tick, type: "tempo", usPerQuarter: t.us }));
    for (let k = 0; k < 20_000; k++) events.push(on(k * 24, 60 + (k % 12)), off(k * 24 + 20, 60 + (k % 12)));
    const bytes = writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] });
    const t0 = performance.now();
    const a = analyzeMidi(readSmf(bytes));
    expect(a.parts[0]!.notes).toHaveLength(20_000);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

/** 저장(0)으로 묶은 zip 하나. size는 중앙 목록에 적을 풀린 크기 (거짓으로 적어 볼 수 있게) */
async function zip(name: string, text: string, opts: { deflate?: boolean; size?: number; count?: number } = {}): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const raw = enc.encode(text);
  const data = opts.deflate
    ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer())
    : raw;
  const nameBytes = enc.encode(name);
  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(8, opts.deflate ? 8 : 0, true);
  lv.setUint32(18, data.length, true);
  lv.setUint32(22, raw.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  const cd = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(cd.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(10, opts.deflate ? 8 : 0, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, opts.size ?? raw.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true);
  cd.set(nameBytes, 46);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, opts.count ?? 1, true);
  ev.setUint16(10, opts.count ?? 1, true);
  ev.setUint32(12, cd.length, true);
  ev.setUint32(16, local.length + data.length, true);
  return Uint8Array.from([...local, ...data, ...cd, ...eocd]);
}

describe("압축 MusicXML 크기 상한", () => {
  const xml = `<?xml version="1.0"?><score-partwise>${"<!-- x -->".repeat(500)}</score-partwise>`;

  it("상한 안이면 읽는다", async () => {
    expect(await readMxl(await zip("a.musicxml", xml, { deflate: true }))).toBe(xml);
  });

  it("풀린 크기를 크게 적은 항목은 풀기 전에 거절한다", async () => {
    await expect(readMxl(await zip("a.musicxml", xml, { size: 0xffffffff }))).rejects.toThrow(/너무 큽니다/);
  });

  it("작게 적고 실제로 크게 풀리는 항목(zip 폭탄)은 풀다가 멈춘다", async () => {
    const bytes = await zip("a.musicxml", xml, { deflate: true, size: 10 });
    await expect(readMxl(bytes, { maxEntries: 10, maxBytes: 1000 })).rejects.toThrow(/너무 큽니다/);
  });

  it("항목 수가 상한을 넘으면 거절한다", async () => {
    await expect(readMxl(await zip("a.musicxml", xml, { count: 5 }), { maxEntries: 4, maxBytes: 1e6 })).rejects.toThrow(/너무 많습니다/);
  });
});

describe("공통 손실 목록 (F01)", () => {
  it("가져오기: 악기 바꿈·피치 벤드·CC를 자리와 함께 모은다", () => {
    const events: SmfEvent[] = [
      on(0, 60),
      off(480, 60),
      { tick: 480, type: "bend", channel: 0, value: 100 },
      { tick: 960, type: "bend", channel: 0, value: 200 },
      { tick: 960, type: "control", channel: 0, control: 7, value: 90 },
      program(1920, 40),
      on(1920, 62),
      off(2400, 62),
    ];
    const a = analyzeMidi(readSmf(writeSmf({ format: 1, ppq: PPQ, tracks: [{ events }] })));
    expect(a.losses?.map((l) => [l.kind, l.count, l.at.map((r) => `${r.n}/${r.d}`)])).toEqual([
      ["midi-bend", 2, ["1/4", "1/2"]],
      ["midi-volume", 1, ["1/2"]],
      ["midi-program-change", 1, ["1/1"]],
    ]);
  });

  it("손실이 없으면 losses도 없다", () => {
    expect(analyzeMidi(readSmf(file(BODY))).losses).toBeUndefined();
  });

  it("내보내기: 1틱으로 늘린 음의 자리", () => {
    const base = emptySong({ title: "", author: "", profileId: "mobile" });
    const player = { id: "p", name: "P", instrument: { canonical: "piano", program: 0 } };
    const notes = [rat(1, 2), rat(1, 2), rat(0)].map((start, i) => ({ id: `n${i}`, start, dur: rat(1, 10000), pitch: 60 + i, vol: 15, tie: "none" as const }));
    const track = { id: "t", playerId: "p", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes };
    const { losses, notices } = songToSmfReport({ ...base, players: [player], tracks: [track] });
    expect(losses).toEqual([{ kind: "midi-short-note", count: 3, at: [rat(0), rat(1, 2)] }]);
    // 트랙별 개수 알림(rc.4)과 같은 수를 센다
    expect(notices).toEqual([{ level: "warning", code: "midi-short-notes", params: { count: 3 }, span: [0, 0], where: "P" }]);
  });

  it("내보내기: 옥타브로 접은 음도 같은 목록에 자리와 함께", () => {
    const base = emptySong({ title: "", author: "", profileId: "mobile" });
    const player = { id: "p", name: "P", instrument: { canonical: "piano", program: 0 } };
    const notes = [rat(0), rat(1, 4)].map((start, i) => ({ id: `n${i}`, start, dur: rat(1, 4), pitch: i === 0 ? 130 : 60, vol: 15, tie: "none" as const }));
    const track = { id: "t", playerId: "p", name: "", color: "", role: "free" as const, mute: false, solo: false, spelling: {}, notes };
    expect(songToSmfReport({ ...base, players: [player], tracks: [track] }).losses).toEqual([{ kind: "midi-pitch-folded", count: 1, at: [rat(0)] }]);
  });
});
