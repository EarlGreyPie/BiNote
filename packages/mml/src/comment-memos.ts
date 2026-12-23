import { cmp, doneHead, ZERO, eq, memoText, textLimit, withoutDoneHead, type Command, type LengthLimit, type Marker, type Rat, type Song, type Track, type TrackComment, type TrackText } from "@mmlce/core";
import { isMemoComment, textComments, textMemoIds, withComments } from "./comments.js";
import { parseMml } from "./parser.js";

/**
 * 작업 메모가 주석의 원본 (1.1 실험실 작업 메모, 설계 "바뀐 방향: 메모가 원본").
 *
 * 트랙 MML의 주석(/* *\/)은 처음 한 번 그 트랙의 작업 메모(Marker.trackId)로 옮기고(linkTrack), 트랙에 "옮김" 표시(Track.commentMemos)를 남긴다.
 * 그 뒤로는 메모가 원본이다. 글 속 주석(원문이 있으면 원문 글, 없으면 담아 둔 Track.comments)은 메모를 글에 비춘 모습이고,
 * 실행 취소 기록이 명령마다 부르는 다듬기(settleCommentMemos)가 둘을 맞춘다:
 * - 명령이 메모만 바꿨으면(메모 목록에서 고치기·지우기·끝냄) 글 속 주석을 메모대로 다시 적는다
 * - 명령이 글 속 주석만 바꿨으면(MML 칸에서 주석을 쓰고 고치고 지움, 주석 든 글 붙여넣기) 메모를 고치고 더하고 지운다
 * - 둘 다 바꿨으면 MML 칸 입력(typed)은 글을, 그 밖에는 메모를 따른다
 * 주석과 메모는 순서가 아니라 짝 id로 알아본다: 원문 글은 Track.memoIds(글 순서 목록, 그 글일 때만 쓴다), 담아 둔 주석은 주석마다 memo.
 * 주석 지키기(keepTrackComments)가 주석 자리를 옮기며 다시 늘어세워도 짝이 따라간다. 짝을 모를 때(MML 칸에서 글을 고침)만
 * 앞 글의 주석(짝 아는)과 글로 견줘 다시 짓는다
 * 같은 실행 취소 한 칸에 들어간다. 글이 비거나 빈칸뿐인 주석(/**\/)과 줄바꿈은 메모가 아니다 (그대로 글·트랙 자료에 둔다).
 * 메모 글(label)은 주석 안 글 그대로(앞뒤 빈칸 포함)라 옮긴 뒤 다시 적은 글이 원문과 한 글자도 다르지 않다. 끝냄은 머리의 [x]
 */


/** 트랙 글 속에서 메모가 되는 주석 (글 순서). 원문이 있으면 원문에서, 없으면 담아 둔 것에서 */
export function memoComments(track: Pick<Track, "mml" | "comments">): Extract<TrackComment, { kind: "comment" }>[] {
  const all = track.mml ? textComments(track.mml) : (track.comments ?? []);
  return all.filter(isMemoComment);
}

/** 트랙 메모 (곡 마커 순서 = 자리순, 같은 자리는 주석 순서) */
export function trackMemos(song: Pick<Song, "markers">, trackId: string): Marker[] {
  return song.markers.filter((m) => m.kind === "memo" && m.trackId === trackId);
}

