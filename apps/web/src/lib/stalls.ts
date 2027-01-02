/**
 * 화면이 멈춘 기록: 진단 정보에 담아, 느리다는 신고에서 언제 얼마나 멈췄고 그때 무엇을 하던 중이었는지 볼 수 있게 한다.
 * 브라우저가 재 주는 값(Long Tasks, Event Timing)만 받아 적으므로 재는 일이 편집을 느리게 하지 않는다. Long Tasks가 없는 브라우저(사파리, 파이어폭스)에서는 재지 못했다고 적는다.
 * 곡 내용, 파일 이름, 트랙 이름은 담지 않는다: 동작은 미리 정한 짧은 이름과 명령 id만 적는다. 페이지를 새로 열면 비어 있다
 */

/** 이보다 오래 멈춘 것만 적는다 (ms) */
export const STALL_MS = 200;
/** 긴 작업 사이가 이보다 짧으면 한 번 멈춘 것으로 잇는다 (ms). 클릭이 밀리면 작업이 틈 없이 이어진다 */
export const JOIN_MS = 60;
/** 최근 몇 번까지 적어 두나 */
export const RECENT_STALLS = 10;
/** 멈추기 전 이만큼 안의 동작까지 그 멈춤과 잇는다 (ms) */
const BEFORE_MS = 2000;
const RECENT_ACTIONS = 30;

/** 곡 크기 (숫자만) */
export interface SongSize {
  readonly tracks: number;
  readonly notes: number;
  /** 음이 가장 많은 트랙의 음 수 */
  readonly most: number;
}

export interface Stall {
  /** 멈추기 시작한 때 (Date.now와 같은 시계) */
  readonly at: number;
  /** 멈춘 시간 (ms) */
  readonly ms: number;
  /** 멈춘 동안 한 동작과 횟수 ("edit:roll" → 12). 없으면 바로 앞 동작 하나 */
  readonly actions: readonly (readonly [string, number])[];
  /** 누르거나 친 것이 화면에 보이기까지 가장 오래 걸린 시간 (ms, 잴 수 있을 때) */
  readonly input?: number;
  readonly size?: SongSize;
}

export interface StallReport {
  /** 이 브라우저가 멈춘 시간을 재 주는지 */
  readonly measured: boolean;
  /** 지금까지 멈춘 횟수와 합 (최근 목록에서 밀려난 것까지) */
  readonly count: number;
  readonly totalMs: number;
  readonly recent: readonly Stall[];
}

interface Span {
  start: number;
  end: number;
  size: SongSize | undefined;
}

/** 멈춘 기록. 시각은 모두 performance.now 시계(ms)로 받고, 내보낼 때 origin을 더한다 */
export class StallLog {
  measured = false;
  private spans: Span[] = [];
  private actions: { readonly at: number; readonly name: string }[] = [];
  private inputs: { readonly start: number; readonly end: number }[] = [];
  private dropped = { count: 0, ms: 0 };

  constructor(private readonly origin: () => number = () => performance.timeOrigin) {}

  /** 하던 동작 (정해 둔 이름이나 명령 id만. 곡에서 온 글은 넣지 않는다) */
  action(name: string, at = performance.now()): void {
    this.actions.push({ at, name });
    if (this.actions.length > RECENT_ACTIONS) this.actions.shift();
  }

  /** 긴 작업 하나. 바로 앞 것과 이어지면 합친다 */
  task(start: number, ms: number, size?: SongSize): void {
    const last = this.spans.at(-1);
    if (last && start - last.end <= JOIN_MS) {
      last.end = Math.max(last.end, start + ms);
      last.size = size ?? last.size;
      return;
    }
    // 앞 것이 짧게 끝났으면 멈춘 것이 아니다
    if (last && last.end - last.start < STALL_MS) this.spans.pop();
    this.freeze();
    this.spans.push({ start, end: start + ms, size });
    if (this.spans.length > RECENT_STALLS + 1) {
      const old = this.spans.shift()!;
      this.dropped.count++;
      this.dropped.ms += old.end - old.start;
      this.frozen.delete(old);
    }
  }

