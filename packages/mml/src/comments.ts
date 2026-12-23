import { add, cmp, div, eq, mul, sub, textLimit, ZERO, type Command, type LengthLimit, type Note, type Rat, type Song, type Track, type TrackComment, type TrackText } from "@mmlce/core";
import { parseMml, type ParsedComment } from "./parser.js";
import { sameSound } from "./compare.js";

/**
 * 주석(/* *\/)과 줄바꿈 지키기.
 * 주석·줄바꿈은 트랙 원문(mml) 글 안에만 산다. 피아노 롤 편집·마디 넣기·빼기·글자 수 줄이기처럼 원문을 버리거나
 * 출력기로 새로 쓰는 편집을 하면 같이 사라졌다. 실행 취소 기록(History)이 명령마다 keepTrackComments를 불러
 * 원문이 사라진 트랙의 주석·줄바꿈을 Track.comments에 담고, 출력기가 새로 쓴 글에는 같은 자리에 다시 적는다.
 * 게임에 넣는 글(gameReadyText)은 지금처럼 주석·줄바꿈을 모두 벗긴다
 */

/** 원문에서 주석·줄바꿈을 곡 위치(원문 앞 자리 offset 포함)와 함께 글 순서대로 꺼낸다 */
export function textComments(source: TrackText): TrackComment[] {
  if (!mayHaveComments(source.text)) return [];
  // 원문은 늘 자기 셈으로 읽는다 (PC 틱 셈 원문은 그 셈으로 읽어야 주석 자리가 음 자리와 맞다)
  const lengths = textLimit(source, undefined);
  return parseMml(source.text, lengths ? { lengths } : {}).comments.map((c) => fromParsed(c, source.offset));
}

/** 트랙의 주석·줄바꿈: 원문이 있으면 원문에서, 없으면 담아 둔 것 */
export function trackComments(track: Pick<Track, "mml" | "comments">): readonly TrackComment[] {
  return track.mml ? textComments(track.mml) : (track.comments ?? []);
}

function fromParsed(c: ParsedComment, offset: Rat | undefined): TrackComment {
  const at = offset ? add(c.at, offset) : c.at;
  return c.kind === "comment" ? { kind: "comment", at, text: c.text } : { kind: "break", at, lines: c.lines };
}

/** 주석이나 줄바꿈이 있을 수 있는 글인지 (읽지 않고 빨리 거른다) */
function mayHaveComments(text: string): boolean {
  return text.includes("/*") || text.includes("\n") || text.includes("\r");
}

/** 주석 하나를 글로. 글 안의 *\/는 주석이 일찍 닫히지 않게 * /로 바꾼다 (원문에서 꺼낸 주석에는 없다) */
function commentText(c: TrackComment): string {
  return c.kind === "comment" ? `/*${c.text.replace(/\*\//g, "* /")}*/` : "\n".repeat(c.lines);
}

/**
 * 출력기가 쓴 글(주석·줄바꿈 없음)에 주석·줄바꿈을 자리에 맞게 다시 적는다. 음·쉼표·템포는 그대로다.
 * 주석은 그 자리를 품은 음·쉼표 앞에 (음 한가운데 자리면 그 음 앞), 줄바꿈은 그 자리나 그 뒤 첫 음·쉼표 앞에 적는다.
 * 앞 음과의 사이에 낀 o·v·l·t·<·>보다 앞, 앞 음의 &보다 뒤다. 뒤에 음·쉼표가 없으면 글 끝에 적는다.
 * 같은 자리에 적는 것은 받은 순서대로. offset은 글의 시작 자리 (주석 자리는 곡 위치).
 * lengths는 글을 읽을 셈 (원문에 적을 때는 그 원문의 셈 textLimit. 없으면 정확한 분수)
 */