/** 메모를 주석 글로 (끝냄 표시 [x]를 done에 맞춘다. 맞으면 글 그대로) */
export function memoCommentText(m: Pick<Marker, "label" | "done">): string {
  const text = m.label.replace(/\*\//g, "* /");
  if (doneHead(text) === !!m.done) return text;
  if (!m.done) return withoutDoneHead(text);
  const lead = /^\s*/.exec(text)![0];
  return `${lead}[x] ${text.slice(lead.length)}`;
}

/** 원문을 자기 셈으로 읽는 옵션 (PC 틱 셈 원문) */
function own(source: TrackText): { lengths?: LengthLimit } {
  const lengths = textLimit(source, undefined);
  return lengths ? { lengths } : {};
}

/** 원문 글에 닫히지 않은 주석이 있는지 (쓰는 중. 그동안 메모는 마지막으로 닫혀 있던 글로 둔다) */
function unclosed(track: Track): boolean {
  return !!track.mml && track.mml.text.includes("/*") && parseMml(track.mml.text).diagnostics.some((d) => d.code === "unclosed-comment");
}

/**
 * 트랙 메모를 지금 고칠 수 없는가: 그 트랙 MML 칸에 닫히지 않은(쓰는 중인) 주석이 있으면 메모 고침이 글에 적히지 못해
 * 주석을 닫는 순간 글대로 되돌아간다. 그래서 그동안은 메모 창·목록에서 고치기·지우기·끝냄 표시를 막는다
 */
export function commentMemoLocked(song: Song, id: string): boolean {
  const m = song.markers.find((x) => x.id === id && x.kind === "memo");
  if (m?.trackId === undefined) return false;
  const track = song.tracks.find((t) => t.id === m.trackId);
  return !!track?.commentMemos && unclosed(track);
}

function nextMemoId(markers: readonly Marker[], taken: Set<string>): string {
  let max = 0;
  for (const m of markers) {
    const k = /^m(\d+)$/.exec(m.id);
    if (k) max = Math.max(max, Number(k[1]));
  }
  for (const id of taken) {
    const k = /^m(\d+)$/.exec(id);
    if (k) max = Math.max(max, Number(k[1]));
  }
  const id = `m${max + 1}`;
  taken.add(id);
  return id;
}

/** 마커를 자리순으로 (같은 자리는 원래 순서) */
function sorted(markers: Marker[]): Marker[] {
  return markers.map((m, i) => ({ m, i })).sort((a, b) => cmp(a.m.at, b.m.at) || a.i - b.i).map((x) => x.m);
}

/** 트랙 메모를 새 목록으로 바꾼다 (다른 마커는 그대로, 트랙 메모는 받은 순서로 그 자리에) */
function replaceTrackMemos(song: Song, trackId: string, memos: readonly Marker[]): Song {
  const rest = song.markers.filter((m) => !(m.kind === "memo" && m.trackId === trackId));
  return { ...song, markers: sorted([...rest, ...memos]) };
}

/** 주석 → 메모 (새 메모, 또는 old 메모의 id·모르는 칸을 지켜 고침) */
function memoFrom(c: Extract<TrackComment, { kind: "comment" }>, trackId: string, id: string, old?: Marker): Marker {
  const { done: _d, end: _e, ...base } = old ?? { id, at: c.at, label: c.text, kind: "memo" as const, trackId };
  return { ...base, at: c.at, label: c.text, kind: "memo", trackId, ...(doneHead(c.text) ? { done: true } : {}) };
}

type Comment = Extract<TrackComment, { kind: "comment" }>;

/** 글 속 메모 주석마다 짝인 메모 id (글 순서). 원문 글의 memoIds가 지금 글의 것이 아니면 모른다 (undefined) */
function knownIds(track: Track): (string | undefined)[] | undefined {
  if (!track.mml) {
    // 담아 둔 주석은 모두 짝 id가 있을 때만 (짝을 달기 전 판에서 담은 주석은 글로 다시 짝짓는다)
    const ids = memoComments(track).map((c) => c.memo);
    return ids.every((x) => x !== undefined) ? ids : undefined;
  }
  const ids = textMemoIds(track);
  if (!ids || ids.length !== memoComments(track).length) return undefined;
  return ids.map((x) => x || undefined);
}

/** 짝을 모를 때: 견줄 앞 목록(글, id)과 글로 짝짓는다 (같은 글은 짝, 짝 사이에 남은 것은 차례로 = 고친 주석) */
function derived(comments: readonly Comment[], ref: readonly { text: string; id: string | undefined }[]): (string | undefined)[] {
  const ids: (string | undefined)[] = comments.map(() => undefined);
  for (const [i, j] of pairInOrder(
    ref.map((r) => r.text),
    comments.map((c) => c.text),
  ))
    if (i !== undefined && j !== undefined) ids[j] = ref[i]!.id;
  return ids;
}

/** 메모 주석 하나에 할 일: 그대로, 글 바꾸기, 빼기 */
type Op = { readonly kind: "keep" } | { readonly kind: "text"; readonly text: string } | { readonly kind: "remove" };
const KEEP: Op = { kind: "keep" };

/** 새로 적을 메모 주석이 원문 글에 들어간 자리를 알아보는 표 (적은 뒤 진짜 글로 바꾼다) */
const mark = (k: number) => `\u0000${k}\u0000`;

/**
 * 트랙 글 속 메모 주석에 할 일(ops, 글 순서)을 하고 새 메모(adds)를 그 자리에 적는다. 짝 id(ids, 글 순서)를 결과에 남긴다:
 * 원문이 있으면 원문 글을 고쳐 Track.memoIds에, 없으면 Track.comments 주석마다 memo로.
 * 원문을 그렇게 고치다 음이 달라지면(주석이 음 글자와 길이 사이에 끼어 있던 경우 등) 원문을 버리고 출력기 글에 맡긴다
 */
function writeTrack(track: Track, ops: readonly Op[], ids: readonly (string | undefined)[], adds: readonly Marker[]): Track {
  if (track.mml) {
    const text = track.mml.text;
    const options = own(track.mml);
    const parsed = text.includes("/*") ? parseMml(text, options).comments.filter((c) => c.kind === "comment" && c.text.trim() !== "") : [];
    const edits: { from: number; to: number; insert: string }[] = [];
    parsed.forEach((c, k) => {
      const op = ops[k] ?? KEEP;
      if (op.kind === "text") edits.push({ from: c.span[0], to: c.span[1], insert: `/*${op.text}*/` });
      else if (op.kind === "remove") {
        // 지운 주석: 양쪽이 빈칸이면 앞 빈칸 하나도 같이 뺀다 ("c /* a */ d" → "c d")
        let [from, to] = c.span;
        if (/\s/.test(text[from - 1] ?? "") && /\s/.test(text[to] ?? "\n")) from--;
        edits.push({ from, to, insert: "" });
      }
    });
    let out = text;
    for (const e of edits.sort((x, y) => y.from - x.from)) out = out.slice(0, e.from) + e.insert + out.slice(e.to);
    // 남은 주석의 짝 (글 순서)
    const keptIds = parsed.map((_, k) => ((ops[k] ?? KEEP).kind === "remove" ? null : (ids[k] ?? ""))).filter((x): x is string => x !== null);
    let finalIds = keptIds;
    if (adds.length) {
      // 표를 붙여 적고, 다시 읽어 표가 든 자리로 새 메모의 순서를 안 뒤 진짜 글로 바꾼다
      const marked = withComments(
        out,
        adds.map((m, k) => ({ kind: "comment" as const, at: m.at, text: mark(k) })),
        track.mml.offset,
        options.lengths,
      );
      const order = parseMml(marked, options).comments.filter((c) => c.kind === "comment" && c.text.trim() !== "");
      let kept = 0;
      finalIds = order.map((c) => {
        const k = /^\u0000(\d+)\u0000$/.exec((c as { text: string }).text);
        return k ? adds[Number(k[1])]!.id : (keptIds[kept++] ?? "");
      });
      // 바꿀 글은 그대로 넣는다 (함수로 넘겨 $&·$$ 같은 바꾸기 기호로 읽히지 않게)
      out = adds.reduce((t, m, k) => t.replace(`/*${mark(k)}*/`, () => `/*${memoCommentText(m)}*/`), marked);
    }
    if (out === text && sameIds(textMemoIds(track), finalIds)) return track;
    if (sameParsedNotes(text, out, options)) {
      const mml = { ...track.mml, text: out };
      return { ...track, mml, memoIds: { text: out, ids: finalIds } };
    }
    // 음이 달라지면 원문을 버린다: 주석·줄바꿈을 짝 id와 함께 담아 두고 같은 일을 한다
    const entries: TrackComment[] = [];
    let k = 0;
    for (const c of textComments(track.mml)) {
      if (!isMemoComment(c)) entries.push(c);
      else {
        const id = ids[k++];
        entries.push(id ? { ...c, memo: id } : c);
      }
    }
    const { mml: _m, memoIds: _i, comments: _c, ...rest } = track;
    return writeTrack({ ...rest, ...(entries.length ? { comments: entries } : {}) } as Track, ops, ids, adds);
  }
  const entries = track.comments ?? [];
  const list: TrackComment[] = [];
  let k = 0;
  for (const c of entries) {
    if (!isMemoComment(c)) {
      list.push(c);
      continue;
    }
    const op = ops[k] ?? KEEP;
    const id = ids[k++];
    if (op.kind === "remove") continue;
    const { memo: _m, ...base } = c;
    list.push({ ...base, ...(op.kind === "text" ? { text: op.text } : {}), ...(id ? { memo: id } : {}) });
  }
  for (const m of adds) {
    const c: TrackComment = { kind: "comment", at: m.at, text: memoCommentText(m), memo: m.id };
    const i = list.findIndex((e) => cmp(e.at, c.at) > 0);
    if (i < 0) list.push(c);
    else list.splice(i, 0, c);
  }
  if (sameEntries(list, entries) && track.memoIds === undefined) return track;
  const { memoIds: _i, comments: _c, ...rest } = track;
  return (list.length ? { ...rest, comments: list } : rest) as Track;
}

function sameIds(a: readonly string[] | undefined, b: readonly string[]): boolean {
  return !!a && a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * 처음 한 번 옮기기: 트랙 글의 메모 되는 주석을 모두 그 트랙 메모로 만들고 "옮김" 표시와 짝 id를 단다. 글은 한 글자도 바꾸지 않는다.
 * 검증(주석 수 = 새 메모 수, 메모에서 다시 적은 글 = 원문)이 어긋나거나 닫히지 않은 주석이 있으면 옮기지 않고 undefined
 */
export function linkTrack(song: Song, trackId: string): Song | undefined {
  const track = song.tracks.find((t) => t.id === trackId);
  if (!track || track.commentMemos) return song;
  if (unclosed(track)) return undefined;
  const comments = memoComments(track);
  const taken = new Set<string>();
  const memos = comments.map((c) => memoFrom(c, trackId, nextMemoId(song.markers, taken)));
  if (memos.length !== comments.length) return undefined;
  // 검증: 메모에서 다시 적어도 글이 그대로
  const linked = writeTrack(
    { ...track, commentMemos: true },
    memos.map((m) => ({ kind: "text", text: memoCommentText(m) })),
    memos.map((m) => m.id),
    [],
  );
  if (linked.mml?.text !== track.mml?.text || !sameTexts(linked.comments, track.comments)) return undefined;
  const tracks = song.tracks.map((t) => (t.id === trackId ? linked : t));
  return replaceTrackMemos({ ...song, tracks }, trackId, [...trackMemos(song, trackId), ...memos]);
}

/** 주석·줄바꿈 목록이 글·자리로 같은지 (짝 id는 보지 않는다) */
function sameTexts(a: readonly TrackComment[] | undefined, b: readonly TrackComment[] | undefined): boolean {
  const strip = (c: TrackComment) => (c.kind === "comment" ? { kind: c.kind, at: c.at, text: c.text } : c);
  return sameEntries((a ?? []).map(strip), (b ?? []).map(strip));
}

function sameEntries(a: readonly TrackComment[] | undefined, b: readonly TrackComment[] | undefined): boolean {
  const x = a ?? [];
  const y = b ?? [];
  return x.length === y.length && x.every((c, i) => JSON.stringify(c) === JSON.stringify(y[i]));
}

/** 음 목록이 같은지 (자리·길이·높이·볼륨·이음, 원문 자기 셈으로) */
function sameParsedNotes(a: string, b: string, options: { lengths?: LengthLimit }): boolean {
  const x = parseMml(a, options);
  const y = parseMml(b, options);
  const key = (r: typeof x) =>
    [...r.notes.map((n) => `n${n.start.n}/${n.start.d}:${n.dur.n}/${n.dur.d}:${n.pitch}:${n.vol}:${n.tie}`), ...r.rests.map((n) => `r${n.start.n}/${n.start.d}:${n.dur.n}/${n.dur.d}`), ...r.tempo.map((t) => `t${t.at.n}/${t.at.d}:${t.bpm}`)].join(",");
  return key(x) === key(y);
}

/**
 * 두 글 목록을 순서대로 짝짓는다: 가장 긴 같은 글 짝(LCS)을 먼저 잡고, 짝 사이에 남은 것은 차례로 짝지운다 (고친 것).
 * 넘치는 것은 한쪽만 있는 짝 (a만 = 없어진 것, b만 = 새것). 결과는 순서대로
 */
export function pairInOrder(a: readonly string[], b: readonly string[]): [number | undefined, number | undefined][] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const same: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) same.push([i++, j++]);
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  const out: [number | undefined, number | undefined][] = [];
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...same, [n, m] as [number, number]]) {
    while (i < pi || j < pj) out.push([i < pi ? i++ : undefined, j < pj ? j++ : undefined]);
    if (pi < n && pj < m) out.push([pi, pj]);
    i = pi + 1;
    j = pj + 1;
  }
  return out;
}

