/// <reference lib="webworker" />
import { stemRenderer, type StemResult } from "./stemRender";
import { serveJob, type WorkerScope } from "./workerJob";

/** 트랙별 WAV를 화면과 따로 굽는다. 사운드팩은 처음 한 번만 읽어 둔다 */
serveJob(self as unknown as WorkerScope, stemRenderer(), (result: StemResult) => (result.missing ? [] : [result.wav]));
