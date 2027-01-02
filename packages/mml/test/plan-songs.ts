import { emptySong, rat, songProfile, MOBILE_PROFILE, PC_PROFILE, type GameProfile, type Player, type Rat, type Song, type Track } from "@mmlce/core";
import { measureTracks, type FitPlanCut, type VoiceFixWay } from "../src/index.js";
import { int, pick, rng } from "./paste-random.js";
import { player, track } from "./voice-songs.js";

/**
 * 계획의 조건(verifyPlan)을 보는 무작위 곡. crowded에 없던 조합을 넣는다: 타악기 악보, 끝나는 자리가 다른 악보, 음소거와 솔로와 볼륨이 다른 트랙, 잠근 트랙,
 * 이름이 다른 악기를 같은 소리로 묶는 사운드팩, 겹쳐 친 긴 음, 마디 중간의 박자 변경, 마비노기(PC) 규칙
 */
export interface PlanCase {
  readonly seed: number;
  readonly song: Song;
  readonly profile: GameProfile;
  readonly locked: ReadonlySet<string>;
  readonly melody: ReadonlySet<string>;
  readonly support: ReadonlySet<string>;
  readonly canonicalOf?: (instrument: string) => string | undefined;
  readonly spans?: readonly (readonly [Rat, Rat])[];
  readonly near: boolean;
  readonly way: VoiceFixWay;
  readonly distribute: boolean;
  readonly target: number;
  readonly cut: FitPlanCut;
  readonly voices: boolean;
  readonly limit: number;
}

const TONES = ["d", "e", "f", "g", "a"];

function line(r: () => number, bars: number): string[] {
  let left = bars;
  const out: string[] = [];
  while (left > 0) {
    const p = pick(r, TONES);
    const k = r();
    const [text, len]: [string, number] =
      k < 0.15 ? [`${p}12${p}12${pick(r, TONES)}12`, 1 / 4] : k < 0.28 ? [`${p}8&${p}16`, 3 / 16] : k < 0.34 ? [`${p}8&${pick(r, TONES)}8`, 1 / 4] : k < 0.44 ? ["r8", 1 / 8] : k < 0.68 ? [`${p}16`, 1 / 16] : k < 0.86 ? [`${p}8`, 1 / 8] : k < 0.95 ? [`${p}2`, 1 / 2] : [`${p}1`, 1];
    out.push(text);
    left -= len;
  }
  return out;
}

