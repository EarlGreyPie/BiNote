import { soundedSong, cmp, foldPitch, isSilentPitch, soundingRangeOf, trackInstrument, type GameProfile, type Note, type PitchRange, type Song, type Track } from "@mmlce/core";
import { continues } from "./compare.js";
import { mmlPitchRange } from "./printer.js";

/**
 * 게임에 넣을 글을 쓸 때만: 높이를 바꿔도 같은 소리인 악기(profile.pitchlessInstruments, 큰북·심벌즈) 트랙의 음을
 * 모두 한 높이(profile.percussionPitch, o4c)로 바꾼 곡. o4는 기본 옥타브라 o·<·> 명령과 +·-가 모두 빠져 글자가 준다.
 * 소리가 나지 않는 음(isSilentPitch, PC)은 그대로 둔다: 한 높이로 모으면 없던 소리가 난다.
 * 편집 중인 곡·저장 파일(.mme·3MLE)은 바꾸지 않는다 (게임에 넣기·MML로 내보내기·악보책 나누기에만 쓴다).
 * 바꿀 트랙이 없으면 받은 곡 그대로, 있으면 바꾼 트랙만 새 객체다. 같은 트랙은 같은 새 트랙을 돌려준다
 * (게임 글 캐시가 트랙 객체로 찾으므로 부를 때마다 새로 만들면 다시 쓰기를 거듭한다)
 */
export function pitchlessForOutput(song: Song, profile: GameProfile): Song {
  const list = profile.pitchlessInstruments;
  if (list.length === 0) return song;
  const pitch = profile.percussionPitch;
  let changed = false;
  const tracks = song.tracks.map((t) => {
    const { canonical } = trackInstrument(song, t);
    if (!list.includes(canonical)) return t;
    const pitched = profile.pitchedKeys?.[canonical] ?? [];
    const range = soundingRangeOf(profile, canonical);
    const keep = (n: Note) => n.pitch === pitch || pitched.includes(n.pitch) || isSilentPitch(n.pitch, range);
    if (t.notes.every(keep)) return t;
    const key = `${pitch}|${pitched.join()}|${rangeKey(range)}`;
    const hit = memo.get(t);
    if (hit && hit.key === key) {
      changed = true;
      return hit.track;
    }
    const track: Track = { ...t, notes: t.notes.map((n) => (keep(n) ? n : { ...n, pitch })) };
    memo.set(t, { key, track });
    changed = true;
    return track;
  });
  return changed ? { ...song, tracks } : song;
}

const memo = new WeakMap<Track, { key: string; track: Track }>();

/** 게임마다 다른 음역을 캐시 열쇠로 */
const rangeKey = (r: PitchRange) => `${r.low}-${r.high}|${r.keys ? `${r.keys.low}-${r.keys.high}` : ""}|${r.gaps?.join() ?? ""}`;

/**
 * 게임에 넣을 글을 쓸 때만: MML로 적을 수 없는 높이(o0c-보다 낮거나 o9b+보다 높은 음)를, 게임에서 같은 높이로 나는 옥타브로 바꾼 곡.
 * 게임은 음역 밖 음을 옥타브째 접어 내므로(foldPitch) 접은 높이가 같은 옥타브 가운데 원래에 가장 가까운 것을 쓴다:
 * 곧바로 나는 옥타브로 적으면 앞뒤 낮은 음과 멀어져 옥타브 명령이 늘어난다 (Count on Me 6번 트랙 1664자, 가까운 옥타브면 1472자).
 * 바꾸지 않으면 그 음 하나 때문에 트랙 전체를 줄이지 못하고 화면의 글 그대로 내보내며 그 트랙에 맡긴 템포도 빠진다.
 * &로 이은 음은 함께 옮긴다: 하나만 옮기면 두 음 사이가 벌어져 이어지지 않는다. 함께 옮길 옥타브가 없으면 나는 높이로 적는다.
 * 소리가 나지 않는 음(PC)은 옥타브를 옮기면 소리가 날 수 있어, 적을 수 있으면서 소리 나지 않는 가장 가까운 높이로 적는다.
 * 적을 수 있는 음은 악기 음역 밖이어도 그대로 둔다. 편집 중인 곡·저장 파일은 바꾸지 않는다. 바꿀 트랙이 없으면 받은 곡 그대로고,
 * 같은 트랙은 같은 새 트랙을 돌려준다 (pitchlessForOutput과 같은 까닭)
 */
export function foldedForOutput(song: Song, profile: GameProfile): Song {
  const writable = mmlPitchRange(profile.octave);
  const outside = (n: Note) => n.pitch < writable.low || n.pitch > writable.high;
  let changed = false;
  const tracks = song.tracks.map((t) => {
    if (!t.notes.some(outside)) return t;
    changed = true;
    const range = soundingRangeOf(profile, trackInstrument(song, t).canonical);
    const key = `${writable.low}-${writable.high}|${rangeKey(range)}`;
    const hit = foldMemo.get(t);
    if (hit && hit.key === key) return hit.track;
    const notes: Note[] = [];
    let chain: Note[] = [];
    const close = () => {
      if (chain.some(outside)) chain = heardAlike(chain, range, writable);
      notes.push(...chain);
      chain = [];
    };
    for (const n of [...t.notes].sort((a, b) => cmp(a.start, b.start))) {
      if (chain.length > 0 && !continues(chain[chain.length - 1]!, n)) close();
      chain.push(n);
    }
    close();
    const track: Track = { ...t, notes };
    foldMemo.set(t, { key, track });
    return track;
  });
  return changed ? { ...song, tracks } : song;
}

/** 이은 음 묶음을 옥타브째 옮겨 모두 적을 수 있고 게임에서 나는 높이도 같은 가장 가까운 자리로 */
function heardAlike(chain: readonly Note[], range: PitchRange, writable: { readonly low: number; readonly high: number }): Note[] {
  const outside = (n: Note) => n.pitch < writable.low || n.pitch > writable.high;
  const up = chain.some((n) => outside(n) && n.pitch < range.low);
  for (let shift = 12; shift <= 132; shift += 12) {
    const moved = chain.map((n) => ({ ...n, pitch: n.pitch + (up ? shift : -shift) }));
    if (moved.some((n, k) => foldPitch(n.pitch, range) !== foldPitch(chain[k]!.pitch, range))) break;
    if (!moved.some(outside)) return moved;
  }
  return chain.map((n) => ({ ...n, pitch: outside(n) && isSilentPitch(n.pitch, range) ? silentNear(n.pitch, range, writable) : foldPitch(n.pitch, range) }));
}

/** 적을 수 있고 소리 나지 않는 가장 가까운 높이. 없으면 그대로 */
function silentNear(pitch: number, range: PitchRange, writable: { readonly low: number; readonly high: number }): number {
  const step = pitch < writable.low ? 1 : -1;
  for (let p = step > 0 ? writable.low : writable.high; p >= writable.low && p <= writable.high; p += step) if (isSilentPitch(p, range)) return p;
  return pitch;
}

const foldMemo = new WeakMap<Track, { key: string; track: Track }>();

/**
 * 게임에 넣을 글을 쓸 곡: 높이가 다른 음의 &를 새로 치는 게임(PC)은 그 &를 먼저 풀고(soundedSong. 한 높이로 모은 뒤에 풀면 두 번 치던 것이 이어진다),
 * 높이와 상관없는 타악기는 한 높이로, 적을 수 없는 높이는 게임에서 같은 높이로 나는 옥타브로
 */
export function songForOutput(song: Song, profile: GameProfile): Song {
  return foldedForOutput(pitchlessForOutput(soundedSong(song), profile), profile);
}
