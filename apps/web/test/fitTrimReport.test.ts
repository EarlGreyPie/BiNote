import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, it } from "vitest";
import { add, barBounds, cmp, MOBILE_PROFILE, tempoClock, toFloat, type GameProfile, type Note, type Song, type Track } from "@mmlce/core";
import { buildSchedule, loadSoundBank, renderOffline, SoundPackRegistry, type LoadedPack } from "@mmlce/audio";
import { read3mle } from "@mmlce/fileio";
import { chordsPerScore, distributeChords, fitTrim, gameScores, noteChains, parseMml, songForOutput, trimWeights, type TrimLevelResult, type TrimOptions } from "@mmlce/mml";

// 글자 수 조정하기를 실제 곡으로 재는 스크립트 (설계 "바이노트 글자 수 조정하기" 8장). 곡 파일은 저장소에 넣지 않으므로 평소에는 건너뛴다.
//   MMLCE_TRIM_SONG="곡.mml" [MMLCE_TRIM_LIMIT=2400] [MMLCE_TRIM_OUT=결과.json] npx vitest run apps/web/test/fitTrimReport.test.ts
// 손해 값(TRIM_TUNING, NOTE_WEIGHT)을 고치면 같은 곡으로 다시 재서 견준다. 소리는 앱의 기본 소리로 재므로 방식끼리 견주는 데만 쓴다.
const file = process.env.MMLCE_TRIM_SONG;
const limit = Number(process.env.MMLCE_TRIM_LIMIT ?? MOBILE_PROFILE.charLimitPerScore);

/** 견주는 방식: 점수가 낮은 음부터, 글자당 손해가 작은 음부터, 길이와 볼륨까지 다듬기 */
const NO_TRIM = { volumeStep: 0, lengthShare: 0 };
const WAYS: readonly (readonly [string, TrimOptions])[] = [
  ["점수가 낮은 음부터", { rank: "loss", tuning: NO_TRIM }],
  ["글자당 손해가 작은 음부터", { tuning: NO_TRIM }],
  ["길이와 볼륨까지 다듬기", {}],
];

const chainsOf = (t: Track) => noteChains([...t.notes].sort((a, b) => cmp(a.start, b.start)));
const endOf = (n: Note) => toFloat(add(n.start, n.dur));
const soundingAt = (tracks: readonly Track[], at: number) => tracks.flatMap((t) => t.notes.filter((n) => toFloat(n.start) <= at + 1e-9 && endOf(n) > at + 1e-9));

/** 숫자 지표. front면 앞자리 트랙만 남겼을 때 */
function structure(before: Song, after: Song, dropped: TrimLevelResult["dropped"], front?: number) {
  let tops = 0;
  let bottoms = 0;
  let gone = 0;
  let silent = 0;
  for (const p of before.players) {
    const mine = (s: Song) => s.tracks.filter((t) => t.playerId === p.id && !t.mute).slice(0, front);
    const [was, now] = [mine(before), mine(after)];
    const whens = [...new Set(was.flatMap((t) => chainsOf(t).map((c) => toFloat(c[0]!.start))))];
    for (const at of whens) {
      const old = soundingAt(was, at).map((n) => n.pitch);
      const left = soundingAt(now, at).map((n) => n.pitch);
      if (left.length === 0) silent++;
      // 그 순간 새로 치는 가장 높은 음과 가장 낮은 음 (울리던 음이 잠깐 가장 높아진 것은 세지 않는다)
      const struck = was.flatMap((t) => t.notes.filter((n) => toFloat(n.start) === at).map((n) => n.pitch));
      if (struck.includes(Math.max(...old)) && !left.includes(Math.max(...old))) tops++;
      if (struck.includes(Math.min(...old)) && !left.includes(Math.min(...old))) bottoms++;
      const names = new Set(left.map((x) => x % 12));
      gone += [...new Set(old.map((x) => x % 12))].filter((x) => !names.has(x)).length;
    }
  }
  let run = 0;
  for (const t of before.tracks) {
    const lost = new Set(dropped.filter((d) => d.trackId === t.id).map((d) => d.notes[0]!.id));
    let now = 0;
    for (const c of chainsOf(t)) run = Math.max(run, (now = lost.has(c[0]!.id) ? now + 1 : 0));
  }
  return { tops, bottoms, gone, silent, run };
}

