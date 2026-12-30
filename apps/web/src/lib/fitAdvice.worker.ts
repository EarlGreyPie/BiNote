/// <reference lib="webworker" />
import type { SlotAdvice } from "@mmlce/mml";
import { adviseFit, type FitAdviceRequest } from "./fitPlanJob";
import { serveJob, type WorkerScope } from "./workerJob";

/** 곡 전체 계획의 악기 목록에 적을 접히는 음과 추천을 화면과 따로 센다. 된 악보부터 보낸다 */
serveJob<FitAdviceRequest, true, SlotAdvice>(self as unknown as WorkerScope, adviseFit);
