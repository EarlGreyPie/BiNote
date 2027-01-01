// BiNote 기본 소리(BINOTE BASIC) 만들기.
//   node packages/audio/scripts/basic-sound/build.mjs            → apps/web/public/sounds/binote-basic.sf3 (앱용, 작게)
//                                                                  + binote-basic.dls (따로 내려받는 DLS판, 같은 소리)
//   node packages/audio/scripts/basic-sound/build.mjs --sf2 경로  → 같은 소리를 압축하지 않은 .sf2로도 (영상 녹음용)
// 필요한 것: ffmpeg(libvorbis 포함). 원본은 sources.json의 주소(커밋 고정)에서 받아 SHA-256을 맞춰 본 뒤
// .cache/에 둔다. 원본은 저장소에 넣지 않는다. 같은 원본이면 늘 같은 파일이 나온다(합성음의 잡음도 고정 씨앗).
//
// 2판(게임식) 구조: 게임처럼 "샘플 구간마다 샘플 하나를 높이만큼 빨리 돌린다".
//   - 구간 경계·샘플 길이·줄어드는 모양은 @mmlce/core 프로필(DEFAULT_PROFILE)의 sampleSeconds·sampleBoundaries·sampleDecay·
//     instrumentRanges에서 읽는다. 이 파일에 경계 숫자를 적지 않는다. 프로필이 바뀌면 다시 만들기만 하면 따라온다
//   - 반복 없이 한 번만 울린다(샘플이 끝나면 소리도 끝). 릴리스는 모든 악기 0.12초
//   - 실로폰·오르골은 적은 높이보다 한 옥타브 위로, 샬루모는 한 옥타브 아래로 소리 난다(프로필 soundingOctave)
//   - 음역 밖 음은 게임처럼 옥타브로 접혀 음역 안에서 난다(foldPitch). 앱은 먼저 접어 보내므로 음역 안 영역만 쓰고,
//     3MLE 등 다른 프로그램을 위해 음역 밖 건반마다 "접힌 높이의 영역과 같은 샘플 + 옥타브 단위 조율(coarseTune ±12·m)" 영역을 둔다(3판부터)
// 게임·DLS·제3자 팩의 소리는 쓰지 않는다. 숫자(경계 자리, 길이, 줄어드는 빠르기)만 본뜬다.
//
// 소리 출처
//   피아노: Salamander Grand Piano v3 (Alexander Holm, CC BY 3.0). 세기 한 층(v10), 구간마다 한 음(구간 첫 음에 가장 가까운 음),
//     모노·32 kHz, 프로필 샘플 길이에서 자르고 끝 0.3초를 줄임
//   포크 기타·류트·만돌린·하프: Martin HD28 (Jeff Learman, Discord SFZ GM Bank, CC0). 구간마다 한 음을 네 악기가 같이 쓴다
//   나머지(플루트·샬루모·바이올린·하모니카·고양이 하모니카·축음기·오르골·실로폰·큰북·심벌즈, 5판부터 PC 드럼): 이 스크립트가 만드는 합성음
//   미리 넣은 악기(4판, 대금·거문고): 국립국악원 국악 디지털 음원 단음 (공공누리 제1유형, 출처표시). preadded.json 참고.
//     게임에 들어오기 전이라 게임 구간을 모르므로 녹음이 있는 음마다 그 음 둘레를 맡긴다(본래 음역 밖은 가장 가까운 샘플을 늘려 씀).
//     원본은 내려받기 양식을 거쳐야 해서 스크립트가 직접 받지 못한다. sources.json의 manual 항목은 .cache/에 손으로 넣는다
//
// 라이선스: 이 스크립트는 GPL-3.0-only, 이 스크립트가 만드는 소리 파일은 전체가 CC BY 4.0 (LICENSE.txt 참고)
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SoundBankLoader } from "spessasynth_core";
import { G, fc, tc, writeSf2 } from "./sf2.mjs";
import { writeDls } from "./dls.mjs";
// 프로필은 TypeScript 원본을 바로 읽는다 (core.mjs)
import { DEFAULT_PROFILE, DRUM_PARTS, decayDbAt, decayZoneAt, foldPitch, sampleSecondsAt, soundingRangeOf, timbreBoundaries } from "./core.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../..");
const RATE = 32000;
/** 모든 악기의 릴리스(초). 게임 팩과 같다 */
const RELEASE = 0.12;
const P = DEFAULT_PROFILE;
/** 바꾸면 apps/web/src/lib/basicSound.ts의 판 번호도 올린다 */
const VERSION = 7;
/** 파일에 적는 만든 날짜 (판 번호와 함께 바꾼다) */
const BUILT = "2027-01-01T00:00:00Z";

const args = process.argv.slice(2);
const sf2Out = args.includes("--sf2") ? resolve(args[args.indexOf("--sf2") + 1]) : undefined;
const out = resolve(root, "apps/web/public/sounds/binote-basic.sf3");
/** 따로 내려받는 DLS판 (3MLE 등 DLS를 읽는 프로그램용). 앱은 쓰지 않는다 */
const dlsOut = resolve(root, "apps/web/public/sounds/binote-basic.dls");
const cache = resolve(here, ".cache");

const sources = JSON.parse(readFileSync(join(here, "sources.json"), "utf8"));
/** 미리 넣은 악기 목록 (시험과 같이 읽는다) */
const preadded = JSON.parse(readFileSync(join(here, "preadded.json"), "utf8")).presets;

// ---------- 원본 받기 ----------

