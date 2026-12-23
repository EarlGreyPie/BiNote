import type { GuideFacts, GuideNeed, GuidePart, GuideProgress, GuideStep, GuideTopic } from "./types";

/**
 * 진행기: (조각, 진행, 사실) → 새 진행. 화면과 시간을 모르는 순수 함수라 지어낸 사실만으로 모든 걸음을 검사한다.
 * 규칙 (설계_흐름_튜토리얼 3.3):
 * 1. 갈래(when)는 늘 다시 본다. 걸음 수가 도중에 바뀔 수 있다
 * 2. 들어설 때 이미 된 걸음은 "이미 되어 있습니다"로 표시한다 (값을 보는 조건만 해당. 횟수 조건은 base와 같아 거짓)
 * 3. 앞 조건(needs)이 깨지면 알리기만 한다
 * 4. 막지 않는다: 다음은 늘 되고, 안 한 걸음은 건너뜀으로 적는다
 */

/** 주제의 기본 조각 */
export function corePart(topic: GuideTopic): GuidePart {
  return topic.parts.find((p) => p.core) ?? topic.parts[0]!;
}

/** 지금 사실로 있는 "더 해 보기" 조각 */
export function moreParts(topic: GuideTopic, facts: GuideFacts): GuidePart[] {
  return topic.parts.filter((p) => !p.core && (!p.when || p.when(facts)));
}

export function partOf(topic: GuideTopic, id: string | undefined): GuidePart | undefined {
  return topic.parts.find((p) => p.id === id);
}

/**
 * 지금 사실로 있는 걸음들 (차례대로). here = 지금 서 있는 걸음: 한 일 때문에 갈래가 닫혀도(예: 실험실 켜기)
 * 떠날 때까지는 남겨 ✓를 보인다
 */
export function visibleSteps(part: GuidePart, facts: GuideFacts, here?: string): GuideStep[] {
  return part.steps.filter((s) => s.id === here || !s.when || s.when(facts));
}

/** 지금 걸음 (갈래가 사라졌으면 그 뒤 첫 걸음) */
export function currentStep(part: GuidePart, progress: GuideProgress, facts: GuideFacts): GuideStep | undefined {
  if (progress.finished) return undefined;
  const shown = visibleSteps(part, facts, progress.step);
  const here = shown.find((s) => s.id === progress.step);
  if (here) return here;
  const order = part.steps.findIndex((s) => s.id === progress.step);
  return shown.find((s) => part.steps.indexOf(s) > order);
}

/** 걸음 줄의 "5/8" */
export function stepNumber(part: GuidePart, progress: GuideProgress, facts: GuideFacts): { readonly at: number; readonly of: number } {
  const shown = visibleSteps(part, facts, progress.finished ? undefined : progress.step);
  const step = currentStep(part, progress, facts);
  return { at: step ? shown.indexOf(step) + 1 : shown.length, of: shown.length };
}

function enter(topic: string, part: GuidePart, step: GuideStep | undefined, facts: GuideFacts, from: GuideProgress | undefined): GuideProgress {
  const kept = { done: from?.done ?? [], skipped: from?.skipped ?? [] };
  if (!step) return { topic, part: part.id, step: from?.step ?? part.steps[part.steps.length - 1]?.id ?? "", base: facts, ...kept, finished: true };
  const already = !!step.done?.(facts, facts);
  return {
    topic,
    part: part.id,
    step: step.id,
    base: facts,
    done: already && !kept.done.includes(step.id) ? [...kept.done, step.id] : kept.done,
    skipped: kept.skipped.filter((id) => id !== step.id),
    ...(already ? { already: true } : {}),
  };
}

/** 조각을 처음부터 */
export function startPart(topic: string, part: GuidePart, facts: GuideFacts): GuideProgress {
  return enter(topic, part, visibleSteps(part, facts)[0], facts, undefined);
}

