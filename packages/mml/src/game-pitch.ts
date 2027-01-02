import {
  add,
  cmp,
  eq,
  foldPitch,
  hasFixedPitch,
  heardPitch,
  instrumentInGame,
  isKit,
  isSilentPitch,
  joinsPitches,
  soundingRangeOf,
  writtenFor,
  type GameProfile,
  type Note,
} from "@mmlce/core";

/**
 * 한 게임에서 들리던 높이가 다른 게임에서도 나게 적을 음을 구한다. 다른 게임용으로 옮기기(game-move.ts)와
 * 다른 게임 곡에서 가져오는 음(이어 붙이기, 악구, 음 붙여넣기: carryNotes)이 같은 셈을 쓴다
 */

export type PitchMap = (pitch: number) => { readonly pitch: number; readonly octaves: number; readonly sounding: boolean; readonly other: boolean };

/** 악기 하나를 다른 게임의 악기로 옮길 때 음마다 적을 자리 */
export function pitchMap(from: GameProfile, to: GameProfile, was: string, now: string, octave: number): PitchMap {
  const range = soundingRangeOf(to, now);
  const own = (profile: GameProfile, id: string, p: number) => profile.pitchedKeys?.[id]?.includes(p) ?? false;
  const shift = writtenShift(from, to, was, now, octave);
  const memo = new Map<number, ReturnType<PitchMap>>();
  return (pitch) => {
    const hit = memo.get(pitch);
    if (hit) return hit;
    const map = (): ReturnType<PitchMap> => {
      const heard = heardPitch(from, was, pitch);
      const same = { pitch, octaves: 0, sounding: heard === undefined && !isSilentPitch(pitch, range), other: false };
      // 원래 소리가 없던 음은 옮기지 않는다
      if (heard === undefined) return same;
      if (hasFixedPitch(from, was) || hasFixedPitch(to, now)) {
        // 드럼 부위는 음이 곧 소리다. 높이가 없는 타악기는 소리가 나고 다른 소리가 아닌 자리면 그대로 둔다
        const gone = isKit(was) !== isKit(now) || own(from, was, pitch) !== own(to, now, pitch);
        if (isSilentPitch(pitch, range) || own(to, now, pitch) && !own(from, was, pitch)) return { ...same, pitch: to.percussionPitch };
        return { ...same, other: gone && own(from, was, pitch) };
      }
      const w = writtenFor(to, now, heard + 12 * octave, pitch + shift);
      return w ? { ...same, ...w } : same;
    };
    const out = map();
    memo.set(pitch, out);
    return out;
  };
}

/** 적는 음이 옮겨지는 반음 수 (음역 안의 음) */
export function writtenShift(from: GameProfile, to: GameProfile, was: string, now: string, octave: number): number {
  if (hasFixedPitch(from, was) || hasFixedPitch(to, now)) return 0;
  return 12 * (octave + (from.soundingOctave[was] ?? 0) - (to.soundingOctave[now] ?? 0));
}

const tiedTo = (prev: Note | undefined, n: Note): boolean => prev !== undefined && prev.tie === "next" && eq(add(prev.start, prev.dur), n.start);

/**
 * &로 이은 음이 이 게임에서 다시 치지 않고 이어지는지 (재생의 buildSchedule과 같은 규칙). 슬러가 먹는 게임도 접은 높이가
 * 사슬 첫 음(head)에서 tieBendLimit보다 멀면 새로 치고, 슬러가 없는 게임은 바로 앞 음과 적은 높이가 같을 때만 잇는다
 */
function joiner(profile: GameProfile, instrument: string): (head: number, prev: number, pitch: number) => boolean {
  if (!joinsPitches(profile)) return (_, prev, pitch) => prev === pitch;
  const range = soundingRangeOf(profile, instrument);
  return (head, _, pitch) => Math.abs(foldPitch(pitch, range) - foldPitch(head, range)) <= profile.tieBendLimit;
}

/**
 * 한 줄의 음을 옮긴다. 높이만 바꾸면 두 게임이 &를 다르게 들려주는 자리에서 세기나 친 횟수가 달라지므로 함께 맞춘다:
 * - 이어지던 음을 새 게임이 다시 치면, 그 음에 지금까지 들리던 볼륨을 적는다 (앞 음의 볼륨으로 울리고 있었다)
 * - 같은 높이로 이어지던 두 음은 새 게임에서도 같은 자리에 적는다
 * - 다시 치던 음을 새 게임이 이으면: 두 음의 볼륨이 같고 높이가 다르면 &를 두고(슬러로 다시 이어진다), 아니면 &를 푼다
 */