async function fetchSource(item) {
  const file = join(cache, item.file);
  if (!existsSync(file)) {
    // 손으로 받는 재료 (내려받기 양식을 거치는 곳): 받을 곳과 넣을 자리를 알려 주고 멈춘다
    if (item.manual) throw new Error(`손으로 받는 재료가 없음: ${file}\n  ${item.url}에서 받아 이 자리에 넣으세요 (SHA-256 ${item.sha256 ?? "?"})`);
    mkdirSync(dirname(file), { recursive: true });
    const res = await fetch(item.url);
    if (!res.ok) throw new Error(`받지 못함 ${res.status}: ${item.url}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const sha = createHash("sha256").update(withoutC2pa(readFileSync(file))).digest("hex");
  if (item.sha256 && sha !== item.sha256) throw new Error(`SHA-256이 다름: ${item.file}\n  기대 ${item.sha256}\n  실제 ${sha}`);
  if (!item.sha256) console.warn(`sha256 없음 ${item.file} → ${sha}`);
  return file;
}

/**
 * 파일 끝에 덧붙은 출처 표시(C2PA) 덩어리를 뗀 원래 바이트. 공유 폴더 등을 거친 wav는 끝에 C2PA 덩어리가 붙고
 * RIFF 길이만 바뀐다(소리는 같음). sources.json의 SHA-256은 내려받은 원본 값이라 떼고 잰다. RIFF가 아니면 그대로
 */
function withoutC2pa(bytes) {
  if (bytes.length < 12 || bytes.toString("latin1", 0, 4) !== "RIFF") return bytes;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (id === "C2PA" && at + 8 + size + (size % 2) >= bytes.length) {
      const out = Buffer.from(bytes.subarray(0, at));
      out.writeUInt32LE(at - 8, 4);
      return out;
    }
    at += 8 + size + (size % 2);
  }
  return bytes;
}

/** ffmpeg로 모노 32 kHz float로 읽는다 */
function decode(file) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg 읽기 실패: ${file}\n${r.stderr}`);
  const buf = r.stdout;
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

/** 앞의 조용한 부분을 떼고 seconds에서 잘라 끝 fade초를 서서히 줄인다 */
function trim(data, seconds, fade) {
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  let start = 0;
  while (start < data.length && Math.abs(data[start]) < peak * 0.02) start++;
  start = Math.max(0, start - Math.round(RATE * 0.002));
  const length = Math.min(data.length - start, Math.round(seconds * RATE));
  const outData = data.slice(start, start + length);
  const f = Math.min(length, Math.round(fade * RATE));
  for (let i = 0; i < f; i++) outData[length - f + i] *= 0.5 + 0.5 * Math.cos((Math.PI * i) / f);
  return outData;
}

function peakOf(list) {
  let peak = 0;
  for (const d of list) for (const v of d) peak = Math.max(peak, Math.abs(v));
  return peak;
}

function scale(data, k) {
  for (let i = 0; i < data.length; i++) data[i] *= k;
  return data;
}

// ---------- 구간 (프로필에서) ----------

/**
 * 이 악기(canonical)의 영역 목록. 음역 안의 음색 경계(timbreBoundaries)로 나누고 맨 아래 영역은 0, 맨 위 영역은 127까지 늘린다.
 * first·last = 그 영역에서 음역 안에서 실제로 나는 첫·끝 음, anchor = 그 영역 소리의 기준 음(덮는 프로필 구간의 첫 음, 영역 안으로 맞춤)
 */
function regionsOf(canonical) {
  const range = soundingRangeOf(P, canonical);
  const zones = P.sampleSeconds[canonical];
  if (!zones?.length) throw new Error(`프로필에 샘플 구간이 없음: ${canonical}`);
  const cuts = timbreBoundaries(P, canonical).filter((x) => x > range.low && x <= range.high);
  const starts = [range.low, ...cuts];
  return starts.map((first, i) => {
    const last = i + 1 < starts.length ? starts[i + 1] - 1 : range.high;
    let from = zones[0].from;
    for (const z of zones) if (z.from <= first) from = z.from;
    const anchor = Math.min(last, Math.max(from, first));
    return { lo: i === 0 ? 0 : first, hi: i + 1 < starts.length ? last : 127, first, last, anchor };
  });
}

/**
 * 영역 r의 소리를 원본 음 root로 낼 때 샘플이 가져야 하는 길이(초, root 높이로 재서). 영역(= 프로필 구간)의 길이를 root로 옮긴다.
 * root가 구간 경계 아래에 있어도(피아노 o3e 구간의 D#3 등) 앞 구간 길이가 아니라 이 구간 길이를 쓴다
 */
function regionSeconds(canonical, r, root) {
  return sampleSecondsAt(P, canonical, r.anchor) * 2 ** ((r.anchor - root) / 12);
}

/** 가진 원본 음 가운데 기준 음에 가장 가까운 음 (같으면 낮은 쪽) */
function nearest(keys, anchor) {
  return [...keys].sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor) || a - b)[0];
}

// ---------- 합성음 ----------

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** 고정 씨앗 잡음 (늘 같은 파일이 나오게) */
function noise(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 31 - 1;
  };
}

/** 배음 번호(1부터)별 세기 함수 → [배수, 세기] 목록 */
const harmonics = (amp, count = 80) =>
  Array.from({ length: count }, (_, i) => [i + 1, amp(i + 1)]).filter(([, a]) => a);

/**
 * 이 높이(root, 적은 높이)에서 샘플이 가장 클 때 기준 dB. 프로필 sampleDecay(구간 첫 음 기준, 위로 반음마다 빨라짐)를 따른다.
 * sustain: 이어지는 악기. 가장 클 때부터 6dB 줄어드는 때 0.25초 전까지는 세기를 그대로 두고, 거기서 감쇠 곡선으로 이어 끝에서 줄인다(게임 샘플처럼)
 */
