import {
  countOf,
  getProfile,
  DEFAULT_PROFILE,
  MADE_TOOLS,
  pruneMade,
  fileHeard,
  filePlayed,
  ownHeard,
  ownPlayed,
  pitchNameOf,
  type Extras,
  type InstrumentRef,
  type KeyEvent,
  type MadeNotes,
  type MadeRecord,
  type SeatRole,
  type MadeTool,
  type Marker,
  type Note,
  type Player,
  type PlayerTab,
  type Song,
  type SongMeta,
  type SourceRef,
  type SpellingHints,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
} from "@mmlce/core";
import {
  MME_FIELDS as F,
  PROJECT_FORMAT,
  PROJECT_MIN_READER,
  PROJECT_VERSION,
  mmeFromObject,
  ProjectError,
  unfoldExtras,
  type MmeFile,
  type MmeSnapshot,
  type MmeInstrumentRef,
  type MmeKeyEvent,
  type MmeMadeRecord,
  type MmeSeatRole,
  type MmeMarker,
  type MmeNote,
  type MmePlayer,
  type MmePlayerTab,
  type MmeReadOptions,
  type MmeReadResult,
  type MmeSong,
  type MmeSongMeta,
  type MmeSourceRef,
  type MmeSpellingHints,
  type MmeTempoEvent,
  type MmeTimeSigEvent,
  type MmeTrack,
  type MmeTrackText,
  type ProjectEditor,
  type ProjectTemplateMark,
} from "@mmlce/mme";
import type { FileDiagnostic } from "./common.js";
import { readRecordTakes, writeRecordTakes, type RecordTakeGroup } from "./record-takes.js";

/**
 * MMLCE 전용 프로젝트 파일 (확장자는 PROJECT_EXTENSION).
 * 호환 형식(3MLE .mml, 마비꼬 .mmi)은 정확한 분수 위치·트랙 구조·편집 화면 상태를 다 담지 못해서
 * 곡(Song)을 그대로 JSON으로 적는다. 사람이 읽고 비교할 수 있게 들여쓰고, 음은 한 줄에 하나씩 쓴다.
 *
 * 읽기는 MIT 묶음 @mmlce/mme에 있다 (다른 프로그램도 GPL 조건 없이 .mme를 읽게). 여기는 그 읽기에 게임 프로필을 넘기고,
 * 쓰기(저장)를 맡는다. 판 정책·판 번호·확장자·판 올림도 @mmlce/mme에 있고 여기서 그대로 내보낸다
 */
export {
  PROJECT_FORMAT,
  PROJECT_VERSION,
  PROJECT_MIN_READER,
  PROJECT_EXTENSION,
  PROJECT_EXTENSIONS,
  PROJECT_MIGRATIONS,
  isProjectFileName,
  looksLikeProject,
  migrateProject,
  ProjectError,
  type ProjectEditor,
  type ProjectMigration,
  type ProjectTemplateMark,
} from "@mmlce/mme";

/** 프로젝트 파일 객체. 자동 보존도 같은 모양을 쓴다 */
export type ProjectFile = MmeFile;

export interface ProjectWriteOptions {
  readonly editor?: ProjectEditor;
  /** 저장한 앱 판 (예: "1.0.0-beta.1 · c51c7ba") */
  readonly app?: string;
  readonly savedAt?: Date;
  /** 연 파일 맨 위에 있던 모르는 필드 (ProjectReadResult.extras). 그대로 다시 적는다 */
  readonly extras?: Extras;
  /** 곡 스냅샷(남긴 판) 목록. 비었으면 적지 않는다 */
  readonly snapshots?: readonly ProjectSnapshot[];
  /** 건반 녹음 묶음. 비었으면 적지 않는다 */
  readonly recordTakes?: readonly RecordTakeGroup[];
  /** 템플릿 파일로 적을 때 템플릿 표시 (템플릿 파일은 열면 늘 이름 없는 새 곡이 된다) */
  readonly template?: ProjectTemplateMark;
}

/**
 * 곡 스냅샷: 이름 붙여 남긴 곡 한 판 (실험실 "버전"). 곡(Song) 밖, 파일 맨 위 snapshots 칸에 적는다.
 * 곡 안에 두면 실행 취소가 목록까지 되돌리므로 밖에 둔다. 옛 앱(1.0.x)은 이 칸을 모르는 필드로 들고 있다가 그대로 다시 적는다
 */