function sameMemos(a: readonly Marker[], b: readonly Marker[]): boolean {
  return a.length === b.length && a.every((m, i) => m.id === b[i]!.id && m.label === b[i]!.label && !!m.done === !!b[i]!.done);
}

function memoChanged(m: Marker, before: Marker | undefined): boolean {
  return !before || before.label !== m.label || !!before.done !== !!m.done;
}

/**
 * 옮긴 트랙 하나의 메모와 글 속 주석을 맞춘다. 주석과 메모는 짝 id로 알아본다 (Track.memoIds·Track.comments의 memo).
 * 짝을 모르면(MML 칸에서 글을 고쳤거나 글을 통째로 바꾼 명령) 앞 글의 주석(짝 id 있음)과 글로 견줘 짝을 다시 짓는다.
 * - 짝인데 글이 다르면: 이번에 글만 바뀌었거나 MML 칸 입력이면 글대로 메모를 고치고, 아니면 메모대로 글을 고친다
 * - 짝 메모가 지워졌으면 주석을 뺀다. 짝 없는 새 주석은 새 메모
 * - 주석이 없어진 메모: 앞 글에 짝 주석이 있었으면(글에서 지움) 메모를 지우고, 없었으면(새 메모·붙여 온 메모) 글에 적는다
 * open이면(곡을 열 때) 메모가 원본: 짝 없는 주석은 빼고 다른 글은 메모대로 고친다
 */
