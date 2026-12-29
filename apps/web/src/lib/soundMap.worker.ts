/// <reference lib="webworker" />
import { computeSoundMap, type MapChunk, type MapRequest } from "./soundMap";
import { serveJob, type WorkerScope } from "./workerJob";

/** 소리 지도를 화면과 따로 계산한다. 된 조각부터 진행률로 보낸다 */
serveJob<MapRequest, true, MapChunk>(self as unknown as WorkerScope, (request, onChunk) => {
  computeSoundMap(request, onChunk);
  return true;
});
