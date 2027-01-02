/// <reference lib="webworker" />
import { workOrder, type OrderRequest } from "./sectionOrder";
import { serveJob, type WorkerScope } from "./workerJob";

/** 구간 순서 바꾸기: 새 순서의 곡을 만들고 글자 수를 화면과 따로 잰다 (큰 곡에서 0.3초쯤 걸린다) */
serveJob(self as unknown as WorkerScope, (request: OrderRequest) => workOrder(request));