function reconcile(song: Song, trackId: string, ctx: { before: Track | undefined; memosBefore: readonly Marker[]; typed: boolean; open: boolean }): Song {
  const track = song.tracks.find((t) => t.id === trackId)!;
  const comments = memoComments(track);
  const memos = trackMemos(song, trackId);
  const memoById = new Map(memos.map((m) => [m.id, m]));
  const beforeById = new Map(ctx.memosBefore.map((m) => [m.id, m]));
  const b = ctx.before;
  // 견줄 앞 글: 앞 트랙의 주석(짝 id), 앞 글이 쓰는 중이었으면(그동안 메모가 멈춰 있었다)·처음 열 때는 메모 글
  const fromMemos = () => ctx.memosBefore.map((m) => ({ text: memoCommentText(m), id: m.id as string | undefined }));
  let ref: { text: string; id: string | undefined }[];
  if (ctx.open || !b || unclosed(b)) ref = fromMemos();
  else {
    const bc = memoComments(b);
    const bi = knownIds(b) ?? derived(bc, fromMemos());
    ref = bc.map((c, i) => ({ text: c.text, id: bi[i] }));
  }
  const refText = new Map<string, string>();
  for (const r of ref) if (r.id && !refText.has(r.id)) refText.set(r.id, r.text);
  // 짝 id: 이 트랙 메모(지금이나 앞)의 것만, 한 번씩만 (다른 트랙에서 베껴 온 주석의 id는 짝이 아니다)
  const seen = new Set<string>();
  const ids = (knownIds(track) ?? derived(comments, ref)).map((id) => {
    if (!id || seen.has(id) || !(memoById.has(id) || beforeById.has(id))) return undefined;
    seen.add(id);
    return id;
  });
  const ops: Op[] = [];
  const update = new Map<string, Marker>();
  const created: Marker[] = [];
  const taken = new Set<string>();
  comments.forEach((c, k) => {
    const id = ids[k];
    const m = id ? memoById.get(id) : undefined;
    if (!m) {
      // 짝 메모를 지웠으면 주석도 뺀다. 열 때 짝 없는 주석은 메모가 모르는 주석이라 뺀다
      if (ctx.open || (id && beforeById.has(id))) {
        ops[k] = { kind: "remove" };
        return;
      }
      const nm = memoFrom(c, trackId, nextMemoId(song.markers, taken));
      created.push(nm);
      ids[k] = nm.id;
      ops[k] = KEEP;
      return;
    }
    const want = memoCommentText(m);
    if (c.text === want) {
      ops[k] = KEEP;
      return;
    }
    const textChanged = !ctx.open && refText.get(m.id) !== c.text;
    if (textChanged && (!memoChanged(m, beforeById.get(m.id)) || ctx.typed)) {
      update.set(m.id, memoFrom(c, trackId, m.id, m));
      ops[k] = KEEP;
    } else ops[k] = { kind: "text", text: want };
  });
  const paired = new Set(ids.filter((x): x is string => !!x));
  const removed = new Set<string>();
  const adds: Marker[] = [];
  for (const m of memos) {
    if (paired.has(m.id)) continue;
    const hadComment = !ctx.open && refText.has(m.id);
    if (hadComment && (!memoChanged(m, beforeById.get(m.id)) || ctx.typed)) removed.add(m.id);
    else adds.push(m);
  }
  const written = writeTrack(track, ops, ids, adds);
  let next = written === track ? song : setTrack(song, written);
  if (update.size || created.length || removed.size) {
    const list = memos.filter((m) => !removed.has(m.id)).map((m) => update.get(m.id) ?? m);
    next = replaceTrackMemos(next, trackId, [...list, ...created]);
  }
  return followPlaces(next, trackId);
}

