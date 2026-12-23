/**
 * 펜 신호 확인 (설정 → 실험실): 네모 칸에 들어온 포인터 신호를 모아 글로 만든다.
 * 애플펜슬·S펜이 실제로 무엇을 보내는지(띄우기, 옆 버튼, 손바닥 터치, OS가 가져간 취소) 기기에서 재 보는 데 쓴다.
 * 곡과 앱 동작에는 아무것도 하지 않는다. 화면 조각(PenProbe.svelte)과 나눠 Vitest로 시험한다
 */

/** 한 번 들어온 신호 (PointerEvent에서 필요한 값만) */
export interface ProbeInput {
  readonly type: string;
  readonly pointerType: string;
  readonly pointerId: number;
  readonly isPrimary: boolean;
  readonly button: number;
  readonly buttons: number;
  readonly pressure: number;
  readonly tiltX: number;
  readonly tiltY: number;
  /** 펜 굴리기 각도(0-359). 애플펜슬 프로 굴리기가 웹에 오는지 보려고 적는다 (편집에는 쓰지 않음) */
  readonly twist: number;
  readonly width: number;
  readonly height: number;
  /** 칸을 처음 만진 뒤로 지난 ms */
  readonly t: number;
}

/** 글 한 줄. 같은 손가락·펜의 연이은 move는 한 줄로 묶는다 */
export interface ProbeLine extends ProbeInput {
  /** 묶인 move 수 (move가 아니면 1) */
  count: number;
  /** 묶인 move의 마지막 시각 */
  tEnd: number;
  pMin: number;
  pMax: number;
  /** 터치가 닿은 때의 펜 상태 (손바닥 판정용): 펜이 닿아 있었는지, 펜을 뗀 뒤 몇 ms인지 */
  note?: string | undefined;
}

/** 포인터 종류별로 모은 수 */
export interface KindSummary {
  downs: number;
  /** 누르지 않은 채 움직임(buttons 0)의 수. 펜이면 띄우기 신호 */
  hoverMoves: number;
  cancels: number;
  /** 들어온 buttons 값들 */
  buttons: Set<number>;
  /** pointerdown의 button 값들 (S펜 옆 버튼은 2로 올 수 있다) */
  downButtons: Set<number>;
  pMax: number;
  tiltSeen: boolean;
  /** 0이 아닌 twist 값의 가장 작은 값·가장 큰 값 (없으면 undefined) */
  twistMin?: number;
  twistMax?: number;
}

/** 줄을 이만큼만 남긴다 (오래된 줄부터 버림. 요약은 처음부터 센다). 펜과 손바닥 move가 섞이면 줄이 빨리 늘어 넉넉히 둔다 */
export const PROBE_MAX_LINES = 1500;

export class PenProbeLog {
  lines: ProbeLine[] = [];
  dropped = 0;
  kinds = new Map<string, KindSummary>();
  /** 펜이 닿아 있는 pointerId */
  private penDown = new Set<number>();
  private lastPenUp: number | undefined;
  /** 펜이 닿아 있는 동안 새로 닿은 터치 */
  touchesWhilePen = 0;
  /** 펜을 뗀 뒤 1초 안에 닿은 터치들의 간격(ms) */
  touchGapsAfterPen: number[] = [];
  /** 지금 닿아 있는 터치 수의 최대 */
  maxTouches = 0;
  private touchDown = new Set<number>();
  contextMenus = 0;

  private kind(k: string): KindSummary {
    let s = this.kinds.get(k);
    if (!s) {
      s = { downs: 0, hoverMoves: 0, cancels: 0, buttons: new Set(), downButtons: new Set(), pMax: 0, tiltSeen: false };
      this.kinds.set(k, s);
    }
    return s;
  }

  /** 오른쪽 클릭 메뉴 신호 (S펜 옆 버튼이 이 길로 올 수 있다) */
  addContextMenu(t: number): void {
    this.contextMenus++;
    this.push({ type: "contextmenu", pointerType: "-", pointerId: -1, isPrimary: false, button: -1, buttons: -1, pressure: 0, tiltX: 0, tiltY: 0, twist: 0, width: 0, height: 0, t, count: 1, tEnd: t, pMin: 0, pMax: 0 });
  }