export function moveNotes(notes: readonly Note[], map: PitchMap, from: GameProfile, to: GameProfile, was: string, now: string): { notes: Note[]; untied: number } {
  const order = notes.map((_, k) => k).sort((a, b) => cmp(notes[a]!.start, notes[b]!.start));
  const out = [...notes];
  const blank = (profile: GameProfile, id: string) => profile.pitchlessInstruments.includes(id);
  const joinedIn = joiner(from, was);
  const joinsIn = joiner(to, now);
  let untied = 0;
  /** 원래 게임에서 울리는 사슬의 첫 음 높이와 볼륨, 새 게임에서 울리는 사슬의 첫 음 높이 */
  let head = 0;
  let vol = 0;
  let newHead = 0;
  order.forEach((k, i) => {
    const n = notes[k]!;
    const at = order[i - 1];
    const prev = at === undefined ? undefined : notes[at]!;
    const tied = tiedTo(prev, n);
    const wasJoined = tied && joinedIn(head, prev!.pitch, n.pitch);
    /** 앞 음까지 들리던 볼륨 */
    const heardVol = vol;
    if (!wasJoined) {
      head = n.pitch;
      vol = n.vol;
    }
    let { pitch } = map(n.pitch);
    const lab = n.lab?.kind === "harmonic" ? { ...n.lab, pitch: map(n.lab.pitch).pitch } : n.lab;
    if (wasJoined && pitch !== out[at!]!.pitch && (blank(from, was) || heardPitch(from, was, n.pitch) === heardPitch(from, was, prev!.pitch))) pitch = out[at!]!.pitch;
    let isJoined = tied && joinsIn(newHead, out[at!]!.pitch, pitch);
    const next: Note = { ...n, pitch, ...(lab ? { lab } : {}), ...(wasJoined && !isJoined ? { vol } : {}) };
    if (tied && !wasJoined && isJoined && (pitch === out[at!]!.pitch || blank(to, now) || heardPitch(to, now, pitch) === heardPitch(to, now, out[at!]!.pitch) || n.vol !== heardVol)) {
      out[at!] = { ...out[at!]!, tie: "none" };
      untied++;
      isJoined = false;
    }
    if (!isJoined) newHead = pitch;
    out[k] = sameNote(n, next) ? n : next;
  });
  return { notes: out.every((n, k) => n === notes[k]) ? (notes as Note[]) : out, untied };
}

const labPitch = (n: Note) => (n.lab?.kind === "harmonic" ? n.lab.pitch : undefined);
export const sameNote = (a: Note, b: Note) => a.pitch === b.pitch && a.vol === b.vol && a.tie === b.tie && a.tabString === b.tabString && labPitch(a) === labPitch(b);

/** 다른 게임 곡에서 가져온 음 */
export interface CarriedNotes {
  readonly notes: readonly Note[];
  /** 같은 높이를 낼 수 없어 옥타브가 달라지는 음 수 */
  readonly octaves: number;
}

/**
 * from 게임의 was 악기로 적은 한 줄의 음을 to 게임의 now 악기 트랙에 넣을 음으로 바꾼다. 들리던 높이를 지키고, 높이가 바뀐 음은 타브 줄을 뗀다.
 * 같은 게임이면 그대로다 (한 게임 안에서 악기가 다른 트랙에 붙일 때는 적은 높이를 지킨다).
 * 어느 한쪽 게임에 없는 악기, 가락과 타악기 사이, 드럼이 아닌 악기에서 드럼으로 갈 때도 맞출 높이가 없어 적은 그대로 둔다
 */
export function carryNotes(notes: readonly Note[], from: GameProfile, to: GameProfile, was: string, now: string): CarriedNotes {
  if (from.id === to.id || notes.length === 0) return { notes, octaves: 0 };
  if (!instrumentInGame(from, was) || !instrumentInGame(to, now)) return { notes, octaves: 0 };
  if (hasFixedPitch(from, was) !== hasFixedPitch(to, now) || (isKit(now) && !isKit(was))) return { notes, octaves: 0 };
  const map = pitchMap(from, to, was, now, 0);
  const moved = moveNotes(notes, map, from, to, was, now).notes.map((n, k) => {
    if (n.tabString === undefined || n.pitch === notes[k]!.pitch) return n;
    const { tabString: _s, ...rest } = n;
    return rest;
  });
  return { notes: moved, octaves: notes.filter((n) => map(n.pitch).octaves !== 0).length };
}
