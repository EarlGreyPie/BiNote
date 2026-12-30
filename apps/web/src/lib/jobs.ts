import { countRows, type CountedRow, type CountRequest } from "./instrumentKeyJob";
import { computeSoundMap, type MapChunk, type MapRequest } from "./soundMap";
import type { GameProfile, Song } from "@mmlce/core";
import type { BookPlan, BookProgress, BookWay, BookWaysProgress, FewerBooks, FitPlan, FitPlanProgress, FitPlanTable, MergeTargetProgress, MergeTargets, SlotAdvice, TrimProgress, TrimResult } from "@mmlce/mml";
import { planWays, type WaysRequest } from "./bookWaysPlan";
import { workOrder, type OrderReply, type OrderRequest } from "./sectionOrder";
import { workSpans, type SpansReply, type SpansRequest } from "./similarSpans";
import { planTrim, type TrimRequest } from "./trimPlan";
import { adviseFit, planFit, planTable, type FitAdviceRequest, type FitPlanRequest } from "./fitPlanJob";
import { planTargets, type TargetRequest } from "./mergeTargetPlan";
import { planMergeResult, type MergeResultReply, type MergeResultRequest } from "./mergeResultPlan";
import { fewerOf, planSplit, type BooksRequest, type SplitRequest } from "./splitPlan";

export { fewerOf, planSplit, type BooksRequest, type SplitRequest };
import type { Schedule, SlotPatch } from "@mmlce/audio/browser";
import { errorLog } from "./diagnostics";
import { WorkerJob } from "./workerJob";
import { transcribePitch, type PitchRequest } from "./pitchTranscribe";
import { readGpFile, type GpReadResult } from "./gpRead";
import type { TimedNote } from "@mmlce/midi";
import { stemRenderer, type StemRequest, type StemResult } from "./stemRender";