export interface ProjectSnapshot {
  readonly id: string;
  readonly name: string;
  /** 남긴 시각 (ISO 문자열) */
  readonly savedAt: string;
  /**
   * 앱이 저절로 남긴 판. 없으면 사람이 남긴 판. 값은 늘 "restore"다: 1.1.0과 1.1.1은 다른 값을 이름 붙인 판으로 읽으므로
   * 새 까닭을 여기에 적지 않고 task에 적는다
   */
  readonly auto?: "restore";
  /** 저절로 남긴 판이 어떤 작업 직전인지 ("merge", "tempo" 등, 웹의 autoVersion.ts). 없으면 다른 판으로 되살리기 직전 */
  readonly task?: string;
  readonly song: Song;
  readonly extras?: Extras;
}

export interface ProjectReadResult {
  readonly song: Song;
  readonly editor: ProjectEditor;
  readonly savedAt?: string;
  /** 곡 스냅샷. 없으면 빈 목록 */
  readonly snapshots: readonly ProjectSnapshot[];
  /** 건반 녹음 묶음. 없으면 빈 목록 */
  readonly recordTakes: readonly RecordTakeGroup[];
  /** 템플릿 파일이면 그 표시 */
  readonly template?: ProjectTemplateMark;
  /** 파일 맨 위의 모르는 필드 (더 새 판이 더한 것). 저장할 때 ProjectWriteOptions.extras로 돌려준다 */
  readonly extras?: Extras;
  readonly diagnostics: FileDiagnostic[];
}

/**
 * 곡 모델(@mmlce/core)과 .mme 읽기 모양(@mmlce/mme)이 같은 필드를 가지는지. 모델에 필드를 더하고 @mmlce/mme에 더하지 않으면
 * (또는 반대로) 여기서 타입 검사가 막는다. 필드 값의 모양은 아래 readProject가 MmeSong을 Song으로 바로 넘기며 검사한다
 */
type SameKeys<A, B> = [Exclude<keyof A, keyof B>, Exclude<keyof B, keyof A>] extends [never, never] ? true : false;
type MustBeTrue<T extends true> = T;
export type MmeModelInSync = MustBeTrue<
  | SameKeys<ProjectSnapshot, MmeSnapshot>
  | SameKeys<Song, MmeSong>
  | SameKeys<SongMeta, MmeSongMeta>
  | SameKeys<TempoEvent, MmeTempoEvent>
  | SameKeys<TimeSigEvent, MmeTimeSigEvent>
  | SameKeys<KeyEvent, MmeKeyEvent>
  | SameKeys<Marker, MmeMarker>
  | SameKeys<Player, MmePlayer>
  | SameKeys<PlayerTab, MmePlayerTab>
  | SameKeys<InstrumentRef, MmeInstrumentRef>
  | SameKeys<Track, MmeTrack>
  | SameKeys<NonNullable<Track["mml"]>, MmeTrackText>
  | SameKeys<NonNullable<Track["mix"]>, NonNullable<MmeTrack["mix"]>>
  | SameKeys<SpellingHints, MmeSpellingHints>
  | SameKeys<Note, MmeNote>
  | SameKeys<SourceRef, MmeSourceRef>
  | SameKeys<MadeRecord, MmeMadeRecord>
  | SameKeys<SeatRole, MmeSeatRole>
>;

/** 읽기에 넘기는 게임 값: 곡 게임 프로필의 v 범위와 틱 셈 (게임 한도는 GameProfile에서만 읽는다) */
const READ_OPTIONS: MmeReadOptions<MadeTool> = {
  profile: (id) => {
    let p;
    try {
      p = getProfile(id);
    } catch {
      return undefined;
    }
    return { volume: p.volume, ticks: countOf(p.length) };
  },
  defaultProfileId: DEFAULT_PROFILE.id,
  madeTools: MADE_TOOLS,
};

/** 연주 시각과 받은 길이에 그 음의 id로 주인 표시를 채운다 */
const ownMarks = (n: MmeNote) => ownHeard(ownPlayed(n));

/**
 * 읽은 곡을 앱 곡으로: 연주 시각에 그 음의 id로 주인 표시를 채우고(.mme에는 dStart·dEnd만 있다, played.ts),
 * 붙은 음이 없는 만든 기록을 버린다
 */
function appSong(song: MmeSong<MadeTool>): Song {
  const groups = (list: NonNullable<MmeSong<MadeTool>["made"]>[number]["before"]) =>
    list.map((g) => ({ ...g, notes: g.notes.map(ownMarks) }));
  // 필드 차례는 파일 그대로 (다시 저장한 글이 같게)
  const stamped = {
    ...song,
    tracks: song.tracks.map((t) => ({ ...t, notes: t.notes.map(ownMarks) })),
    ...(song.made ? { made: song.made.map((r) => ({ ...r, before: groups(r.before), after: groups(r.after) })) } : {}),
  };
  return pruneMade(stamped as Omit<typeof stamped, "made"> & Pick<Song, "made">);
}

