// BiNote 기본 소리 만들기.
//   node packages/audio/scripts/basic-sound/build.mjs            → apps/web/public/sounds/binote-basic.sf3 (앱용, 작게)
//   node packages/audio/scripts/basic-sound/build.mjs --sf2 경로  → 같은 소리를 압축하지 않은 .sf2로도 (영상 녹음용)
// 필요한 것: ffmpeg(libvorbis 포함). 원본은 sources.json의 주소(커밋 고정)에서 받아 SHA-256을 맞춰 본 뒤
// .cache/에 둔다. 원본은 저장소에 넣지 않는다. 같은 원본이면 늘 같은 파일이 나온다(합성음의 잡음도 고정 씨앗).
//
// 소리 출처
//   피아노·축음기: Salamander Grand Piano v3 (Alexander Holm, CC BY 3.0). 세기 한 층(v10), 단3도마다 한 음,
//     모노·32 kHz로 줄이고 4초에서 자름. 축음기는 같은 샘플에 높은 소리를 깎는 필터
//   포크 기타·류트·만돌린·하프: Martin HD28 (Jeff Learman, Discord SFZ GM Bank, CC0). 모노·32 kHz, 엔벨로프만 다르게
//   나머지(플루트·샬루모·바이올린·하모니카·고양이 하모니카·오르골·실로폰·큰북·심벌즈): 이 스크립트가 만드는 합성음
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SoundBankLoader } from "spessasynth_core";
import { G, fc, tc, writeSf2 } from "./sf2.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../..");
const RATE = 32000;
/** 바꾸면 apps/web/src/lib/basicSound.ts의 판 번호도 올린다 */
const VERSION = 1;
/** 파일에 적는 만든 날짜 (판 번호와 함께 바꾼다) */
const BUILT = "2026-11-28T00:00:00Z";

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

/**
 * 반복 구간이 있는 지속음 하나. 한 주기가 정수 샘플이 되게 높이를 맞추고 남는 차이는 cents로 고친다.
 * amp(h, f)는 배음 h의 세기. 위로 5반음 올려도 나이퀴스트를 넘지 않는 배음만 넣는다
 */
function loopTone(rootKey, amp) {
  const want = mtof(rootKey);
  const period = Math.round(RATE / want);
  const f = RATE / period;
  const cents = -Math.round(1200 * Math.log2(f / want));
  const periods = Math.max(8, Math.round((0.25 * RATE) / period));
  const length = period * (periods + 2);
  const data = new Float32Array(length);
  const top = 15000 / Math.pow(2, 5 / 12);
  for (let h = 1; h * f < top; h++) {
    const a = amp(h, h * f);
    if (!a) continue;
    for (let i = 0; i < length; i++) data[i] += a * Math.sin((2 * Math.PI * h * i) / period);
  }
  return { data, cents, loop: [period, period * (periods + 1)] };
}

/** 사라지는 소리: partials = [배수, 세기, 줄어드는 시간(초)] */
function decayTone(rootKey, partials, seconds, click = 0, seed = 1) {
  const f = mtof(rootKey);
  const length = Math.round(seconds * RATE);
  const data = new Float32Array(length);
  const top = 15000 / Math.pow(2, 5 / 12);
  for (const [ratio, a, tau] of partials) {
    if (ratio * f >= top) continue;
    const w = (2 * Math.PI * ratio * f) / RATE;
    for (let i = 0; i < length; i++) data[i] += a * Math.exp(-i / (tau * RATE)) * Math.sin(w * i);
  }
  if (click) {
    const rnd = noise(seed);
    const n = Math.round(0.004 * RATE);
    for (let i = 0; i < n; i++) data[i] += click * rnd() * (1 - i / n);
  }
  // 첫 1 ms를 부드럽게 (딸깍 방지), 끝 30 ms 줄이기
  const a = Math.round(0.001 * RATE);
  for (let i = 0; i < a; i++) data[i] *= i / a;
  const r = Math.round(0.03 * RATE);
  for (let i = 0; i < r; i++) data[length - r + i] *= 1 - i / r;
  return { data, cents: 0 };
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
  let y2 = 0;
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    const x = rnd();
    // 낮은 소리를 깎고(한 번 미분) 아주 높은 소리도 조금 깎는다
    const hp = x - x1;
    x1 = x;
    y1 = 0.6 * y1 + 0.4 * hp;
    y2 = y1;
    data[i] = y2 * Math.exp(-t / 0.55) * Math.min(1, t / 0.002);
  }
  const r = Math.round(0.05 * RATE);
  for (let i = 0; i < r; i++) data[length - r + i] *= 1 - i / r;
  return data;
}

