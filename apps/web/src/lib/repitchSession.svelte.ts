import { cmp, pitchForLetter, repitch as repitchNotes, repitchGroups, repitchGroupsFrom, repitchStart, repitchStep, type Note, type Song } from "@mmlce/core";
import { t } from "./i18n.svelte";
import { REPITCH_LABEL } from "./staffSelect";

/** 높이만 다시 넣기가 보기에서 쓰는 것. 보기마다 다른 것은 여기뿐이고, 차례·덩어리·되돌리기는 같다 */
export interface RepitchHost {
  /** 고른 트랙 */
  track(): { readonly id: string; readonly notes: readonly Note[] } | undefined;
  /** 지금 보기에 그려진 음 (그 밖의 음은 건너뛴다) */
  drawn(): ReadonlySet<string>;
  /** 편집 커서 (온음표) */
  cursor(): number | undefined;
  /** 그 음을 적는 조표 */
  fifthsAt(note: Note): number | undefined;
  /** 바꾼 음 목록을 넣는다. 거절하면 false */
  put(trackId: string, notes: Note[], label: string): boolean | void;
  /** 미리 듣기 */
  preview(pitch: number): void;
  /** 방금 바꾼 덩어리를 고른 음으로 (↑↓·Shift+↑↓가 그 덩어리를 함께 옮긴다) */
  select(ids: readonly string[]): void;
  reveal(note: Note): void;
  /** 이 음들의 높이를 정했다 (지금 높이와 같아도) */
  filled?(ids: readonly string[]): void;
}

/**
 * 높이만 다시 넣기: 리듬·v·&는 그대로 두고 높이만 차례로 바꾼다. 셈은 core/repitch.ts이고, 여기는 켜져 있는 동안의 상태와 차례다.
 * 오선보에서 만든 것을 꺼내 피아노롤과 타브도 같은 것을 쓴다 (설계_두드려_음_넣기.md 결정 3).
 * 옥타브 기준은 넣을 때마다 지금 곡의 앞 음에서 읽고, 실행 취소·다시 실행은 stepped가 앞뒤 곡을 견주어 바꿀 음을 맞춘다
 */
export class RepitchSession {
  /** 켜져 있으면 바꿀 음(덩어리 대표 음 id)과 알림 */
  state = $state.raw<{ readonly target: string | undefined; readonly note: string } | undefined>(undefined);
  /** 켤 때(또는 트랙을 옮길 때)의 덩어리. 입력 도중 높이가 같아져 이어진 음도 따로 넣을 수 있게 이것으로 나눈다 */
  private base = $state.raw<Note[][]>([]);
  private trackId: string | undefined;

  constructor(private readonly host: RepitchHost) {}

  get on(): boolean {
    return this.state !== undefined;
  }

  private groups(notes: readonly Note[]): Note[][] {
    return repitchGroupsFrom(this.base, notes);
  }

  /** first부터 켠다 (없으면 커서 자리 또는 그 뒤의 첫 음). 바꿀 음을 돌려준다 */
  start(first?: Note): Note | undefined {
    const track = this.host.track();
    if (!track) return undefined;
    const from = first ?? repitchStart(track.notes, this.host.drawn(), this.host.cursor());
    this.trackId = track.id;
    this.base = repitchGroups(track.notes);
    this.state = { target: from?.id, note: "" };
    return from;
  }

  stop(): void {
    this.state = undefined;
  }

  /** 음을 눌러 바꿀 음으로. 다른 트랙이면 그 트랙의 지금 덩어리를 켤 때의 덩어리로 */
  aim(trackId: string, notes: readonly Note[], note: Note): void {
    if (trackId !== this.trackId) {
      this.trackId = trackId;
      this.base = repitchGroups(notes);
    }
    this.state = { target: note.id, note: "" };
  }

  /** 트랙을 바꾸거나(새 트랙의 커서 자리 뒤 첫 음) 실행 취소 등으로 바꿀 음이 없어지면 다시 잡는다 */
  follow(): void {
    const track = this.host.track();
    if (!this.state || !track) return;
    const moved = track.id !== this.trackId;
    this.trackId = track.id;
    if (moved) this.base = repitchGroups(track.notes);
    const target = this.state.target;
    if (!moved && target !== undefined && track.notes.some((n) => n.id === target)) return;
    this.state = { ...this.state, target: repitchStart(track.notes, this.host.drawn(), this.host.cursor())?.id };
  }

  /** 바꿀 음 덩어리 (표시용) */
  targets(notes: readonly Note[] | undefined): ReadonlySet<string> {
    const id = this.state?.target;
    if (!id || !notes) return new Set();
    return new Set((this.groups(notes).find((g) => g.some((n) => n.id === id)) ?? []).map((n) => n.id));
  }

  /** 몇 번째 덩어리인지와 전체 수 (줄에 보인다) */
  place(notes: readonly Note[] | undefined): { readonly at: number; readonly of: number } | undefined {
    const id = this.state?.target;
    if (!id || !notes) return undefined;
    const groups = this.groups(notes);
    const at = groups.findIndex((g) => g.some((n) => n.id === id));
    return at < 0 ? undefined : { at: at + 1, of: groups.length };
  }