function envelopeDb(canonical, root, t, sustain) {
  const zone = decayZoneAt(P, canonical, root);
  if (!zone) return t < 0.015 ? 20 * Math.log10(Math.max(1e-4, t / 0.015)) : 0;
  const k = 2 ** (-(root - zone.from) / 12);
  if (sustain && t > zone.peakAt * k) {
    if (zone.db6 === null) return 0;
    // 유지 구간 끝(6dB 줄어드는 때 0.25초 전)부터 그때까지 0dB → -6dB를 곧게 이어 끊김 없이 감쇠 곡선에 붙인다
    const end = zone.db6 * k;
    const holdEnd = Math.max(zone.peakAt * k, end - 0.25);
    if (t < holdEnd) return 0;
    if (t < end) return (-6 * (t - holdEnd)) / (end - holdEnd);
  }
  return Math.max(-90, decayDbAt(P, canonical, root, t));
}

/**
 * 한 번 울리는 합성음. 길이는 프로필 샘플 길이(root 기준), 세기 모양은 envelopeDb.
 * partials = [배수, 세기, 줄어드는 시간(초, 없으면 그대로)]. 바탕음의 줄어듦은 envelopeDb가 맡고, 윗배음만 더 빨리 줄인다. 배음 세기는 "몇 번째 배음인가"로만 정해, 높이를 올려 쓸수록 밝아진다.
 * maxUp: 이 샘플을 가장 많이 올려 쓰는 반음 수. 그만큼 올려도 15 kHz를 넘지 않는 배음만 넣는다
 */
function oneShot(canonical, spec, root, maxUp) {
  const seconds = sampleSecondsAt(P, canonical, root);
  const length = Math.round(seconds * RATE);
  const octave = P.soundingOctave[canonical] ?? 0;
  const f0 = mtof(root + 12 * octave);
  const top = 15000 / 2 ** (Math.max(0, maxUp) / 12);
  // 높이 흔들림(비브라토·옛 음반의 느린 흔들림)을 샘플 안에 넣는다. 위로 올려 쓰면 게임처럼 같이 빨라진다
  const phase = new Float64Array(length);
  let acc = 0;
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    let c = 0;
    if (spec.vibrato && t > spec.vibrato.delay) {
      const u = t - spec.vibrato.delay;
      c += spec.vibrato.cents * Math.min(1, u / 0.3) * Math.sin(2 * Math.PI * spec.vibrato.rate * u);
    }
    if (spec.wow) c += spec.wow.cents * Math.sin(2 * Math.PI * spec.wow.rate * t);
    phase[i] = acc;
    acc += (2 * Math.PI * f0 * 2 ** (c / 1200)) / RATE;
  }
  const data = new Float32Array(length);
  for (const [ratio, a, tau] of spec.partials) {
    if (ratio * f0 >= top) continue;
    for (let i = 0; i < length; i++) data[i] += a * (tau ? Math.exp(-i / (tau * RATE)) : 1) * Math.sin(ratio * phase[i]);
  }
  if (spec.click) {
    const rnd = noise(spec.seed + root);
    const n = Math.round(0.004 * RATE);
    for (let i = 0; i < n; i++) data[i] += spec.click * rnd() * (1 - i / n);
  }
  if (spec.tremolo) for (let i = 0; i < length; i++) data[i] *= 1 + spec.tremolo.depth * Math.sin(2 * Math.PI * spec.tremolo.rate * (i / RATE));
  for (let i = 0; i < length; i++) data[i] *= 10 ** (envelopeDb(canonical, root, i / RATE, spec.sustain) / 20);
  // 첫 1 ms를 부드럽게 (딸깍 방지), 끝 30 ms를 0까지 줄인다
  const a = Math.round(0.001 * RATE);
  for (let i = 0; i < a; i++) data[i] *= i / a;
  const r = Math.min(length, Math.round(0.03 * RATE));
  for (let i = 0; i < r; i++) data[length - r + i] *= 1 - i / r;
  return data;
}

function bassDrum() {
  const length = Math.round(1.05 * RATE);
  const data = new Float32Array(length);
  let phase = 0;
  const rnd = noise(7);
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    const f = 52 + 110 * Math.exp(-t / 0.035);
    phase += (2 * Math.PI * f) / RATE;
    data[i] = Math.exp(-t / 0.28) * Math.sin(phase) + (t < 0.006 ? 0.3 * rnd() * (1 - t / 0.006) : 0);
  }
  const r = Math.round(0.03 * RATE);
  for (let i = 0; i < r; i++) data[length - r + i] *= 1 - i / r;
  return data;
}

function cymbal() {
  const length = Math.round(2.1 * RATE);
  const data = new Float32Array(length);
  const rnd = noise(11);
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    const x = rnd();
    // 낮은 소리를 깎고(한 번 미분) 아주 높은 소리도 조금 깎는다
    const hp = x - x1;
    x1 = x;
    y1 = 0.6 * y1 + 0.4 * hp;
    data[i] = y1 * Math.exp(-t / 0.55) * Math.min(1, t / 0.002);
  }
  const r = Math.round(0.05 * RATE);
  for (let i = 0; i < r; i++) data[length - r + i] *= 1 - i / r;
  return data;
}

// ---------- PC 드럼 (5판부터, 합성음) ----------

/** 2차 필터 하나 (RBJ 식). type: "low" | "high" | "band" */
function biquad(data, type, freq, q = 0.707) {
  const w = (2 * Math.PI * freq) / RATE;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  const [b0, b1, b2] = type === "low" ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : type === "high" ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2] : [alpha, 0, -alpha];
  const a0 = 1 + alpha;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * cos * y1 - (1 - alpha) * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = y;
  }
  return data;
}

/** 북 통: 높이가 from에서 to로 빠르게 내려오는 사인파 */
function drumBody(length, { from, to, sweep, decay }) {
  let phase = 0;
  return Float32Array.from({ length }, (_, i) => {
    const t = i / RATE;
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / sweep))) / RATE;
    return Math.exp(-t / decay) * Math.sin(phase);
  });
}