/** 트랙 메모 자리를 짝 주석 자리에 맞춘다 (메모 줄·목록의 자리가 음을 따라간다) */
function followPlaces(song: Song, trackId: string): Song {
  const track = song.tracks.find((t) => t.id === trackId);
  if (!track) return song;
  const ids = knownIds(track);
  if (!ids) return song;
  const comments = memoComments(track);
  const at = new Map<string, Rat>();
  ids.forEach((id, k) => {
    if (id && !at.has(id)) at.set(id, comments[k]!.at);
  });
  const memos = trackMemos(song, trackId);
  if (memos.every((m) => !at.has(m.id) || eq(m.at, at.get(m.id)!))) return song;
  return replaceTrackMemos(song, trackId, memos.map((m) => (at.has(m.id) && !eq(m.at, at.get(m.id)!) ? { ...m, at: at.get(m.id)! } : m)));
}

function setTrack(song: Song, track: Track): Song {
  return { ...song, tracks: song.tracks.map((t) => (t.id === track.id ? track : t)) };
}

/** 지워진 트랙의 메모는 곡 메모로 남긴다 (글은 보이던 메모 글, 끝냄 그대로) */
function orphansToSongMemos(song: Song): Song {
  const live = new Set(song.tracks.map((t) => t.id));
  if (!song.markers.some((m) => m.trackId !== undefined && !live.has(m.trackId))) return song;
  return {
    ...song,
    markers: song.markers.map((m) => {
      if (m.trackId === undefined || live.has(m.trackId)) return m;
      const { trackId: _t, ...rest } = m;
      // 곡 메모는 0보다 앞에 둘 수 없다 (트랙 메모는 앞당긴 트랙에서 0보다 앞일 수 있다)
      return { ...rest, at: cmp(m.at, ZERO) < 0 ? ZERO : m.at, label: memoText(m) || "-" };
    }),
  };
}

