/**
 * 자동 보존이 무엇을 이미 적었는지 기억한다. 저장이 성공한 상태만 "적었다"로 친다.
 * 실패한 저장은 적지 않은 것으로 남아 다음 기회(창 숨김·다음 편집)에 다시 적는다.
 * 늦게 온 응답은 요청할 때의 작업과 순서를 보고, 다른 작업이거나 더 나중 저장이 이미 끝났으면 무시한다.
 * 다른 상태를 적는 중이면 그 저장이 끝나면 기록이 그 상태가 되므로, 지금 상태를 뒤이어 다시 적어야 한다.
 * (저장 자체는 부르는 쪽이 보낸 순서대로 끝나게 줄을 세운다)
 */
export class AutosaveTracker<T> {
  /** 이 작업으로 마지막에 적은 상태 (아직 안 적었으면 연 그대로) */
  private saved: T | undefined;
  /** 지금 적고 있는 상태. 같은 상태를 두 번 보내지 않는다 */
  private saving: T | undefined;
  /** 지금 적고 있는 상태를 보낸 순서. 값이 같아도 앞 저장의 응답이 뒤 저장을 지우지 않게 순서로 가린다 */
  private savingSeq = 0;
  private work = 0;
  private seq = 0;
  private savedSeq = 0;

  /** same: 두 상태가 같은지 (기본은 같은 객체). 곡과 편집 상태처럼 묶은 상태를 값으로 비교할 때 준다 */
  constructor(readonly same: (a: T, b: T) => boolean = (a, b) => a === b) {}

  /** 새 작업을 시작한다. opened는 연 그대로의 상태 (안 고쳤으면 적지 않는다) */
  reset(opened: T | undefined): void {
    this.work++;
    this.saved = opened;
    this.saving = undefined;
    this.savedSeq = this.seq;
  }

  /** 적는 중인 저장이 있나 (있으면 마지막으로 보낸 저장이다) */
  get pending(): boolean {
    return this.saving !== undefined;
  }

  /** 적을 것이 있나. 적는 중인 상태가 있으면 그것과 비교한다 (그 저장이 끝나면 기록이 그것이 된다) */
  dirty(current: T | undefined): current is T {
    if (current === undefined) return false;
    const base = this.saving !== undefined ? this.saving : this.saved;
    return base === undefined || !this.same(current, base);
  }

  /** 저장을 시작한다. 돌려받은 함수를 저장 결과(성공 여부)와 함께 부른다 */
  begin(current: T): (ok: boolean) => void {
    const work = this.work;
    const seq = ++this.seq;
    this.saving = current;
    this.savingSeq = seq;
    return (ok) => {
      if (work !== this.work) return;
      if (seq === this.savingSeq) this.saving = undefined;
      if (ok && seq > this.savedSeq) {
        this.savedSeq = seq;
        this.saved = current;
      }
    };
  }
}

/**
 * 자동 보존 저장을 보낸 순서대로 이어서 하고, 지금 상태가 실제로 적혔는지 기다릴 수 있게 한다.
 * 저장은 실패를 예외 대신 false로 알리므로, flush는 false를 거부로 바꿔 돌려준다
 * (업데이트 새로고침처럼 "적혔을 때만" 해야 하는 일이 실패를 성공으로 오해하지 않게)
 */
export class AutosaveQueue<T> {
  private queue: Promise<unknown> = Promise.resolve();
  /** 마지막으로 보낸 저장과 그 상태 */
  private last: { state: T; job: Promise<void> } | undefined;

  constructor(private readonly tracker: AutosaveTracker<T>) {}

  /** 보낸 저장이 모두 끝나기를 기다린다 (성공했는지는 묻지 않는다). 방금 닫은 곡의 기록을 읽기 전에 쓴다 */
  async idle(): Promise<void> {
    await this.queue;
  }

  /** 비교하는 상태와 상관없이 하나를 더 적는다 (열기만 하고 고치지 않은 곡). 앞 저장이 끝난 뒤에 하고, 적혔는지를 돌려준다 */
  add(save: () => Promise<boolean>): Promise<boolean> {
    const job = this.queue.then(save).catch(() => false);
    this.queue = job;
    return job;
  }

