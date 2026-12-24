import type { Note, Rat, Song } from "@mmlce/core";
import { droppedBars, droppedListenStart, type MergeListenMode } from "./chordTools";

/** 음을 빼는 창(화음 병합, 글자 수 조정하기)이 듣기에 넘기는 것. 창의 상태가 바뀌면 다시 읽는다 */
export interface DropListenSource {
  readonly song: Song;
  /** 들을 것이 있고 계산이 끝났는지 */
  readonly can: boolean;
  /** 되풀이할 마디를 찾을 음: 빠지는 음과 바뀌는 음 */
  readonly notes: readonly Note[];
  readonly cursor: Rat | undefined;
  /** 이 창이 시작한 미리 듣기가 소리 나는 중인지 */
  readonly listening: boolean;
  /** 그 소리의 곡 */
  readonly make: (mode: MergeListenMode) => Song | undefined;
  readonly onlisten: ((song: Song, opts: { from?: Rat | undefined; range?: readonly [Rat, Rat] | undefined; keep?: boolean }) => Promise<boolean>) | undefined;
  readonly onstop: (() => void) | undefined;
}

/**
 * 음을 빼는 창의 "들어 보기" 상태: 바꾸기 전·바꾼 뒤·빠지는 음만을 곡 전체로 듣거나, 빠지는 음이 있는 마디만 되풀이해 듣는다.
 * 앱의 반복 구간과 커서는 건드리지 않는다. 버튼 줄은 DropListenRow
 */
export class DropListen {
  /** 마지막에 선택한 소리 */
  mode = $state<MergeListenMode | undefined>(undefined);
  /** 마디로 듣는 중이면 그 구간 번호 (bars 안) */
  barIndex = $state<number | undefined>(undefined);
  /** 마디 그림에 보이는 마디 (멈춰도 남는다) */
  shownBar = $state<number | undefined>(undefined);
  readonly bars = $derived.by(() => (this.source().can ? droppedBars(this.source().song, this.source().notes) : []));
  readonly barListening = $derived.by(() => this.source().listening && this.barIndex !== undefined);

  constructor(private readonly source: () => DropListenSource) {}

  /** 소리 버튼: 듣는 중이면 지금 자리(마디로 듣는 중이면 그 마디)에서 그 소리로 이어 가고, 같은 버튼이면 멈춘다 */
  listen(mode: MergeListenMode): void {
    const s = this.source();
    if (!s.can || !s.onlisten) return;
    if (s.listening && this.mode === mode) return s.onstop?.();
    this.play(mode);
  }

  play(mode: MergeListenMode): void {
    const s = this.source();
    if (!s.can || !s.onlisten) return;
    const next = s.make(mode);
    if (!next) return;
    this.mode = mode;
    if (s.listening && this.barIndex !== undefined) {
      const b = this.bars[this.barIndex];
      if (b) void s.onlisten(next, { range: [b.from, b.to], keep: true });
      return;
    }
    if (s.listening) return void s.onlisten(next, { keep: true });
    this.barIndex = undefined;
    void s.onlisten(next, mode === "dropped" ? { from: droppedListenStart(s.song, s.notes, s.cursor) } : {});
  }

  /** 그 마디 구간을 되풀이한다 (소리는 마지막에 선택한 것, 없으면 바꾸기 전). 듣고 있는 마디를 다시 누르면 멈춘다 */
  listenBar(i: number): void {
    const s = this.source();
    if (!s.can || !s.onlisten || i < 0 || i >= this.bars.length) return;
    if (this.barListening && this.barIndex === i) return s.onstop?.();
    const b = this.bars[i]!;
    const mode = this.mode ?? "before";
    const next = s.make(mode);
    if (!next) return;
    this.mode = mode;
    this.barIndex = i;
    this.shownBar = i;
    void s.onlisten(next, { range: [b.from, b.to] });
  }

  stepBar(delta: number): void {
    if (this.bars.length === 0) return;
    const at = this.barListening && this.barIndex !== undefined ? this.barIndex + delta : delta > 0 ? 0 : this.bars.length - 1;
    this.listenBar(Math.min(this.bars.length - 1, Math.max(0, at)));
  }

  /** 곡 자리 하나부터 듣는다 (마디 되풀이는 끝낸다) */
  listenFrom(from: Rat): void {
    const s = this.source();
    if (!s.can || !s.onlisten) return;
    const mode = this.mode ?? "before";
    const next = s.make(mode);
    if (!next) return;
    this.mode = mode;
    this.barIndex = undefined;
    void s.onlisten(next, { from });
  }

  /** 결과가 바뀌었다: 멈추고 마디도 놓는다. 소리를 준비 중이라 listening이 아직 false여도 그 요청을 끊어야 하므로 늘 부른다 */
  reset(): void {
    this.source().onstop?.();
    this.barIndex = undefined;
    this.shownBar = undefined;
  }

  barLabel(i: number): string {
    const b = this.bars[i];
    return b ? (b.lastBar > b.bar ? `${b.bar}-${b.lastBar}` : String(b.bar)) : "";
  }
}
