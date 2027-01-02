/// <reference lib="webworker" />
import { planWays } from "./bookWaysPlan";
import { serveJob, type WorkerScope } from "./workerJob";

/** 악보책 연주 방법을 화면과 따로 찾는다 (트랙을 하나씩 더해 가며 곡을 여러 번 나눠 봐야 해서 오래 걸린다) */
serveJob(self as unknown as WorkerScope, planWays);
