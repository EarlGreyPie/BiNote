// 아주 작은 SoundFont 2 쓰기 도구. 기본 소리 빌드(build.mjs)만 쓴다.
// 샘플은 모노 16비트, 프리셋 하나 = 악기 하나, 뱅크는 늘 0이다.

/** SF2 생성기 번호 (SoundFont 2.04 8.1.2) */
export const G = {
  pan: 17,
  initialFilterFc: 8,
  initialFilterQ: 9,
  delayVibLFO: 23,
  freqVibLFO: 24,
  vibLfoToPitch: 6,
  attackVolEnv: 34,
  holdVolEnv: 35,
  decayVolEnv: 36,
  sustainVolEnv: 37,
  releaseVolEnv: 38,
  instrument: 41,
  keyRange: 43,
  initialAttenuation: 48,
  coarseTune: 51,
  fineTune: 52,
  sampleID: 53,
  sampleModes: 54,
  scaleTuning: 56,
  overridingRootKey: 58,
};

/** 초 → timecents */
export const tc = (seconds) => Math.round(1200 * Math.log2(seconds));
/** Hz → 필터 절대 cents */
export const fc = (hz) => Math.round(1200 * Math.log2(hz / 8.176));

const enc = new TextEncoder();

function chunk(id, body) {
  const pad = body.length % 2;
  const out = new Uint8Array(8 + body.length + pad);
  out.set(enc.encode(id), 0);
  new DataView(out.buffer).setUint32(4, body.length, true);
  out.set(body, 8);
  return out;
}