/** 게임에 넣는 글을 다시 읽은 음이 적용한 곡의 음과 같은지 */
function readsBack(song: Song, profile: GameProfile): boolean {
  const key = (notes: readonly Note[]) => noteChains([...notes].sort((a, b) => cmp(a.start, b.start))).map((c) => [toFloat(c[0]!.start).toFixed(9), endOf(c.at(-1)!).toFixed(9), c[0]!.pitch, c[0]!.vol].join()).join(" ");
  const drums = new Set(song.players.filter((p) => profile.pitchlessInstruments.includes(p.instrument.canonical)).map((p) => p.id));
  // 음역 밖 음은 게임에서 같은 소리가 나는 옥타브로 적히므로 게임 글의 높이와 견준다
  const written = songForOutput(song, profile);
  return gameScores(song, chordsPerScore(song, profile)).every((score) =>
    score.texts.every((x) => {
      const track = written.tracks.find((t) => t.id === x.trackId)!;
      return drums.has(track.playerId) || key(parseMml(x.text, { lengths: profile.length }).notes.map((n, i) => ({ ...n, id: `${i}` }))) === key(track.notes);
    }),
  );
}

const SIZE = 2048;
const RATE = 22050;
/** 창을 씌운 스펙트럼 크기 */
function spectrum(x: Float32Array, from: number): Float64Array {
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    let j = 0;
    for (let b = 1, k = i; b < SIZE; b <<= 1, k >>= 1) j = (j << 1) | (k & 1);
    re[j] = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  }
  for (let len = 2; len <= SIZE; len <<= 1) {
    for (let k = 0; k < len / 2; k++) {
      const [c, s] = [Math.cos((-2 * Math.PI * k) / len), Math.sin((-2 * Math.PI * k) / len)];
      for (let i = k; i < SIZE; i += len) {
        const h = i + len / 2;
        const [a, b] = [re[h]! * c - im[h]! * s, re[h]! * s + im[h]! * c];
        re[h] = re[i]! - a;
        im[h] = im[i]! - b;
        re[i]! += a;
        im[i]! += b;
      }
    }
  }
  return Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.hypot(re[i]!, im[i]!));
}

interface BarSound {
  readonly chroma: number[];
  readonly db: number;
  readonly onset: number;
}

/** 마디마다 12음 에너지 분포, 음량, 시작음 세기 */
async function listen(whole: Song): Promise<BarSound[]> {
  // 기본 소리에 없는 악기(3MLE 프로그램 번호만 있는 것)는 피아노로 듣는다
  const song: Song = { ...whole, players: whole.players.map((p) => (p.instrument.canonical.includes(":") ? { ...p, instrument: { canonical: "piano" } } : p)) };
  const bytes = readFileSync(new URL("../public/sounds/binote-basic.sf3", import.meta.url));
  const soundBank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const registry = new SoundPackRegistry();
  const pack: LoadedPack = { id: "basic", bank: registry.add("basic", "binote-basic.sf3", soundBank).bank, soundBank };
  const { left, right } = await renderOffline(buildSchedule(song, MOBILE_PROFILE), registry, [pack], { sampleRate: RATE, tailSeconds: 0.5 });
  const mono = left.map((x, i) => (x + right[i]!) / 2);
  const seconds = tempoClock(song.tempo);
  const last = Math.max(...song.tracks.flatMap((t) => t.notes.map(endOf)));
  const out: BarSound[] = [];
  const name = Array.from({ length: SIZE / 2 }, (_, i) => (i < 6 ? -1 : (((Math.round(69 + 12 * Math.log2((i * RATE) / SIZE / 440)) % 12) + 12) % 12)));
  for (let bar = 0; ; bar++) {
    const [start, end] = barBounds(song.timeSig, bar);
    if (toFloat(start) >= last) return out;
    const [a, b] = [Math.floor(seconds(start) * RATE), Math.floor(seconds(end) * RATE)];
    const chroma = new Array<number>(12).fill(0);
    let onset = 0;
    let power = 0;
    for (let i = a; i < b; i++) power += (mono[i] ?? 0) ** 2;
    let was = spectrum(mono, a - SIZE / 2);
    for (let at = a; at < b; at += SIZE / 2) {
      const now = spectrum(mono, at);
      now.forEach((v, i) => {
        if (name[i]! >= 0) chroma[name[i]!]! += v * v;
        onset += Math.max(0, v - was[i]!);
      });
      was = now;
    }
    out.push({ chroma, db: 10 * Math.log10(power / (b - a) + 1e-9), onset });
  }
}