  add(e: ProbeInput): void {
    const s = this.kind(e.pointerType);
    s.buttons.add(e.buttons);
    s.pMax = Math.max(s.pMax, e.pressure);
    if (e.tiltX !== 0 || e.tiltY !== 0) s.tiltSeen = true;
    if (e.twist !== 0) {
      s.twistMin = Math.min(s.twistMin ?? e.twist, e.twist);
      s.twistMax = Math.max(s.twistMax ?? e.twist, e.twist);
    }
    let note: string | undefined;
    if (e.type === "pointerdown") {
      s.downs++;
      s.downButtons.add(e.button);
      if (e.pointerType === "pen") {
        // 떼는 신호 없이 사라진 펜은 새 펜 누름에서 지운다
        this.penDown.clear();
        this.penDown.add(e.pointerId);
      } else if (e.pointerType === "touch") {
        this.touchDown.add(e.pointerId);
        this.maxTouches = Math.max(this.maxTouches, this.touchDown.size);
        if (this.penDown.size > 0) {
          this.touchesWhilePen++;
          note = "pen-down";
        } else if (this.lastPenUp !== undefined) {
          const gap = Math.round(e.t - this.lastPenUp);
          note = `pen-up+${gap}ms`;
          if (gap <= 1000) this.touchGapsAfterPen.push(gap);
        }
      }
    } else if (e.type === "pointerup" || e.type === "pointercancel") {
      if (e.type === "pointercancel") s.cancels++;
      if (e.pointerType === "pen" && this.penDown.delete(e.pointerId)) this.lastPenUp = e.t;
      if (e.pointerType === "touch") this.touchDown.delete(e.pointerId);
    } else if (e.type === "pointermove" && e.buttons === 0) {
      s.hoverMoves++;
    }
    const last = this.lines[this.lines.length - 1];
    if (e.type === "pointermove" && last && last.type === "pointermove" && last.pointerId === e.pointerId && last.pointerType === e.pointerType && last.buttons === e.buttons) {
      last.count++;
      last.tEnd = e.t;
      last.pMin = Math.min(last.pMin, e.pressure);
      last.pMax = Math.max(last.pMax, e.pressure);
      return;
    }
    this.push({ ...e, count: 1, tEnd: e.t, pMin: e.pressure, pMax: e.pressure, note });
  }

  private push(line: ProbeLine): void {
    this.lines.push(line);
    if (this.lines.length > PROBE_MAX_LINES) {
      this.lines.shift();
      this.dropped++;
    }
  }

  /** 요약 줄들 (화면 위쪽과 복사 글 앞부분) */
  summary(): string[] {
    const out: string[] = [];
    for (const [k, s] of this.kinds) {
      out.push(
        `${k}: down ${s.downs}, hover-move ${s.hoverMoves}, cancel ${s.cancels}, buttons {${[...s.buttons].sort((a, b) => a - b).join(",")}}, down-button {${[...s.downButtons].sort((a, b) => a - b).join(",")}}, pressure-max ${s.pMax.toFixed(2)}, tilt ${s.tiltSeen ? "yes" : "no"}, twist ${s.twistMin === undefined ? "none" : `${s.twistMin}-${s.twistMax}`}`,
      );
    }
    if (this.kinds.has("pen") || this.kinds.has("touch")) {
      const gaps = this.touchGapsAfterPen;
      out.push(`touch while pen down ${this.touchesWhilePen}, touch ≤1s after pen up ${gaps.length}${gaps.length ? ` (min ${Math.min(...gaps)}ms)` : ""}, max touches ${this.maxTouches}`);
    }
    out.push(`contextmenu ${this.contextMenus}`);
    return out;
  }

  /** 줄 하나를 글로 */
  static format(l: ProbeLine): string {
    if (l.type === "contextmenu") return `${l.t.toFixed(0).padStart(6)} contextmenu`;
    const ty = l.type.replace(/^pointer/, "");
    const p = l.count > 1 ? `p${l.pMin.toFixed(2)}-${l.pMax.toFixed(2)}` : `p${l.pressure.toFixed(2)}`;
    const span = l.count > 1 ? ` x${l.count} ${Math.round(l.tEnd - l.t)}ms` : "";
    const tilt = l.tiltX !== 0 || l.tiltY !== 0 ? ` tilt${l.tiltX},${l.tiltY}` : "";
    const twist = l.twist !== 0 ? ` tw${Math.round(l.twist)}` : "";
    const size = l.width > 1 || l.height > 1 ? ` ${Math.round(l.width)}x${Math.round(l.height)}` : "";
    return `${l.t.toFixed(0).padStart(6)} ${ty} ${l.pointerType}#${l.pointerId}${l.isPrimary ? "" : "'"} b${l.button} bs${l.buttons} ${p}${tilt}${twist}${size}${span}${l.note ? ` [${l.note}]` : ""}`;
  }

  /** 복사할 글 전체 */
  report(head: readonly string[]): string {
    return [...head, "", "# summary", ...this.summary(), "", `# events${this.dropped ? ` (older ${this.dropped} dropped)` : ""}`, ...this.lines.map(PenProbeLog.format)].join("\n");
  }
}