/** 줄어드는 잡음. filters = [종류, Hz, q] 차례로 거른다 */
function drumNoise(length, seed, decay, filters) {
  const rnd = noise(seed);
  const data = Float32Array.from({ length }, () => rnd());
  for (const [type, freq, q] of filters) biquad(data, type, freq, q);
  for (let i = 0; i < length; i++) data[i] *= Math.exp(-i / RATE / decay);
  return data;
}

/** 쇠 소리: 배수 관계가 아닌 네모파 여섯을 겹쳐 높은 쪽만 남긴다 (하이햇·심벌의 울림) */
function drumMetal(length, base, decay, high) {
  const ratios = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];
  const data = Float32Array.from({ length }, (_, i) => ratios.reduce((s, r) => s + (Math.sin((2 * Math.PI * base * r * i) / RATE) >= 0 ? 1 : -1), 0) / ratios.length);
  biquad(data, "high", high);
  for (let i = 0; i < length; i++) data[i] *= Math.exp(-i / RATE / decay);
  return data;
}

/**
 * 부위마다 [길이(초), 샘플 최댓값(dB), 층 [세기, 소리] 만들기]. 층은 먼저 저마다 최댓값 1로 맞춘 뒤 세기를 곱해 더한다.
 * 게임 소리를 재거나 본뜬 것이 아니라 부위를 알아들을 만큼만 만든 소리다
 */
const DRUM_SOUNDS = {
  bass: [0.6, -1, (n) => [[1, drumBody(n, { from: 150, to: 50, sweep: 0.03, decay: 0.16 })], [0.12, drumNoise(n, 201, 0.004, [["high", 1500]])]]],
  "low-tom": [0.8, -3, (n) => [[1, drumBody(n, { from: 130, to: 82, sweep: 0.05, decay: 0.22 })], [0.1, drumNoise(n, 202, 0.02, [["band", 900, 0.8]])]]],
  "middle-tom": [0.7, -3, (n) => [[1, drumBody(n, { from: 190, to: 122, sweep: 0.045, decay: 0.18 })], [0.1, drumNoise(n, 203, 0.02, [["band", 1200, 0.8]])]]],
  "high-tom": [0.6, -3, (n) => [[1, drumBody(n, { from: 265, to: 172, sweep: 0.04, decay: 0.15 })], [0.1, drumNoise(n, 204, 0.018, [["band", 1600, 0.8]])]]],
  snare: [0.45, -3, (n) => [[0.55, drumBody(n, { from: 260, to: 185, sweep: 0.015, decay: 0.07 })], [1, drumNoise(n, 205, 0.09, [["high", 1200], ["low", 9000]])]]],
  "rim-shot": [0.45, -1, (n) => [[0.8, drumBody(n, { from: 420, to: 330, sweep: 0.01, decay: 0.045 })], [0.5, drumBody(n, { from: 1700, to: 1650, sweep: 0.01, decay: 0.012 })], [1, drumNoise(n, 206, 0.08, [["high", 1800]])]]],
  "side-stick": [0.18, -6, (n) => [[1, drumBody(n, { from: 1750, to: 1650, sweep: 0.005, decay: 0.012 })], [0.5, drumBody(n, { from: 560, to: 520, sweep: 0.005, decay: 0.02 })], [0.4, drumNoise(n, 207, 0.005, [["band", 3000, 1]])]]],
  ghost: [0.25, -15, (n) => [[0.5, drumBody(n, { from: 230, to: 185, sweep: 0.01, decay: 0.04 })], [1, drumNoise(n, 208, 0.045, [["high", 1500], ["low", 6500]])]]],
  "open-hat": [0.9, -8, (n) => [[0.6, drumMetal(n, 330, 0.26, 7000)], [1, drumNoise(n, 209, 0.24, [["high", 7000]])]]],
  "closed-hat": [0.14, -9, (n) => [[0.6, drumMetal(n, 330, 0.028, 7000)], [1, drumNoise(n, 210, 0.025, [["high", 7500]])]]],
  "foot-hat": [0.16, -13, (n) => [[0.6, drumMetal(n, 300, 0.035, 5000)], [1, drumNoise(n, 211, 0.03, [["high", 4500], ["low", 9500]])]]],
  crash: [2, -5, (n) => [[0.45, drumMetal(n, 270, 0.5, 4500)], [1, drumNoise(n, 212, 0.5, [["high", 3000]])]]],
  "crash-choke": [0.3, -5, (n) => [[0.45, drumMetal(n, 270, 0.07, 4500)], [1, drumNoise(n, 212, 0.065, [["high", 3000]])]]],
  ride: [1.6, -10, (n) => [[1, drumMetal(n, 410, 0.45, 5500)], [0.5, drumBody(n, { from: 3150, to: 3150, sweep: 1, decay: 0.05 })], [0.5, drumNoise(n, 213, 0.35, [["high", 6500]])]]],
  "ride-cup": [1.2, -8, (n) => [[1, drumBody(n, { from: 830, to: 830, sweep: 1, decay: 0.3 })], [0.7, drumBody(n, { from: 1290, to: 1290, sweep: 1, decay: 0.22 })], [0.5, drumBody(n, { from: 2710, to: 2710, sweep: 1, decay: 0.12 })], [0.35, drumMetal(n, 410, 0.2, 5500)]]],
};

function drumSound(part) {
  const [seconds, level, layers] = DRUM_SOUNDS[part];
  const length = Math.round(seconds * RATE);
  const data = new Float32Array(length);
  for (const [amount, layer] of layers(length)) {
    const k = amount / peakOf([layer]);
    for (let i = 0; i < length; i++) data[i] += layer[i] * k;
  }
  // 첫 0.5 ms를 부드럽게, 끝 30 ms를 0까지
  const a = Math.round(0.0005 * RATE);
  for (let i = 0; i < a; i++) data[i] *= i / a;
  const r = Math.round(0.03 * RATE);
  for (let i = 0; i < r; i++) data[length - r + i] *= 1 - i / r;
  return scale(data, dbToGain(level) / peakOf([data]));
}