/** 건반 녹음 묶음을 적는 파일 맨 위 칸 이름 */
const RECORD_TAKES = "recordTakes";

function appResult(read: MmeReadResult<MadeTool>): ProjectReadResult {
  const song = appSong(read.song);
  // 녹음 묶음은 읽기 묶음(@mmlce/mme)이 모르는 필드로 준다. 여기서 떼어 읽어, 저장할 때 옛 값이 새 값과 겹치지 않게 한다
  const { extras, ...rest } = read;
  const { [RECORD_TAKES]: takes, ...unknown } = extras ?? {};
  return {
    ...rest,
    ...(Object.keys(unknown).length > 0 ? { extras: unknown } : {}),
    song,
    snapshots: read.snapshots.map((s) => ({ ...s, song: appSong(s.song) })),
    recordTakes: readRecordTakes(takes, song),
  };
}

/** 프로젝트 글을 읽는다. 고칠 수 있는 문제는 고치고 진단으로 남기며, 열 수 없으면 ProjectError */
export function readProject(text: string): ProjectReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectError("project-json");
  }
  return projectFromObject(raw);
}

/** 이미 JSON으로 풀린 프로젝트 객체를 검사해 곡으로 (자동 보존에서 읽을 때) */
export function projectFromObject(raw: unknown): ProjectReadResult {
  return appResult(mmeFromObject(raw, READ_OPTIONS));
}

type Obj = Record<string, unknown>;

export function projectObject(song: Song, options: ProjectWriteOptions = {}): ProjectFile {
  return projectShape(song, options);
}

function projectShape(song: Song, options: ProjectWriteOptions, notes?: (list: readonly Note[]) => unknown): ProjectFile {
  const file: ProjectFile = {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    minReader: PROJECT_MIN_READER,
    ...(options.app ? { app: options.app } : {}),
    savedAt: (options.savedAt ?? new Date()).toISOString(),
    // 붙은 음이 없는 만든 기록은 적지 않는다
    song: fileSong(pruneMade(song), notes),
    ...(options.editor ? { editor: options.editor } : {}),
    ...(options.snapshots && options.snapshots.length > 0 ? fileSnapshots(options.snapshots) : {}),
    ...(options.recordTakes && options.recordTakes.length > 0 ? { [RECORD_TAKES]: writeRecordTakes(options.recordTakes) } : {}),
    ...(options.template ? { template: { kind: options.template.kind, name: options.template.name } } : {}),
  };
  return options.extras ? (unfoldExtras({ ...file, extras: options.extras }, F.file) as unknown as ProjectFile) : file;
}

/** 트랙 하나를 파일 모양으로 (모르는 필드를 제자리에) */
/** 음을 파일 모양으로: 연주 시각은 유효한 것의 dStart·dEnd만 (주인 표시 of는 읽을 때 음 id로 채운다), 고른 음 이름은 지금 높이의 이름만 */
function fileNote(n: Note): Obj {
  const { played: _p, heard: _h, pitchName: _n, ...rest } = n;
  const played = filePlayed(n);
  const pitchName = pitchNameOf(n);
  const heard = fileHeard(n);
  return unfoldExtras({ ...rest, ...(played ? { played } : {}), ...(heard ? { heard } : {}), ...(pitchName === undefined ? {} : { pitchName }) }, F.note);
}

function fileTrack(t: Track, song: Song, notes: (list: readonly Note[]) => unknown = (list) => list.map(fileNote)): Obj {
  return unfoldExtras({ ...t, ...textCountField(t.mml, song), notes: notes(t.notes) }, F.track);
}

/** 곡을 파일의 song 모양으로 (모르는 필드를 제자리에). notes: 트랙의 음 목록을 적는 법 (없으면 음 하나하나를 파일 모양으로) */
function fileSong(song: Song, notes?: (list: readonly Note[]) => unknown): Obj {
  const groups = (list: readonly MadeNotes[]) => list.map((g) => ({ ...g, notes: g.notes.map(fileNote) }));
  return unfoldExtras(
    {
      ...song,
      meta: unfoldExtras(song.meta, F.meta),
      tempo: song.tempo.map((e) => unfoldExtras(e, F.tempo)),
      timeSig: song.timeSig.map((e) => unfoldExtras(e, F.timeSig)),
      markers: song.markers.map((m) => unfoldExtras(m, F.marker)),
      ...(song.keys ? { keys: song.keys.map((k) => unfoldExtras(k, F.key)) } : {}),
      players: song.players.map((p) => unfoldExtras(p, F.player)),
      tracks: song.tracks.map((t) => fileTrack(t, song, notes)),
      sources: song.sources.map((s) => unfoldExtras(s, F.source)),
      ...(song.made ? { made: song.made.map((r) => unfoldExtras({ ...r, before: groups(r.before), after: groups(r.after) }, F.made)) } : {}),
    },
    F.song,
  );
}