/** 지금 걸음이 확인됐는지 (확인됐으면 걸음 줄이 ✓를 보이고 잠깐 뒤 next를 부른다) */
export function isDone(progress: GuideProgress, step: GuideStep | undefined): boolean {
  return !!step && progress.done.includes(step.id);
}

/** 사실이 바뀔 때마다: 지금 걸음의 할 일이 됐으면 done에 적는다 (걸음은 그대로) */
export function check(part: GuidePart, progress: GuideProgress, facts: GuideFacts): GuideProgress {
  if (progress.finished) return progress;
  const step = currentStep(part, progress, facts);
  if (!step) return { ...progress, finished: true };
  if (step.id !== progress.step) return enter(progress.topic, part, step, facts, progress);
  // 기준이 앞 조건을 못 갖춘 때 잡혔으면 (예: 예제 곡을 열기 전) 지금으로 다시 잡는다: 곡을 연 변화는 해낸 일이 아니다
  if (step.needs?.some((n) => n.rebase && !n.ok(progress.base))) return progress.base === facts ? progress : { ...progress, base: facts };
  if (!step.done || progress.done.includes(step.id) || !step.done(facts, progress.base)) return progress;
  return { ...progress, done: [...progress.done, step.id], skipped: progress.skipped.filter((id) => id !== step.id) };
}

/** "다음"(안 했으면 "건너뛰기"): 다음 걸음으로. 안 한 할 일 걸음은 건너뜀으로 적는다 */
export function next(part: GuidePart, progress: GuideProgress, facts: GuideFacts): GuideProgress {
  const shown = visibleSteps(part, facts, progress.step);
  const step = currentStep(part, progress, facts);
  if (!step) return progress.finished ? progress : { ...progress, finished: true };
  const skipped = step.done && !progress.done.includes(step.id) && !progress.skipped.includes(step.id) ? [...progress.skipped, step.id] : progress.skipped;
  return enter(progress.topic, part, shown[shown.indexOf(step) + 1], facts, { ...progress, skipped });
}

/** ◀: 앞 걸음 다시 보기 (한 일 기록은 그대로) */
export function back(part: GuidePart, progress: GuideProgress, facts: GuideFacts): GuideProgress {
  const shown = visibleSteps(part, facts, progress.step);
  const step = currentStep(part, progress, facts);
  const before = shown[(step ? shown.indexOf(step) : shown.length) - 1];
  if (!before) return progress;
  const { finished: _f, already: _a, ...rest } = progress;
  return { ...rest, step: before.id, base: facts };
}

/** 깨진 앞 조건 (첫 하나) */
export function brokenNeed(step: GuideStep | undefined, facts: GuideFacts): GuideNeed | undefined {
  return step?.needs?.find((n) => !n.ok(facts));
}

/** 정해진 걸음으로 (앞 조건이 깨졌을 때 "그 걸음으로") */
export function goTo(part: GuidePart, progress: GuideProgress, stepId: string, facts: GuideFacts): GuideProgress {
  const step = visibleSteps(part, facts).find((s) => s.id === stepId);
  return step ? enter(progress.topic, part, step, facts, { ...progress, finished: false }) : progress;
}

export type TopicStatus =
  | { readonly kind: "new" }
  | { readonly kind: "doing"; readonly at: number; readonly of: number }
  | { readonly kind: "done" }
  | { readonly kind: "unavailable"; readonly why: GuideTopic["title"] };

/** 주제 목록의 상태 (기본 조각의 진행으로 본다): 안 해 봄 / 하는 중 n/m / 끝 / 이 기기에서는 못 함 */
export function topicStatus(topic: GuideTopic, core: GuideProgress | undefined, facts: GuideFacts): TopicStatus {
  const can = topic.available(facts);
  if (can !== true) return { kind: "unavailable", why: can };
  if (!core) return { kind: "new" };
  if (core.finished) return { kind: "done" };
  return { kind: "doing", ...stepNumber(corePart(topic), core, facts) };
}

/** 진행을 저장하는 열쇠: 주제/조각 */
export const progressKey = (topic: string, part: string): string => `${topic}/${part}`;