// ---------- 악기 표 ----------

const pulse = (w, roll) => (h) => (Math.sin(Math.PI * h * w) / h) / (1 + (h / roll) ** 2);

/**
 * 합성 악기. level = 샘플 최댓값(dB). 게임 샘플끼리의 크기 차이(하프 -1~-5, 피아노·기타 -4~-9, 바이올린 -11~-13, 축음기 -10~-18 dB)를
 * 3 dB 안으로 따르되 1판과 전체 크기가 비슷하게 모두 3.5 dB 올렸다. 게임 크기를 모르는 악기는 1판에서 들리던 크기 근처
 * sustain = 이어지는 악기(세기를 유지하다 샘플 끝에서 끝남)
 */
const SYNTH = {
  flute: { level: -9, sustain: true, partials: harmonics((h) => [1, 0.22, 0.08, 0.03, 0.012][h - 1]), vibrato: { delay: 0.35, rate: 5, cents: 8 } },
  chalumeau: { level: -9, sustain: true, partials: harmonics((h) => (h % 2 ? 1 / h ** 1.2 : 0.04 / h) / (1 + (h / 12) ** 2)) },
  violin: { level: -8.5, sustain: true, partials: harmonics((h) => 1 / h / (1 + (h / 14) ** 2)), vibrato: { delay: 0.25, rate: 5.5, cents: 12 } },
  harmonica: { level: -4, sustain: true, partials: harmonics(pulse(0.32, 16)) },
  "cat-harmonica": { level: -8, sustain: true, partials: harmonics(pulse(0.14, 20)), vibrato: { delay: 0, rate: 6, cents: 15 } },
  // 축음기: 이어지는 소리. 바탕음을 줄이고 2~5번째 배음 쪽만 남겨(좁은 대역) 옛 음반처럼 느리게 흔들리게
  gramophone: {
    level: -10.5,
    sustain: true,
    partials: harmonics((h) => [0.45, 1, 0.8, 0.6, 0.42, 0.26, 0.15, 0.08, 0.04, 0.02][h - 1]),
    wow: { rate: 0.55, cents: 7 },
    tremolo: { rate: 3.1, depth: 0.04 },
  },
  "music-box": { level: -3, sustain: false, partials: [[1, 1], [2, 0.18, 0.5], [5.4, 0.12, 0.08]], click: 0.08, seed: 1 },
  xylophone: { level: -5, sustain: false, partials: [[1, 1], [3.93, 0.3, 0.07], [9.9, 0.1, 0.02]], click: 0.25, seed: 101 },
};

/** 앱 악기 이름(canonical) → 프리셋 이름·번호. 번호: 공통 표(core/instruments.ts)에 있는 악기는 그 번호, 모바일 전용 악기는 40-43, PC 드럼은 46 (44·45는 대금·거문고) */
const PRESETS = {
  lute: ["Lute", 0],
  mandolin: ["Mandolin", 2],
  flute: ["Flute", 5],
  chalumeau: ["Chalumeau", 6],
  piano: ["Piano", 21],
  violin: ["Violin", 22],
  harp: ["Harp", 24],
  "music-box": ["Music Box", 29],
  "folk-guitar": ["Folk Guitar", 40],
  harmonica: ["Harmonica", 41],
  "cat-harmonica": ["Cat Harmonica", 42],
  gramophone: ["Gramophone", 43],
  "bass-drum": ["Bass Drum", 66],
  cymbal: ["Cymbal", 68],
  xylophone: ["Xylophone", 77],
  drum: ["Drum", 46],
};

/** 기타 샘플을 같이 쓰는 악기와 그 악기만의 생성기 (엔벨로프·필터) */
const GUITAR_FAMILY = {
  "folk-guitar": [],
  lute: [[G.initialFilterFc, fc(5000)]],
  // 게임 만돌린은 맨 아래 구간이 기타보다 빨리 줄어든다 (20dB까지 1.5초)
  mandolin: [[G.decayVolEnv, tc(5)], [G.sustainVolEnv, 960]],
  harp: [[G.initialFilterFc, fc(3500)]],
};

// ---------- 미리 넣은 악기 (국악원 단음) ----------

/**
 * 악기마다 만드는 값. rms = 샘플 첫 1초 평균 세기(dB, 녹음은 음마다 세기가 달라 음마다 최댓값 대신 평균 세기로 맞춘다.
 * 비슷한 악기에 맞춤: 대금 ≈ 플루트, 거문고 ≈ 류트. 최댓값이 -1 dB를 넘지 않게 줄인다), seconds = 샘플을 자르는 길이(초, 원본 음 높이로),
 * step = 고르는 원본 음 사이의 가장 작은 반음 수 (원본 음이 많으면 파일 크기를 줄이려고 띄엄띄엄 고른다. 그 사이 음은 가까운 샘플을 높이만 바꿔 씀),
 * set = sources.json 항목의 set이 이 값인 원본만 쓴다 (한 악기에 녹음 묶음이 여럿일 때).
 * 대금: 국악원 단음에 정악대금(jeongak)과 산조대금(sanjo)이 있다. 게임에 어느 대금이 들어올지 몰라(EarlGreyPie 2026-12-16)
 * 정악대금(기본음 18음, 황종 E♭, 정악거문고와 같은 음률)으로 만든다(설계 4-1). 패치 뒤 게임 소리를 듣고 set만 "sanjo"로 바꿔 다시 만들면 된다.
 * 거문고: 정악거문고 기본음계 "중" 세기 한 층. 대현(낮은 줄) 8음 + 유현 G3 위 7음, 겹치는 C3-F3은 대현(설계 4-1)
 */