/**
 * 스냅샷 목록을 파일 모양으로. 판의 곡은 트랙을 뺀 곡(song)과 트랙 이름 목록(tracks)으로 적고, 트랙 본문은 맨 위
 * snapshotTracks에 이름(내용 해시)별로 한 번만 적는다. 판끼리 바뀌지 않은 트랙을 함께 써서 판이 늘어도 파일이 판 수만큼 커지지 않는다.
 * 지금 곡(song)의 트랙은 가리키지 않는다: 옛 앱이 열어 곡을 고친 뒤 저장해도 판이 바뀌지 않게
 */
function fileSnapshots(list: readonly ProjectSnapshot[]): { snapshots: Obj[]; snapshotTracks: Obj } {
  const pool: Record<string, Obj> = {};
  const texts = new Map<string, string>();
  const keyOf = (t: Track, song: Song): string => {
    const { body, text } = cachedTrack(t, song);
    let key = `t${hashText(text)}`;
    for (let k = 2; texts.has(key) && texts.get(key) !== text; k++) key = `t${hashText(text)}-${k}`;
    if (!texts.has(key)) {
      texts.set(key, text);
      pool[key] = body;
    }
    return key;
  };
  const snapshots = list.map((snap) => {
    const song = pruneMade(snap.song);
    const { tracks: _tracks, ...rest } = fileSong(song);
    return unfoldExtras({ ...snap, song: rest, tracks: song.tracks.map((t) => keyOf(t, song)) }, F.snapshot);
  });
  return { snapshots, snapshotTracks: pool };
}

/**
 * 두 곡이 파일에 같은 글로 적히는지. 음소거와 솔로는 듣기 상태라 견주지 않는다 (판을 되살릴 때도 지금 것을 둔다).
 * 필드 차례까지 견주므로 드물게 같은 곡을 다르다고 할 수는 있어도, 다른 곡을 같다고 하지는 않는다
 */
export function sameSongFile(a: Song, b: Song): boolean {
  if (a === b) return true;
  if (a.tracks.length !== b.tracks.length || a.tracks.some((t, i) => t.id !== b.tracks[i]!.id || t.notes.length !== b.tracks[i]!.notes.length)) return false;
  const [x, y] = [pruneMade(a), pruneMade(b)];
  const rest = (s: Song) => JSON.stringify(fileSong({ ...s, tracks: [] }));
  if (rest(x) !== rest(y)) return false;
  const heard = (body: Obj) => JSON.stringify({ ...body, mute: false, solo: false });
  return x.tracks.every((t, i) => {
    const [p, q] = [cachedTrack(t, x), cachedTrack(y.tracks[i]!, y)];
    return p.text === q.text || heard(p.body) === heard(q.body);
  });
}

/** 트랙 객체 → 파일 모양과 그 글 (곡 게임별). 곡은 바뀌지 않는 객체라 자동 보존이 같은 판을 다시 적을 때 다시 셈하지 않는다 */
const trackCache = new WeakMap<Track, { readonly profileId: string; readonly body: Obj; readonly text: string }>();
function cachedTrack(t: Track, song: Song): { body: Obj; text: string } {
  const hit = trackCache.get(t);
  if (hit && hit.profileId === song.meta.profileId) return hit;
  const body = fileTrack(t, song);
  const entry = { profileId: song.meta.profileId, body, text: JSON.stringify(body) };
  trackCache.set(t, entry);
  return entry;
}

/** 글의 53비트 해시 (cyrb53). 트랙 이름(겹치면 글을 견주어 이름을 바꾼다)과 드라이브 자동 이어 쓰기의 내용 견주기에 쓴다 */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * 틱 셈 게임(PC) 곡의 분수 셈 원문은 count 0으로 적는다. 칸이 없는 옛 PC 파일의 원문은 곡 게임의 틱 셈으로 읽어야 해서
 * (그때 앱은 그렇게 읽었다), 새 파일에서는 "분수 셈"을 칸 없음과 다르게 적어 둔다. 모바일 곡은 둘이 같아 적지 않는다
 */
