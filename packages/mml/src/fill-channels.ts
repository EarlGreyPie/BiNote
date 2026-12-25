import { add, charLimitAt, cmp, div, rat, sub, ZERO, type GameProfile, type LengthLimit, type Rat } from "@mmlce/core";
import { parseMml } from "./parser.js";
import { canWriteExactly, restText } from "./printer.js";

/** 글에 음이 있는지 (붙여넣는 글에는 주석이 없다) */
const hasNote = (text: string) => /[a-gn]/i.test(text);

/**
 * 붙여넣는 글의 채널 가운데, 뒤에 음이 있는 채널이 남아 있는데 음이 하나도 없는 채널을 악보 길이만큼의 쉼표로 채운다.
 * 게임은 빈 채널(`,,`)을 없는 것으로 보고 뒤 채널을 앞으로 당긴다. 그러면 오르골의 소리 없는 채널이 소리 칸으로 들어오거나
 * 트랙 차례가 바뀐다. 쉼표만 있는 채널은 자리를 지킨다 (2026-12-25 오르골 실측: `,,` 실패, `r1r4` 통과).
 * 템포만 있는 채널도 쉼표가 없으면 비었다고 볼 수 있어 같이 채운다.
 *
 * 지키는 것: 악보 길이(가장 긴 채널의 게임 길이)와 음, 템포는 그대로다. 게임은 채널의 맨 끝 쉼표 하나를 버리므로
 * 쉼표가 둘 이상이 되게 써서, 하나가 버려져도 채널이 비지 않게 한다. 뒤쪽 빈 채널은 당겨질 것이 없어 그대로 둔다.
 * 채널 길이는 가장 긴 채널이 정하므로, 한도를 넘게 되면 한도까지만 채운다
 */
export function fillEmptyChannels(texts: readonly string[], profile: GameProfile): string[] {
  const lastNote = texts.map(hasNote).lastIndexOf(true);
  if (!profile.emptyChannelsPulled || texts.slice(0, Math.max(0, lastNote)).every(hasNote)) return [...texts];
  const lengths = profile.length;
  const parsed = texts.map((t) => parseMml(t, { lengths }));
  const end = parsed.reduce<Rat>((m, p) => (cmp(p.gameEnd, m) > 0 ? p.gameEnd : m), ZERO);
  return texts.map((text, k) => {
    if (k >= lastNote || hasNote(text)) return text;
    const p = parsed[k]!;
    if (cmp(p.end, end) >= 0 && cmp(p.gameEnd, ZERO) > 0) return text;
    // 악보보다 긴 쉼표 하나뿐이면(게임은 버리던 것) 뒤에 더할 때 그 쉼표가 악보를 늘린다: 그 쉼표를 악보 길이에 맞춰 다시 쓴다
    const long = cmp(p.end, end) > 0;
    const kept = long ? text.slice(0, p.rests[p.rests.length - 1]!.span[0]) : text;
    const from = long ? ZERO : p.end;
    const room = Math.max(0, charLimitAt(profile, k) - kept.length);
    const left = sub(end, from);
    const rests = fillRests(left, cmp(from, ZERO) > 0, lengths);
    // 한도를 넘으면 온쉼표로, 들어가면서 악보보다 길어지지 않는 만큼만 (자리만 지키면 된다)
    return kept + (rests.length <= room ? rests : "r1".repeat(Math.max(0, Math.min(Math.floor(room / 2), Math.floor(left.n / left.d)))));
  });
}

/** 이 길이의 쉼표. 채널에 다른 쉼표가 없으면(rested가 아니면) 둘 이상으로 쓴다 */
function fillRests(dur: Rat, rested: boolean, lengths: LengthLimit): string {
  const shortest = restText(rat(1, lengths.max), lengths);
  const whole = cmp(dur, ZERO) > 0 ? restText(dur, lengths) : "";
  if (whole === "") return rested ? shortest : shortest + shortest;
  if (rested || whole.lastIndexOf("r") > 0) return whole;
  const half = div(dur, rat(2));
  return canWriteExactly(half, lengths) ? restText(half, lengths) + restText(half, lengths) : whole + shortest;
}