const PREADDED_BUILD = {
  daegeum: { rms: -14, seconds: 3.5, fade: 0.4, step: 1, set: "jeongak", window: [0.5, 2] },
  geomungo: { rms: -20, seconds: 3, fade: 0.3, step: 1, set: "jeongak", window: [0.1, 0.8] },
};

/** 고르첼(Goertzel): 이 주파수 성분의 세기 */
function goertzel(data, freq) {
  const k = 2 * Math.cos((2 * Math.PI * freq) / RATE);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < data.length; i++) {
    const s0 = data[i] + k * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - k * s1 * s2;
}

/**
 * 녹음의 실제 높이가 key(평균율)에서 몇 센트 떨어졌는지. 국악 녹음은 평균율과 조금 다르므로 재서 맞춘다.
 * 소리가 자리 잡은 때(window, 소리 시작부터 초)를 1-3배음 세기의 합이 가장 큰 높이로 찾는다 (key ±80센트 안)
 */
function centsOff(data, key, window = [0.15, 0.75]) {
  const seg = data.subarray(Math.round(window[0] * RATE), Math.min(data.length, Math.round(window[1] * RATE)));
  const score = (c) => [1, 2, 3].reduce((sum, h) => sum + goertzel(seg, h * mtof(key) * 2 ** (c / 1200)) / h, 0);
  let best = 0;
  for (let c = -80; c <= 80; c += 2) if (score(c) > score(best)) best = c;
  let fine = best;
  for (let c = best - 2; c <= best + 2; c += 0.25) if (score(c) > score(fine)) fine = c;
  if (Math.abs(fine) >= 78) console.warn(`  key ${key}: 높이가 ±80센트 끝에 걸림 (${fine.toFixed(1)}). sources.json의 key를 확인하세요`);
  return fine;
}

/**
 * cents만큼 높은 녹음을 평균율 높이로 (선형 보간으로 다시 뽑는다. 길이도 그만큼 바뀐다).
 * 높은 녹음은 느리게 읽어야(r < 1) 내려간다: r = 2^(-cents/1200), 길이는 1/r배
 */
function retune(data, cents) {
  const r = 2 ** (-cents / 1200);
  const length = Math.floor((data.length - 1) / r);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const x = i * r;
    const j = Math.floor(x);
    out[i] = data[j] + (data[j + 1] - data[j]) * (x - j);
  }
  return out;
}

/** 원본 음 목록에서 step 반음 넘게 떨어진 음만 아래부터 고른다 (맨 위 음은 늘 넣는다) */
function spaced(keys, step) {
  const sorted = [...keys].sort((a, b) => a - b);
  const out = [];
  for (const k of sorted) if (out.length === 0 || k - out[out.length - 1] >= step) out.push(k);
  const top = sorted[sorted.length - 1];
  if (out[out.length - 1] !== top) {
    if (top - out[out.length - 1] < step && out.length > 1) out.pop();
    out.push(top);
  }
  return out;
}

/**
 * 미리 넣은 악기 하나: 고른 원본 음마다 샘플 하나, 이웃 원본 음 사이 가운데에서 영역을 나눈다.
 * 맨 아래 영역은 0, 맨 위 영역은 127까지 (본래 음역 밖은 가장 가까운 샘플을 늘려 씀). 반복 없이 한 번 울림, 릴리스 0.12초
 */
async function preaddedZones(id, name, release) {
  const spec = PREADDED_BUILD[id];
  // 원본 파일 하나에 음계 전체가 들어 있다: notes의 from-to(초)로 음마다 자른다. 같은 음이 여러 파일에 있으면 앞 파일 것
  const files = (sources[id] ?? []).filter((f) => spec.set === undefined || f.set === spec.set);
  const notes = new Map();
  for (const f of files) for (const n of f.notes) if (!notes.has(n.key)) notes.set(n.key, { file: f, note: n });
  if (notes.size === 0) throw new Error(`sources.json에 ${id}${spec.set ? ` (${spec.set})` : ""} 원본이 없음 (preadded.json의 악기)`);
  const keys = spaced([...notes.keys()], spec.step);
  const decoded = new Map();
  const datas = [];
  for (const key of keys) {
    const { file, note } = notes.get(key);
    if (!decoded.has(file.file)) decoded.set(file.file, decode(await fetchSource(file)));
    const all = decoded.get(file.file);
    // 앞의 조용한 부분을 먼저 떼고(길이 제한 없이) 소리 시작 기준으로 높이를 잰다
    const raw = trim(all.slice(Math.round(note.from * RATE), Math.min(all.length, Math.round(note.to * RATE))), note.to - note.from, 0);
    let cents = centsOff(raw, key, spec.window);
    // 반음의 절반보다 더 떨어졌으면 가까운 음을 기준 음으로 (50센트 넘게 높은 D2는 D#2로 본다)
    const root = key + Math.round(cents / 100);
    cents -= 100 * (root - key);
    const d = trim(Math.abs(cents) >= 1 ? retune(raw, cents) : raw, spec.seconds, spec.fade);
    console.log(`  ${name} ${root}${root !== key ? ` (적은 음 ${key})` : ""}: ${cents >= 0 ? "+" : ""}${cents.toFixed(1)}센트 맞춤, ${(d.length / RATE).toFixed(2)}초`);
    if (datas.some(([k]) => k === root)) console.warn(`  ${name} ${root}: 같은 높이 샘플이 이미 있어 뺌`);
    else datas.push([root, d]);
  }
  datas.sort((a, b) => a[0] - b[0]);
  const rmsDb = (d) => {
    const n = Math.min(d.length, RATE);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += d[i] * d[i];
    return 10 * Math.log10(sum / n);
  };
  // 음마다 따로 맞춘다 (녹음은 음마다 세기가 들쭉날쭉하다)
  const gainOf = (d) => Math.min(dbToGain(spec.rms - rmsDb(d)), dbToGain(-1) / peakOf([d]));
  return datas.map(([key, d], i) => {
    const sample = addSample(`${name} ${key}`, scale(d, gainOf(d)), key);
    const lo = i === 0 ? 0 : Math.floor((datas[i - 1][0] + key) / 2) + 1;
    const hi = i === datas.length - 1 ? 127 : Math.floor((key + datas[i + 1][0]) / 2);
    return { sample, gens: [[G.keyRange, [lo, hi]], release] };
  });
}

