import type { GpBar, GpDirection } from "./gpScore.js";

/**
 * 도돌이표·끝맺음 괄호·D.C.·D.S.·Coda·Fine을 풀어 치는 순서대로 마디 번호를 늘어놓는다.
 * 1. 되돌이 묶음(시작부터 끝까지, 끝맺음 괄호 포함)을 먼저 짝짓는다. 겹친 되돌이는 안쪽부터 짝짓고, 시작 표시가 없으면 앞 묶음 바로 뒤(없으면 곡 처음)부터다
 * 2. 처음부터 치며 묶음마다 몇 번째인지 센다. 그 번째가 아닌 괄호의 마디는 건너뛴다
 * 3. D.C.·D.S.는 한 번씩만 뛴다. 뛴 뒤의 되돌이는 다시 되풀이하지 않고 마지막 번째로 한 번 친다. Coda로 넘어간 뒤는 처음 치는 곳이라 되돌이를 그대로 친다
 */

/** 펼친 마디 수 한도. 넘으면 펼치지 않는다 (되돌이가 잘못 적힌 파일로 곡이 끝없이 길어지지 않게) */
export const GP_BAR_LIMIT = 2000;

export interface GpUnrolled {
  /** 치는 순서의 마디 번호 (0부터) */
  readonly order: readonly number[];
  /** 해석하지 못해 건너뛴 표시 수 (짝 없는 도돌이표, 가리키는 곳이 없는 D.S. 등) */
  readonly unresolved: number;
  /** 한도를 넘어 적힌 대로 한 번만 친다 */
  readonly tooLong: boolean;
}

interface Group {
  readonly start: number;
  readonly closes: number[];
  /** 마디 → 그 마디를 치는 번째들 (괄호가 이어지는 마디까지 채운 것) */
  readonly masks: Map<number, number>;
  passes: number;
}

/** 되돌이 묶음 짝짓기. unresolved: 끝이 없는 시작 표시·끝맺음 괄호 수 */
function groupsOf(bars: readonly GpBar[]): { groups: Group[]; unresolved: number } {
  const done: Group[] = [];
  const open: Group[] = [];
  let unresolved = 0;
  /** 시작 표시가 없는 끝 표시가 되돌아갈 자리 */
  let next = 0;
  /** 첫 마디에만 적은 괄호를 끝 표시까지 이어 채울 값 */
  let carried = 0;
  const begin = (start: number) => {
    const g: Group = { start, closes: [], masks: new Map(), passes: 1 };
    open.push(g);
    return g;
  };
  const finish = (at: number) => {
    done.push(open.pop()!);
    next = at;
    // 끝난 묶음의 마지막 괄호는 시작 표시 없이 이어지는 다음 묶음에 걸치지 않는다
    carried = 0;
  };
  /** 첫 마디에만 적은 가운데 괄호(2번 등)가 i에서도 이어지는지: 새 표시 없이 끝 표시까지 가고, 바로 뒤에 더 높은 번호의 괄호가 온다 */
  const held = (i: number): boolean => {
    if (carried === 0) return false;
    for (let k = i; k < bars.length; k++) {
      if (bars[k]!.repeatStart || bars[k]!.endings) return false;
      if ((bars[k]!.repeatEnd ?? 0) > 1) return !bars[k + 1]?.repeatStart && (bars[k + 1]?.endings ?? 0) > carried;
    }
    return false;
  };
  bars.forEach((bar, i) => {
    const mask = bar.endings ?? 0;
    // 끝 표시까지 온 묶음은 새 괄호가 이어질 때만 계속된다
    let top = open.at(-1);
    if (top && top.closes.length > 0) {
      const more = mask !== 0 && !bar.repeatStart && top.masks.size > 0;
      // 마지막 괄호가 여러 마디면 첫 마디에만 적은 파일도 있다. 마지막 번째에만 치는 마디라 묶음 밖으로 보아도 같다
      const goesOn = top.closes.includes(i - 1) || top.masks.get(i - 1) === mask;
      if (!(more && goesOn) && !held(i)) finish(i);
    }
    if (bar.repeatStart) begin(i);
    top = open.at(-1);
    if (bar.repeatStart || mask !== 0) carried = mask;
    if ((mask !== 0 || (bar.repeatEnd ?? 0) > 1) && !top) top = begin(next);
    if (top && carried !== 0) top.masks.set(i, carried);
    if (top && (bar.repeatEnd ?? 0) > 1) {
      top.closes.push(i);
      carried = 0;
    }
  });
  while (open.length > 0) {
    const g = open.at(-1)!;
    if (g.closes.length === 0) {
      open.pop();
      unresolved++;
    } else finish(bars.length);
  }
  for (const g of done) {
    let highest = 0;
    let seen = 0;
    for (const m of g.masks.values()) {
      highest = Math.max(highest, 32 - Math.clz32(m));
      seen |= m;
    }
    const count = Math.max(...g.closes.map((c) => bars[c]!.repeatEnd ?? 0));
    // 괄호가 둘 이상이면 가장 높은 번호까지, 하나뿐이면(1번 괄호만 있고 그 뒤가 2번째) 적힌 횟수까지
    g.passes = (seen & (seen - 1)) !== 0 ? highest : Math.max(highest, count);
  }
  return { groups: done, unresolved };
}

interface Jump {
  readonly from: "dc" | "ds" | "dss";
  readonly until?: { readonly stop: GpDirection; readonly target?: GpDirection };
}

