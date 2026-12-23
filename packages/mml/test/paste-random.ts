import { add, barBounds, emptySong, songProfile, normalizeTempo, rat, type Marker, type Note, type Song, type TimeSigEvent, type Track } from "@mmlce/core";
import { autoMapTracks, barsSpan, parseTrackText, scoreEnd, type PasteAtOptions, type PasteTarget } from "../src/index.js";

/** 씨앗으로 돌리는 작은 난수 (mulberry32). 시험이 실패하면 씨앗으로 같은 곡을 다시 만든다 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
export const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

const METERS = [
  { beats: 4, unit: 4 },
  { beats: 3, unit: 4 },
  { beats: 6, unit: 8 },
  { beats: 2, unit: 4 },
];
const PITCHES = ["c", "d", "e", "f", "g", "a", "b", "c+", "f+"];
const INSTRUMENTS = ["piano", "lute", "flute", "guitar"];

/** 트랙 글 하나: 4분·8분·16분·셋잇단·점음표, 마디선을 넘는 긴 음, &로 이은 음, 쉼표, v */
function trackText(r: () => number, bars: number): string {
  let out = `o${int(r, 3, 5)}`;
  // 대략 bars 마디 안 (4/4 기준 길이로 센다)
  let left = bars * (0.4 + r() * 0.7);
  while (left > 0) {
    const k = r();
    if (k < 0.08) out += `v${int(r, 4, 15)}`;
    if (k < 0.15) {
      out += `r${pick(r, ["4", "8", "2"])}`;
      left -= 0.25;
      continue;
    }
    const p = pick(r, PITCHES);
    if (k < 0.25) {
      // 셋잇단
      out += `${p}12${pick(r, PITCHES)}12${pick(r, PITCHES)}12`;
      left -= 0.25;
    } else if (k < 0.32) {
      out += `${p}1.`;
      left -= 1.5;
    } else if (k < 0.42) {
      // 가끔 사슬 가운데 v를 바꾼다 (뒤 음 v는 울리지 않는다: 사슬이 끊기면 첫 음 v를 지켜야 한다)
      out += r() < 0.3 ? `${p}4&v${int(r, 3, 14)}${p}8` : `${p}4&${p}8`;
      left -= 0.375;
    } else {
      const len = pick(r, ["4", "8", "16", "4.", "8.", "2"]);
      out += `${p}${len}`;
      left -= len === "2" ? 0.5 : len.startsWith("4") ? 0.3 : 0.12;
    }
  }
  return out;
}

/**
 * 무작위 곡: 악보 1-3개, 트랙 1-6개. 트랙 세 개 중 하나쯤은 원문과 끝 쉼표(r1t120)를 두고, 그중 일부는 끝 쉼표 사이 템포.
 * 박자 4/4·3/4·6/8·2/4 바뀜, 템포·조표 변화, 마커와 범위 메모, 만든 기록이 있는 음. prefix: id 앞에 붙일 글 (원본 곡)
 */