// ---------- 모으기 ----------

const samples = [];
const addSample = (name, data, root) => {
  samples.push({ name, data, rate: RATE, root });
  return samples.length - 1;
};
const dbToGain = (db) => 10 ** (db / 20);

/** 원본 녹음(피아노·기타)을 구간마다 한 음씩. roots = 쓸 원본 음 → 자를 길이(초) */
async function recorded(label, items, roots, fade, levelDb) {
  const ids = new Map();
  const datas = [];
  for (const [key, seconds] of [...roots].sort((a, b) => a[0] - b[0])) {
    const item = items.find((i) => i.key === key);
    const raw = decode(await fetchSource(item));
    const d = trim(raw, seconds, fade);
    if (d.length < Math.round(seconds * RATE)) console.warn(`${label} ${key}: 원본이 ${(d.length / RATE).toFixed(2)}초뿐 (프로필 ${seconds.toFixed(2)}초)`);
    datas.push([key, d]);
  }
  const gain = dbToGain(levelDb) / peakOf(datas.map(([, d]) => d));
  for (const [key, d] of datas) ids.set(key, addSample(`${label} ${key}`, scale(d, gain), key));
  return ids;
}

async function main() {
  const release = [G.releaseVolEnv, tc(RELEASE)];
  const instruments = [];
  const addInstrument = (canonical, zones) => instruments.push({ canonical, name: PRESETS[canonical][0], zones });
  /**
   * 영역마다 한 칸(음역 안 first-last) + 음역 밖 접힘 칸. 접힘 칸: 음역 밖 건반 n은 foldPitch(n)으로 소리 나므로
   * 그 높이를 가진 영역의 샘플을 (foldPitch(n) - n) 반음만큼 조율해 쓴다. 같은 영역·같은 조율이 이어지는 건반은 한 칸으로 묶는다
   */
  const regionZones = (canonical, sampleOf, gens = []) => {
    const regions = regionsOf(canonical);
    const sampleIds = regions.map((r) => sampleOf(r));
    const range = soundingRangeOf(P, canonical);
    const zones = regions.map((r, i) => ({ lo: r.first, hi: r.last, sample: sampleIds[i], coarse: 0 }));
    for (let n = 0; n <= 127; n++) {
      if (n >= range.low && n <= range.high) continue;
      const f = foldPitch(n, range);
      const i = regions.findIndex((r) => f >= r.first && f <= r.last);
      const coarse = f - n;
      const last = zones.find((z) => z.coarse === coarse && z.sample === sampleIds[i] && z.hi === n - 1);
      if (last) last.hi = n;
      else zones.push({ lo: n, hi: n, sample: sampleIds[i], coarse });
    }
    return zones
      .sort((a, b) => a.lo - b.lo)
      .map((z) => ({ sample: z.sample, gens: [[G.keyRange, [z.lo, z.hi]], ...(z.coarse ? [[G.coarseTune, z.coarse]] : []), release, ...gens] }));
  };
  const used = { piano: [], guitar: [] };

  // 피아노: 구간마다 Salamander 한 음
  const pianoKeys = sources.piano.map((i) => i.key);
  const pianoRoots = new Map();
  for (const r of regionsOf("piano")) {
    const key = nearest(pianoKeys, r.anchor);
    pianoRoots.set(key, regionSeconds("piano", r, key));
  }
  const piano = await recorded("Piano", sources.piano, pianoRoots, 0.3, -2.5);
  used.piano = [...pianoRoots.keys()];
  addInstrument("piano", regionZones("piano", (r) => piano.get(nearest(pianoKeys, r.anchor))));

  // 기타 넷: 구간마다 HD28 한 음을 같이 쓴다. 자르는 길이는 같이 쓰는 악기 가운데 가장 긴 것 (앱이 악기마다 샘플 끝에서 끊는다)
  const guitarKeys = sources.guitar.map((i) => i.key);
  const guitarRoots = new Map();
  for (const canonical of Object.keys(GUITAR_FAMILY))
    for (const r of regionsOf(canonical)) {
      const key = nearest(guitarKeys, r.anchor);
      guitarRoots.set(key, Math.max(guitarRoots.get(key) ?? 0, regionSeconds(canonical, r, key)));
    }
  const guitar = await recorded("Guitar", sources.guitar, guitarRoots, 0.3, -1);
  used.guitar = [...guitarRoots.keys()];
  for (const [canonical, gens] of Object.entries(GUITAR_FAMILY))
    addInstrument(canonical, regionZones(canonical, (r) => guitar.get(nearest(guitarKeys, r.anchor)), gens));

  // 합성음: 영역마다 기준 음에서 한 번 울리는 소리
  for (const [canonical, spec] of Object.entries(SYNTH)) {
    const ids = regionsOf(canonical).map((r) => {
      const data = oneShot(canonical, spec, r.anchor, r.last - r.anchor);
      return addSample(`${PRESETS[canonical][0]} ${r.anchor}`, scale(data, dbToGain(spec.level) / peakOf([data])), r.anchor);
    });
    let i = 0;
    addInstrument(canonical, regionZones(canonical, () => ids[i++]));
  }

  // 큰북·심벌즈는 게임처럼 높이와 상관없이 같은 소리 (scaleTuning 0, 영역 하나)
  const bassData = bassDrum();
  const bass = addSample("BassDrum", scale(bassData, 0.9 / peakOf([bassData])), 60);
  const cymData = cymbal();
  const cym = addSample("Cymbal", scale(cymData, 0.6 / peakOf([cymData])), 60);
  addInstrument("bass-drum", [{ sample: bass, gens: [[G.keyRange, [0, 127]], [G.scaleTuning, 0], release] }]);
  addInstrument("cymbal", [{ sample: cym, gens: [[G.keyRange, [0, 127]], [G.scaleTuning, 0], release] }]);

  // PC 드럼: 음마다 부위 하나. 표에 없는 음은 게임 소리를 몰라 바로 아래 부위 소리로 둔다 (곡 검사가 알린다). 높이로 소리를 옮기지 않는다
  addInstrument(
    "drum",
    DRUM_PARTS.map(({ pitch, part }, i) => ({
      sample: addSample(`Drum ${part}`, drumSound(part), pitch),
      gens: [[G.keyRange, [i === 0 ? 0 : pitch, i + 1 < DRUM_PARTS.length ? DRUM_PARTS[i + 1].pitch - 1 : 127]], [G.scaleTuning, 0], release],
    })),
  );

  // 미리 넣은 악기 (4판부터): 프로필 밖이라 게임 구간 대신 원본 음마다 영역
  const programOf = new Map(Object.entries(PRESETS).map(([canonical, [, program]]) => [canonical, program]));
  for (const p of preadded) {
    if (programOf.has(p.id) || [...programOf.values()].includes(p.program)) throw new Error(`미리 넣은 악기가 PRESETS와 겹침: ${p.id} ${p.program}`);
    if (P.sampleSeconds[p.id]) throw new Error(`프로필에 들어온 악기는 preadded.json에서 빼고 PRESETS로 옮기세요: ${p.id}`);
    instruments.push({ canonical: p.id, name: p.name, zones: await preaddedZones(p.id, p.name, release) });
    programOf.set(p.id, p.program);
  }

  const presets = instruments.map((inst, i) => ({ name: inst.name, program: programOf.get(inst.canonical), instrument: i })).sort((a, b) => a.program - b.program);
  const seconds = samples.reduce((s, x) => s + x.data.length / RATE, 0);
  console.log(`샘플 ${samples.length}개, ${seconds.toFixed(1)}초 · 피아노 원본 ${used.piano.join(" ")} · 기타 원본 ${used.guitar.join(" ")}`);

  const meta = {
    name: `BINOTE BASIC v${VERSION}`,
    // 소리 파일 전체는 CC BY 4.0 (프로그램 GPL과 따로). 3판부터 이 문구. 자세한 것은 apps/web/public/sounds/LICENSE.txt
    copyright:
      "BiNote basic sound by EarlGreyPie, CC BY 4.0 (see sounds/LICENSE.txt). Piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0). Guitar: Martin HD28 by Jeff Learman (CC0). Daegeum, Geomungo: National Gugak Center digital sound source (KOGL Type 1). Other sounds: EarlGreyPie (CC BY 4.0).",
    comment:
      "Not game sounds. One one-shot sample per game sample zone (zones from the BiNote GameProfile), stretched across the zone. Piano: one velocity layer, one note per zone, mono 32 kHz. Daegeum (44) and Geomungo (45) are pre-added before they reach the game: one sample per recorded note, retuned to equal temperament, game zones not matched yet. Drum (46) is for Mabinogi PC songs: one synthesized sound per part. See licenses/third-party.txt.",
  };
  const sf2 = writeSf2({ ...meta, samples, instruments, presets });
  // DLS판: 같은 샘플·영역 (필터는 구워 넣음, dls.mjs). 압축하지 않아 sf3보다 크다
  const dls = writeDls({ ...meta, samples, instruments, presets });
  writeFileSync(dlsOut, dls);
  console.log(`dls ${dlsOut} ${dls.length} bytes (${(dls.length / 1e6).toFixed(2)} MB) sha256 ${createHash("sha256").update(dls).digest("hex")}`);
  if (sf2Out) {
    writeFileSync(sf2Out, sf2);
    console.log(`sf2 ${sf2Out} ${(sf2.length / 1e6).toFixed(2)} MB`);
  }

  // ---------- .sf3로 압축 ----------
  const bank = SoundBankLoader.fromArrayBuffer(sf2.buffer.slice(sf2.byteOffset, sf2.byteOffset + sf2.byteLength));
  // 만든 날짜를 판마다 고정해 같은 원본이면 같은 파일이 나오게 한다
  bank.soundBankInfo.creationDate = new Date(BUILT);
  await bank.setSampleFormat({ format: "compressed", compressionFunction: vorbis });
  const sf3 = new Uint8Array(bank.writeSF2({ software: "BiNote basic-sound build", writeDefaultModulators: false, writeExtendedLimits: false }));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, sf3);
  const sha = createHash("sha256").update(sf3).digest("hex");
  console.log(`sf3 ${out} ${sf3.length} bytes (${(sf3.length / 1e6).toFixed(2)} MB) sha256 ${sha}`);
  if (sf3.length > 3 * 1024 * 1024) throw new Error("기본 소리가 3 MB를 넘었습니다");
}

/** Ogg Vorbis로 압축 (ffmpeg libvorbis). 품질 2는 모노에서 대략 60 kbps */
function vorbis(audio, sampleRate) {
  return new Promise((ok, fail) => {
    const p = spawn("ffmpeg", ["-v", "error", "-f", "f32le", "-ar", String(sampleRate), "-ac", "1", "-i", "-", "-c:a", "libvorbis", "-q:a", "2", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-f", "ogg", "-"]);
    const parts = [];
    p.stdout.on("data", (d) => parts.push(d));
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(new Uint8Array(Buffer.concat(parts))) : fail(new Error(`ffmpeg 압축 실패 ${code}`))));
    p.stdin.end(Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength));
  });
}

await main();
