import type { VoiceLevel, VoicePlace } from "@mmlce/mml";
import type { GameProfile } from "@mmlce/core";

/**
 * 연주 누락음 표시: 게임에서 빠질 음과 아슬아슬한 음에 피아노롤·타브·오선보가 같은 표시를 그린다.
 * 무엇이 빠지는지는 곡 검사(voiceDrops)가 정하고, 보기는 여기서 만든 음 id 표를 그리기만 한다
 */
export interface VoiceMark {
  /** drop = 빠짐(실선), near = 아슬아슬(점선). 연주 누락음 고치기 창에서 뺄 음일 뿐 자리에 걸리지 않으면 없음 */
  readonly level?: VoiceLevel | undefined;
  /** 연주 누락음 고치기 창이 열려 있는 동안 뺄 음 (흐리게) */
  readonly remove: boolean;
  /** 연주 누락음 고치기 창에서 끝을 줄일 음의 새 끝 (온음표 단위 자리) */
  readonly end?: number | undefined;
  /** 고치기 창에서 먼저 시작하게 밀 악구의 첫 음이면 앞당기는 시간 (ms) */
  readonly early?: number | undefined;
  /** 그 순간 이 구간의 소리 수와 한도 */
  readonly sounds: number;
  readonly limit: number;
}
/** 고치기 창이 열려 있는 동안 세 보기에 보일 바뀜: 뺄 음, 끝을 줄일 음과 새 끝, 밀 악구의 첫 음과 앞당기는 시간(ms) */
export interface VoiceEdits {
  readonly remove: ReadonlySet<string>;
  readonly cut: ReadonlyMap<string, number>;
  readonly early?: ReadonlyMap<string, number>;
}
const NO_EDITS: VoiceEdits = { remove: new Set(), cut: new Map() };
export type VoiceMarks = ReadonlyMap<string, VoiceMark>;

/** 음 id마다 표시. 한 음이 빠짐과 아슬아슬에 함께 걸리면 빠짐. 표시할 것이 없으면 없음 */
export function voiceMarksOf(places: readonly VoicePlace[], profile: GameProfile, edits: VoiceEdits = NO_EDITS): VoiceMarks | undefined {
  const limit = profile.voiceLimit?.voices ?? 0;
  const out = new Map<string, VoiceMark>();
  const edit = (id: string) => ({ remove: edits.remove.has(id), ...(edits.cut.has(id) ? { end: edits.cut.get(id)! } : {}), ...(edits.early?.has(id) ? { early: edits.early.get(id)! } : {}) });
  for (const p of places) {
    for (const n of p.notes) {
      for (const id of n.noteIds) {
        if (out.get(id)?.level === "drop") continue;
        out.set(id, { level: p.level, ...edit(id), sounds: p.level === "drop" ? limit + p.count : limit, limit });
      }
    }
  }
  for (const id of [...edits.remove, ...edits.cut.keys(), ...(edits.early?.keys() ?? [])]) if (!out.has(id)) out.set(id, { ...edit(id), sounds: 0, limit });
  return out.size > 0 ? out : undefined;
}

/** 음 표시를 화면에 보이는 음 id로 옮긴다 (타브·오선보는 꾸밈음을 본음에 붙여 그린다). 여럿이 겹치면 빠짐이 앞선다 */
export function shownVoiceMarks(marks: VoiceMarks | undefined, shownId: (id: string) => string): VoiceMarks | undefined {
  if (!marks) return undefined;
  const out = new Map<string, VoiceMark>();
  for (const [id, m] of marks) {
    const to = shownId(id);
    const was = out.get(to);
    const early = m.early ?? was?.early;
    const best = !was || (was.level !== "drop" && m.level === "drop") || (!was.level && m.level) ? m : was;
    if (best !== was || early !== was?.early) out.set(to, early === undefined || early === best.early ? best : { ...best, early });
  }
  return out;
}

/** 끝을 줄일 음에서 소리가 없어지는 구간 [새 끝, 지금 끝] (온음표 단위). 새 끝이 이 음 뒤면 없음 (&로 이은 음은 조각마다 본다) */
export function cutSpan(mark: VoiceMark | undefined, start: number, dur: number): readonly [number, number] | undefined {
  if (mark?.end === undefined || mark.end >= start + dur - 1e-9) return undefined;
  return [Math.max(start, mark.end), start + dur];
}

/** 캔버스에 줄어드는 끝을 그린다: 없어지는 부분(gone)은 바탕색으로 덮고 빗금, 새 끝에 선. 세로 롤은 시간이 위로 가므로 새 끝이 아래쪽이다 */
export function drawVoiceCut(
  g: CanvasRenderingContext2D,
  gone: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  horizontal: boolean,
  colors: { readonly line: string; readonly bg: string; readonly hatch?: CanvasPattern | null | undefined },
): void {
  g.globalAlpha = 0.65;
  g.fillStyle = colors.bg;
  g.fillRect(gone.x, gone.y, gone.w, gone.h);
  g.globalAlpha = 0.9;
  if (colors.hatch) {
    g.fillStyle = colors.hatch;
    g.fillRect(gone.x, gone.y, gone.w, gone.h);
  }
  g.globalAlpha = 1;
  g.fillStyle = colors.line;
  if (horizontal) g.fillRect(gone.x - 1, gone.y - 2, 2, gone.h + 4);
  else g.fillRect(gone.x - 2, gone.y + gone.h - 1, gone.w + 4, 2);
}

/** 먼저 시작하게 밀 악구 위의 글 (세 보기가 같다). 시간이 위로 가는 세로 롤에서는 앞이 아래쪽이다 */
export const earlyText = (ms: number, horizontal = true) => `${horizontal ? "←" : "↓"} ${ms}ms`;

/** 캔버스에 화살표와 ms를 그린다. x, y는 글의 왼쪽 아래. 음 위에 겹쳐도 읽히게 바탕을 깐다 */
export function drawVoiceEarly(g: CanvasRenderingContext2D, text: string, x: number, y: number, colors: { readonly ink: string; readonly bg: string }): void {
  const w = g.measureText(text).width;
  g.globalAlpha = 0.85;
  g.fillStyle = colors.bg;
  g.fillRect(x - 2, y - 11, w + 4, 13);
  g.globalAlpha = 1;
  g.fillStyle = colors.ink;
  g.fillText(text, x, y);
}

/** 캔버스에 표시 하나를 그린다: 뺄 음은 바탕색으로 흐리게, 빠질 음은 실선 테두리, 아슬아슬한 음은 점선 테두리 */
export function drawVoiceMark(
  g: CanvasRenderingContext2D,
  mark: VoiceMark,
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  colors: { readonly warn: string; readonly bg: string; readonly hatch?: CanvasPattern | null | undefined },
): void {
  if (mark.remove) {
    g.globalAlpha = 0.65;
    g.fillStyle = colors.bg;
    g.fillRect(box.x, box.y, box.w, box.h);
    g.globalAlpha = 1;
  }
  if (!mark.level) return;
  if (mark.level === "drop" && colors.hatch) {
    g.globalAlpha = 0.9;
    g.fillStyle = colors.hatch;
    g.fillRect(box.x, box.y, box.w, box.h);
    g.globalAlpha = 1;
  }
  g.strokeStyle = colors.warn;
  g.lineWidth = 2;
  g.setLineDash(mark.level === "near" ? [3, 3] : []);
  g.strokeRect(box.x, box.y, box.w, box.h);
  g.setLineDash([]);
}
