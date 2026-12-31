import { cmp, hasFixedPitch, isOutOfRange, soundingRangeOf, transposeNotes, type Command, type GameProfile, type Note, type Rat, type Song, type Track } from "@mmlce/core";
import { instrumentResolver } from "./chains.js";
import { restoreSong } from "./edit.js";
import { verifyPlan } from "./plan-verify.js";
import { PlanGate, rewriteTracks } from "./plan-gate.js";
import { placesIn, type VoiceDropOptions, type VoicePlace } from "./voice-limit.js";
import { TOLERANCE, trackSounds, zonesFrom, type TrackSounds } from "./voice-zones.js";
import { voiceSpot } from "./voice-fix.js";
import { compareRisk, riskOf } from "./voice-risk.js";

/**
 * 트랙 하나를 한 옥타브 옮기면 연주 누락음이 얼마나 줄어드는지 미리 센다. 높이가 달라지면 샘플 구간이 달라져 자리를 나눠 쓰지 않는다.
 * 소리가 바뀌는 고침이라 세어 보이기만 하고, 옮기는 것은 사용자가 정한다
 */
export interface OctaveShift {
  readonly trackId: string;
  /** 12 또는 -12 */
  readonly semitones: number;
  /** 옮길 음 수 */
  readonly notes: number;
  /** 빠질 음 수 */
  readonly drops: { readonly before: number; readonly after: number };
  /** 아슬아슬한 자리 수 */
  readonly near: { readonly before: number; readonly after: number };
  /** 옮기면 새로 음역을 벗어나는 음 */
  readonly outside: number;
  /** 옮기면 새로 넘치는 자리 */
  readonly added: number;
  /** 옮긴 음이 울리는 동안, 옮긴 높이(가장 낮은 음부터 가장 높은 음)에서 이미 소리를 내는 같은 악기 트랙과 그 음 수 (많은 순) */
  readonly company: readonly { readonly trackId: string; readonly notes: number }[];
}

export interface OctaveOptions extends VoiceDropOptions {
  readonly melody?: ReadonlySet<string>;
  readonly locked?: ReadonlySet<string>;
  /** 옮길 음의 범위 */
  readonly within?: (trackId: string, at: Rat) => boolean;
}

/** 범위 안의 음을 옮긴 음 목록. &로 이은 음은 첫 음이 범위 안이면 함께 옮긴다. MIDI 범위를 벗어나거나 옮길 음이 없으면 없음 */
export function octaveNotes(track: Track, semitones: number, within?: OctaveOptions["within"]): Note[] | undefined {
  const notes = [...track.notes].sort((a, b) => cmp(a.start, b.start));
  let on = false;
  const picked = notes.filter((n, k) => {
    if (k === 0 || notes[k - 1]!.tie !== "next") on = !within || within(track.id, n.start);
    return on;
  });
  if (picked.length === 0) return undefined;
  const moved = transposeNotes(picked, semitones);
  if (!moved) return undefined;
  const byId = new Map(moved.map((n) => [n.id, n]));
  return track.notes.map((n) => byId.get(n.id) ?? n);
}

const dropsIn = (places: readonly VoicePlace[]) => places.reduce((n, p) => n + (p.level === "drop" ? p.count : 0), 0);
const nearIn = (places: readonly VoicePlace[]) => places.filter((p) => p.level === "near").length;

/** 옮긴 음이 울리는 동안 그 높이대에서 소리를 내는 같은 악기의 다른 트랙 */
function companyOf(tracks: readonly TrackSounds[], moved: TrackSounds, ids: ReadonlySet<string>): OctaveShift["company"] {
  const mine = moved.sounds.filter((s) => ids.has(s.note.noteId));
  const low = mine.reduce((m, s) => Math.min(m, s.note.pitch), Infinity);
  const high = mine.reduce((m, s) => Math.max(m, s.note.pitch), -Infinity);
  return tracks
    .filter((t) => t.trackId !== moved.trackId && t.instrument === moved.instrument)
    .map((t) => {
      let from = 0;
      const notes = t.sounds.filter((s) => {
        if (s.note.pitch < low || s.note.pitch > high) return false;
        while (from < mine.length && mine[from]!.end <= s.at + TOLERANCE) from++;
        return from < mine.length && mine[from]!.at < s.end - TOLERANCE;
      }).length;
      return { trackId: t.trackId, notes };
    })
    .filter((x) => x.notes > 0)
    .sort((a, b) => b.notes - a.notes);
}

