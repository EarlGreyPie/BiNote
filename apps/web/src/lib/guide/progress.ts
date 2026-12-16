import { loadStored, parseJson, saveStored } from "../persist";
import type { GuideFacts, GuideProgress } from "./types";

/** 이 기기에 남기는 따라 하기 상태: 주제마다 진행, 지금 열린 주제(걸음 줄), 짚어 주기 켜짐 */
export interface GuideState {
  readonly active?: string;
  /** 주제/조각(progressKey)마다 진행 */
  readonly topics: Readonly<Record<string, GuideProgress>>;
  /** 짚어 주기 테두리 (⋯ → 짚어 주기 끄기) */
  readonly frame: boolean;
}

const KEY = "mmlce.guide.progress";
export const EMPTY_GUIDE: GuideState = { topics: {}, frame: true };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/**
 * 새로 연 페이지의 기준: 이 세션에서만 세는 수(MIDI 누름·페달, 녹음 횟수·마지막 녹음, 명령·명령 찾기 실행 수)는
 * 페이지를 다시 열면 0부터 다시 세므로 기준도 0으로 돌린다. 곡에서 읽는 값(음·트랙·주법 수 등)과 한 걸음 기록은 그대로 둔다
 */
export function restartSessionCounts(base: GuideFacts): GuideFacts {
  const b = base as Partial<GuideFacts>;
  return {
    ...base,
    ...(isObj(b.midi) ? { midi: { ...b.midi, presses: 0, pedalSeen: false, pedalCycles: 0 } } : {}),
    ...(isObj(b.record) ? { record: { ...b.record, takes: 0, last: undefined } } : {}),
    ...(isObj(b.ui) ? { ui: { ...b.ui, commands: {}, keys: {}, finder: { ...(isObj(b.ui.finder) ? b.ui.finder : { open: false, query: 0 }), runs: 0 } } } : {}),
  } as GuideFacts;
}

/** 저장된 진행 하나가 쓸 만한 모양인지 (깨졌으면 그 주제만 버린다) */
function progressOf(v: unknown): GuideProgress | undefined {
  if (!isObj(v) || typeof v.topic !== "string" || typeof v.step !== "string" || typeof v.part !== "string" || !isObj(v.base) || !strings(v.done) || !strings(v.skipped)) return undefined;
  const p = v as unknown as GuideProgress;
  return { ...p, base: restartSessionCounts(p.base) };
}

export function parseGuideState(raw: string | null): GuideState {
  const v = parseJson(raw);
  if (!isObj(v)) return EMPTY_GUIDE;
  const topics: Record<string, GuideProgress> = {};
  if (isObj(v.topics)) for (const [id, p] of Object.entries(v.topics)) {
    const ok = progressOf(p);
    if (ok && `${ok.topic}/${ok.part}` === id) topics[id] = ok;
  }
  return {
    ...(typeof v.active === "string" && topics[v.active] ? { active: v.active } : {}),
    topics,
    frame: v.frame !== false,
  };
}

export function loadGuideState(): GuideState {
  return loadStored(KEY, parseGuideState);
}

export function saveGuideState(state: GuideState): void {
  saveStored(KEY, JSON.stringify(state));
}
