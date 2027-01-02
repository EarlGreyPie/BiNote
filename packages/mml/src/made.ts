import { adoptMade, amendMade, recordMade, sameNotes, type Command, type MadeAmend, type MadeInfo, type MadeNotes, type MadeRestore, type Song } from "@mmlce/core";
import { setTracksNotes } from "./edit.js";

/**
 * 되돌리기 계획(restoreMade)을 곡에 넣는다: 바뀐 트랙 음(원문은 음에서 다시 만든다), 빈 새 트랙 지우기, 남은 기록.
 * 계획을 세운 뒤 음이 바뀐 곡이면 넣지 않고 song 그대로 (옛 트랙 음으로 새 음을 덮지 않게)
 */
export function applyMadeRestore(song: Song, plan: Extract<MadeRestore, { ok: true }>): Song {
  if (!sameNotes(song, plan.from)) return song;
  // 원문에 있던 끝 쉼표로 지키던 악보 길이는 음 끝이 바뀌어도 지킨다 (쉼표만 있던 트랙에 원래 음을 돌려놓는 경우 등)
  const next = plan.changes.length > 0 ? setTracksNotes(plan.changes, undefined, "tail").apply(song) : song;
  const gone = new Set(plan.removeTracks);
  const tracks = next.tracks.filter((t) => !gone.has(t.id));
  // 지운 트랙만 있던 악보(연주자)도 지운다 (화음 반주를 새 악보에 넣었다가 되돌리면 그 악보째 없어진다. removeTrack과 같은 규칙)
  const emptied = new Set(next.tracks.filter((t) => gone.has(t.id)).map((t) => t.playerId));
  const players = emptied.size > 0 ? next.players.filter((p) => !emptied.has(p.id) || tracks.some((t) => t.playerId === p.id)) : next.players;
  const { made: _made, ...rest } = next;
  return { ...rest, tracks, players, ...(plan.made.length > 0 ? { made: plan.made } : {}) };
}

/** 만든 것 되돌리기 (실행 취소 한 칸) */
export function restoreMadeCommand(plan: Extract<MadeRestore, { ok: true }>, label: string): Command {
  const command: Command = {
    label,
    apply: (song) => applyMadeRestore(song, plan),
    invert: (before) => ({ label, apply: () => before, invert: () => command }),
  };
  return command;
}

/**
 * 창 명령에 만든 기록을 붙인다: 적용 앞뒤 곡을 견주어 만든 음에 표시를 남긴다 (실행 취소 한 칸).
 * base: 다시 고치기면 옛 기록을 되돌린 곡을 만드는 함수 (되돌리기와 새로 만들기가 한 칸이 된다)
 */
export function madeCommand(command: Command, info: MadeInfo, base?: (song: Song) => Song): Command {
  const self: Command = {
    label: command.label,
    apply(song) {
      const from = base ? base(song) : song;
      // 다시 고치기에서 옛 기록을 되돌리지 못했으면(창을 연 사이 곡이 바뀜) 아무것도 바꾸지 않는다
      if (base && from === song) return song;
      return recordMade(from, command.apply(from), info);
    },
    invert: (before) => ({ label: command.label, apply: () => before, invert: () => self }),
    // 감싼 명령의 약속(짧게 끊기 등)을 그대로 넘긴다
    ...(command.promise ? { promise: command.promise } : {}),
    ...(base ? { promiseBase: base } : {}),
    ...(command.retime ? { retime: true as const } : {}),
    ...(command.asSaved ? { asSaved: true as const } : {}),
  };
  return self;
}

/** 한 번에 넣을 단계 하나. info가 없으면 기록을 남기지 않는다. 함수면 앞 단계들이 남긴 기록 id를 받는다 (단계 순서대로, 남기지 않았으면 undefined) */
export interface MadeStep {
  readonly command: Command;
  readonly info?: MadeInfo | ((ids: readonly (string | undefined)[]) => MadeInfo) | undefined;
}

/**
 * 만든 기록 여럿을 실행 취소 한 칸으로 (화음으로 시작: 멜로디와 반주). 앞 단계를 넣은 곡에 다음 단계를 넣고, 단계마다 제 기록을 남긴다.
 * base는 madeCommand와 같다
 */
export function madeCommands(label: string, steps: readonly MadeStep[], base?: (song: Song) => Song): Command {
  const self: Command = {
    label,
    apply(song) {
      let now = base ? base(song) : song;
      if (base && now === song) return song;
      const ids: (string | undefined)[] = [];
      for (const { command, info } of steps) {
        const next = command.apply(now);
        const before = new Set((now.made ?? []).map((r) => r.id));
        const made = info && recordMade(now, next, typeof info === "function" ? info(ids) : info);
        ids.push(made?.made?.find((r) => !before.has(r.id))?.id);
        now = made ?? next;
      }
      return now;
    },
    invert: (before) => ({ label, apply: () => before, invert: () => self }),
  };
  return self;
}

/** 기록 없는 음을 만든 음으로 알아보기 (실행 취소 한 칸). 그사이 음이 바뀌어 붙일 수 없으면 곡 그대로 */
export function adoptMadeCommand(info: MadeInfo, before: readonly MadeNotes[], after: readonly MadeNotes[], label: string): Command {
  const command: Command = {
    label,
    apply: (song) => adoptMade(song, info, before, after),
    invert: (prev) => ({ label, apply: () => prev, invert: () => command }),
  };
  return command;
}

/** 기록 하나의 음 일부만 바꾼다 (실행 취소 한 칸). from을 세운 뒤 음이 바뀐 곡이면 넣지 않고 곡 그대로 */
export function amendMadeCommand(from: Song, amend: MadeAmend, label: string): Command {
  const command: Command = {
    label,
    apply(song) {
      if (!sameNotes(song, from)) return song;
      const next = amendMade(song, amend);
      return next ? { ...setTracksNotes(next.changes, undefined, "tail").apply(song), made: next.made } : song;
    },
    invert: (before) => ({ label, apply: () => before, invert: () => command }),
  };
  return command;
}
