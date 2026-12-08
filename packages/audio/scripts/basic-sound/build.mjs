// BiNote 기본 소리 만들기.
//   node packages/audio/scripts/basic-sound/build.mjs            → apps/web/public/sounds/binote-basic.sf3 (앱용, 작게)
//   node packages/audio/scripts/basic-sound/build.mjs --sf2 경로  → 같은 소리를 압축하지 않은 .sf2로도 (영상 녹음용)
// 필요한 것: ffmpeg(libvorbis 포함). 원본은 sources.json의 주소(커밋 고정)에서 받아 SHA-256을 맞춰 본 뒤
// .cache/에 둔다. 원본은 저장소에 넣지 않는다. 같은 원본이면 늘 같은 파일이 나온다(합성음의 잡음도 고정 씨앗).
//
// 2판(게임식) 구조: 게임처럼 "샘플 구간마다 샘플 하나를 높이만큼 빨리 돌린다".
//   - 구간 경계·샘플 길이·줄어드는 모양은 @mmlce/core 프로필(DEFAULT_PROFILE)의 sampleSeconds·sampleBoundaries·sampleDecay·
//     instrumentRanges에서 읽는다. 이 파일에 경계 숫자를 적지 않는다. 프로필이 바뀌면 다시 만들기만 하면 따라온다
//   - 반복 없이 한 번만 울린다(샘플이 끝나면 소리도 끝). 릴리스는 모든 악기 0.12초
//   - 실로폰·오르골은 적은 높이보다 한 옥타브 위로 소리 난다(프로필 soundingOctave)
//   - 옥타브 접힘 영역은 넣지 않는다(앱이 foldPitch로 먼저 접는다). 맨 아래 영역은 0까지, 맨 위 영역은 127까지
// 게임·DLS·제3자 팩의 소리는 쓰지 않는다. 숫자(경계 자리, 길이, 줄어드는 빠르기)만 본뜬다.
//
// 소리 출처
//   피아노: Salamander Grand Piano v3 (Alexander Holm, CC BY 3.0). 세기 한 층(v10), 구간마다 한 음(구간 첫 음에 가장 가까운 음),
//     모노·32 kHz, 프로필 샘플 길이에서 자르고 끝 0.3초를 줄임
//   포크 기타·류트·만돌린·하프: Martin HD28 (Jeff Learman, Discord SFZ GM Bank, CC0). 구간마다 한 음을 네 악기가 같이 쓴다
//   나머지(플루트·샬루모·바이올린·하모니카·고양이 하모니카·축음기·오르골·실로폰·큰북·심벌즈): 이 스크립트가 만드는 합성음
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SoundBankLoader } from "spessasynth_core";
import { G, fc, tc, writeSf2 } from "./sf2.mjs";
// 프로필은 TypeScript 원본을 바로 읽는다 (Node 22의 타입 지우기. profile.ts는 다른 파일을 가져오지 않는다)
import { DEFAULT_PROFILE, decayDbAt, decayZoneAt, sampleSecondsAt, soundingRangeOf, timbreBoundaries } from "../../../core/src/profile.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../..");
const RATE = 32000;
/** 모든 악기의 릴리스(초). 게임 팩과 같다 */
const RELEASE = 0.12;
const P = DEFAULT_PROFILE;
/** 바꾸면 apps/web/src/lib/basicSound.ts의 판 번호도 올린다 */
const VERSION = 2;
/** 파일에 적는 만든 날짜 (판 번호와 함께 바꾼다) */
const BUILT = "2026-12-05T00:00:00Z";

const args = process.argv.slice(2);
const sf2Out = args.includes("--sf2") ? resolve(args[args.indexOf("--sf2") + 1]) : undefined;
const out = resolve(root, "apps/web/public/sounds/binote-basic.sf3");
const cache = resolve(here, ".cache");

const sources = JSON.parse(readFileSync(join(here, "sources.json"), "utf8"));

// ---------- 원본 받기 ----------

async function fetchSource(item) {
  const file = join(cache, item.file);
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    const res = await fetch(item.url);
    if (!res.ok) throw new Error(`받지 못함 ${res.status}: ${item.url}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (item.sha256 && sha !== item.sha256) throw new Error(`SHA-256이 다름: ${item.file}\n  기대 ${item.sha256}\n  실제 ${sha}`);
  if (!item.sha256) console.warn(`sha256 없음 ${item.file} → ${sha}`);
  return file;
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

/** 앱 악기 이름(canonical) → 프리셋 이름·번호. 번호: 공통 표(core/instruments.ts)에 있는 악기는 그 번호, 모바일 전용 악기는 40-43 */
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
};

/** 기타 샘플을 같이 쓰는 악기와 그 악기만의 생성기 (엔벨로프·필터) */
const GUITAR_FAMILY = {
  "folk-guitar": [],
  lute: [[G.initialFilterFc, fc(5000)]],
  // 게임 만돌린은 맨 아래 구간이 기타보다 빨리 줄어든다 (20dB까지 1.5초)
  mandolin: [[G.decayVolEnv, tc(5)], [G.sustainVolEnv, 960]],
  harp: [[G.initialFilterFc, fc(3500)]],
};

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
  const regionZones = (canonical, sampleOf, gens = []) =>
    regionsOf(canonical).map((r) => ({ sample: sampleOf(r), gens: [[G.keyRange, [r.lo, r.hi]], release, ...gens] }));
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

  const presets = instruments.map((inst, i) => ({ name: inst.name, program: PRESETS[inst.canonical][1], instrument: i })).sort((a, b) => a.program - b.program);
  const seconds = samples.reduce((s, x) => s + x.data.length / RATE, 0);
  console.log(`샘플 ${samples.length}개, ${seconds.toFixed(1)}초 · 피아노 원본 ${used.piano.join(" ")} · 기타 원본 ${used.guitar.join(" ")}`);

  const sf2 = writeSf2({
    name: `BiNote Basic Sound v${VERSION}`,
    copyright: "Piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0). Guitar: Martin HD28 by Jeff Learman (CC0). Other sounds: BiNote (GPL-3.0-only).",
    comment:
      "Not game sounds. One one-shot sample per game sample zone (zones from the BiNote GameProfile), stretched across the zone. Piano: one velocity layer, one note per zone, mono 32 kHz. See licenses/third-party.txt.",
    samples,
    instruments,
    presets,
  });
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
