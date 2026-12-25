import { roleOf, type Song } from "@mmlce/core";
import type { MessageKey, Params } from "@mmlce/i18n";
import { duoPlayerText } from "./duoPlay";
import type { EnsembleScore, EnsembleSeat, EnsembleSummary } from "@mmlce/mml";

/**
 * 합주 안내(실험실 ensembleCard)의 글: 한 줄 요약, 자리 이름, 역할표. 값은 @mmlce/mml ensembleSummary가 세고 여기서는 글로만 옮긴다.
 * 화면 언어와 악기 이름은 부르는 쪽이 넘긴다 (다섯 언어 시험이 같은 함수를 쓰게)
 */
export interface EnsembleWords {
  readonly say: (key: MessageKey, params?: Params) => string;
  readonly instrument: (canonical: string) => string;
}

/** 역할표 글자 수 한도: 디스코드 무료 계정의 한 메시지 (2026-12-24 확인) */
export const ROLE_TABLE_LIMIT = 2000;
/** 역할표가 한도를 넘을 때 줄이는 이름과 제목 길이 */
const SHORT_NAME = 20;

export function lengthText(seconds: number, { say }: Pick<EnsembleWords, "say">): string {
  const whole = Math.floor(seconds);
  const min = Math.floor(whole / 60);
  return min > 0 ? say("ui.ensembleMinSec", { min, sec: whole % 60 }) : say("ui.ensembleSec", { sec: whole });
}

/** 1:05 꼴. 견줄 악보들이 초까지 같으면 소수 한 자리까지 적어 다른 것이 보이게 한다 */
export function clocks(list: readonly number[]): string[] {
  const at = (seconds: number, digits: number) => {
    const unit = 10 ** digits;
    const n = Math.floor(seconds * unit + 1e-6);
    const sec = (n % (60 * unit)) / unit;
    return `${Math.floor(n / (60 * unit))}:${sec.toFixed(digits).padStart(digits ? 3 + digits : 2, "0")}`;
  };
  const plain = list.map((s) => at(s, 0));
  return new Set(plain).size > 1 ? plain : list.map((s) => at(s, 1));
}

export function tempoText({ min, max }: { readonly min: number; readonly max: number }): string {
  return min === max ? `t${min}` : `t${min}-${max}`;
}

/** 필요한 인원: "연주자 4명", 장식품이 있으면 "· 오르골·축음기 1대" */
function peopleText(s: EnsembleSummary, { say }: EnsembleWords): string[] {
  return [...(s.people > 0 || s.props === 0 ? [say("ui.ensemblePeople", { count: s.people })] : []), ...(s.props > 0 ? [say("ui.ensembleProps", { count: s.props })] : [])];
}

/** 한 줄 요약. full이면 마디 수와 트랙 수까지, 아니면 접은 띠처럼 짧게 (글자 수 초과가 있으면 그 수) */
export function ensembleLine(s: EnsembleSummary, words: EnsembleWords, full: boolean): string {
  const { say } = words;
  const over = s.over.length > 0 ? [say("ui.ensembleOver", { count: s.over.length })] : [];
  return [
    ...peopleText(s, words),
    lengthText(s.seconds, words),
    ...(full ? [say("ui.ensembleBars", { count: s.bars })] : []),
    tempoText(s.tempo),
    ...(full ? [say("ui.ensembleTotal", { count: s.tracks })] : over),
  ].join(" · ");
}

/** 트랙 차례를 "1-3, 5"로 */
export function numberRanges(numbers: readonly number[]): string {
  const out: [number, number][] = [];
  for (const n of [...numbers].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === n - 1) last[1] = n;
    else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");
}

export function seatTracks(seat: EnsembleSeat, { say }: Pick<EnsembleWords, "say">): string {
  return say("ui.ensembleNumbers", { numbers: numberRanges(seat.tracks.map((x) => x.number)) });
}

/** 자리 이름: "트랙 4". 둘이 나눠 연주하는 악보는 앞에 "둘째 연주자 · "를 붙인다 */
export function seatName(score: EnsembleScore, seat: EnsembleSeat, words: Pick<EnsembleWords, "say">): string {
  const tracks = seatTracks(seat, words);
  return score.duo ? `${duoPlayerText(score.seats.indexOf(seat) + 1, words.say)} · ${tracks}` : tracks;
}

const cut = (text: string, max: number) => ([...text].length > max ? `${[...text].slice(0, max - 1).join("")}…` : text);

/**
 * 역할표: 메신저에 그대로 붙이는 일반 글 (표·마크다운 기호를 쓰지 않는다). 한도를 넘으면 마디 수와 트랙 번호를 빼고,
 * 그래도 넘으면 이름과 제목을 자른다. 그래도 넘으면 undefined
 */
export function roleTable(song: Song, s: EnsembleSummary, words: EnsembleWords, limit = ROLE_TABLE_LIMIT): string | undefined {
  const { say, instrument } = words;
  const write = (brief: boolean, short: boolean) => {
    const name = (x: string) => (short ? cut(x, SHORT_NAME) : x);
    const title = song.meta.title.replace(/\s+/g, " ").trim();
    const lines = [
      title ? say("ui.ensembleHeading", { title: name(title) }) : say("ui.labEnsemble"),
      [...peopleText(s, words), lengthText(s.seconds, words), ...(brief ? [] : [say("ui.ensembleBars", { count: s.bars })]), tempoText(s.tempo)].join(" · "),
    ];
    for (const score of s.scores) {
      lines.push(say("ui.scoreN", { n: score.number }));
      if (score.duo) lines.push(say("ui.duoStart"));
      for (const seat of score.seats) {
        const who = roleOf(song, seat.id);
        // 장식품은 사람이 없어도 되므로 이름을 적었을 때만 붙인다
        const tail = who ? `: ${name(who)}` : seat.prop ? "" : `: ${say("ui.ensembleNobody")}`;
        lines.push(`- ${brief ? "" : `${seatName(score, seat, words)} `}${instrument(seat.instrument)}${tail}`);
      }
    }
    return lines.join("\n");
  };
  return [write(false, false), write(true, false), write(true, true)].find((text) => text.length <= limit);
}

/** 이 트랙들만 소리 나는 곡 (없으면 모든 트랙). 듣기에만 쓰고 곡의 뮤트·솔로는 그대로 둔다 */
export function heardSong(song: Song, trackIds?: readonly string[]): Song {
  return { ...song, tracks: song.tracks.map((t) => ({ ...t, mute: trackIds !== undefined && !trackIds.includes(t.id), solo: false })) };
}
