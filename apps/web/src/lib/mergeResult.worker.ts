/// <reference lib="webworker" />
import { planMergeResult } from "./mergeResultPlan";
import { serveJob, type WorkerScope } from "./workerJob";

/** 병합 창에서 고른 대로 병합한 결과를 화면과 따로 계산한다 (트랙이 많으면 몇 초 걸려 창이 멈춘다) */
serveJob(self as unknown as WorkerScope, planMergeResult);
