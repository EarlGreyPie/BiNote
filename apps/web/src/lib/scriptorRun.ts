import {
  answerQuestion,
  cancelJob,
  jobResult,
  jobStatus,
  ScriptorAborted,
  ScriptorOffline,
  startJob,
  type ScriptorNotice,
  type ScriptorOptions,
  type ScriptorQuestion,
} from "./basicScriptor";
import type { OptionText } from "./scriptorOptions";

/**
 * Basic Scriptor 작업 하나를 보내고 끝날 때까지 기다린다 (실험실 원곡에 길이 맞추기). 결과를 가져오기 창으로 넘기지 않고
 * MIDI를 그대로 돌려준다. 묻는 간격과 다시 묻는 횟수는 받아 적기 창과 같다
 */

const POLL_FIRST_MS = 300;
const POLL_MS = 700;
const RETRY_MS = 2000;
const RETRIES = 3;

/** 작업이 실패로 끝남. 글은 서버가 준 까닭 그대로 */
export class ScriptorJobFailed extends Error {
  constructor(readonly text: OptionText) {
    super(text.ko || text.en);
  }
}

export interface ScriptorResult {
  readonly midi: Uint8Array;
  readonly notices: readonly ScriptorNotice[];
  readonly notesFrom: string;
}

export interface ScriptorRun {
  /** 끝나면 결과. 멈추면 ScriptorAborted, 그 밖에는 basicScriptor.ts의 오류나 ScriptorJobFailed */
  readonly result: Promise<ScriptorResult>;
  readonly answer: (question: ScriptorQuestion, accept: boolean) => Promise<"ok" | "gone" | "changed">;
  /** 멈춘다. 서버에서 돌던 작업도 멈춘다 */
  readonly stop: () => void;
}

export interface ScriptorWatch {
  readonly progress: (share: number, stage: OptionText) => void;
  readonly question: (question: ScriptorQuestion | undefined) => void;
}

export function runScriptorJob(port: number, file: File, options: ScriptorOptions, watch: ScriptorWatch, fetchImpl: typeof fetch = fetch): ScriptorRun {
  const abort = new AbortController();
  const { signal } = abort;
  let id: string | undefined;
  let asked: ScriptorQuestion | undefined;
  /** 답을 보낼 때마다 늘어난다: 그 전에 물어 둔 상태의 물음은 버린다 */
  let answers = 0;

  const wait = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      signal.addEventListener("abort", () => (clearTimeout(timer), reject(new ScriptorAborted())), { once: true });
    });
  const ask = (next: ScriptorQuestion | undefined) => {
    // 같은 물음이면 그대로 둔다: 새로 넣으면 표시한 동의가 풀린다
    if (asked?.kind === next?.kind && asked?.version === next?.version) return;
    asked = next;
    watch.question(next);
  };

  const run = async (): Promise<ScriptorResult> => {
    try {
      const own = (id = await startJob(port, file, file.name, options, fetchImpl, signal));
      await wait(POLL_FIRST_MS);
      for (let misses = 0; ; ) {
        const before = answers;
        try {
          const job = await jobStatus(port, own, fetchImpl, signal);
          misses = 0;
          watch.progress(job.progress, job.stage);
          if (before === answers) ask(job.question);
          if (job.state === "failed" || job.state === "cancelled") {
            id = undefined;
            throw new ScriptorJobFailed(job.message);
          }
          if (job.state === "done") return { midi: await jobResult(port, own, fetchImpl, signal), notices: job.notices, notesFrom: job.notesFrom };
        } catch (e) {
          // 한 번 닿지 않았다고 몇 분 걸린 작업을 지우지 않는다
          if (!(e instanceof ScriptorOffline) || ++misses > RETRIES) throw e;
          await wait(RETRY_MS);
          continue;
        }
        await wait(POLL_MS);
      }
    } catch (e) {
      // 묻기가 실패해도 서버에서는 계속 돌 수 있다: 멈추라고 보낸다
      if (id) void cancelJob(port, id, fetchImpl);
      throw signal.aborted ? new ScriptorAborted() : e;
    } finally {
      ask(undefined);
    }
  };

  return {
    result: run(),
    answer: async (question, accept) => {
      if (!id) return "gone";
      const got = await answerQuestion(port, id, question, accept, fetchImpl, signal);
      answers++;
      ask(undefined);
      return got;
    },
    stop: () => abort.abort(),
  };
}
