import { fitPlan, octaveShifts, octaveSong, planVoiceFix, planVoiceShift, type FitPlan } from "../src/index.js";
import { scopeTest } from "../src/plan-basis.js";
import { verifyPlan, type PlanFault } from "../src/plan-verify.js";
import type { PlanEdit } from "../src/voice-risk.js";
import type { PlanCase } from "./plan-songs.js";

/** 한 곡에 계획 하나를 돌리고 끝 확인을 한 결과 */
export type PlanTool = "fix" | "shift" | "track" | "octave" | "plan";
export const PLAN_TOOLS: readonly PlanTool[] = ["fix", "shift", "track", "octave", "plan"];

export function runCase(c: PlanCase, tool: PlanTool): readonly PlanFault[] {
  const { song, profile, locked, melody, support, near } = c;
  const heard = c.canonicalOf ? { canonicalOf: c.canonicalOf } : {};
  const within = scopeTest(c.spans ? { spans: c.spans } : undefined);
  const scope = within ? { within } : {};
  const check = { before: song, profile, locked, melody, ...heard };
  const edits = (...list: PlanEdit[]) => new Set(list);
  switch (tool) {
    case "fix": {
      const p = planVoiceFix(song, profile, { ...heard, ...scope, locked, melody, support, near, way: c.way, distribute: c.distribute });
      return verifyPlan({ ...check, ...scope, after: p.after, edits: edits("voice", ...(p.moved > 0 ? ["spread" as const] : [])), claims: { removed: p.removed.map((n) => n.noteId), cut: p.cut.map((n) => n.noteId) } });
    }
    case "shift":
    case "track": {
      const p = planVoiceShift(song, profile, { ...heard, ...scope, locked, melody, support, near, unit: tool === "track" ? "track" : "phrase" });
      return verifyPlan({ ...check, ...scope, after: p.after, edits: edits("shift") });
    }
    case "octave": {
      const [first] = octaveShifts(song, profile, { ...heard, ...scope, locked, melody });
      if (!first) return [];
      const after = octaveSong(song, profile, first, { ...heard, ...scope, locked, melody });
      if (!after) throw new Error("미리 센 옮기기를 적용할 수 없다");
      return verifyPlan({ ...check, ...scope, after, edits: edits("octave") });
    }
    case "plan": {
      const p = casePlan(c);
      return p.problem ? [] : verifyPlan({ ...check, after: p.song, target: c.target, edits: edits("merge", "fit", ...(c.voices ? ["voice" as const] : [])), joined: joinedBy(p), claims: { removed: p.drops.map((d) => d.notes[0]!.id), blocked: blockedBy(p) } });
    }
  }
}

export const casePlan = (c: PlanCase): FitPlan =>
  fitPlan(c.song, c.profile, { target: c.target, cut: c.cut, locked: c.locked, ...(c.canonicalOf ? { canonicalOf: c.canonicalOf } : {}), ...(c.voices ? { voices: { melody: c.melody, support: c.support, near: c.near, way: c.way } } : {}) });

const joinedBy = (p: FitPlan) =>
  new Map(p.rows.flatMap((r) => r.steps.flatMap((s) => (s.kind === "join" ? s.from.map((id) => [id, r.players.find((x) => !s.from.includes(x))!] as const) : []))));

const blockedBy = (p: FitPlan) => new Set(p.rows.filter((r) => r.blocked).flatMap((r) => p.song.tracks.filter((t) => r.players.includes(t.playerId)).map((t) => t.id)));
