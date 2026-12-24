/// <reference lib="webworker" />
import { planTargets } from "./mergeTargetPlan";
import { serveJob, type WorkerScope } from "./workerJob";

/** 목표 트랙 수에 맞춰 비울 트랙 조합을 화면과 따로 찾는다 (조합마다 병합을 해 봐야 해서 오래 걸린다) */
serveJob(self as unknown as WorkerScope, planTargets);
