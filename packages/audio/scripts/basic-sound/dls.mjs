// 아주 작은 DLS(Downloadable Sounds Level 1) 쓰기 도구. 기본 소리 빌드(build.mjs)만 쓴다.
// 3MLE처럼 DLS를 읽는 다른 프로그램에서도 같은 소리를 듣게 하려고 sf2와 같은 재료(샘플·영역)로 만든다.
// 가장 널리 읽히도록 Level 1 기능만 쓴다:
//   - 필터(sf2 initialFilterFc)는 Level 1에 없으므로 그 악기 몫 샘플에 미리 구워 넣는다(같은 2차 저역 통과)
//   - 높이를 따르지 않는 소리(sf2 scaleTuning 0, 큰북·심벌즈)는 건반마다 영역을 하나씩 두고 기준 음을 그 건반으로 둔다
//   - 반복 없이 한 번 울린다(cSampleLoops 0). 세기는 샘플이 끝날 때까지 그대로(유지 100%), 떼면 릴리스
// 샘플은 모노 16비트, 뱅크는 늘 0, 프로그램 번호는 sf2 프리셋과 같다.
import { G } from "./sf2.mjs";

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
  const out = new Uint8Array(bytes.length + 1);
  out.set(bytes);
  return out;
}

function bytes(size, fill) {
  const out = new Uint8Array(size);
  fill(new DataView(out.buffer));
  return out;
}

// DLS 연결 번호 (DLS Level 1 1.1b)
const SRC_NONE = 0;
const DST_EG1_ATTACK = 0x0206;
const DST_EG1_DECAY = 0x0207;
const DST_EG1_RELEASE = 0x0209;
const DST_EG1_SUSTAIN = 0x020a;
const TRN_NONE = 0;

/** timecents → DLS 시간 값 (32비트 고정소수 16.16). 0초는 가장 작은 값 */
const dlsTime = (timecents) => (timecents === null ? -0x80000000 : Math.round(timecents * 65536));

/** sf2 생성기 목록에서 값 하나 */
const gen = (gens, id) => gens.find(([g]) => g === id)?.[1];