  /**
   * 바꿀 음을 이 높이로 하고 다음 음으로. 잠긴 트랙 등으로 거절되면 제자리에 남는다.
   * replace: 바꿀 음 대신 이 음을 (두 자리 프렛의 둘째 숫자: 방금 바꾼 음). stamp: 넣기 전에 음 목록을 다듬는다 (타브가 줄을 적는다)
   */
  put(pitch: number, options: { readonly preview?: boolean; readonly replace?: string | undefined; readonly stamp?: ((notes: Note[], ids: ReadonlySet<string>) => Note[]) | undefined } = {}): boolean {
    const track = this.host.track();
    const id = options.replace ?? this.state?.target;
    if (!this.state || !track || !id) return false;
    const before = track.notes;
    const target = before.find((n) => n.id === id);
    if (!target) return false;
    const groups = this.groups(before);
    const done = repitchNotes(before, target.id, pitch, groups);
    if (!done) return false;
    // 켤 때의 덩어리. 다음 음도 켤 때의 덩어리로 (새로 이어진 음을 건너뛰지 않게)
    const group = groups.find((g) => g.some((n) => n.id === target.id)) ?? [target];
    const ids = group.map((n) => n.id);
    const next = options.stamp ? options.stamp(done.notes, new Set(ids)) : done.notes;
    if ((done.ids.length > 0 || options.stamp) && this.host.put(track.id, next, REPITCH_LABEL) === false) return false;
    if (options.preview ?? true) this.host.preview(pitch);
    this.host.select(ids);
    this.host.filled?.(ids);
    const drawn = this.host.drawn();
    const step = repitchStep(before, drawn, target.id, 1, groups);
    const note = step.note ? (step.skipped > 0 ? t("ui.staffRepitchSkipped", { n: step.skipped }) : "") : t("ui.staffRepitchLast");
    this.state = { target: step.note?.id ?? target.id, note };
    if (step.note) this.host.reveal(step.note);
    return true;
  }

  /** MIDI 건반: 함께 누른 건반 가운데 가장 높은 음 하나만. 조표를 보지 않고 v도 바꾸지 않는다. 소리는 건반이 이미 냈다 */
  midi(pitches: readonly number[]): void {
    if (pitches.length > 0) this.put(Math.max(...pitches), { preview: false });
  }

  /**
   * 음 이름 글자(A-G). 옥타브 기준 = 지금 곡에서 바꿀 음 바로 앞 음의 높이 (보통 방금 넣은 음. 따로 기억하지 않아
   * ↑↓·Shift+↑↓ 고침, 실행 취소 뒤에도 맞다). 앞 음이 없으면 바꿀 음의 지금 높이
   */
  letter(letter: string): void {
    const track = this.host.track();
    const target = track?.notes.find((n) => n.id === this.state?.target);
    if (!track || !target) return;
    const before = repitchStep(track.notes, this.host.drawn(), target.id, -1, this.groups(track.notes)).note;
    const pitch = pitchForLetter(letter, before?.pitch ?? target.pitch, this.host.fifthsAt(target));
    if (pitch !== undefined) this.put(pitch);
  }

  /** 바꾸지 않고 앞·뒤 음으로 (←→, 입력판) */
  move(dir: 1 | -1): void {
    const track = this.host.track();
    if (!this.state?.target || !track) return;
    const step = repitchStep(track.notes, this.host.drawn(), this.state.target, dir, this.groups(track.notes));
    if (!step.note) {
      this.state = { ...this.state, note: dir > 0 ? t("ui.staffRepitchLast") : "" };
      return;
    }
    this.state = { target: step.note.id, note: step.skipped > 0 ? t("ui.staffRepitchSkipped", { n: step.skipped }) : "" };
    this.host.reveal(step.note);
  }

  /**
   * 앱이 실행 취소·다시 실행한 뒤 부른다 (단추·단축키 모두). 그 명령이 높이 다시 넣기면 앞뒤 곡을 견주어 높이가 바뀐 음을 찾고,
   * 실행 취소면 그 음을, 다시 실행이면 그 다음 음을 바꿀 음으로 한다. 따로 쌓아 둔 기록이 없어 몇 번을 오가도 어긋나지 않는다.
   * ↑↓ 고침 등 다른 명령이면 그대로 (높이가 우연히 같아진 것을 실행 취소로 보지 않는다)
   */
  stepped(kind: "undo" | "redo", label: string | undefined, before: Song, after: Song): void {
    const id = this.trackId;
    if (!this.state || label !== REPITCH_LABEL || !id || this.host.track()?.id !== id) return;
    const was = new Map((before.tracks.find((tr) => tr.id === id)?.notes ?? []).map((n) => [n.id, n.pitch]));
    const notes = after.tracks.find((tr) => tr.id === id)?.notes ?? [];
    const changed = notes.filter((n) => was.has(n.id) && was.get(n.id) !== n.pitch).sort((a, b) => cmp(a.start, b.start))[0];
    if (!changed) return;
    const drawn = this.host.drawn();
    const groups = this.groups(notes);
    const group = groups.find((g) => g.some((n) => n.id === changed.id));
    const here = group?.find((n) => drawn.has(n.id)) ?? changed;
    const target = kind === "undo" ? here : (repitchStep(notes, drawn, here.id, 1, groups).note ?? here);
    this.state = { target: target.id, note: "" };
  }
}
