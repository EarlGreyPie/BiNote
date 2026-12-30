import { add, cmp, eq, gameNotes, type LengthLimit } from "@mmlce/core";
import type { PrintableNote } from "./printer.js";

/** prev가 &로 n과 맞닿아 이어지는지 (n은 & 뒤 음) */
export function continues(prev: PrintableNote, n: PrintableNote): boolean {
  return prev.tie === "next" && eq(add(prev.start, prev.dur), n.start);
}

/**
 * n이 앞 음(prev)에서 이어져 앞 음 v로 나는지. 높이가 다른 음의 &를 새로 치는 게임(PC, slurRestrikes)에서는 같은 높이만 이어진다:
 * 다른 높이의 뒤 음은 제 v로 나므로 글에도 v를 적고 견준다
 */
export function sustains(prev: PrintableNote, n: PrintableNote, limit: Pick<LengthLimit, "slurRestrikes"> | undefined): boolean {
  return continues(prev, n) && (!limit?.slurRestrikes || prev.pitch === n.pitch);
}

/**
 * 쉼표 바로 앞이나 트랙 끝의 &는 게임이 무시한다(실측: a4&r4 = a4r4, 길이·시작·세기 같음, 오류 없음).
 * 바로 뒤에 맞닿은 음이 없는 & 를 풀어 둔 목록을 돌려준다 (정렬된 목록)
 */
export function dropDanglingTies<T extends PrintableNote>(notes: readonly T[]): T[] {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  return sorted.map((n, k) => {
    if (n.tie !== "next") return n;
    const next = sorted[k + 1];
    return next && eq(add(n.start, n.dur), next.start) ? n : { ...n, tie: "none" };
  });
}

/**
 * & 뒤의 v는 게임에서 무시된다(실측). 이어진 음의 볼륨을 사슬 첫 음 볼륨으로 맞춘 목록을 돌려준다.
 * 출력기는 & 뒤에 v를 쓰지 않으므로, 출력 전후를 비교할 때 이것으로 맞춘다.
 */
export function heardVolumes<T extends PrintableNote>(notes: readonly T[], limit?: LengthLimit): T[] {
  const sorted = dropDanglingTies(notes);
  const out: T[] = [];
  for (const n of sorted) {
    const prev = out[out.length - 1];
    out.push(prev && sustains(prev, n, limit) && prev.vol !== n.vol ? { ...n, vol: prev.vol } : n);
  }
  return out;
}

/**
 * 같은 높이로 &로 이어진 음을 하나로 합친다. 소리로는 같은 음이다.
 * 출력기는 음 중간의 템포 때문에 c2를 c4&c4로 나눌 수 있으므로, 출력 전후를 비교할 때 쓴다.
 * & 뒤 음의 볼륨은 게임처럼 앞 음 볼륨으로 본다. 쉼표 앞의 &는 없는 것으로 본다.
 */
export function mergeTies<T extends PrintableNote>(notes: readonly T[], limit?: LengthLimit): PrintableNote[] {
  const out: PrintableNote[] = [];
  for (const n of heardVolumes(notes, limit)) {
    const prev = out[out.length - 1];
    if (prev && continues(prev, n) && prev.pitch === n.pitch && prev.vol === n.vol) {
      out[out.length - 1] = { start: prev.start, dur: add(prev.dur, n.dur), pitch: n.pitch, vol: n.vol, tie: n.tie };
    } else {
      out.push({ start: n.start, dur: n.dur, pitch: n.pitch, vol: n.vol, tie: n.tie });
    }
  }
  return out;
}

/** 두 음 목록이 소리로 같은지 */
export function sameSound(a: readonly PrintableNote[], b: readonly PrintableNote[], limit?: LengthLimit): boolean {
  const x = mergeTies(a, limit);
  const y = mergeTies(b, limit);
  return (
    x.length === y.length &&
    x.every((n, k) => {
      const m = y[k]!;
      return eq(n.start, m.start) && eq(n.dur, m.dur) && n.pitch === m.pitch && n.vol === m.vol && n.tie === m.tie;
    })
  );
}

/**
 * 글을 다시 읽은 음(read, 그 게임의 셈으로 읽은 것)이 트랙 음(notes)의 게임 모양(gameNotes)과 소리로 같은지.
 * "이 글을 다시 읽으면 이 음이 나오는가"를 보는 곳은 모두 이것을 쓴다 (sameSound를 직접 부르지 않는다).
 * 틱이 없는 한도(모바일)에서는 sameSound와 같다. limit: 글을 쓰고 읽은 길이 한도
 */
export function textMatches(read: readonly PrintableNote[], notes: readonly PrintableNote[], limit: LengthLimit | undefined): boolean {
  return sameSound(read, gameNotes(notes, limit).notes, limit);
}
