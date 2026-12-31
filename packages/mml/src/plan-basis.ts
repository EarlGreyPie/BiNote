import { cmp, type GameProfile, type Rat, type Song } from "@mmlce/core";
import { instrumentResolver } from "./chains.js";
import type { VoiceDropOptions } from "./voice-limit.js";

/**
 * 계획이 기대는 것 한 묶음. 곡 전체 계획 칸과 연주 누락음 고치기 창이 "이 계획이 지금 것인가"를 여기의 열쇠(basisKey) 하나로 본다.
 * 창마다 견줄 것을 따로 적으면 하나씩 빠뜨린다 (사운드팩을 바꿨는데 예전 계획을 적용하는 등)
 */
export interface PlanBasis {
  readonly song: Song;
  readonly profile: GameProfile;
  /** 트랙이 실제로 내는 악기. 함수가 아니라 이 곡의 트랙마다 나온 답을 견준다 */
  readonly canonicalOf?: VoiceDropOptions["canonicalOf"] | undefined;
  readonly locked?: ReadonlySet<string> | undefined;
  /** 바꿀 범위. 없으면 곡 전체 */
  readonly scope?: PlanScope | undefined;
  /** 정도, 방식, 주선율, 목표 트랙 수, 묶음마다 정한 것 등 사용자가 고른 것. 집합과 순서 없는 묶음은 차례와 상관없이 견준다 */
  readonly choice?: object | undefined;
}

export interface PlanScope {
  readonly tracks?: ReadonlySet<string> | undefined;
  /** 마디 구간들 (끝은 포함하지 않는다) */
  readonly spans?: readonly (readonly [Rat, Rat])[] | undefined;
}

/** 범위 안인지. 곡 전체면 없음 */
export function scopeTest(scope: PlanScope | undefined): ((trackId: string, at: Rat) => boolean) | undefined {
  if (!scope || (!scope.tracks && !scope.spans)) return undefined;
  const { tracks, spans } = scope;
  return (trackId, at) => (!tracks || tracks.has(trackId)) && (!spans || spans.some(([a, b]) => cmp(at, a) >= 0 && cmp(at, b) < 0));
}

const ids = new WeakMap<object, number>();
let last = 0;
/** 고치면 새로 만들어지는 것(곡, 규칙)은 객체마다 번호를 매겨 견준다 */
function identity(x: object): number {
  let id = ids.get(x);
  if (id === undefined) ids.set(x, (id = ++last));
  return id;
}

/** 순서와 상관없는 글로 적는다. undefined인 칸은 없는 것과 같다 */
function plain(x: unknown): unknown {
  if (typeof x === "function") return ["fn", identity(x)];
  if (x === null || typeof x !== "object") return x;
  if (x instanceof Set) return ["set", ...[...x].map((v) => JSON.stringify(plain(v))).sort()];
  if (x instanceof Map) return ["map", ...[...x].map((v) => JSON.stringify(plain(v))).sort()];
  if (Array.isArray(x)) return x.map(plain);
  return Object.entries(x)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => [k, plain(v)]);
}

/** 순서와 상관없는 한 줄 글. 집합의 차례, 칸의 차례, undefined인 칸은 견주지 않는다 */
export const orderFree = (x: unknown): string => JSON.stringify(plain(x)) ?? "";

/** 묶음이 같으면 같은 글, 하나라도 다르면 다른 글 */
export function basisKey({ song, profile, canonicalOf, locked, scope, choice }: PlanBasis): string {
  const heard = instrumentResolver(song, canonicalOf ? { canonicalOf } : {});
  return JSON.stringify([identity(song), identity(profile), song.tracks.map(heard), plain(locked ?? new Set()), plain(scope), plain(choice)]);
}