/** 옮기면 빠질 음이 줄거나, 빠질 음은 그대로이고 아슬아슬한 자리가 주는 트랙 (많이 주는 순). 주선율이 더 빠지게 되는 옮기기는 넣지 않는다. 트랙마다 올리기와 내리기 가운데 나은 쪽 */
export function octaveShifts(song: Song, profile: GameProfile, options: OctaveOptions = {}): OctaveShift[] {
  const rule = profile.voiceLimit;
  if (!rule) return [];
  const tracks = trackSounds(song, profile, options);
  const now = placesIn(zonesFrom(tracks, profile), rule);
  if (now.length === 0) return [];
  const was = new Set(now.filter((p) => p.level === "drop").map(voiceSpot));
  const drops = dropsIn(now);
  const near = nearIn(now);
  const melody = options.melody ?? new Set<string>();
  const { names } = new PlanGate(song, profile, options);
  const risk = riskOf(now, names);
  const instrumentOf = instrumentResolver(song, options);
  // 넘치거나 꽉 찬 자리에 있는 트랙만 옮겨 본다
  const busy = new Set(now.flatMap((p) => [...p.held, ...p.notes].map((n) => n.trackId)));
  const out: OctaveShift[] = [];
  for (const track of song.tracks) {
    if (!busy.has(track.id) || melody.has(track.id) || options.locked?.has(track.id)) continue;
    const instrument = instrumentOf(track);
    if (hasFixedPitch(profile, instrument)) continue;
    const range = soundingRangeOf(profile, instrument);
    let best: OctaveShift | undefined;
    for (const semitones of [-12, 12]) {
      const notes = octaveNotes(track, semitones, options.within);
      if (!notes) continue;
      const changed = new Set(notes.filter((n, k) => n !== track.notes[k]).map((n) => n.id));
      const [moved] = trackSounds(song, profile, options, { trackId: track.id, notes });
      if (!moved) continue;
      const places = placesIn(zonesFrom(tracks.map((t) => (t.trackId === track.id ? moved : t)), profile), rule);
      if (compareRisk(risk, riskOf(places, names), "octave")) continue;
      const shift: OctaveShift = {
        trackId: track.id,
        semitones,
        notes: changed.size,
        drops: { before: drops, after: dropsIn(places) },
        near: { before: near, after: nearIn(places) },
        outside: notes.filter((n, k) => changed.has(n.id) && isOutOfRange(n.pitch, range) && !isOutOfRange(track.notes[k]!.pitch, range)).length,
        added: places.filter((p) => p.level === "drop" && !was.has(voiceSpot(p))).length,
        company: companyOf(tracks, moved, changed),
      };
      if (!best || shift.drops.after < best.drops.after || (shift.drops.after === best.drops.after && shift.near.after < best.near.after)) best = shift;
    }
    if (best && (best.drops.after < drops || (best.drops.after === drops && best.near.after < near))) out.push(best);
  }
  return out.sort((a, b) => a.drops.after - b.drops.after || a.near.after - b.near.after);
}

/** 트랙 하나를 옮기는 명령. 옮길 수 없는 곡에서는 아무것도 바꾸지 않는다 */
export function octaveCommand(before: Song, after: Song, replan: (song: Song) => Song | undefined, label = "한 옥타브 옮기기"): Command {
  return { label, apply: (song) => (song === before ? after : (replan(song) ?? song)), invert: (was) => restoreSong(was) };
}

/** 트랙 하나를 옮긴 곡. 옮길 음이 없거나 관문이 받아들이지 않으면 없음 (주선율이 더 빠지게 되거나, 잠갔거나, 범위 밖의 음이 바뀜) */
export function octaveSong(song: Song, profile: GameProfile, shift: Pick<OctaveShift, "trackId" | "semitones">, options: OctaveOptions = {}): Song | undefined {
  const track = song.tracks.find((t) => t.id === shift.trackId);
  const notes = track && octaveNotes(track, shift.semitones, options.within);
  if (!notes) return undefined;
  const gate = new PlanGate(song, profile, options);
  const { song: next, fault } = gate.check(rewriteTracks(song, profile, [{ trackId: shift.trackId, notes }]), { kind: "octave" });
  if (fault || next === song) return undefined;
  const { canonicalOf, locked, within, melody } = options;
  return verifyPlan({ before: song, after: next, profile, canonicalOf, edits: new Set(["octave"]), locked, within, melody, sizesOf: (s) => gate.measure(s) }).length > 0 ? undefined : next;
}
