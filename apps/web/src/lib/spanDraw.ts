import { add, assignTab, cmp, toFloat, type Song, type TabTuning } from "@mmlce/core";
import { laneBox, laneValueToScreen, noteRect, timeToScreen, visiblePitch, visibleTime, type RollView } from "./roll";
import type { LaneItem } from "./volumeLaneEdit";
import type { SpanMarks } from "./similarSpans";

/**
 * 비슷한 구간 찾기의 표시를 캔버스에 그린다 (피아노롤, 타브, 볼륨 레인). 오선보는 StaffView가 같은 색과 뜻으로 그린다.
 * 들어올 음 = 초록 점선, 없어질 음 = 빨강 빗금·취소선, 길이가 바뀔 음 = 주황 선, 볼륨이 바뀔 음 = 주황 점선 막대나 숫자, 바뀐 음 = 초록 테두리
 */
type Css = (name: string) => string;
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

export function drawRollSpans(g: CanvasRenderingContext2D, o: { readonly view: RollView; readonly song: Song; readonly marks: SpanMarks; readonly css: Css; readonly laneShown: boolean }): void {
  const { view: v, marks: m } = o;
  const horizontal = v.orientation === "horizontal";
  const [from, to] = visibleTime(v);
  const [low, high] = visiblePitch(v);
  const green = o.css("--state-live");
  const orange = o.css("--state-stale");
  const danger = o.css("--danger");
  g.save();
  for (const t of o.song.tracks) {
    for (const n of t.notes) {
      const gone = m.removed.has(n.id);
      const dur = m.lengths.get(n.id);
      const vol = m.volumes.get(n.id);
      const changed = m.changed.has(n.id);
      if (!gone && !dur && vol === undefined && !changed) continue;
      const at = toFloat(n.start);
      if (at > to || at + Math.max(toFloat(n.dur), dur ? toFloat(dur) : 0) < from || n.pitch < low || n.pitch > high) continue;
      const r = noteRect(v, at, toFloat(n.dur), n.pitch);
      if (gone) {
        g.fillStyle = o.css("--panel");
        g.globalAlpha = 0.6;
        g.fillRect(r.x, r.y, r.w, r.h);
        g.globalAlpha = 1;
        hatchRect(g, r, danger);
        g.strokeStyle = danger;
        g.lineWidth = 1.5;
        g.strokeRect(r.x + 0.75, r.y + 0.75, Math.max(1, r.w - 1.5), Math.max(1, r.h - 1.5));
      }
      if (dur) {
        const l = noteRect(v, at, toFloat(dur), n.pitch);
        g.fillStyle = orange;
        if (horizontal) g.fillRect(l.x, l.y + l.h, Math.max(3, l.w), 3);
        else g.fillRect(l.x + l.w, l.y, 3, Math.max(3, l.h));
      }
      if (vol !== undefined && !o.laneShown) {
        g.fillStyle = orange;
        g.font = '11px "D2Coding", ui-monospace, Consolas, monospace';
        g.textAlign = "left";
        if (horizontal) g.fillText(`v${vol}`, r.x, r.y - 3);
        else g.fillText(`v${vol}`, r.x + r.w + 4, r.y + r.h);
      }
      if (changed) {
        g.strokeStyle = green;
        g.lineWidth = 2;
        g.strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
      }
    }
  }
  for (const n of m.incoming) {
    const at = toFloat(n.start);
    const len = toFloat(n.dur);
    if (at > to || at + len < from || n.pitch < low || n.pitch > high) continue;
    const r = noteRect(v, at, len, n.pitch);
    g.fillStyle = o.css("--panel");
    g.globalAlpha = 0.7;
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = green;
    g.globalAlpha = 0.18;
    g.fillRect(r.x, r.y, r.w, r.h);
    g.globalAlpha = 1;
    g.strokeStyle = green;
    g.lineWidth = 2;
    g.setLineDash([4, 3]);
    g.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
    g.setLineDash([]);
  }
  // 범위의 처음과 끝
  g.fillStyle = o.css("--accent");
  for (const at of [m.from, m.to].map(toFloat)) {
    if (at < from || at > to) continue;
    const p = timeToScreen(v, at);
    if (horizontal) g.fillRect(p - 1, 0, 2, v.height);
    else g.fillRect(0, p - 1, v.width, 2);
  }
  g.restore();
}

function hatchRect(g: CanvasRenderingContext2D, r: Rect, color: string): void {
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.beginPath();
  for (let x = r.x - r.h; x < r.x + r.w; x += 5) {
    g.moveTo(x, r.y + r.h);
    g.lineTo(x + r.h, r.y);
  }
  g.stroke();
  g.restore();
}

/** 볼륨 레인: 새 볼륨을 점선 막대로 ("볼륨도 옮기기"일 때) */
export function drawLaneSpans(g: CanvasRenderingContext2D, o: { readonly view: RollView; readonly items: readonly LaneItem[]; readonly marks: SpanMarks; readonly css: Css; readonly range: { readonly min: number; readonly max: number } }): void {
  const box = laneBox(o.view);
  if (!box || o.marks.volumes.size === 0) return;
  const horizontal = o.view.orientation === "horizontal";
  const [from, to] = visibleTime(o.view);
  const base = laneValueToScreen(o.view, o.range.min, o.range);
  g.save();
  g.beginPath();
  g.rect(box.x, box.y, box.w, box.h);
  g.clip();
  g.strokeStyle = o.css("--state-stale");
  g.lineWidth = 2;
  g.setLineDash([3, 2]);
  for (const it of o.items) {
    const vol = o.marks.volumes.get(it.bar.head.id);
    const a = toFloat(it.bar.start);
    const b = toFloat(it.bar.end);
    if (vol === undefined || b < from || a > to) continue;
    const p0 = timeToScreen(o.view, a);
    const p1 = timeToScreen(o.view, b);
    const p = Math.min(p0, p1);
    const w = Math.max(4, Math.abs(p1 - p0) - 2);
    const top = laneValueToScreen(o.view, vol, o.range);
    if (horizontal) g.strokeRect(p + 1, Math.min(top, base), w, Math.max(3, Math.abs(base - top)));
    else g.strokeRect(Math.min(top, base), p + 1, Math.max(3, Math.abs(base - top)), w);
  }
  g.restore();
}

