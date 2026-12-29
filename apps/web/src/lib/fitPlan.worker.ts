/// <reference lib="webworker" />
import { planFit } from "./fitPlanJob";
import { serveJob, type WorkerScope } from "./workerJob";

/** 곡 전체 트랙 수 목표에 맞춘 계획을 화면과 따로 계산한다 (악기마다 여러 조합을 실제로 병합해 보므로 곡에 따라 수십 초 걸린다) */
serveJob(self as unknown as WorkerScope, planFit);