const FINE = { stop: "fine" } as const;
const CODA = { stop: "daCoda", target: "coda" } as const;
const DOUBLE_CODA = { stop: "daDoubleCoda", target: "doubleCoda" } as const;
const JUMPS: Partial<Record<GpDirection, Jump>> = {
  dc: { from: "dc" }, dcFine: { from: "dc", until: FINE }, dcCoda: { from: "dc", until: CODA }, dcDoubleCoda: { from: "dc", until: DOUBLE_CODA },
  ds: { from: "ds" }, dsFine: { from: "ds", until: FINE }, dsCoda: { from: "ds", until: CODA }, dsDoubleCoda: { from: "ds", until: DOUBLE_CODA },
  dss: { from: "dss" }, dssFine: { from: "dss", until: FINE }, dssCoda: { from: "dss", until: CODA }, dssDoubleCoda: { from: "dss", until: DOUBLE_CODA },
};

/** 이동 하나가 실제로 갈 곳. 가리키는 표시가 없으면 undefined */
interface Route {
  readonly to: number;
  readonly stopAt?: { readonly sign: GpDirection; readonly coda?: number };
}

function routeOf(bars: readonly GpBar[], at: number, jump: Jump): Route | undefined {
  const has = (i: number, d: GpDirection) => bars[i]!.directions?.includes(d) ?? false;
  let to = 0;
  if (jump.from !== "dc") {
    const sign: GpDirection = jump.from === "ds" ? "segno" : "segnoSegno";
    to = at;
    while (to >= 0 && !has(to, sign)) to--;
    if (to < 0) return undefined;
  }
  if (!jump.until) return { to };
  const { stop, target } = jump.until as { stop: GpDirection; target?: GpDirection };
  if (!bars.some((_, i) => i >= to && has(i, stop))) return undefined;
  if (!target) return { to, stopAt: { sign: stop } };
  // Coda는 보통 뒤에 있다. 없으면 앞에서 찾는다
  let coda = bars.findIndex((_, i) => i > at && has(i, target));
  if (coda < 0) coda = bars.findIndex((_, i) => has(i, target));
  return coda < 0 ? undefined : { to, stopAt: { sign: stop, coda } };
}

export function unrollGp(bars: readonly GpBar[], limit = GP_BAR_LIMIT): GpUnrolled {
  const { groups, unresolved: stray } = groupsOf(bars);
  let unresolved = stray;
  const startingAt = new Map(groups.map((g) => [g.start, g]));
  const closing = new Map(groups.flatMap((g) => g.closes.map((c) => [c, g] as const)));
  const masked = new Map(groups.flatMap((g) => [...g.masks].map(([bar, mask]) => [bar, { g, mask }] as const)));
  /** 마디를 감싼 묶음 (시작부터 마지막 끝 표시까지) */
  const around = (i: number) => groups.filter((g) => g.start <= i && i <= g.closes.at(-1)!);

  const routes = new Map<number, Route>();
  bars.forEach((bar, i) => {
    for (const d of bar.directions ?? []) {
      const jump = JUMPS[d];
      if (!jump) continue;
      const route = routeOf(bars, i, jump);
      if (route && !routes.has(i)) routes.set(i, route);
      else unresolved++;
    }
  });
  // 멈추거나 넘어가라는 표시인데 그것을 쓰는 이동이 없으면 뜻이 없다
  const used = new Set([...routes.values()].map((r) => r.stopAt?.sign));
  for (const bar of bars) for (const d of bar.directions ?? []) if ((d === "fine" || d === "daCoda" || d === "daDoubleCoda") && !used.has(d)) unresolved++;

  const order: number[] = [];
  const most = Math.max(limit, bars.length);
  let pass = new Map<Group, number>();
  const jumped = new Set<number>();
  /** 이동해 와서 다시 치는 중 */
  let again = false;
  let stopAt: Route["stopAt"];
  /** 방금 이 묶음의 끝 표시에서 되돌아왔다 (번째를 다시 1로 하지 않는다) */
  let looping: Group | undefined;
  const passOf = (g: Group) => pass.get(g) ?? g.passes;
  for (let i = 0; i < bars.length; ) {
    const g = startingAt.get(i);
    if (g && g !== looping) pass.set(g, again ? g.passes : 1);
    looping = undefined;
    const ending = masked.get(i);
    if (ending && !(ending.mask & (1 << (passOf(ending.g) - 1)))) {
      i++;
      continue;
    }
    if (order.length >= most) return { order: bars.map((_, k) => k), unresolved, tooLong: true };
    order.push(i);
    if (stopAt && bars[i]!.directions?.includes(stopAt.sign)) {
      if (stopAt.coda === undefined) break;
      i = stopAt.coda;
      stopAt = undefined;
      again = false;
      pass = new Map();
      continue;
    }
    const close = closing.get(i);
    if (close && passOf(close) < close.passes) {
      pass.set(close, passOf(close) + 1);
      looping = close;
      i = close.start;
      continue;
    }
    const route = routes.get(i);
    // 아직 되풀이가 남은 묶음 안의 이동은 마지막 번째에 뛴다
    if (route && !jumped.has(i) && around(i).every((x) => passOf(x) >= x.passes)) {
      jumped.add(i);
      again = true;
      stopAt = route.stopAt;
      pass = new Map();
      i = route.to;
      continue;
    }
    i++;
  }
  return { order, unresolved, tooLong: false };
}