function textCountField(mml: Track["mml"], song: Song): { mml?: Track["mml"] } {
  if (!mml || mml.count !== undefined) return {};
  let ticks: number | undefined;
  try {
    ticks = countOf(getProfile(song.meta.profileId).length);
  } catch {
    ticks = undefined;
  }
  return ticks === undefined ? {} : { mml: { ...mml, count: 0 } };
}

const NOTES_MARK = "\u0000notes:";

/**
 * 바로 앞에 적은 파일의 음 목록 글 (음 목록 객체 → 들여쓴 줄들). 곡은 바뀌지 않는 객체라 그대로인 트랙은 다시 적지 않는다:
 * 큰 곡을 고치는 동안 10초마다 자동 보존해도 고친 트랙만큼만 걸리게.
 * 실행 취소 기록에 남은 옛 트랙의 글까지 쌓이지 않게, 적을 때마다 이번에 쓴 것만 남긴다 (파일 하나 크기까지)
 */
let lastLines: ReadonlyMap<object, { readonly inner: string; readonly text: string }> = new Map();

/** 곡을 프로젝트 글로 */
export function writeProject(song: Song, options: ProjectWriteOptions = {}): string {
  const lists: (readonly Note[])[] = [];
  // 지금 곡의 음 목록은 자리표만 두고, 글로 바꿀 때 앞에 적은 것이 있으면 그대로 쓴다
  const file = projectShape(song, options, (list) => {
    lists.push(list);
    return `${NOTES_MARK}${lists.length - 1}`;
  });
  const used = new Map<object, { readonly inner: string; readonly text: string }>();
  const text = projectText(file, lists, (list, inner, write) => {
    const had = used.get(list) ?? lastLines.get(list);
    const entry = had?.inner === inner ? had : { inner, text: write() };
    used.set(list, entry);
    return entry.text;
  });
  lastLines = used;
  return text;
}

/**
 * 판과 녹음 묶음을 뺀 프로젝트 글(text)에 다른 프로젝트 글(from)의 것을 옮겨 적는다 (급히 적어 둔 작업을 되살릴 때).
 * 판은 지금 곡의 트랙을 가리키지 않아 두 칸을 그대로 옮기면 된다. 읽을 수 없는 글이면 text 그대로
 */
export function carrySnapshots(text: string, from: string): string {
  try {
    const [to, old] = [JSON.parse(text) as Obj, JSON.parse(from) as Obj];
    const versions = Array.isArray(old.snapshots) && old.snapshots.length > 0;
    const takes = Array.isArray(old[RECORD_TAKES]) && to[RECORD_TAKES] === undefined;
    if (!versions && !takes) return text;
    return projectText({
      ...to,
      ...(versions ? { snapshots: old.snapshots, ...(old.snapshotTracks ? { snapshotTracks: old.snapshotTracks } : {}) } : {}),
      ...(takes ? { [RECORD_TAKES]: old[RECORD_TAKES] } : {}),
    });
  } catch {
    return text;
  }
}

/**
 * 파일 객체를 글로: 들여쓰고 음은 한 줄에 하나씩.
 * raw: 파일 객체에 자리표로만 적힌 음 목록 (아직 파일 모양이 아니다). keep: 음 목록의 글을 기억해 두고 쓰는 법
 */
function projectText(
  file: object,
  raw: readonly (readonly Note[])[] = [],
  keep: (list: object, inner: string, write: () => string) => string = (_list, _inner, write) => write(),
): string {
  // 음 배열은 자리표로 바꿔 두었다가, 들여쓰기에 맞춰 한 줄에 음 하나씩 끼운다
  const noteLists: (readonly object[])[] = [...raw];
  const text = JSON.stringify(
    file,
    (key, value: unknown) => {
      if (key === "notes" && Array.isArray(value)) {
        noteLists.push(value as readonly object[]);
        return `${NOTES_MARK}${noteLists.length - 1}`;
      }
      return value;
    },
    2,
  );
  return (
    text.replace(/^( *)"notes": "\\u0000notes:(\d+)"/gm, (_whole, indent: string, index: string) => {
      const k = Number(index);
      const notes = noteLists[k]!;
      if (notes.length === 0) return `${indent}"notes": []`;
      const inner = `${indent}  `;
      const lines = keep(notes, inner, () => notes.map((n) => inner + JSON.stringify(k < raw.length ? fileNote(n as Note) : n)).join(",\n"));
      return `${indent}"notes": [\n${lines}\n${indent}]`;
    }) + "\n"
  );
}