export function withComments(text: string, comments: readonly TrackComment[], offset?: Rat, lengths?: LengthLimit): string {
  if (comments.length === 0) return text;
  const parsed = parseMml(text, lengths ? { lengths } : {});
  const items = [...parsed.notes, ...parsed.rests].sort((a, b) => a.span[0] - b.span[0]);
  /** k번째 음·쉼표 앞에 적을 글 자리: 앞 음·쉼표 끝(그 뒤 &까지) */
  const before = (k: number): number => {
    if (k === 0) return 0;
    let at = items[k - 1]!.span[1];
    while (text[at] === "&") at++;
    return at;
  };
  const inserts: { at: number; text: string }[] = [];
  for (const c of comments) {
    const at = offset ? sub(c.at, offset) : c.at;
    // 주석: 그 자리를 품은 첫 음·쉼표(끝이 자리보다 뒤), 줄바꿈: 그 자리나 그 뒤에서 시작하는 첫 음·쉼표
    const k = items.findIndex((it) => (c.kind === "comment" ? cmp(add(it.start, it.dur), at) > 0 : cmp(it.start, at) >= 0));
    inserts.push({ at: k < 0 ? text.length : before(k), text: commentText(c) });
  }
  // 글 자리 순, 같은 자리는 받은 순서 (sort는 안정 정렬)
  inserts.sort((a, b) => a.at - b.at);
  let out = "";
  let from = 0;
  for (const ins of inserts) {
    out += text.slice(from, ins.at) + ins.text;
    from = ins.at;
  }
  return out + text.slice(from);
}

/**
 * 편집 앞뒤로 음이 옮겨 간 대로 주석·줄바꿈 자리도 옮긴다 (명령이 곡 위치를 옮긴 방법 moveTime을 주지 않을 때). 음은 id로 알아본다 (롤에서 자리·높이를 함께 옮겨도 id는 그대로).
 * 자리를 둘레의 남은 음에 맞춰 비례로 옮긴다:
 * - 남은 음 바로 앞(그 음 시작 자리)이면 그 음 시작으로, 음 한가운데면 그 음의 시작·길이에 맞춰
 * - 남은 음 사이(쉼표·지운 음 자리)면 앞 음 끝과 뒤 음 시작 사이에서 같은 비율로 (곡 처음 앞은 0을 앞 끝으로 본다)
 * - 마지막 남은 음 뒤면 그 음 끝이 옮긴 만큼
 * 그래서 옮기기·마디 넣기·빼기·실제 시간 템포 변환(늘이고 줄임)이 모두 음과 같은 순서를 지킨다.
 * 소리가 같으면(같은 음을 다르게 쓴 글) 그대로 둔다: 글을 다시 읽은 음은 순번 id를 새로 받아 같은 id가 다른 음일 수 있다
 */
export function moveComments(comments: readonly TrackComment[], before: readonly Note[], after: readonly Note[]): TrackComment[] {
  if (sameSound(before, after)) return [...comments];
  const now = new Map(after.map((n) => [n.id, n]));
  // 남은 음만, 옛 자리 순
  const kept = [...before].filter((n) => now.has(n.id)).sort((a, b) => cmp(a.start, b.start));
  const end = (n: Note) => add(n.start, n.dur);
  /** old [a0, a1] 안의 p를 new [b0, b1]로 비례해 옮긴다 (a0 = a1이면 b0) */
  const scale = (p: Rat, a0: Rat, a1: Rat, b0: Rat, b1: Rat): Rat => {
    const span = sub(a1, a0);
    if (span.n === 0) return b0;
    const out = add(b0, mul(sub(p, a0), div(sub(b1, b0), span)));
    return cmp(out, b0) < 0 ? b0 : cmp(out, b1) > 0 && cmp(b1, b0) >= 0 ? b1 : out;
  };
  const out = comments.map((c): TrackComment => {
    const p = c.at;
    const inside = kept.find((n) => cmp(n.start, p) < 0 && cmp(end(n), p) > 0);
    let at: Rat;
    if (inside) {
      const m = now.get(inside.id)!;
      at = scale(p, inside.start, end(inside), m.start, end(m));
    } else {
      const next = kept.find((n) => cmp(n.start, p) >= 0);
      const prev = [...kept].reverse().find((n) => cmp(end(n), p) <= 0);
      if (next && eq(next.start, p)) at = now.get(next.id)!.start;
      else if (next) {
        const nextNow = now.get(next.id)!.start;
        const [a0, b0] = prev ? [end(prev), end(now.get(prev.id)!)] : [ZERO, ZERO];
        at = scale(p, a0, next.start, b0, nextNow);
      } else if (prev) at = add(p, sub(end(now.get(prev.id)!), end(prev)));
      else at = p;
    }
    if (cmp(at, ZERO) < 0) at = ZERO;
    return eq(at, c.at) ? c : { ...c, at };
  });
  // 자리 순 (같은 자리는 원래 순서)
  return out.map((c, i) => ({ c, i })).sort((a, b) => cmp(a.c.at, b.c.at) || a.i - b.i).map((x) => x.c);
}