/** sf2 필터 절대 cents와 같은 2차 저역 통과(Q 0.707)를 샘플에 굽는다 */
function lowpass(data, rate, absCents) {
  const hz = 8.176 * 2 ** (absCents / 1200);
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const b2 = b0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float32Array(data.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

function toPcm(data) {
  const pcm = new Int16Array(data.length);
  for (let k = 0; k < data.length; k++) pcm[k] = Math.max(-32768, Math.min(32767, Math.round(data[k] * 32767)));
  return new Uint8Array(pcm.buffer);
}

/**
 * build.mjs가 writeSf2에 넘기는 것과 같은 묶음을 받아 DLS를 만든다.
 * 쓰는 sf2 생성기: keyRange, coarseTune(접힘), releaseVolEnv, decayVolEnv, sustainVolEnv(cB), scaleTuning(0만), initialFilterFc(굽기)
 * @param {{
 *   name: string, copyright: string, comment: string,
 *   samples: { name: string, data: Float32Array, rate: number, root: number }[],
 *   instruments: { name: string, zones: { gens: [number, number | [number, number]][], sample: number }[] }[],
 *   presets: { name: string, program: number, instrument: number }[],
 * }} bank
 */
export function writeDls(bank) {
  // 웨이브 목록: 원래 샘플 + (샘플, 필터) 조합마다 구운 샘플
  const waves = bank.samples.map((s) => ({ ...s }));
  const baked = new Map();
  const waveOf = (sample, cutoff) => {
    if (cutoff === undefined) return sample;
    const key = `${sample}:${cutoff}`;
    if (!baked.has(key)) {
      const s = bank.samples[sample];
      waves.push({ ...s, name: `${s.name} lp`, data: lowpass(s.data, s.rate, cutoff) });
      baked.set(key, waves.length - 1);
    }
    return baked.get(key);
  };

  const instruments = bank.presets.map((p) => {
    const inst = bank.instruments[p.instrument];
    const regions = [];
    let art;
    for (const z of inst.zones) {
      const [lo, hi] = gen(z.gens, G.keyRange) ?? [0, 127];
      const wave = waveOf(z.sample, gen(z.gens, G.initialFilterFc));
      // 높이를 따르지 않는 영역: 건반마다 영역을 두고 그 건반을 기준 음으로 두면 어느 건반이든 원래 높이로 난다
      if (gen(z.gens, G.scaleTuning) === 0) for (let k = lo; k <= hi; k++) regions.push({ lo: k, hi: k, wave, unity: k, fine: 0 });
      else {
        // 접힘 칸의 옥타브 조율(sf2 coarseTune, 반음): 기준 음을 그만큼 옮긴다. 0-127을 벗어나면 sFineTune(센트)으로
        const coarse = gen(z.gens, G.coarseTune) ?? 0;
        const unity = bank.samples[z.sample].root - coarse;
        if (unity >= 0 && unity <= 127) regions.push({ lo, hi, wave, unity, fine: 0 });
        else regions.push({ lo, hi, wave, unity: bank.samples[z.sample].root, fine: coarse * 100 });
      }
      // 엔벨로프는 악기 하나에 하나 (build.mjs는 영역마다 같은 값을 준다)
      art ??= {
        release: gen(z.gens, G.releaseVolEnv) ?? null,
        decay: gen(z.gens, G.decayVolEnv) ?? null,
        // sf2 유지 = 줄이는 cB (0 = 그대로, 960 이상 = 소리 없음) → DLS 유지 = 0.1% 단위
        sustain: Math.round(1000 * 10 ** (-(gen(z.gens, G.sustainVolEnv) ?? 0) / 200)),
      };
    }
    regions.sort((a, b) => a.lo - b.lo);
    return { name: p.name, program: p.program, regions, art };
  });

  const colh = chunk("colh", bytes(4, (v) => v.setUint32(0, instruments.length, true)));
  const vers = chunk("vers", bytes(8, (v) => { v.setUint32(0, 0x00010000, true); v.setUint32(4, 0, true); }));

  const lins = list(
    "lins",
    instruments.map((inst) => {
      const insh = chunk("insh", bytes(12, (v) => { v.setUint32(0, inst.regions.length, true); v.setUint32(4, 0, true); v.setUint32(8, inst.program, true); }));
      const rgns = inst.regions.map((r) =>
        list("rgn ", [
          chunk("rgnh", bytes(12, (v) => { v.setUint16(0, r.lo, true); v.setUint16(2, r.hi, true); v.setUint16(4, 0, true); v.setUint16(6, 127, true); })),
          chunk("wsmp", bytes(20, (v) => { v.setUint32(0, 20, true); v.setUint16(4, r.unity, true); v.setInt16(6, r.fine, true); v.setUint32(16, 0, true); })),
          chunk("wlnk", bytes(12, (v) => { v.setUint32(4, 1, true); v.setUint32(8, r.wave, true); })),
        ]),
      );
      const blocks = [
        [DST_EG1_ATTACK, dlsTime(null)],
        [DST_EG1_DECAY, dlsTime(inst.art.decay)],
        [DST_EG1_SUSTAIN, inst.art.sustain * 65536],
        [DST_EG1_RELEASE, dlsTime(inst.art.release)],
      ];
      const art1 = chunk(
        "art1",
        bytes(8 + 12 * blocks.length, (v) => {
          v.setUint32(0, 8, true);
          v.setUint32(4, blocks.length, true);
          blocks.forEach(([dst, scale], i) => {
            const at = 8 + 12 * i;
            v.setUint16(at, SRC_NONE, true);
            v.setUint16(at + 2, SRC_NONE, true);
            v.setUint16(at + 4, dst, true);
            v.setUint16(at + 6, TRN_NONE, true);
            v.setInt32(at + 8, scale, true);
          });
        }),
      );
      return list("ins ", [insh, list("lrgn", rgns), list("lart", [art1]), list("INFO", [chunk("INAM", zstr(inst.name))])]);
    }),
  );

  const waveChunks = waves.map((w) =>
    list("wave", [
      chunk("fmt ", bytes(16, (v) => {
        v.setUint16(0, 1, true); // PCM
        v.setUint16(2, 1, true); // 모노
        v.setUint32(4, w.rate, true);
        v.setUint32(8, w.rate * 2, true);
        v.setUint16(12, 2, true);
        v.setUint16(14, 16, true);
      })),
      chunk("wsmp", bytes(20, (v) => { v.setUint32(0, 20, true); v.setUint16(4, w.root, true); })),
      chunk("data", toPcm(w.data)),
      list("INFO", [chunk("INAM", zstr(w.name))]),
    ]),
  );
  const offsets = [];
  let at = 0;
  for (const c of waveChunks) {
    offsets.push(at);
    at += c.length;
  }
  const ptbl = chunk("ptbl", bytes(8 + 4 * offsets.length, (v) => {
    v.setUint32(0, 8, true);
    v.setUint32(4, offsets.length, true);
    offsets.forEach((o, i) => v.setUint32(8 + 4 * i, o, true));
  }));
  const wvpl = list("wvpl", waveChunks);
  const info = list("INFO", [chunk("INAM", zstr(bank.name)), chunk("ICOP", zstr(bank.copyright)), chunk("ICMT", zstr(bank.comment))]);

  return chunk("RIFF", concat([enc.encode("DLS "), vers, colh, lins, ptbl, wvpl, info]));
}
