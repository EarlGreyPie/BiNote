/// <reference lib="webworker" />
import { workSpans, type SpansRequest } from "./similarSpans";
import { serveJob, type WorkerScope } from "./workerJob";

/** 비슷한 구간 찾기: 체크한 곳에 옮긴 곡을 만들고 글자 수를 화면과 따로 잰다 */
serveJob(self as unknown as WorkerScope, (request: SpansRequest) => workSpans(request));
