import { rat, type Note, type PedalKeep, type PedalLimit, type PedalRelease, type Rat } from "@mmlce/core";

/** 페달 넣기 범위: 고른 음 / 고른 마디(반복 구간) / 이 트랙 / 곡 전체 */
export type PedalScope = "picked" | "bars" | "track" | "song";
export interface PedalChoice {
  readonly scope: PedalScope;
  readonly release: PedalRelease;
  readonly keep: PedalKeep;
  /** 가장 길게 (1.1.5-beta.1) */
  readonly limit: PedalLimit;
  /** 빠른 음 빼기 (1.1.5-beta.1) */
  readonly skipFast: boolean;
}
/** 범위 하나의 음과 페달 구간 [밟음, 뗌) */
export interface PedalTarget {
  readonly notes: readonly Note[];
  readonly range: readonly [Rat, Rat];
}
export const PEDAL_SCOPES: readonly PedalScope[] = ["picked", "bars", "track", "song"];
export const PEDAL_RELEASES: readonly PedalRelease[] = ["bar", "half", "chord", "end", "string"];
export const PEDAL_KEEPS: readonly PedalKeep[] = ["lowest", "outer", "all"];
export const PEDAL_LIMITS: readonly PedalLimit[] = ["beat", "half", "none"];

/**
 * 저장한 값 → 고르기 (모르는 값은 처음 값). 타브는 떼는 자리 처음 값이 "같은 줄을 다시 칠 때까지"이고 한도와 빠른 음 빼기를 쓰지 않는다.
 * 저장한 값이 있는데 한도·빠른 음 칸이 없으면 1.1.5-beta.1 전의 것이라 한도 없음·빼기 끔 (예전과 같은 결과가 나오게)
 */
export function parsePedalChoice(raw: unknown, tab: boolean): PedalChoice {
  const fresh = !(raw && typeof raw === "object");
  const o = (fresh ? {} : raw) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T) => (list.includes(v as T) ? (v as T) : fallback);
  return {
    scope: pick(o["scope"], PEDAL_SCOPES, "picked"),
    release: pick(o["release"], PEDAL_RELEASES, tab ? "string" : "bar"),
    keep: pick(o["keep"], PEDAL_KEEPS, tab ? "all" : "lowest"),
    limit: pick(o["limit"], PEDAL_LIMITS, fresh && !tab ? "beat" : "none"),
    skipFast: typeof o["skipFast"] === "boolean" ? o["skipFast"] : fresh && !tab,
  };
}

/** 만든 기록(tool "pedal")의 options: 고른 것, 끈 트랙, 구간 [밟음, 뗌)을 "n/d" 글로 */
export interface PedalMade {
  readonly choice: PedalChoice;
  readonly excluded: readonly string[];
  readonly range: readonly [Rat, Rat] | undefined;
  readonly tab: boolean;
}
const ratOf = (v: unknown): Rat | undefined => {
  if (typeof v !== "string") return undefined;
  const m = /^(-?\d+)\/(\d+)$/.exec(v);
  return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
};
export function parsePedalMade(raw: unknown): PedalMade {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const tab = o["tab"] === true;
  const excluded = Array.isArray(o["excluded"]) ? o["excluded"].filter((x): x is string => typeof x === "string") : [];
  const r = Array.isArray(o["range"]) ? o["range"].map(ratOf) : [];
  const range = r.length === 2 && r[0] && r[1] ? ([r[0], r[1]] as const) : undefined;
  return { choice: parsePedalChoice(o["choice"] ?? {}, tab), excluded, range, tab };
}