export interface CommentMemoOptions {
  /** 아직 옮기지 않은 트랙을 이번에 옮길지 (실험실 작업 메모를 켰을 때) */
  readonly link: boolean;
  /** 검증이 어긋나 옮기지 못한 트랙 (조용히 잃지 않게 알린다) */
  readonly onfail?: ((trackIds: readonly string[]) => void) | undefined;
}

/**
 * 실행 취소 기록의 다듬기 (주석 지키기 keepTrackComments 다음에 부른다). 위 설명의 규칙으로 옮긴 트랙의 메모와 글 속 주석을 맞추고,
 * link면 바뀐 트랙 가운데 아직 옮기지 않은 트랙을 옮긴다. 할 일이 없으면 after를 그대로 돌려준다.
 * 남겨 둔 곡을 되살리는 명령(asSaved)이면 옮긴 트랙은 앞 곡과 맞추지 않는다 (메모와 글이 남길 때 이미 맞아 있다)
 */
export function settleCommentMemos(before: Song, after: Song, command: Pick<Command, "typed" | "asSaved"> | undefined, options: CommentMemoOptions): Song {
  let song = orphansToSongMemos(after);
  const old = new Map(before.tracks.map((t) => [t.id, t]));
  const failed: string[] = [];
  for (const track of after.tracks) {
    const b = old.get(track.id);
    let now = song.tracks.find((t) => t.id === track.id)!;
    if (!now.commentMemos) {
      if (!options.link || b === now) continue;
      const linked = linkTrack(song, now.id);
      if (!linked) {
        failed.push(now.id);
        continue;
      }
      song = linked;
      now = song.tracks.find((t) => t.id === track.id)!;
      // 이 단계에 이미 이 트랙으로 들어온 메모(다른 곡 이어 붙이기로 옮겨 단 트랙 메모 등)가 있으면 글에도 적는다
      song = reconcile(song, now.id, { before: now, memosBefore: trackMemos(song, now.id), typed: false, open: false });
      continue;
    }
    if (command?.asSaved) continue;
    const memosBefore = trackMemos(before, now.id);
    const memosAfter = trackMemos(song, now.id);
    if (b === now && sameMemos(memosBefore, memosAfter)) {
      // 글도 메모 글도 그대로: 시간 편집(마디 넣기 등)이 메모 자리만 옮겼을 수 있으니 자리만 짝 주석에 다시 맞춘다
      song = followPlaces(song, now.id);
      continue;
    }
    // 쓰는 중인 닫히지 않은 주석: 메모는 마지막으로 닫혀 있던 글로 둔다 (닫을 때 멈춘 메모와 견준다)
    if (unclosed(now)) continue;
    song = reconcile(song, now.id, { before: b, memosBefore, typed: command?.typed === true, open: false });
  }
  if (failed.length) options.onfail?.(failed);
  return song;
}

