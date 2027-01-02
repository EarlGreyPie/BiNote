/// <reference lib="webworker" />
import { countRows, type CountedRow, type CountRequest } from "./instrumentKeyJob";
import { serveJob, type WorkerScope } from "./workerJob";

/** 악기와 조 비교의 줄마다 값을 화면과 따로 센다. 된 줄부터 보낸다 */
serveJob<CountRequest, true, CountedRow>(self as unknown as WorkerScope, countRows);
