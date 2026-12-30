/// <reference lib="webworker" />
import { planTable } from "./fitPlanJob";
import { serveJob, type WorkerScope } from "./workerJob";

/** 곡 전체 계획에서 직접 고를 수 있는 트랙 수마다 빠지는 음을 센다. 계획을 보여 준 뒤에 돌고, 큰 곡은 수십 초 걸린다 */
serveJob(self as unknown as WorkerScope, planTable);