/** 곡 위치를 옮기는 방법으로 자리를 옮긴다 (자리 순, 같은 자리는 원래 순서) */
function movedBy(comments: readonly TrackComment[], moveTime: (at: Rat) => Rat): TrackComment[] {
  const out = comments.map((c) => {
    const at = moveTime(c.at);
    return eq(at, c.at) ? c : { ...c, at };
  });
  return out.map((c, i) => ({ c, i })).sort((a, b) => cmp(a.c.at, b.c.at) || a.i - b.i).map((x) => x.c);
}

function sameComments(a: readonly TrackComment[] | undefined, b: readonly TrackComment[] | undefined): boolean {
  const x = a ?? [];
  const y = b ?? [];
  return (
    x.length === y.length &&
    x.every((c, i) => {
      const d = y[i]!;
      if (c.kind !== d.kind || !eq(c.at, d.at)) return false;
      return c.kind === "comment" ? c.text === (d as typeof c).text && c.memo === (d as typeof c).memo : c.lines === (d as typeof c).lines;
    })
  );
}

function withoutComments(track: Track): Track {
  if (track.comments === undefined) return track;
  const { comments: _comments, ...rest } = track;
  return rest;
}

/** 메모가 되는 주석: 닫혔고 빈칸 아닌 글이 있다 (1.1 작업 메모) */
export function isMemoComment(c: TrackComment): c is Extract<TrackComment, { kind: "comment" }> {
  return c.kind === "comment" && c.text.trim() !== "";
}

/**
 * 원문 글 속 메모 주석마다 짝인 메모 id (글 순서, "" = 짝 없음). Track.memoIds가 지금 원문 글의 것일 때만 (아니면 undefined)
 */
export function textMemoIds(track: Pick<Track, "mml" | "memoIds">): readonly string[] | undefined {
  if (!track.mml || !track.memoIds || track.memoIds.text !== track.mml.text) return undefined;
  return track.memoIds.ids;
}

/** 원문에서 꺼낸 주석에 메모 id를 단다 (원문 글의 memoIds가 맞을 때. 주석 자리를 옮겨도 짝이 따라가게) */
function tagged(track: Track, comments: readonly TrackComment[]): TrackComment[] {
  const ids = textMemoIds(track);
  if (!ids) return [...comments];
  let k = 0;
  const out = comments.map((c) => {
    if (!isMemoComment(c)) return c;
    const id = ids[k++];
    return id ? { ...c, memo: id } : c;
  });
  return k === ids.length ? out : [...comments];
}

function withoutMemoIds(track: Track): Track {
  if (track.memoIds === undefined) return track;
  const { memoIds: _m, ...rest } = track;
  return rest;
}

/** 원문 글에 주석을 다시 적은 트랙: 적은 주석의 메모 id를 글 순서대로 Track.memoIds에 (같은 자리 순서를 지키므로 받은 순서 = 글 순서) */
function withTextIds(track: Track, written: readonly TrackComment[]): Track {
  const memo = written.filter(isMemoComment);
  if (!track.mml || !memo.some((c) => c.memo)) return withoutMemoIds(track);
  return { ...track, memoIds: { text: track.mml.text, ids: memo.map((c) => c.memo ?? "") } };
}