/**
 * 곡을 열 때 (실행 취소 기록 밖). 옮긴 트랙은 메모대로 글 속 주석을 다시 적고(메모를 모르는 옛 판에서 고친 주석은 버려진다),
 * link면 아직 옮기지 않은 모든 트랙을 옮긴다. 쓰는 중이던(닫히지 않은) 주석이 있는 트랙은 건드리지 않는다
 */
export function linkCommentMemos(song: Song, options: Pick<CommentMemoOptions, "link">): { song: Song; failed: string[] } {
  let next = orphansToSongMemos(song);
  const failed: string[] = [];
  for (const track of song.tracks) {
    const now = next.tracks.find((t) => t.id === track.id)!;
    if (!now.commentMemos) {
      if (!options.link) continue;
      const linked = linkTrack(next, now.id);
      if (linked) next = linked;
      else failed.push(now.id);
      continue;
    }
    if (unclosed(now)) continue;
    next = reconcile(next, now.id, { before: undefined, memosBefore: trackMemos(next, now.id), typed: false, open: true });
  }
  return { song: next, failed };
}

/**
 * 트랙 메모의 글을 메모 창에서 고친다. 앞뒤 빈칸 하나씩을 붙여 주석이 /* 글 *\/ 모양이 되게 한다 (끝냄은 done으로).
 * 글 속 주석은 다듬기가 메모대로 다시 적는다 (같은 실행 취소 한 칸). 빈 글이면 하지 않는다 (지우기는 메모 지우기로)
 */
export function setTrackMemoText(id: string, text: string, done: boolean, label = "작업 메모"): Command {
  const command: Command = {
    label,
    apply(song) {
      const memo = song.markers.find((m) => m.id === id && m.kind === "memo" && m.trackId !== undefined);
      const body = text.trim();
      if (!memo || !body) return song;
      const same = memoText(memo) === body;
      const nextLabel = same ? memo.label : ` ${body} `;
      if (same && !!memo.done === done) return song;
      const { done: _d, ...rest } = memo;
      const next: Marker = { ...rest, label: nextLabel, ...(done ? { done: true } : {}) };
      return { ...song, markers: song.markers.map((m) => (m.id === id ? next : m)) };
    },
    invert: (before) => ({ label, apply: () => before, invert: () => command }),
  };
  return command;
}