export function randomSong(seed: number, prefix = "", profileId = "mobile"): Song {
  const r = rng(seed);
  const lengths = songProfile({ meta: { profileId } }).length;
  const bars = int(r, 2, 7);
  // 박자: 마디마다 가끔 바뀐다 (바뀌는 자리는 앞 박자의 마디선)
  const timeSig: TimeSigEvent[] = [];
  let pos = rat(0);
  let meter = pick(r, METERS);
  timeSig.push({ at: pos, ...meter });
  for (let b = 0; b < bars + 4; b++) {
    if (b > 0 && r() < 0.15) {
      meter = pick(r, METERS);
      if (timeSig[timeSig.length - 1]!.beats !== meter.beats || timeSig[timeSig.length - 1]!.unit !== meter.unit) timeSig.push({ at: pos, ...meter });
    }
    pos = add(pos, rat(meter.beats, meter.unit));
  }
  const scoreCount = int(r, 1, 3);
  const players = Array.from({ length: scoreCount }, (_, k) => ({ id: `${prefix}p${k + 1}`, name: `s${k + 1}`, instrument: { canonical: pick(r, INSTRUMENTS) } }));
  const tracks: Track[] = [];
  let k = 0;
  let madeOn = false;
  for (const p of players) {
    const count = int(r, 1, Math.max(1, Math.min(3, 6 - tracks.length - (scoreCount - players.indexOf(p) - 1))));
    for (let i = 0; i < count && tracks.length < 6; i++) {
      const id = `${prefix}t${++k}`;
      let text = trackText(r, bars);
      if (r() < 0.25) text = `t${pick(r, [80, 100, 140, 150])}` + text;
      const keepText = r() < 0.4;
      if (keepText) {
        // 끝 쉼표: r1t120, 일부는 끝 쉼표 사이 템포 (t60c4t80r4r4 꼴)
        text += r() < 0.4 ? `r4t${pick(r, [70, 90])}r${pick(r, ["2", "1"])}t120` : `r${pick(r, ["1", "2", "4"])}t120`;
      }
      const parsed = parseTrackText(id, { text }, lengths);
      let notes: Note[] = parsed.notes.map((n, j) => ({ ...n, id: `${prefix}n${k}_${j}` }));
      if (!madeOn && notes.length > 3 && r() < 0.3) {
        madeOn = true;
        notes = notes.map((n, j) => (j >= 1 && j <= 2 ? { ...n, made: `${prefix}mk1` } : n));
      }
      tracks.push({
        id,
        playerId: p.id,
        name: `${p.name}-${i + 1}`,
        color: "",
        role: "free",
        mute: false,
        solo: false,
        notes,
        spelling: {},
        ...(keepText ? { mml: { text } } : {}),
        tempoSource: parsed.tempo,
      } as Track & { tempoSource: unknown });
    }
  }
  const tempo = normalizeTempo(tracks.flatMap((t) => (t as Track & { tempoSource: never[] }).tempoSource));
  const clean = tracks.map((t) => {
    const { tempoSource: _x, ...rest } = t as Track & { tempoSource: unknown };
    return rest as Track;
  });
  const barAt = (b: number) => barBounds(timeSig, b)[0];
  const markers: Marker[] = [];
  const markerCount = int(r, 0, 3);
  for (let m = 0; m < markerCount; m++) {
    const at = add(barAt(int(r, 1, bars)), pick(r, [rat(0), rat(1, 4), rat(1, 8)]));
    const range = r() < 0.5;
    markers.push({ id: `${prefix}m${m + 1}`, at, label: `M${m}`, ...(range ? { kind: "memo" as const, end: add(at, pick(r, [rat(1, 2), rat(1), rat(5, 4), rat(3)])) } : {}) });
  }
  const keys = r() < 0.3 ? [{ at: barAt(int(r, 1, bars)), fifths: int(r, -3, 4) }] : undefined;
  const base = emptySong({ title: "", author: "", profileId });
  const madeTrack = clean.find((t) => t.notes.some((n) => n.made));
  return {
    ...base,
    tempo,
    timeSig,
    markers,
    players,
    tracks: clean,
    ...(keys ? { keys } : {}),
    ...(madeTrack ? { made: [{ id: `${prefix}mk1`, tool: "trill", trackIds: [madeTrack.id], options: {}, picked: [], before: [], after: [] } as never] } : {}),
  };
}

export function randomOptions(seed: number, song: Song, source: Song): PasteAtOptions {
  const r = rng(seed * 7919 + 17);
  const songBars = barsOf(song);
  const srcBars = barsOf(source);
  const a = int(r, 1, songBars + 2);
  const from = int(r, 1, srcBars);
  const to = int(r, from, Math.min(srcBars, from + 2));
  const [at] = barsSpan(song.timeSig, a, a);
  const [s, e] = barsSpan(source.timeSig, from, to);
  const map = autoMapTracks(song, source, s, e);
  // 가끔 맞춤을 흔든다
  for (const t of source.tracks) {
    if (r() > 0.3) continue;
    const kind = pick(r, ["skip", "newTrack", "newScore", "track"] as const);
    let to: PasteTarget;
    if (kind === "track") to = { kind, trackId: pick(r, song.tracks).id };
    else if (kind === "newTrack") to = { kind, playerId: pick(r, song.players).id };
    else to = { kind };
    map.set(t.id, to);
  }
  return { at, from: s, to: e, mode: r() < 0.5 ? "insert" : "overwrite", map, tempo: r() < 0.7, markers: r() < 0.7 };
}

/** 곡 끝(끝 쉼표 포함)까지 마디 수 */
export function barsOf(song: Song): number {
  const end = scoreEnd(song.tracks);
  let b = 1;
  while (barBounds(song.timeSig, b)[1].n / barBounds(song.timeSig, b)[1].d < end.n / end.d) b++;
  return b;
}