export function planCase(seed: number): PlanCase {
  const r = rng(seed * 7919 + 13);
  const pc = r() < 0.12;
  const bars = int(r, 2, 4);
  const players: Player[] = Array.from({ length: int(r, 2, 4) }, (_, k) => player(`p${k + 1}`, pick(r, ["violin", "violin", "violin", "violin", "piano", "lute"])));
  const lines = Array.from({ length: 3 }, () => line(r, bars));
  const tracks: Track[] = players.flatMap((p, i) =>
    Array.from({ length: int(r, 2, 5) }, (_, j) => {
      const id = `t${i}${j}`;
      if (r() < 0.1) return track(id, p.id, "");
      const own = pick(r, lines);
      // 악보마다 끝이 다르게, 가끔 앞부분만 친다
      const body = own.slice(0, r() < 0.2 ? int(r, 3, own.length) : own.length).map((x) => (r() < 0.25 ? `v${pick(r, [0, 4, 8, 12, 15])}${x}` : x)).join("");
      const t = track(id, p.id, `${pick(r, ["", "", "", "r64", "r32"])}o${pick(r, [5, 5, 5, 4])}${body}${r() < 0.25 ? "r4" : ""}`, {
        ...(r() < 0.08 ? { mute: true } : {}),
        ...(r() < 0.04 ? { solo: true } : {}),
        ...(r() < 0.12 ? { mix: { volume: pick(r, [0, 60, 100]) } } : {}),
      } as Partial<Track>);
      return r() < 0.2 ? { ...t, notes: t.notes.map((n, k) => (k === 4 || k === 5 ? { ...n, made: `mk${id}` } : n)) } : t;
    }),
  );
  if (r() < 0.3) {
    players.push(player("pd", "bass-drum"));
    for (let j = 0; j < int(r, 1, 2); j++) tracks.push(track(`d${j}`, "pd", `o4${Array.from({ length: int(r, 4, 4 * bars) }, () => pick(r, ["c4", "c8c8", "r4", "c8r8"])).join("")}`));
  }
  const meter = r() < 0.3 ? [{ at: rat(0), beats: 4, unit: 4 }, { at: rat(3, 2), beats: 3, unit: 4 }] : undefined;
  const base = emptySong({ title: "", author: "", profileId: pc ? "pc" : "mobile" });
  const song: Song = {
    ...base,
    players,
    tracks,
    tempo: [{ at: rat(0), bpm: pick(r, [100, 120, 146]) }, ...(r() < 0.6 ? [{ at: pick(r, [rat(1), rat(3, 2), rat(2)]), bpm: pick(r, [90, 133, 180]) }] : [])],
    ...(meter ? { timeSig: meter } : {}),
  };
  const limit = pick(r, [50, 70, 110, 200, 2400, 2400, 2400]);
  const some = (chance: number) => new Set(tracks.filter(() => r() < chance).map((t) => t.id));
  const from = int(r, 0, bars - 1);
  return {
    seed,
    song,
    profile: { ...(pc ? PC_PROFILE : MOBILE_PROFILE), ...(pc ? {} : { charLimitPerScore: limit }) },
    locked: r() < 0.3 ? some(0.2) : new Set(),
    melody: r() < 0.9 && tracks.length > 0 ? new Set([pick(r, tracks).id]) : new Set(),
    support: r() < 0.3 ? some(0.2) : new Set(),
    ...(r() < 0.35 ? { canonicalOf: (x: string) => (x === "lute" || x === "piano" ? "violin" : x) } : {}),
    ...(r() < 0.3 ? { spans: [[rat(from), rat(from + 1)] as const] } : {}),
    near: r() < 0.5,
    way: r() < 0.5 ? "less" : "safe",
    distribute: r() < 0.5,
    target: int(r, 3, 24),
    cut: pick(r, ["none", "double", "inner"] as const),
    voices: r() < 0.75,
    limit,
  };
}

/** 글자 수와 트랙 수가 함께 빠듯한 곡: 한도는 가장 긴 트랙에 0~7자만 남기고, 목표는 음이 있는 트랙 수, 악보마다 빈 트랙이 하나 있다. 누락음은 늘 켠다. short면 한도를 1~12자 더 줄여 처음부터 넘친 곡이다 */
export function tightCase(seed: number, from: Song = planCase(seed).song, short = false): PlanCase {
  const r = rng(seed * 104729 + 7);
  const c = planCase(seed);
  const song: Song = { ...from, meta: { ...from.meta, profileId: "mobile" }, tracks: from.players.flatMap((p) => [...from.tracks.filter((t) => t.playerId === p.id && t.notes.length > 0), track(`free-${p.id}`, p.id, "")]) };
  const limit = Math.max(...[...measureTracks(song, MOBILE_PROFILE).values()].map((m) => m.chars)) + (short ? -int(r, 1, 12) : int(r, 0, 7));
  const filled = song.tracks.filter((t) => t.notes.length > 0);
  return { ...c, song, limit, profile: { ...MOBILE_PROFILE, charLimitPerScore: limit }, locked: new Set(), support: new Set(), melody: new Set([pick(r, filled).id]), target: filled.length, voices: true };
}

export const caseText = (c: PlanCase) => `${c.seed} (${songProfile(c.song).id ?? ""} ${c.song.tracks.length}트랙, 한도 ${c.limit}, 목표 ${c.target}, ${c.cut}, 정도 ${c.near ? 2 : 1} ${c.way}${c.voices ? "" : ", 누락음 끔"})`;