/** 악보책 나누기 (Web Worker) */
export function splitJob(makeWorker = workerMaker(() => new Worker(new URL("./split.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<SplitRequest, BookPlan, BookProgress>(makeWorker, planSplit, { name: "split", log: errorLog });
}

/** 트랙 사이 음을 고르게 옮겨 악보책 권 수를 줄일 수 있는지 (Web Worker). 줄일 수 없으면 undefined */
export function booksJob(makeWorker = workerMaker(() => new Worker(new URL("./books.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<BooksRequest, FewerBooks | undefined>(makeWorker, fewerOf, { name: "books", log: errorLog });
}

/** 트랙과 사람을 더해 악보책 권 수나 끊기는 소리를 줄이는 방법 찾기 (Web Worker, 실험실 bookPeople) */
export function waysJob(makeWorker = workerMaker(() => new Worker(new URL("./bookWays.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<WaysRequest, readonly BookWay[], BookWaysProgress>(makeWorker, planWays, { name: "bookWays", log: errorLog });
}

/** 화음 병합에서 목표 트랙 수에 맞춰 비울 트랙 찾기 (Web Worker, 실험실 mergeTarget) */
export function targetJob(makeWorker = workerMaker(() => new Worker(new URL("./mergeTarget.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<TargetRequest, MergeTargets, MergeTargetProgress>(makeWorker, planTargets, { name: "mergeTarget", log: errorLog });
}

/** 화음 병합 창에서 고른 대로 병합한 결과 (Web Worker). 받은 쪽은 relinkResult로 화면 쪽 곡에 다시 잇는다 */
export function mergeResultJob(makeWorker = workerMaker(() => new Worker(new URL("./mergeResult.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<MergeResultRequest, MergeResultReply>(makeWorker, planMergeResult, { name: "mergeResult", log: errorLog });
}

/** 글자 수 한도에 맞춰 덜 음 찾기 (Web Worker, 실험실 fitTrim) */
export function trimJob(makeWorker = workerMaker(() => new Worker(new URL("./trim.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<TrimRequest, TrimResult, TrimProgress>(makeWorker, planTrim, { name: "fitTrim", log: errorLog });
}

/** 구간 순서 바꾸기: 새 순서의 곡 만들기와 글자 수 재기 (Web Worker, 실험실 sectionOrder) */
export function orderJob(makeWorker = workerMaker(() => new Worker(new URL("./sectionOrder.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<OrderRequest, OrderReply>(makeWorker, workOrder, { name: "sectionOrder", log: errorLog });
}

/** 비슷한 구간 찾기: 옮긴 곡 만들기와 글자 수 재기 (Web Worker, 실험실 similarSpans) */
export function spansJob(makeWorker = workerMaker(() => new Worker(new URL("./similarSpans.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<SpansRequest, SpansReply>(makeWorker, workSpans, { name: "similarSpans", log: errorLog });
}

/** 곡 전체 트랙 수와 글자 수를 한 번에 맞추는 계획 (Web Worker, 실험실 fitPlan) */
export function fitPlanJob(makeWorker = workerMaker(() => new Worker(new URL("./fitPlan.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<FitPlanRequest, FitPlan, FitPlanProgress>(makeWorker, planFit, { name: "fitPlan", log: errorLog });
}

/** 곡 전체 계획의 악기 목록에 적을 접히는 음과 추천 (Web Worker). 된 악보를 진행률로 받는다 */
export function fitAdviceJob(makeWorker = workerMaker(() => new Worker(new URL("./fitAdvice.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<FitAdviceRequest, true, SlotAdvice>(makeWorker, adviseFit, { name: "fitAdvice", log: errorLog });
}

/** 곡 전체 계획의 직접 고르는 목록을 뒤에서 모두 센다 (Web Worker) */
export function fitPlanTableJob(makeWorker = workerMaker(() => new Worker(new URL("./fitPlanTable.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<FitPlanRequest, FitPlanTable, FitPlanTable>(makeWorker, planTable, { name: "fitPlanTable", log: errorLog });
}

export interface WavRequest {
  readonly schedule: Schedule;
  readonly patches: readonly SlotPatch[];
  /** 사운드팩 파일 바이트 */
  readonly packs: readonly { readonly id: string; readonly bank: number; readonly bytes: ArrayBuffer }[];
  /** 전체 음량 (재생과 같은 배율. 리미터도 재생과 같이 거친다) */
  readonly volume?: number;
}

export interface WavResult {
  readonly wav: ArrayBuffer;
}

/** 사운드팩으로 일정을 그려 WAV 파일 바이트로. 신스 라이브러리는 이때 불러온다 */
export async function renderWavFile(request: WavRequest, onProgress: (fraction: number) => void): Promise<WavResult> {
  const { loadSoundBank, renderPatched, toWav } = await import("@mmlce/audio");
  // 불러오는 사이 취소됐으면 여기서 멈춘다 (화면 쪽 계산일 때 진행률 콜백이 던진다)
  onProgress(0);
  const packs = request.packs.map((p) => ({ id: p.id, bank: p.bank, soundBank: loadSoundBank(p.bytes) }));
  onProgress(0);
  const result = await renderPatched(request.schedule, request.patches, packs, { onProgress, ...(request.volume === undefined ? {} : { volume: request.volume }) });
  return { wav: toWav(result) };
}

/** WAV 저장 (Web Worker) */
export function wavJob(makeWorker = workerMaker(() => new Worker(new URL("./wav.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<WavRequest, WavResult>(makeWorker, renderWavFile, { name: "wav", log: errorLog });
}

/** 트랙별 WAV 저장 (Web Worker) */
export function stemJob(makeWorker = workerMaker(() => new Worker(new URL("./stem.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<StemRequest, StemResult>(makeWorker, stemRenderer(), { name: "stem", log: errorLog });
}

/** 브라우저 안 받아 적기 (Web Worker, 실험실). 워커가 실패하면 화면 쪽에서 돈다 */
export function pitchJob(makeWorker = workerMaker(() => new Worker(new URL("./pitch.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<PitchRequest, TimedNote[]>(makeWorker, transcribePitch, { name: "transcribe", log: errorLog });
}

/** 소리 지도 (Web Worker, 실험실). 된 조각을 진행률로 받는다. 워커가 실패하면 화면 쪽에서 돈다 */
export function soundMapJob(makeWorker = workerMaker(() => new Worker(new URL("./soundMap.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<MapRequest, true, MapChunk>(
    makeWorker,
    (request, onChunk) => {
      computeSoundMap(request, onChunk);
      return true;
    },
    { name: "soundMap", log: errorLog },
  );
}

/** 악기와 조 비교의 줄마다 값 세기 (Web Worker, 실험실). 된 줄을 진행률로 받는다 */
export function instrumentKeyJob(makeWorker = workerMaker(() => new Worker(new URL("./instrumentKey.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<CountRequest, true, CountedRow>(makeWorker, countRows, { name: "instrumentKey", log: errorLog });
}

function workerMaker(make: () => Worker): (() => Worker) | undefined {
  return typeof Worker === "undefined" ? undefined : make;
}

/** 기타 프로 파일 읽기 (Web Worker, 실험실 gpImport). 워커가 실패하면 화면 쪽에서 읽는다 */
export function gpJob(makeWorker = workerMaker(() => new Worker(new URL("./gp.worker.ts", import.meta.url), { type: "module" }))) {
  return new WorkerJob<ArrayBuffer, GpReadResult>(makeWorker, (bytes) => readGpFile(bytes), { name: "gpImport", log: errorLog });
}