const mean = (x: readonly number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
const top5 = (x: readonly number[]) => [...x].sort((a, b) => a - b)[Math.floor(x.length * 0.95)] ?? 0;
function difference(a: readonly BarSound[], b: readonly BarSound[]) {
  const dot = (x: readonly number[], y: readonly number[]) => x.reduce((n, v, i) => n + v * y[i]!, 0);
  const chroma = a.map((x, i) => (dot(x.chroma, x.chroma) === 0 ? 0 : 1 - dot(x.chroma, b[i]!.chroma) / Math.sqrt(dot(x.chroma, x.chroma) * dot(b[i]!.chroma, b[i]!.chroma) || 1)));
  const db = a.map((x, i) => Math.abs(x.db - b[i]!.db));
  const onset = a.map((x, i) => (x.onset < 1e-6 ? 0 : Math.abs(x.onset - b[i]!.onset) / x.onset));
  return { chroma: [mean(chroma), top5(chroma)], db: [mean(db), top5(db)], onset: [mean(onset), top5(onset)] };
}

describe.skipIf(!file)("글자 수 조정하기 재기", () => {
  it("숫자 지표와 소리 차이", { timeout: 600_000 }, async () => {
    const bytes = readFileSync(file!);
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("euc-kr").decode(bytes);
    }
    const song = read3mle(text).song;
    const profile: GameProfile = { ...MOBILE_PROFILE, charLimitPerScore: limit };
    const front = profile.ensembleSeats?.firstMax;
    // 앞자리 지표는 조정하기 전에 하는 화음 분산이 옮긴 음을 빼고 본다
    const spread = distributeChords(song, profile, {}).song;
    const rows: unknown[] = [];
    const heard = await listen(song);
    for (const [way, options] of WAYS) {
      const started = Date.now();
      const r = fitTrim(song, profile, { weights: trimWeights(song), ...options });
      const seconds = (Date.now() - started) / 1000;
      const levels = r.levels.map((l) => ({ level: l.level, fits: l.fits, left: l.left, dropped: l.dropped.filter((d) => d.why !== "join").length, joined: l.dropped.filter((d) => d.why === "join").length, trimmed: l.trimmed.length, heavy: l.heavy.length }));
      const best = r.levels.find((l) => l.fits);
      if (best) expect(readsBack(best.song!, profile)).toBe(true);
      rows.push({ way, status: r.status, spread: r.spread, notes: r.notes, seconds, levels, ...(r.outer ? { outer: r.outer } : {}), ...(best ? { all: structure(song, best.song!, best.dropped), front: structure(spread, best.song!, best.dropped, front), sound: difference(heard, await listen(best.song!)) } : {}) });
    }
    const out = { song: basename(file!), limit, rows };
    if (process.env.MMLCE_TRIM_OUT) writeFileSync(process.env.MMLCE_TRIM_OUT, JSON.stringify(out, null, 1));
    else console.log(JSON.stringify(out, null, 1));
  });
});