  /**
   * current를 적는다. prepare는 바로 불러 적을 내용을 만들고, 돌려준 함수는 앞 저장이 끝난 뒤 부른다.
   * 적을 것이 없으면(이미 적었거나 적는 중) 그 상태를 적는 저장을 기다린다. 적지 못하면 거부된다
   */
  flush(current: T | undefined, prepare: (state: T) => () => Promise<boolean>): Promise<void> {
    if (!this.tracker.dirty(current)) {
      // 적는 중인 상태면 그 저장(마지막으로 보낸 저장)의 결과를 따른다. 이미 적은 상태면 할 일이 없다
      return current !== undefined && this.tracker.pending && this.last ? this.last.job : Promise.resolve();
    }
    const save = prepare(current);
    const done = this.tracker.begin(current);
    const job = this.queue.then(save).then(
      (ok) => {
        done(ok);
        if (!ok) throw new Error("autosave failed");
      },
      (error: unknown) => {
        // 저장이 예외를 내도 실패로 끝내야 같은 상태를 다시 적을 수 있다 (적는 중으로 남으면 다시 부르지 않는다)
        done(false);
        throw error;
      },
    );
    // 한 번 실패해도 다음 저장은 이어서 한다
    this.queue = job.catch(() => {});
    this.last = { state: current, job };
    return job;
  }
}

/** 고친 뒤 이만큼 쉬면 적는다 (ms) */
export const SAVE_REST_MS = 1500;
/** 쉬지 않고 고쳐도 처음 고친 때부터 이보다 오래 미루지 않는다 (ms) */
export const SAVE_MAX_WAIT_MS = 10_000;
/** 음이 이만큼 많은 곡은 오선보로 열기 전에 먼저 적는다 (여는 동안 브라우저가 앱을 닫을 수 있다) */
export const BIG_SONG_NOTES = 3000;
/** 오선보로 열기 전 저장을 이만큼만 기다린다 (ms). 저장이 막혀도 오선보는 연다 */
export const STAFF_SAVE_WAIT_MS = 3000;

/** 자동 보존을 언제 할지. 고칠 때마다 기다리기를 새로 시작하되, 아직 적지 않은 첫 편집부터 SAVE_MAX_WAIT_MS를 넘기지 않는다 */
export class AutosaveClock {
  /** 적지 않은 첫 편집 */
  private since: number | undefined;

  /** 지금 고쳤다. 저장까지 기다릴 시간 (ms) */
  edited(now: number): number {
    this.since ??= now;
    // 기기 시계가 뒤로 가면(음수) 처음부터 다시 센다
    if (now < this.since) this.since = now;
    return Math.max(0, Math.min(SAVE_REST_MS, this.since + SAVE_MAX_WAIT_MS - now));
  }

  /** 적기 시작했다 */
  saving(): void {
    this.since = undefined;
  }
}

/** 자동 보존이 이만큼 잇달아 실패하면 상태줄에 "보존 안 됨"을 띄운다 (한 번은 잠깐 막힌 것일 수 있다) */
export const SAVE_FAIL_LIMIT = 2;

/** 자동 보존이 잘 되고 있는지: 잇단 실패 수와 마지막 실패 까닭 */
export interface SaveHealth {
  readonly failures: number;
  readonly reason: "quota" | "failed" | undefined;
}

export const SAVE_HEALTHY: SaveHealth = { failures: 0, reason: undefined };

/** 저장 결과 하나를 더한다. 한 번이라도 적히면 처음으로 돌아간다 */
export function noteSave(health: SaveHealth, result: "saved" | "quota" | "failed"): SaveHealth {
  return result === "saved" ? SAVE_HEALTHY : { failures: health.failures + 1, reason: result };
}

/**
 * 알릴 문제. 공간이 꽉 찬 것은 기다려도 풀리지 않아 바로 알리고, 그 밖은 SAVE_FAIL_LIMIT번 잇달아 실패해야 알린다.
 * 알릴 것이 없으면 undefined
 */
export function saveTrouble(health: SaveHealth): "quota" | "failed" | undefined {
  if (health.reason === "quota") return "quota";
  return health.failures >= SAVE_FAIL_LIMIT ? health.reason : undefined;
}
