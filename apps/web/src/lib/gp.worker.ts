/// <reference lib="webworker" />
import { readGpFile } from "./gpRead";
import { serveJob, type WorkerScope } from "./workerJob";

/** 기타 프로 파일 읽기를 화면과 따로 한다 (큰 파일에서 화면이 멈추지 않게) */
serveJob(self as unknown as WorkerScope, (bytes: ArrayBuffer) => readGpFile(bytes));