export interface SpanTabNote {
  readonly t: number;
  readonly string: number;
  readonly fret: number;
}
/** 들어올 음의 줄과 프렛. 원본 음이 그려진 줄을 따른다 */
export function spanTab(marks: SpanMarks | undefined, tuning: TabTuning, strings: ReadonlyMap<string, number>, tracks: ReadonlySet<string>): SpanTabNote[] {
  const mine = marks?.incoming.filter((n) => tracks.has(n.trackId)) ?? [];
  if (mine.length === 0) return [];
  const prefer = new Map(mine.flatMap((n, k) => {
    const s = (n.sourceId ? strings.get(n.sourceId) : undefined) ?? n.tabString;
    return s ? [[`span${k}`, s] as const] : [];
  }));
  const events = assignTab(mine.map((n, k) => ({ id: `span${k}`, start: n.start, dur: n.dur, pitch: n.pitch, vol: 0, tie: "none" as const })), tuning, prefer);
  return events.flatMap((e) => e.notes.flatMap(({ at }) => (at ? [{ t: toFloat(e.start), string: at.string, fret: at.fret }] : [])));
}

export function drawTabSpans(
  g: CanvasRenderingContext2D,
  o: {
    readonly marks: SpanMarks;
    readonly song: Song;
    readonly incoming: readonly SpanTabNote[];
    readonly frets: readonly { readonly ids: readonly string[]; readonly string: number; readonly left: number; readonly width: number }[];
    readonly shownId: (id: string) => string;
    readonly x: (t: number) => number;
    readonly y: (string: number) => number;
    readonly left: (x: number) => number;
    readonly fontPx: number;
    readonly bottom: number;
    readonly minX: number;
    readonly maxX: number;
    readonly css: Css;
    readonly laneShown: boolean;
  },
): void {
  const { marks: m, fontPx, y } = o;
  const green = o.css("--state-live");
  const orange = o.css("--state-stale");
  const danger = o.css("--danger");
  const cells = new Map(o.frets.flatMap((f) => f.ids.map((id) => [id, f] as const)));
  g.save();
  g.textAlign = "left";
  g.setLineDash([]);
  for (const n of o.incoming) {
    const left = o.left(o.x(n.t));
    if (left > o.maxX + 20 || left < o.minX - 40) continue;
    const text = String(n.fret);
    const w = g.measureText(text).width + 4;
    const top = y(n.string) - fontPx / 2 - 1;
    g.fillStyle = o.css("--panel");
    g.fillRect(left, top, w, fontPx + 2);
    g.fillStyle = green;
    g.fillText(text, left + 2, y(n.string) + fontPx * 0.36);
    g.strokeStyle = green;
    g.lineWidth = 1.5;
    g.setLineDash([3, 2]);
    g.strokeRect(left - 1.5, top - 1.5, w + 3, fontPx + 5);
    g.setLineDash([]);
  }
  for (const id of m.removed) {
    const f = cells.get(o.shownId(id));
    if (!f) continue;
    g.strokeStyle = danger;
    g.lineWidth = 2;
    g.beginPath();
    // 같은 자리에 들어올 음이 겹쳐도 보이게 칸 밖까지 비스듬히 긋는다
    g.moveTo(f.left - 4, y(f.string) + fontPx / 2 + 1);
    g.lineTo(f.left + f.width + 4, y(f.string) - fontPx / 2 - 1);
    g.stroke();
  }
  const noteOf = new Map(o.song.tracks.flatMap((t) => t.notes.filter((n) => m.lengths.has(n.id)).map((n) => [n.id, n] as const)));
  for (const [id, dur] of m.lengths) {
    const f = cells.get(o.shownId(id));
    const n = noteOf.get(id);
    if (!f || !n) continue;
    const end = Math.min(o.maxX, o.x(toFloat(add(n.start, dur))));
    g.fillStyle = orange;
    g.fillRect(f.left, y(f.string) + fontPx / 2 + 2, Math.max(f.width, end - f.left - 2), 2.5);
  }
  if (!o.laneShown) {
    g.font = '10px "D2Coding", ui-monospace, Consolas, monospace';
    for (const [id, vol] of m.volumes) {
      const f = cells.get(o.shownId(id));
      if (!f) continue;
      g.fillStyle = orange;
      g.fillText(`v${vol}`, f.left + f.width + 1, y(f.string) - fontPx / 2 + 3);
    }
  }
  g.strokeStyle = green;
  g.lineWidth = 2;
  for (const id of m.changed) {
    const f = cells.get(o.shownId(id));
    if (f) g.strokeRect(f.left - 1.5, y(f.string) - fontPx / 2 - 2.5, f.width + 3, fontPx + 5);
  }
  g.fillStyle = o.css("--accent");
  for (const at of cmp(m.from, m.to) === 0 ? [] : [m.from, m.to]) {
    const p = o.x(toFloat(at));
    if (p >= o.minX && p <= o.maxX) g.fillRect(p - 1, 0, 2, o.bottom);
  }
  g.restore();
}