function list(type, parts) {
  return chunk("LIST", concat([enc.encode(type), ...parts]));
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function zstr(text) {
  const bytes = enc.encode(text);
  const out = new Uint8Array(bytes.length + (bytes.length % 2 === 0 ? 2 : 1));
  out.set(bytes);
  return out;
}

/** 고정 길이 이름 칸 (영문만 쓴다) */
function name20(view, at, text) {
  for (let i = 0; i < 20; i++) view.setUint8(at + i, i < text.length ? text.charCodeAt(i) & 0x7f : 0);
}

/**
 * @param {{
 *   name: string, copyright: string, comment: string,
 *   samples: { name: string, data: Float32Array, rate: number, root: number, cents?: number, loop?: [number, number] }[],
 *   instruments: { name: string, zones: { gens: [number, number][], sample: number }[] }[],
 *   presets: { name: string, program: number, instrument: number }[],
 * }} bank
 */
export function writeSf2(bank) {
  const info = list("INFO", [
    chunk("ifil", new Uint8Array([2, 0, 4, 0])),
    chunk("isng", zstr("EMU8000")),
    chunk("INAM", zstr(bank.name)),
    chunk("ICOP", zstr(bank.copyright)),
    chunk("ICMT", zstr(bank.comment)),
    chunk("ISFT", zstr("BiNote basic-sound build")),
  ]);

  // 샘플마다 뒤에 0을 46개 둔다 (규격)
  const total = bank.samples.reduce((n, s) => n + s.data.length + 46, 0);
  const pcm = new Int16Array(total);
  const shdr = new DataView(new ArrayBuffer(46 * (bank.samples.length + 1)));
  let at = 0;
  bank.samples.forEach((s, i) => {
    for (let k = 0; k < s.data.length; k++) pcm[at + k] = Math.max(-32768, Math.min(32767, Math.round(s.data[k] * 32767)));
    const o = i * 46;
    name20(shdr, o, s.name);
    shdr.setUint32(o + 20, at, true);
    shdr.setUint32(o + 24, at + s.data.length, true);
    shdr.setUint32(o + 28, at + (s.loop ? s.loop[0] : 0), true);
    shdr.setUint32(o + 32, at + (s.loop ? s.loop[1] : s.data.length - 1), true);
    shdr.setUint32(o + 36, s.rate, true);
    shdr.setUint8(o + 40, s.root);
    shdr.setInt8(o + 41, s.cents ?? 0);
    shdr.setUint16(o + 42, 0, true);
    shdr.setUint16(o + 44, 1, true);
    at += s.data.length + 46;
  });
  name20(shdr, bank.samples.length * 46, "EOS");
  const sdta = list("sdta", [chunk("smpl", new Uint8Array(pcm.buffer))]);

  // 악기: inst / ibag / imod / igen
  const igen = [];
  const ibag = [];
  const inst = [];
  for (const instrument of bank.instruments) {
    inst.push({ name: instrument.name, bag: ibag.length });
    for (const zone of instrument.zones) {
      ibag.push(igen.length);
      // keyRange가 맨 앞, sampleID가 맨 뒤 (규격)
      const sorted = [...zone.gens].sort((a, b) => (a[0] === G.keyRange ? -1 : b[0] === G.keyRange ? 1 : 0));
      for (const g of sorted) igen.push(g);
      igen.push([G.sampleID, zone.sample]);
    }
  }
  inst.push({ name: "EOI", bag: ibag.length });
  ibag.push(igen.length);
  igen.push([0, 0]);

  // 프리셋: phdr / pbag / pmod / pgen. 프리셋마다 영역 하나로 악기 하나를 부른다
  const pgen = [];
  const pbag = [];
  const phdr = [];
  for (const preset of bank.presets) {
    phdr.push({ name: preset.name, program: preset.program, bag: pbag.length });
    pbag.push(pgen.length);
    pgen.push([G.instrument, preset.instrument]);
  }
  phdr.push({ name: "EOP", program: 0, bag: pbag.length });
  pbag.push(pgen.length);
  pgen.push([0, 0]);

  const hdrBytes = (rows) => {
    const v = new DataView(new ArrayBuffer(38 * rows.length));
    rows.forEach((r, i) => {
      const o = i * 38;
      name20(v, o, r.name);
      v.setUint16(o + 20, r.program, true);
      v.setUint16(o + 22, 0, true);
      v.setUint16(o + 24, r.bag, true);
    });
    return new Uint8Array(v.buffer);
  };
  const instBytes = (rows) => {
    const v = new DataView(new ArrayBuffer(22 * rows.length));
    rows.forEach((r, i) => {
      name20(v, i * 22, r.name);
      v.setUint16(i * 22 + 20, r.bag, true);
    });
    return new Uint8Array(v.buffer);
  };
  const bagBytes = (rows) => {
    const v = new DataView(new ArrayBuffer(4 * rows.length));
    rows.forEach((gen, i) => {
      v.setUint16(i * 4, gen, true);
      v.setUint16(i * 4 + 2, 0, true);
    });
    return new Uint8Array(v.buffer);
  };
  const genBytes = (rows) => {
    const v = new DataView(new ArrayBuffer(4 * rows.length));
    rows.forEach(([op, amount], i) => {
      v.setUint16(i * 4, op, true);
      if (op === G.keyRange) {
        v.setUint8(i * 4 + 2, amount[0]);
        v.setUint8(i * 4 + 3, amount[1]);
      } else v.setInt16(i * 4 + 2, amount, true);
    });
    return new Uint8Array(v.buffer);
  };
  const emptyMod = new Uint8Array(10);

  const pdta = list("pdta", [
    chunk("phdr", hdrBytes(phdr)),
    chunk("pbag", bagBytes(pbag)),
    chunk("pmod", emptyMod),
    chunk("pgen", genBytes(pgen)),
    chunk("inst", instBytes(inst)),
    chunk("ibag", bagBytes(ibag)),
    chunk("imod", emptyMod),
    chunk("igen", genBytes(igen)),
    chunk("shdr", new Uint8Array(shdr.buffer)),
  ]);

  return chunk("RIFF", concat([enc.encode("sfbk"), info, sdta, pdta]));
}
