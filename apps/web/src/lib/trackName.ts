import type { Song } from "@mmlce/core";

/**
 * 악보에 새로 더할 트랙의 이름. 옆 트랙(after, 없으면 그 악보 마지막 트랙) 이름이 "앞글자 + 숫자"이면
 * 같은 앞글자에 다음 숫자를 붙인다: "연주자 1-1", "연주자 1-2" 옆이면 "연주자 1-3".
 * 같은 앞글자를 쓰는 트랙들 가운데 가장 큰 숫자 + 1이고, 곡에 이미 있는 이름은 피한다.
 * 옆 트랙 이름이 숫자로 끝나지 않으면 fallback(지금까지처럼 "트랙 N")
 */
export function nextTrackName(song: Song, playerId: string, after: string | undefined, fallback: (n: number) => string): string {
  const siblings = song.tracks.filter((tr) => tr.playerId === playerId);
  const n = siblings.length + 1;
  const near = (after && siblings.find((tr) => tr.id === after)) || siblings[siblings.length - 1];
  const m = near && /^(.*?)(\d+)$/u.exec(near.name);
  if (!m) return fallback(n);
  const prefix = m[1]!;
  const used = new Set(song.tracks.map((tr) => tr.name));
  let next = 0;
  for (const tr of siblings) {
    if (!tr.name.startsWith(prefix)) continue;
    const rest = tr.name.slice(prefix.length);
    if (/^\d+$/.test(rest)) next = Math.max(next, Number(rest));
  }
  next += 1;
  while (used.has(`${prefix}${next}`)) next += 1;
  return `${prefix}${next}`;
}