  /** 오래 걸린 입력 하나 (누른 때부터 화면에 보일 때까지) */
  input(start: number, ms: number): void {
    this.inputs.push({ start, end: start + ms });
    if (this.inputs.length > RECENT_ACTIONS) this.inputs.shift();
  }

  /** 끝난 멈춤에 그때 동작을 붙여 둔다 (동작 목록은 짧아서 나중에는 밀려난다) */
  private frozen = new Map<Span, Omit<Stall, "at" | "ms" | "size">>();
  private freeze(): void {
    const last = this.spans.at(-1);
    if (last && !this.frozen.has(last)) this.frozen.set(last, this.context(last));
  }
  private context(s: Span): Omit<Stall, "at" | "ms" | "size"> {
    const during = this.actions.filter((a) => a.at >= s.start && a.at <= s.end);
    const before = this.actions.filter((a) => a.at < s.start && a.at >= s.start - BEFORE_MS).at(-1);
    const counts = new Map<string, number>();
    for (const a of during.length > 0 ? during : before ? [before] : []) counts.set(a.name, (counts.get(a.name) ?? 0) + 1);
    const slow = this.inputs.filter((i) => i.start <= s.end && i.end >= s.start).reduce((m, i) => Math.max(m, i.end - i.start), 0);
    return { actions: [...counts], ...(slow > 0 ? { input: slow } : {}) };
  }

  report(): StallReport {
    const list = this.spans.filter((s) => s.end - s.start >= STALL_MS);
    const recent = list.slice(-RECENT_STALLS).map((s): Stall => ({
      at: this.origin() + s.start,
      ms: s.end - s.start,
      ...(this.frozen.get(s) ?? this.context(s)),
      ...(s.size ? { size: s.size } : {}),
    }));
    return { measured: this.measured, count: this.dropped.count + list.length, totalMs: this.dropped.ms + list.reduce((sum, s) => sum + s.end - s.start, 0), recent };
  }
}

/** 이 페이지의 멈춘 기록 */
export const stallLog = new StallLog();

let sizeNow: () => SongSize | undefined = () => undefined;
/** 지금 곡 크기를 읽는 길 (앱이 준다. 멈췄을 때와 진단 정보를 복사할 때만 부른다) */
export function setSongSize(read: () => SongSize | undefined): void {
  sizeNow = read;
}
export function songSizeNow(): SongSize | undefined {
  return sizeNow();
}

export function sizeOf(song: { readonly tracks: readonly { readonly notes: readonly unknown[] }[] }): SongSize {
  const counts = song.tracks.map((t) => t.notes.length);
  return { tracks: counts.length, notes: counts.reduce((a, b) => a + b, 0), most: Math.max(0, ...counts) };
}

/** 멈춘 시간을 재기 시작한다. 돌려준 함수로 그만둔다 */
export function watchStalls(log: StallLog = stallLog): () => void {
  if (typeof PerformanceObserver === "undefined") return () => {};
  const types = PerformanceObserver.supportedEntryTypes ?? [];
  const observers: PerformanceObserver[] = [];
  const watch = (type: string, options: PerformanceObserverInit & { durationThreshold?: number }, take: (e: PerformanceEntry) => void) => {
    if (!types.includes(type)) return;
    const observer = new PerformanceObserver((list) => {
      // 가려진 탭은 브라우저가 일부러 늦추므로 적지 않는다
      if (!document.hidden) list.getEntries().forEach(take);
    });
    observer.observe({ type, ...options });
    observers.push(observer);
  };
  watch("longtask", {}, (e) => log.task(e.startTime, e.duration, songSizeNow()));
  log.measured = types.includes("longtask");
  watch("event", { durationThreshold: STALL_MS }, (e) => log.input(e.startTime, e.duration));
  return () => observers.forEach((o) => o.disconnect());
}