// ---------- 모으기 ----------

const samples = [];
const addSample = (name, data, root, extra = {}) => {
  samples.push({ name, data, rate: RATE, root, ...extra });
  return samples.length - 1;
};

/** 뿌리 음 목록 → 영역 (이웃 뿌리 사이 가운데에서 나눈다. 맨 아래는 0, 맨 위는 127까지) */
function spans(roots) {
  return roots.map((r, i) => {
    const lo = i === 0 ? 0 : Math.floor((roots[i - 1] + r) / 2) + 1;
    const hi = i === roots.length - 1 ? 127 : Math.floor((r + roots[i + 1]) / 2);
    return [lo, hi];
  });
}

async function main() {
  // 피아노: D#1(27)부터 F#7(102)까지 단3도마다 (게임 음역 E1-E7을 덮는다)
  const pianoItems = sources.piano;
  const pianoData = [];
  for (const item of pianoItems) pianoData.push(trim(decode(await fetchSource(item)), 4.0, 0.8));
  const pianoGain = 0.9 / peakOf(pianoData);
  const piano = pianoItems.map((item, i) => addSample(`Piano ${item.key}`, scale(pianoData[i], pianoGain), item.key));
  const pianoSpans = spans(pianoItems.map((i) => i.key));

  // 기타: HD28 15음
  const guitarItems = sources.guitar;
  const guitarData = [];
  for (const item of guitarItems) guitarData.push(trim(decode(await fetchSource(item)), 3.5, 0.5));
  const guitarGain = 0.9 / peakOf(guitarData);
  const guitar = guitarItems.map((item, i) => addSample(`Guitar ${item.key}`, scale(guitarData[i], guitarGain), item.key));
  const guitarSpans = spans(guitarItems.map((i) => i.key));

  // 합성 지속음: 옥타브마다 F#에 뿌리
  const loopRoots = [30, 42, 54, 66, 78, 90, 102];
  const loopSpans = spans(loopRoots);
  const loopSet = (label, amp, level) =>
    loopRoots.map((r) => {
      const tone = loopTone(r, amp);
      return addSample(`${label} ${r}`, scale(tone.data, level / peakOf([tone.data])), r, { cents: tone.cents, loop: tone.loop });
    });
  const flute = loopSet("Flute", (h) => [1, 0.22, 0.08, 0.03, 0.012][h - 1], 0.6);
  const chalumeau = loopSet("Chalumeau", (h, f) => (h % 2 ? 1 / Math.pow(h, 1.2) : 0.04 / h) / (1 + Math.pow(f / 4000, 2)), 0.55);
  const violin = loopSet("Violin", (h, f) => 1 / h / (1 + Math.pow(f / 3200, 2)), 0.55);
  const pulse = (w) => (h, f) => (Math.sin(Math.PI * h * w) / h) / (1 + Math.pow(f / 5000, 2));
  const harmonica = loopSet("Harmonica", pulse(0.32), 0.5);
  const catHarmonica = loopSet("CatHarmonica", pulse(0.14), 0.5);

  // 사라지는 합성음
  const decayRoots = [30, 42, 54, 66, 78, 90, 102];
  const decaySpans = spans(decayRoots);
  const musicBox = decayRoots.map((r) => {
    const t = decayTone(r, [[1, 1, 0.9], [2, 0.18, 0.5], [5.4, 0.12, 0.08]], 2.2, 0.08, r);
    return addSample(`MusicBox ${r}`, scale(t.data, 0.6 / peakOf([t.data])), r);
  });
  const xylophone = decayRoots.map((r) => {
    const t = decayTone(r, [[1, 1, 0.35], [3.93, 0.3, 0.07], [9.9, 0.1, 0.02]], 1.2, 0.25, r + 100);
    return addSample(`Xylophone ${r}`, scale(t.data, 0.6 / peakOf([t.data])), r);
  });
  const bassData = bassDrum();
  const bass = addSample("BassDrum", scale(bassData, 0.9 / peakOf([bassData])), 60);
  const cymData = cymbal();
  const cym = addSample("Cymbal", scale(cymData, 0.6 / peakOf([cymData])), 60);

  // ---------- 악기 ----------
  const zones = (ids, ranges, gens) => ids.map((sample, i) => ({ sample, gens: [[G.keyRange, ranges[i]], ...gens] }));
  const loopGen = [G.sampleModes, 1];
  const instruments = [
    { name: "Lute", zones: zones(guitar, guitarSpans, [[G.decayVolEnv, tc(2.6)], [G.sustainVolEnv, 960], [G.releaseVolEnv, tc(0.25)], [G.initialFilterFc, fc(5000)]]) },
    { name: "Mandolin", zones: zones(guitar, guitarSpans, [[G.decayVolEnv, tc(1.6)], [G.sustainVolEnv, 960], [G.releaseVolEnv, tc(0.15)]]) },
    { name: "Flute", zones: zones(flute, loopSpans, [loopGen, [G.attackVolEnv, tc(0.06)], [G.releaseVolEnv, tc(0.12)], [G.delayVibLFO, tc(0.35)], [G.freqVibLFO, Math.round(1200 * Math.log2(5 / 8.176))], [G.vibLfoToPitch, 8], [G.initialAttenuation, 150]]) },
    { name: "Chalumeau", zones: zones(chalumeau, loopSpans, [loopGen, [G.attackVolEnv, tc(0.04)], [G.releaseVolEnv, tc(0.1)], [G.initialAttenuation, 150]]) },
    { name: "Piano", zones: zones(piano, pianoSpans, [[G.releaseVolEnv, tc(0.35)]]) },
    { name: "Violin", zones: zones(violin, loopSpans, [loopGen, [G.attackVolEnv, tc(0.09)], [G.releaseVolEnv, tc(0.18)], [G.delayVibLFO, tc(0.25)], [G.freqVibLFO, Math.round(1200 * Math.log2(5.5 / 8.176))], [G.vibLfoToPitch, 12], [G.initialAttenuation, 120]]) },
    { name: "Harp", zones: zones(guitar, guitarSpans, [[G.releaseVolEnv, tc(1.2)], [G.initialFilterFc, fc(3500)]]) },
    { name: "Music Box", zones: zones(musicBox, decaySpans, [[G.releaseVolEnv, tc(0.6)], [G.initialAttenuation, 80]]) },
    { name: "Folk Guitar", zones: zones(guitar, guitarSpans, [[G.releaseVolEnv, tc(0.3)]]) },
    { name: "Harmonica", zones: zones(harmonica, loopSpans, [loopGen, [G.attackVolEnv, tc(0.03)], [G.releaseVolEnv, tc(0.08)], [G.initialAttenuation, 20]]) },
    { name: "Cat Harmonica", zones: zones(catHarmonica, loopSpans, [loopGen, [G.attackVolEnv, tc(0.02)], [G.releaseVolEnv, tc(0.08)], [G.freqVibLFO, Math.round(1200 * Math.log2(6 / 8.176))], [G.vibLfoToPitch, 15], [G.initialAttenuation, 80]]) },
    { name: "Gramophone", zones: zones(piano, pianoSpans, [[G.releaseVolEnv, tc(0.35)], [G.initialFilterFc, fc(2200)], [G.initialFilterQ, 40], [G.initialAttenuation, 20]]) },
    // 큰북·심벌즈는 게임처럼 높이와 상관없이 같은 소리 (scaleTuning 0)
    { name: "Bass Drum", zones: [{ sample: bass, gens: [[G.keyRange, [0, 127]], [G.scaleTuning, 0], [G.releaseVolEnv, tc(0.3)]] }] },
    { name: "Cymbal", zones: [{ sample: cym, gens: [[G.keyRange, [0, 127]], [G.scaleTuning, 0], [G.releaseVolEnv, tc(0.8)]] }] },
    { name: "Xylophone", zones: zones(xylophone, decaySpans, [[G.releaseVolEnv, tc(0.3)]]) },
  ];
  // 프리셋 번호: 공통 표(core/instruments.ts)에 번호가 있는 악기는 그 번호, 모바일 전용 악기는 40-43
  const programs = { Lute: 0, Mandolin: 2, Flute: 5, Chalumeau: 6, Piano: 21, Violin: 22, Harp: 24, "Music Box": 29, "Folk Guitar": 40, Harmonica: 41, "Cat Harmonica": 42, Gramophone: 43, "Bass Drum": 66, Cymbal: 68, Xylophone: 77 };
  const presets = instruments.map((inst, i) => ({ name: inst.name, program: programs[inst.name], instrument: i })).sort((a, b) => a.program - b.program);

  const sf2 = writeSf2({
    name: `BiNote Basic Sound v${VERSION}`,
    copyright: "Piano: Salamander Grand Piano by Alexander Holm (CC BY 3.0). Guitar: Martin HD28 by Jeff Learman (CC0). Other sounds: BiNote (GPL-3.0-only).",
    comment: "Not game sounds. Piano reduced to one velocity layer, mono 32 kHz, cut at 4 s. See licenses/third-party.txt.",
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
