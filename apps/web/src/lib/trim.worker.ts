/// <reference lib="webworker" />
import { planTrim } from "./trimPlan";
import { serveJob, type WorkerScope } from "./workerJob";

/** 글자 수 한도에 맞춰 덜 음을 화면과 따로 찾는다 (덜 때마다 트랙을 다시 써 봐야 해서 곡마다 몇 초에서 수십 초 걸린다) */
serveJob(self as unknown as WorkerScope, planTrim);