/**
 * 실행 취소 기록이 명령마다 부르는 다듬기 (History의 settle). 앞 곡에서 주석·줄바꿈이 있던 트랙이
 * - 원문을 잃었으면: 그 주석·줄바꿈을 음이 옮긴 만큼 옮겨 Track.comments에 담는다 (화면 글·.mml 저장이 다시 적는다)
 * - 출력기가 새로 쓴 원문(주석·줄바꿈이 하나도 없음)을 받았으면: 그 글에 바로 다시 적는다
 * - 사용자가 MML 칸에 쓴 글(typed)이나 주석이 든 원문을 받았으면: 글이 원문이므로 담아 둔 것을 비운다
 * - 남겨 둔 곡을 되살리는 명령(asSaved)이면 아무것도 하지 않는다: 되살린 곡의 주석·줄바꿈이 곧 원본이다
 * 주석·줄바꿈이 없던 곡은 그대로 돌려준다 (출력 글이 한 글자도 바뀌지 않게)
 */
export function keepTrackComments(before: Song, after: Song, command?: Pick<Command, "typed" | "moveTime" | "asSaved">): Song {
  if (command?.asSaved) return after;
  const old = new Map(before.tracks.map((t) => [t.id, t]));
  let changed = false;
  const tracks = after.tracks.map((t) => {
    const b = old.get(t.id);
    if (!b) return t;
    if (b === t) {
      // 바뀌지 않은 트랙도 곡 위치를 옮긴 편집이면 담아 둔 주석·줄바꿈은 옮긴다 (마지막 음 뒤 주석 등)
      if (!command?.moveTime || t.mml || !t.comments?.length) return t;
      const moved = movedBy(t.comments, command.moveTime);
      if (sameComments(moved, t.comments)) return t;
      changed = true;
      return { ...t, comments: moved };
    }
    const next = settleTrack(b, t, command?.typed === true, command?.moveTime);
    if (next !== t) changed = true;
    return next;
  });
  return changed ? { ...after, tracks } : after;
}

function settleTrack(b: Track, a: Track, typed: boolean, moveTime: ((at: Rat) => Rat) | undefined): Track {
  // 명령이 곡 위치를 옮긴 방법을 주면 그대로, 아니면 둘레 음으로 짐작한다
  const move = (kept: readonly TrackComment[]) => (moveTime ? movedBy(kept, moveTime) : moveComments(kept, b.notes, a.notes));
  // 사용자가 쓴 글은 그대로 원문 (지운 주석을 되살리지 않는다)
  // (메모 id 목록 memoIds는 원문 글이 바뀌면 저절로 쓰지 않게 된다: 메모 맞추기가 글로 다시 짝짓는다)
  if (a.mml && (typed || a.mml.text === b.mml?.text)) return withoutComments(a);
  // 원문 글의 주석에는 그 글의 메모 id를 달아 옮긴다 (자리순으로 다시 늘어서도 짝이 따라가게)
  const kept = b.mml ? tagged(b, trackComments(b)) : trackComments(b);
  if (kept.length === 0) return a.mml ? withoutComments(a) : a;
  if (a.mml) {
    // 주석이 든 원문(원문을 고친 글, 화면 글에서 이어 쓴 글)은 그 글이 원문이다
    if (textComments(a.mml).length > 0) return withoutComments(a);
    const moved = move(kept);
    const mml = { ...a.mml, text: withComments(a.mml.text, moved, a.mml.offset, textLimit(a.mml, undefined)) };
    return withTextIds({ ...withoutComments(a), mml }, moved);
  }
  const moved = move(kept);
  const next = withoutMemoIds(a);
  return sameComments(moved, next.comments) && next === a ? a : { ...next, comments: moved };
}
