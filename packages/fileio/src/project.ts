import {
  cmp,
  add,
  countOf,
  getProfile,
  rat,
  ZERO,
  DEFAULT_PROFILE,
  type Extras,
  type InstrumentRef,
  MADE_TOOLS,
  pruneMade,
  type MadeNotes,
  type MadeRecord,
  type MadeTool,
  type KeyEvent,
  type Marker,
  type Note,
  type TrackComment,
  type NoteLab,
  type Player,
  type PlayerTab,
  type Rat,
  type Song,
  type SongMeta,
  type SourceRef,
  type SpellingHints,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
  type TrackRole,
} from "@mmlce/core";
import { hexColor, trackColor, type FileDiagnostic } from "./common.js";

/**
 * MMLCE 전용 프로젝트 파일 (확장자는 PROJECT_EXTENSION).
 * 호환 형식(3MLE .mml, 마비꼬 .mmi)은 정확한 분수 위치·트랙 구조·편집 화면 상태를 다 담지 못해서
 * 곡(Song)을 그대로 JSON으로 적는다. 사람이 읽고 비교할 수 있게 들여쓰고, 음은 한 줄에 하나씩 쓴다.
 *
 * 판 정책: 새 정보는 필드를 더하는 것으로만 넣는다 (곡은 song 안, 화면 상태는 editor 안).
 * 이 판이 모르는 필드는 읽을 때 extras로 들고 있다가 저장할 때 그대로 다시 적는다 (옛 앱으로 열고 저장해도 사라지지 않게)
 */
export const PROJECT_FORMAT = "mmlce";
/**
 * 이 앱이 쓰는 판 (파일의 version). 1.0.0-beta.32까지의 앱은 version이 1보다 크면 열지 않는다.
 * 그래서 필드를 더하기만 하면 그대로 두고, 옛 앱이 읽으면 뜻이 틀어지게 바뀔 때만 올린다.
 * 올리면 PROJECT_MIGRATIONS에 한 칸 더하고, test/fixtures에 그 판의 고정 샘플 파일을 더한다
 */
export const PROJECT_VERSION = 1;
/**
 * 이 앱이 쓴 파일을 열 수 있는 가장 낮은 판 (파일의 minReader). version을 올려도 그 앞 판 앱이 모르는 필드를
 * 건너뛰고 읽어도 되면 이 값은 그대로 둔다. 그러면 minReader를 아는 앞 판 앱은 거부하지 않고 경고와 함께 연다
 */
export const PROJECT_MIN_READER = 1;
/**
 * 저장할 때 붙이는 확장자. 출시 이름에 따라 바뀔 수 있어 확장자는 여기서만 정한다.
 * 바꾸면 예전 확장자는 PROJECT_EXTENSIONS에 남겨 계속 읽는다.
 */
export const PROJECT_EXTENSION = ".mme";
/** 프로젝트로 읽는 확장자 (저장 확장자 포함). .mmlce는 처음 쓰던 확장자 */
export const PROJECT_EXTENSIONS: readonly string[] = [PROJECT_EXTENSION, ".mmlce"];

/** 파일 이름이 프로젝트 확장자인지 */
export function isProjectFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return PROJECT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** 편집 화면 상태 (고른 트랙, 격자, 원곡 맞춤 등). 앱이 정하고 앱이 검사한다 */
export type ProjectEditor = Readonly<Record<string, unknown>>;

export interface ProjectWriteOptions {
  readonly editor?: ProjectEditor;
  /** 저장한 앱 판 (예: "1.0.0-beta.1 · c51c7ba") */
  readonly app?: string;
  readonly savedAt?: Date;
  /** 연 파일 맨 위에 있던 모르는 필드 (ProjectReadResult.extras). 그대로 다시 적는다 */
  readonly extras?: Extras;
  /** 곡 스냅샷(남긴 판) 목록. 비었으면 적지 않는다 */
  readonly snapshots?: readonly ProjectSnapshot[];
  /** 서식 파일로 적을 때 서식 표시 (서식 파일은 열면 늘 이름 없는 새 곡이 된다) */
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
  /** 앱이 저절로 남긴 판이면 그 까닭 ("restore" = 다른 판으로 되살리기 직전). 없으면 사람이 남긴 판 */
  readonly auto?: "restore";
  readonly song: Song;
  readonly extras?: Extras;
}

/** 서식 파일 표시 (파일 맨 위 template 칸). song = 곡 서식, track = 트랙 서식 */
export interface ProjectTemplateMark {
  readonly kind: "song" | "track";
  readonly name: string;
}

/** 프로젝트 파일 객체. 자동 보존도 같은 모양을 쓴다. song은 곡(Song)에서 extras를 풀어 제자리에 적은 모양 */
export interface ProjectFile {
  readonly format: typeof PROJECT_FORMAT;
  /** 쓴 앱의 판 */
  readonly version: number;
  /** 이 파일을 열 수 있는 가장 낮은 판. 없으면 version과 같다고 본다 (beta.32까지는 적지 않았다) */
  readonly minReader?: number;
  readonly app?: string;
  readonly savedAt?: string;
  readonly song: Readonly<Record<string, unknown>>;
  readonly editor?: ProjectEditor;
  readonly snapshots?: readonly Readonly<Record<string, unknown>>[];
  /** 스냅샷들이 함께 쓰는 트랙 (이름 → 트랙). 판마다 바뀌지 않은 트랙을 한 번만 적는다 */
  readonly snapshotTracks?: Readonly<Record<string, unknown>>;
  readonly template?: ProjectTemplateMark;
}

export interface ProjectReadResult {
  readonly song: Song;
  readonly editor: ProjectEditor;
  readonly savedAt?: string;
  /** 곡 스냅샷. 없으면 빈 목록 */
  readonly snapshots: readonly ProjectSnapshot[];
  /** 서식 파일이면 그 표시 */
  readonly template?: ProjectTemplateMark;
  /** 파일 맨 위의 모르는 필드 (더 새 판이 더한 것). 저장할 때 ProjectWriteOptions.extras로 돌려준다 */
  readonly extras?: Extras;
  readonly diagnostics: FileDiagnostic[];
}

/** 열 수 없는 프로젝트 파일. code는 화면 문구 키(diag.project-*)에 쓴다 */
export class ProjectError extends Error {
  constructor(
    readonly code: "project-json" | "project-format" | "project-newer" | "project-broken",
    readonly params: Readonly<Record<string, string | number>> = {},
  ) {
    super(code);
    this.name = "ProjectError";
  }
}

export function projectObject(song: Song, options: ProjectWriteOptions = {}): ProjectFile {
  const file: ProjectFile = {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    minReader: PROJECT_MIN_READER,
    ...(options.app ? { app: options.app } : {}),
    savedAt: (options.savedAt ?? new Date()).toISOString(),
    // 붙은 음이 없는 만든 기록은 적지 않는다
    song: fileSong(pruneMade(song)),
    ...(options.editor ? { editor: options.editor } : {}),
    ...(options.snapshots && options.snapshots.length > 0 ? fileSnapshots(options.snapshots) : {}),
    ...(options.template ? { template: { kind: options.template.kind, name: options.template.name } } : {}),
  };
  return options.extras ? (unfold({ ...file, extras: options.extras }, FILE_KEYS) as unknown as ProjectFile) : file;
}

/**
 * 아는 필드 이름. 모델(Song·Track·Note 등)에 필드를 더하면 여기에도 더해야 타입 검사를 지난다
 * (빠뜨리면 그 필드를 모르는 필드로 보고 extras에 넣는다)
 */
function known<T>(names: Record<Exclude<keyof T, "extras">, true>): ReadonlySet<string> {
  return new Set(Object.keys(names));
}

const FILE_KEYS = known<ProjectFile>({ format: true, version: true, minReader: true, app: true, savedAt: true, song: true, editor: true, snapshots: true, snapshotTracks: true, template: true });
const SNAPSHOT_KEYS: ReadonlySet<string> = new Set([...known<ProjectSnapshot>({ id: true, name: true, savedAt: true, auto: true, song: true }), "tracks"]);
const SONG_KEYS = known<Song>({ meta: true, tempo: true, timeSig: true, markers: true, keys: true, players: true, tracks: true, sources: true, made: true, colorsKept: true });
const META_KEYS = known<SongMeta>({ title: true, author: true, profileId: true, memo: true });
const TEMPO_KEYS = known<TempoEvent>({ at: true, bpm: true });
const TIME_SIG_KEYS = known<TimeSigEvent>({ at: true, beats: true, unit: true, pickup: true });
const MADE_KEYS = known<MadeRecord>({ id: true, tool: true, options: true, trackId: true, picked: true, before: true, after: true, addedTracks: true });
const MARKER_KEYS = known<Marker>({ id: true, at: true, label: true, kind: true, done: true, end: true, trackId: true });
const KEY_KEYS = known<KeyEvent>({ at: true, fifths: true });
const PLAYER_KEYS = known<Player>({ id: true, name: true, instrument: true, splitFrom: true, tab: true });
const TRACK_KEYS = known<Track>({
  id: true,
  playerId: true,
  name: true,
  color: true,
  colorPinned: true,
  role: true,
  mute: true,
  solo: true,
  notes: true,
  spelling: true,
  mml: true,
  comments: true,
  commentMemos: true,
  memoIds: true,
  instrument: true,
  mix: true,
  mmiSong: true,
  mmlDialect: true,
});
const NOTE_KEYS = known<Note>({ id: true, start: true, dur: true, pitch: true, vol: true, tie: true, tabString: true, lab: true, made: true });
const SOURCE_KEYS = known<SourceRef>({ id: true, kind: true, fileName: true, offsetSec: true });
const INSTRUMENT_KEYS = known<InstrumentRef>({ canonical: true, packId: true, program: true });
const TAB_KEYS = known<PlayerTab>({ tuning: true, capo: true, strings: true });
const TEXT_KEYS = known<NonNullable<Track["mml"]>>({ text: true, offset: true, count: true });
const MIX_KEYS = known<NonNullable<Track["mix"]>>({ volume: true, pan: true, visible: true });
const SPELLING_KEYS = known<SpellingHints>({ preferRelativeOctave: true, defaultLength: true });
/** NoteLab은 갈래마다 필드가 달라 모든 갈래의 필드를 함께 적는다 */
const LAB_KEYS: ReadonlySet<string> = new Set(["kind", "vol", "type", "pitch", "string", "fret"]);

/** 아는 필드 안에 든 객체와 그 객체의 아는 필드 이름 (그 안의 모르는 필드도 남기려고) */
type Inner = Readonly<Record<string, ReadonlySet<string>>>;
const PLAYER_INNER: Inner = { instrument: INSTRUMENT_KEYS, tab: TAB_KEYS };
const TRACK_INNER: Inner = { mml: TEXT_KEYS, instrument: INSTRUMENT_KEYS, mix: MIX_KEYS, spelling: SPELLING_KEYS };
const NOTE_INNER: Inner = { lab: LAB_KEYS };

/**
 * 아는 필드 안 객체(악기·타브·원문 등)의 모르는 필드는 모델에 자리가 없어서, 부모 extras의 이 칸에 객체 이름별로 들고 있다가
 * 저장할 때 그 객체에 다시 적는다. 파일에는 이 이름으로 적지 않는다
 */
const INNER_MARK = "\u0000inner";

/** 파일 객체에서 아는 필드를 뺀 나머지 (없으면 undefined). __proto__ 같은 이름도 그냥 필드로 담는다 */
function extrasOf(raw: Obj, names: ReadonlySet<string>, inner: Inner = {}): Extras | undefined {
  const rest = Object.entries(raw).filter(([k]) => !names.has(k) && k !== INNER_MARK);
  const kept = Object.entries(inner).flatMap(([k, keys]) => {
    const v = raw[k];
    const extras = isObject(v) ? extrasOf(v, keys) : undefined;
    return extras ? [[k, extras] as const] : [];
  });
  if (kept.length > 0) rest.push([INNER_MARK, Object.fromEntries(kept)]);
  return rest.length > 0 ? Object.fromEntries(rest) : undefined;
}

function withExtras(raw: Obj, names: ReadonlySet<string>, inner?: Inner): { extras?: Extras } {
  const extras = extrasOf(raw, names, inner);
  return extras ? { extras } : {};
}

/** 모델 객체를 파일 모양으로: extras를 떼어 그 필드를 맨 뒤에 다시 적는다. 아는 필드 이름은 적지 않는다(아는 값을 덮지 않게) */
function unfold(obj: object, names: ReadonlySet<string>): Obj {
  if (!Object.hasOwn(obj, "extras")) return obj as Obj;
  const { extras, ...rest } = obj as Obj & { extras?: Extras };
  if (!extras) return rest;
  const out: Obj = { ...rest, ...Object.fromEntries(Object.entries(extras).filter(([k]) => !names.has(k) && k !== INNER_MARK && !Object.hasOwn(rest, k))) };
  // 안쪽 객체의 모르는 필드는 그 객체가 지금도 있을 때만 다시 적는다 (앱이 그 객체를 버렸으면 함께 버린다)
  const inner = extras[INNER_MARK];
  if (isObject(inner))
    for (const [k, more] of Object.entries(inner)) {
      const v = out[k];
      if (isObject(v) && isObject(more)) out[k] = { ...v, ...Object.fromEntries(Object.entries(more).filter(([m]) => !Object.hasOwn(v, m))) };
    }
  return out;
}

/** 트랙 하나를 파일 모양으로 (모르는 필드를 제자리에) */
function fileTrack(t: Track, song: Song): Obj {
  return unfold({ ...t, ...textCountField(t.mml, song), notes: t.notes.map((n) => unfold(n, NOTE_KEYS)) }, TRACK_KEYS);
}

/** 곡을 파일의 song 모양으로 (모르는 필드를 제자리에) */
function fileSong(song: Song): Obj {
  const note = (n: Note) => unfold(n, NOTE_KEYS);
  const groups = (list: readonly MadeNotes[]) => list.map((g) => ({ ...g, notes: g.notes.map(note) }));
  return unfold(
    {
      ...song,
      meta: unfold(song.meta, META_KEYS),
      tempo: song.tempo.map((e) => unfold(e, TEMPO_KEYS)),
      timeSig: song.timeSig.map((e) => unfold(e, TIME_SIG_KEYS)),
      markers: song.markers.map((m) => unfold(m, MARKER_KEYS)),
      ...(song.keys ? { keys: song.keys.map((k) => unfold(k, KEY_KEYS)) } : {}),
      players: song.players.map((p) => unfold(p, PLAYER_KEYS)),
      tracks: song.tracks.map((t) => fileTrack(t, song)),
      sources: song.sources.map((s) => unfold(s, SOURCE_KEYS)),
      ...(song.made ? { made: song.made.map((r) => unfold({ ...r, before: groups(r.before), after: groups(r.after) }, MADE_KEYS)) } : {}),
    },
    SONG_KEYS,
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
    return unfold({ ...snap, song: rest, tracks: song.tracks.map((t) => keyOf(t, song)) }, SNAPSHOT_KEYS);
  });
  return { snapshots, snapshotTracks: pool };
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

/** 글의 53비트 해시 (cyrb53). 트랙 이름으로만 쓰고, 겹치면 글을 견주어 이름을 바꾼다 */
function hashText(text: string): string {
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
 * 파일의 스냅샷 목록을 읽는다. 곡은 본 곡과 같은 검사(readSong)를 거친다. 칸이 모자라 읽을 수 없는 판은 빼고 한 번 알린다.
 * 스냅샷 곡을 고친 진단은 본 곡 진단에 섞지 않는다 (되살릴 때 곡이 이미 고쳐진 모양이다)
 */
function readSnapshots(raw: unknown, poolRaw: unknown, diagnostics: FileDiagnostic[]): ProjectSnapshot[] {
  const pool = isObject(poolRaw) ? poolRaw : {};
  const out: ProjectSnapshot[] = [];
  const ids = new Set<string>();
  let broken = 0;
  for (const item of list(raw)) {
    if (!isObject(item) || !isObject(item.song) || typeof item.id !== "string" || item.id === "" || ids.has(item.id)) {
      broken++;
      continue;
    }
    // 트랙은 이름 목록(tracks)으로 적혀 있으면 함께 쓰는 트랙에서 찾는다. 하나라도 없으면 그 판은 읽지 않는다
    let songRaw: Obj = item.song;
    if (Array.isArray(item.tracks)) {
      const tracks = item.tracks.map((k) => (typeof k === "string" && Object.hasOwn(pool, k) ? pool[k] : undefined));
      if (tracks.some((t) => !isObject(t))) {
        broken++;
        continue;
      }
      songRaw = { ...item.song, tracks };
    }
    let song: Song;
    try {
      song = readSong(songRaw, []);
    } catch {
      broken++;
      continue;
    }
    ids.add(item.id);
    out.push({
      id: item.id,
      name: str(item.name),
      savedAt: str(item.savedAt),
      ...(item.auto === "restore" ? { auto: "restore" as const } : {}),
      song,
      ...withExtras(item, SNAPSHOT_KEYS),
    });
  }
  if (broken > 0) warn(diagnostics, "project-snapshot-broken", "snapshots", { count: broken });
  return out;
}

function readTemplateMark(raw: unknown): ProjectTemplateMark | undefined {
  if (!isObject(raw) || (raw.kind !== "song" && raw.kind !== "track")) return undefined;
  return { kind: raw.kind, name: str(raw.name) };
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

/** 곡을 프로젝트 글로 */
export function writeProject(song: Song, options: ProjectWriteOptions = {}): string {
  // 음 배열은 자리표로 바꿔 두었다가, 들여쓰기에 맞춰 한 줄에 음 하나씩 끼운다
  const noteLists: (readonly Note[])[] = [];
  const text = JSON.stringify(
    projectObject(song, options),
    (key, value: unknown) => {
      if (key === "notes" && Array.isArray(value)) {
        noteLists.push(value as readonly Note[]);
        return `${NOTES_MARK}${noteLists.length - 1}`;
      }
      return value;
    },
    2,
  );
  return (
    text.replace(/^( *)"notes": "\\u0000notes:(\d+)"/gm, (_whole, indent: string, index: string) => {
      const notes = noteLists[Number(index)]!;
      if (notes.length === 0) return `${indent}"notes": []`;
      const inner = `${indent}  `;
      return `${indent}"notes": [\n${notes.map((n) => inner + JSON.stringify(n)).join(",\n")}\n${indent}]`;
    }) + "\n"
  );
}

/**
 * 떼어 낸 악보 표시(splitFrom)는 곡에 있는 다른 악보만 가리키게 한다. 없는 악보·자기 자신·돌고 도는 연결은 지운다
 * (나중에 같은 id로 만든 새 악보를 원래 악보로 잘못 보고 트랙을 합치지 않게)
 */
function cleanSplitFrom(players: Player[]): void {
  const byId = new Map(players.map((p) => [p.id, p]));
  const cyclic = (start: Player): boolean => {
    const seen = new Set<string>([start.id]);
    for (let at = start.splitFrom; at !== undefined; at = byId.get(at)?.splitFrom) {
      if (seen.has(at)) return true;
      seen.add(at);
    }
    return false;
  };
  const drop = new Set(players.filter((p) => p.splitFrom !== undefined && (!byId.has(p.splitFrom) || p.splitFrom === p.id || cyclic(p))).map((p) => p.id));
  for (const [i, p] of players.entries()) {
    if (!drop.has(p.id)) continue;
    const { splitFrom: _from, ...rest } = p;
    players[i] = rest;
  }
}

/**
 * 악보의 타브 튜닝. 이름은 앱이 다시 검사한다(모르는 이름은 기본 튜닝). 카포는 0~24 정수만.
 * 직접 입력한 튜닝("custom")은 줄 높이가 1~12줄의 MIDI 0~127 정수여야 한다(아니면 튜닝을 버려 기본 튜닝으로)
 */
function readTab(raw: unknown): PlayerTab | undefined {
  if (!isObject(raw) || typeof raw.tuning !== "string" || !raw.tuning) return undefined;
  const capo = raw.capo;
  if (typeof capo !== "number" || !Number.isInteger(capo) || capo < 0 || capo > 24) return undefined;
  if (raw.tuning !== "custom") return { tuning: raw.tuning, capo };
  const strings = raw.strings;
  if (!Array.isArray(strings) || strings.length < 1 || strings.length > 12) return undefined;
  if (!strings.every((v): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 127)) return undefined;
  return { tuning: "custom", capo, strings: [...strings] };
}

/** 글이 프로젝트 파일로 보이는지 (확장자가 없거나 다를 때). format 값은 이름이 바뀌어도 "mmlce" 그대로 둔다 */
export function looksLikeProject(text: string): boolean {
  return /^\s*\{[\s\S]{0,200}"format"\s*:\s*"mmlce"/.test(text);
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
  if (!isObject(raw) || raw.format !== PROJECT_FORMAT) throw new ProjectError("project-format");
  const version = raw.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) throw new ProjectError("project-format");
  const diagnostics: FileDiagnostic[] = [];
  let file = raw;
  if (version > PROJECT_VERSION) {
    // 더 새 앱이 쓴 파일. 그 앱이 이 판도 읽을 수 있다고 적었을 때만(minReader) 열고, 모르는 필드는 extras로 들고 있는다.
    // minReader가 없으면(옛 앱이 쓴 파일 모양) version까지 알아야 연다고 본다
    const minReader = raw.minReader;
    if (!Number.isInteger(minReader) || (minReader as number) < 1 || (minReader as number) > PROJECT_VERSION) throw new ProjectError("project-newer", { version });
    warn(diagnostics, "project-newer-open", "", { version });
  } else file = migrateProject(raw, version);
  if (!isObject(file.song)) throw new ProjectError("project-broken");
  const song = readSong(file.song, diagnostics);
  const template = readTemplateMark(file.template);
  return {
    song,
    editor: isObject(file.editor) ? file.editor : {},
    ...(typeof file.savedAt === "string" ? { savedAt: file.savedAt } : {}),
    snapshots: readSnapshots(file.snapshots, file.snapshotTracks, diagnostics),
    ...(template ? { template } : {}),
    ...withExtras(file, FILE_KEYS),
    diagnostics,
  };
}

/** 판 하나 올리기: 판 v 파일 객체를 받아 판 v + 1 모양으로 (version도 고쳐 적는다) */
export type ProjectMigration = (raw: Readonly<Record<string, unknown>>) => Record<string, unknown>;

/**
 * 판 올림 사슬. PROJECT_MIGRATIONS[v - 1]이 판 v → v + 1이다. PROJECT_VERSION을 올릴 때 한 칸씩 더한다
 * (길이는 늘 PROJECT_VERSION - 1. 시험이 본다). 지금은 판 1뿐이라 비어 있다.
 * 주의: 앞 판 앱은 더 새 판 파일을 열어 저장할 때 모르는 필드는 남기고 version은 자기 판으로 적는다.
 * 그래서 옛 판 파일에도 그 뒤 판의 필드가 이미 있을 수 있다. 올림은 있는 필드를 덮어쓰지 말고 없을 때만 채운다
 */
export const PROJECT_MIGRATIONS: readonly ProjectMigration[] = [];

/** 옛 판 파일 객체를 to 판 모양으로 한 판씩 차례로 올린다. steps는 시험에서 바꿔 끼운다 */
export function migrateProject(
  raw: Readonly<Record<string, unknown>>,
  from: number,
  to: number = PROJECT_VERSION,
  steps: readonly ProjectMigration[] = PROJECT_MIGRATIONS,
): Record<string, unknown> {
  let out = raw as Record<string, unknown>;
  for (let v = from; v < to; v++) {
    const step = steps[v - 1];
    if (!step) throw new Error(`판 ${v} → ${v + 1} 올림이 없습니다`);
    out = step(out);
  }
  return out;
}

type Obj = Record<string, unknown>;

function isObject(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function readRat(v: unknown): Rat | undefined {
  if (!isObject(v)) return undefined;
  const { n, d } = v;
  if (typeof n !== "number" || typeof d !== "number" || !Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) return undefined;
  return rat(n, d);
}

function warn(out: FileDiagnostic[], code: string, where: string, params?: Record<string, string | number>) {
  out.push({ level: "warning", code, span: [0, 0], where, ...(params ? { params } : {}) });
}

function readInstrument(v: unknown): InstrumentRef | undefined {
  if (!isObject(v) || typeof v.canonical !== "string" || v.canonical === "") return undefined;
  return {
    canonical: v.canonical,
    ...(typeof v.packId === "string" ? { packId: v.packId } : {}),
    ...(typeof v.program === "number" && Number.isInteger(v.program) ? { program: v.program } : {}),
  };
}

const ROLES: readonly TrackRole[] = ["melody", "harmony", "bass", "free"];

function readSong(raw: Obj, diagnostics: FileDiagnostic[]): Song {
  const metaRaw = isObject(raw.meta) ? raw.meta : {};
  // 모르는 게임 프로필(더 새 판에서 더한 것 등)이면 기본 프로필(DEFAULT_PROFILE)로 연다
  let profileId = str(metaRaw.profileId, DEFAULT_PROFILE.id) || DEFAULT_PROFILE.id;
  let profile;
  try {
    profile = getProfile(profileId);
  } catch {
    warn(diagnostics, "project-unknown-profile", "meta", { profile: profileId });
    profileId = DEFAULT_PROFILE.id;
    profile = getProfile(profileId);
  }
  const meta = {
    title: str(metaRaw.title),
    author: str(metaRaw.author),
    profileId,
    ...(typeof metaRaw.memo === "string" ? { memo: metaRaw.memo } : {}),
    ...withExtras(metaRaw, META_KEYS),
  };

  // 템포 자리는 음수도 받는다: .mmi의 음수 startDelta 트랙 맨 앞에 적힌 t는 곡 처음보다 앞에 놓인다 (readMmi가 이렇게 만든다).
  // 버리면 저장했다 열 때 그 빠르기가 사라져 곡이 기본 빠르기로 바뀐다
  const tempo: TempoEvent[] = [];
  for (const e of list(raw.tempo)) {
    const at = isObject(e) ? readRat(e.at) : undefined;
    const bpm = isObject(e) ? e.bpm : undefined;
    if (at && typeof bpm === "number" && Number.isFinite(bpm) && bpm > 0) tempo.push({ at, bpm, ...withExtras(e as Obj, TEMPO_KEYS) });
    else warn(diagnostics, "project-dropped", "tempo");
  }
  tempo.sort((a, b) => cmp(a.at, b.at));

  const timeSig: TimeSigEvent[] = [];
  for (const e of list(raw.timeSig)) {
    const at = isObject(e) ? readRat(e.at) : undefined;
    const beats = isObject(e) ? e.beats : undefined;
    const unit = isObject(e) ? e.unit : undefined;
    if (at && cmp(at, ZERO) >= 0 && Number.isInteger(beats) && Number.isInteger(unit) && (beats as number) >= 1 && (unit as number) >= 1)
      timeSig.push({ at, beats: beats as number, unit: unit as number, ...((e as Obj).pickup === true ? { pickup: true } : {}), ...withExtras(e as Obj, TIME_SIG_KEYS) });
    else warn(diagnostics, "project-dropped", "timeSig");
  }
  timeSig.sort((a, b) => cmp(a.at, b.at));

  const markers: Marker[] = [];
  for (const [i, e] of list(raw.markers).entries()) {
    const at = isObject(e) ? readRat(e.at) : undefined;
    // 트랙 메모(주석에서 온 메모)는 트랙이 앞당겨 시작하면(마비꼬 startDelta 등) 0보다 앞에 있을 수 있다. 그 메모를 버리면 주석 맞추기가 글 속 주석까지 지우므로 남긴다
    const trackMemo = isObject(e) && e.kind === "memo" && typeof e.trackId === "string" && e.trackId !== "";
    if (isObject(e) && at && (trackMemo || cmp(at, ZERO) >= 0)) {
      // 작업 메모: kind·done·end는 메모일 때만 읽는다 (끝은 시작보다 뒤일 때만). 모르는 kind는 구조 마커로 본다
      const memo = e.kind === "memo";
      const end = memo ? readRat(e.end) : undefined;
      markers.push({
        id: str(e.id, `m${i + 1}`) || `m${i + 1}`,
        at,
        label: str(e.label),
        ...(memo ? { kind: "memo" as const } : {}),
        ...(memo && e.done === true ? { done: true } : {}),
        // 트랙 메모(주석에서 온 메모)는 범위가 없다. 그 트랙이 없으면 아래에서 곡 메모로 바꾼다
        ...(memo && typeof e.trackId === "string" && e.trackId ? { trackId: e.trackId } : end && cmp(end, at) > 0 ? { end } : {}),
        ...withExtras(e, MARKER_KEYS),
      });
    }
    else warn(diagnostics, "project-dropped", "markers");
  }

  // 조표: 같은 자리에 둘이면 뒤의 것을 쓴다
  const keyMap = new Map<string, KeyEvent>();
  for (const e of list(raw.keys)) {
    const at = isObject(e) ? readRat(e.at) : undefined;
    const fifths = isObject(e) ? e.fifths : undefined;
    if (at && cmp(at, ZERO) >= 0 && Number.isInteger(fifths) && (fifths as number) >= -7 && (fifths as number) <= 7)
      keyMap.set(`${at.n}/${at.d}`, { at, fifths: fifths as number, ...withExtras(e as Obj, KEY_KEYS) });
    else warn(diagnostics, "project-dropped", "keys");
  }
  const keys = [...keyMap.values()].sort((a, b) => cmp(a.at, b.at));

  const players: Player[] = [];
  const playerIds = new Set<string>();
  for (const [i, p] of list(raw.players).entries()) {
    if (!isObject(p)) {
      warn(diagnostics, "project-dropped", "players");
      continue;
    }
    let id = str(p.id);
    if (!id || playerIds.has(id)) id = freshId(`p${i + 1}`, playerIds);
    playerIds.add(id);
    const splitFrom = str(p.splitFrom);
    const tab = readTab(p.tab);
    players.push({
      id,
      name: str(p.name),
      instrument: readInstrument(p.instrument) ?? { canonical: "piano" },
      ...(splitFrom ? { splitFrom } : {}),
      ...(tab ? { tab } : {}),
      ...withExtras(p, PLAYER_KEYS, PLAYER_INNER),
    });
  }

  cleanSplitFrom(players);

  const tracks: Track[] = [];
  const trackIds = new Set<string>();
  const noteIds = new Set<string>();
  for (const [i, tr] of list(raw.tracks).entries()) {
    if (!isObject(tr)) {
      warn(diagnostics, "project-dropped", "tracks");
      continue;
    }
    let id = str(tr.id);
    if (!id || trackIds.has(id)) id = freshId(`t${i + 1}`, trackIds);
    trackIds.add(id);
    const name = str(tr.name);
    const where = name || id;
    // 연주자가 없는 트랙은 첫 연주자에게 (없으면 피아노 연주자를 만든다)
    let playerId = str(tr.playerId);
    if (!playerIds.has(playerId)) {
      if (players.length === 0) {
        const pid = freshId("p1", playerIds);
        playerIds.add(pid);
        players.push({ id: pid, name: "", instrument: { canonical: "piano" } });
      }
      playerId = players[0]!.id;
      warn(diagnostics, "project-player-missing", where);
    }
    // 색은 읽을 수 있는 꼴(hexColor)만 받는다. 없거나 모르는 꼴이면 차례대로 준 색으로, 고정도 켜지 않는다
    const color = str(tr.color).trim();
    const goodColor = color && hexColor(color) !== undefined ? color : undefined;
    if (color && !goodColor) warn(diagnostics, "project-track-color", where);
    tracks.push({
      id,
      playerId,
      name,
      color: goodColor ?? trackColor(i),
      ...(tr.colorPinned === true && goodColor ? { colorPinned: true } : {}),
      role: ROLES.includes(tr.role as TrackRole) ? (tr.role as TrackRole) : "free",
      mute: tr.mute === true,
      solo: tr.solo === true,
      notes: readNotes(tr.notes, id, where, noteIds, profile.volume, diagnostics),
      spelling: readSpelling(tr.spelling),
      ...readTrackText(tr.mml, countOf(profile.length)),
      // 담아 둔 주석·줄바꿈은 원문 없는 트랙에만 (원문이 있으면 주석은 원문 글 안에 있다)
      ...(isObject(tr.mml) && typeof tr.mml.text === "string" ? {} : readComments(tr.comments)),
      ...(tr.commentMemos === true ? { commentMemos: true as const } : {}),
      ...readMemoIds(tr.memoIds),
      ...(readInstrument(tr.instrument) ? { instrument: readInstrument(tr.instrument)! } : {}),
      ...readMix(tr.mix),
      ...(tr.mmiSong === true ? { mmiSong: true } : {}),
      ...(tr.mmlDialect === "mabiicco" ? { mmlDialect: "mabiicco" as const } : {}),
      ...withExtras(tr, TRACK_KEYS, TRACK_INNER),
    });
  }

  const sources: SourceRef[] = [];
  for (const [i, s] of list(raw.sources).entries()) {
    if (isObject(s) && (s.kind === "audio" || s.kind === "midi") && typeof s.offsetSec === "number" && Number.isFinite(s.offsetSec))
      sources.push({ id: str(s.id, `s${i + 1}`) || `s${i + 1}`, kind: s.kind, fileName: str(s.fileName), offsetSec: s.offsetSec, ...withExtras(s, SOURCE_KEYS) });
    else warn(diagnostics, "project-dropped", "sources");
  }

  const made = readMade(raw.made, profile.volume);
  return pruneMade({ meta, tempo, timeSig, markers, ...(keys.length > 0 ? { keys } : {}), players, tracks, sources, ...(made.length > 0 ? { made } : {}), ...(raw.colorsKept === true ? { colorsKept: true } : {}), ...withExtras(raw, SONG_KEYS) });
}

/**
 * 만든 기록 (Song.made). 모르는 모양은 조용히 버린다: 기록이 없어도 음은 그대로 들리고, 되돌리기·다시 고치기만 안 된다.
 * 기록이 가리키는 트랙·음은 되돌릴 때 다시 본다
 */
function readMade(raw: unknown, volume: { readonly min: number; readonly max: number }): MadeRecord[] {
  const out: MadeRecord[] = [];
  const ids = new Set<string>();
  const strings = (v: unknown) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : undefined);
  const groups = (v: unknown): MadeNotes[] | undefined => {
    if (!Array.isArray(v)) return undefined;
    const list: MadeNotes[] = [];
    for (const g of v) {
      if (!isObject(g) || typeof g.trackId !== "string" || !g.trackId) return undefined;
      // 기록 안의 음은 곡 음과 따로 읽는다 (id가 곡 음과 같아도 된다). 문제는 진단으로 남기지 않는다
      list.push({ trackId: g.trackId, notes: readNotes(g.notes, g.trackId, g.trackId, new Set(), volume, []) });
    }
    return list;
  };
  for (const r of list(raw)) {
    if (!isObject(r) || typeof r.id !== "string" || !r.id || ids.has(r.id) || !MADE_TOOLS.includes(r.tool as MadeTool)) continue;
    const picked = strings(r.picked);
    const before = groups(r.before);
    const after = groups(r.after);
    const added = r.addedTracks === undefined ? [] : strings(r.addedTracks);
    if (!picked || !before || !after || !added) continue;
    ids.add(r.id);
    out.push({
      id: r.id,
      tool: r.tool as MadeTool,
      options: r.options ?? null,
      ...(typeof r.trackId === "string" ? { trackId: r.trackId } : {}),
      picked,
      before,
      after,
      ...(added.length > 0 ? { addedTracks: added } : {}),
      ...withExtras(r, MADE_KEYS),
    });
  }
  return out;
}

function freshId(base: string, used: ReadonlySet<string>): string {
  if (!used.has(base)) return base;
  for (let k = 2; ; k++) if (!used.has(`${base}_${k}`)) return `${base}_${k}`;
}

function readNotes(
  raw: unknown,
  trackId: string,
  where: string,
  usedIds: Set<string>,
  volume: { readonly min: number; readonly max: number },
  diagnostics: FileDiagnostic[],
): Note[] {
  const notes: Note[] = [];
  let bad = 0;
  let clamped = 0;
  // 시작이 음수인 음도 받는다: .mmi의 음수 startDelta로 곡 처음보다 앞당겨진 음이고 (readMmi가 이렇게 만든다),
  // writeMmi가 startDelta로 되돌려 쓴다. 버리면 저장·자동 보존을 거칠 때 음이 사라진다
  for (const n of list(raw)) {
    const start = isObject(n) ? readRat(n.start) : undefined;
    const dur = isObject(n) ? readRat(n.dur) : undefined;
    const pitch = isObject(n) ? n.pitch : undefined;
    const vol = isObject(n) ? n.vol : undefined;
    if (
      !isObject(n) ||
      !start ||
      !dur ||
      cmp(dur, ZERO) <= 0 ||
      !Number.isInteger(pitch) ||
      (pitch as number) < 0 ||
      (pitch as number) > 127 ||
      typeof vol !== "number" ||
      !Number.isFinite(vol)
    ) {
      bad++;
      continue;
    }
    const v = Math.min(volume.max, Math.max(volume.min, Math.round(vol)));
    if (v !== vol) clamped++;
    let id = str(n.id);
    if (!id || usedIds.has(id)) id = freshId(`${trackId}.n${notes.length + 1}`, usedIds);
    usedIds.add(id);
    const tabString = Number.isInteger(n.tabString) && (n.tabString as number) >= 1 && (n.tabString as number) <= 12 ? (n.tabString as number) : undefined;
    const lab = readLab(n.lab, volume);
    const made = typeof n.made === "string" && n.made ? n.made : undefined;
    notes.push({
      id,
      start,
      dur,
      pitch: pitch as number,
      vol: v,
      tie: n.tie === "next" ? "next" : "none",
      ...(tabString ? { tabString } : {}),
      ...(lab ? { lab } : {}),
      ...(made ? { made } : {}),
      ...withExtras(n, NOTE_KEYS, NOTE_INNER),
    });
  }
  // 한 트랙은 한 번에 한 음: 시작 순으로 두고 앞 음과 겹치는 음은 뺀다
  notes.sort((a, b) => cmp(a.start, b.start));
  const out: Note[] = [];
  let overlap = 0;
  for (const n of notes) {
    const prev = out[out.length - 1];
    if (prev && cmp(n.start, add(prev.start, prev.dur)) < 0) {
      overlap++;
      continue;
    }
    out.push(n);
  }
  if (bad > 0) warn(diagnostics, "project-bad-notes", where, { count: bad });
  if (overlap > 0) warn(diagnostics, "project-overlap", where, { count: overlap });
  if (clamped > 0) warn(diagnostics, "project-volume-clamped", where, { count: clamped });
  // 마지막 음의 &는 이을 음이 없으므로 풀지 않고 그대로 둔다 (편집기에서 보이는 그대로)
  return out;
}

/** 실험실 표시 (Note.lab). 모르는 모양이면 버린다: 표시가 없어도 음은 그대로 들린다 */
function readLab(v: unknown, volume: { readonly min: number; readonly max: number }): NoteLab | undefined {
  if (!isObject(v)) return undefined;
  const vol = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= volume.min && (x as number) <= volume.max;
  if (v.kind === "ghost") return vol(v.vol) ? { kind: "ghost", vol: v.vol } : undefined;
  if (v.kind !== "harmonic" || (v.type !== "natural" && v.type !== "artificial") || !vol(v.vol)) return undefined;
  if (!Number.isInteger(v.pitch) || (v.pitch as number) < 0 || (v.pitch as number) > 127) return undefined;
  const string = Number.isInteger(v.string) && (v.string as number) >= 1 && (v.string as number) <= 12 ? (v.string as number) : undefined;
  const fret = Number.isInteger(v.fret) && (v.fret as number) >= 0 && (v.fret as number) <= 36 ? (v.fret as number) : undefined;
  return { kind: "harmonic", type: v.type, pitch: v.pitch as number, vol: v.vol, ...(string !== undefined && fret !== undefined ? { string, fret } : {}) };
}

function readSpelling(v: unknown): SpellingHints {
  if (!isObject(v)) return {};
  return {
    ...(typeof v.preferRelativeOctave === "boolean" ? { preferRelativeOctave: v.preferRelativeOctave } : {}),
    ...(typeof v.defaultLength === "number" && Number.isInteger(v.defaultLength) && v.defaultLength > 0 ? { defaultLength: v.defaultLength } : {}),
  };
}

/** songTicks: 곡 게임의 틱 셈 (온음표 하나의 틱 수, 분수 셈 게임이면 undefined) */
function readTrackText(v: unknown, songTicks: number | undefined): { mml?: NonNullable<Track["mml"]> } {
  if (!isObject(v) || typeof v.text !== "string") return {};
  // 원문 시작 자리(offset)는 음수도 받는다. 음수 startDelta로 당겨진 원문이라 음과 같이 남겨야 어긋나지 않는다
  const offset = readRat(v.offset);
  // 원문을 쓴 셈 (온음표 하나의 틱 수). 0은 분수 셈(새 파일이 틱 셈 곡에 적는다).
  // 칸이 없으면 옛 파일이다: 그때 앱은 원문을 곡 게임의 셈으로 읽었으므로 같게 읽는다 (모바일 곡이면 분수 셈)
  const written = typeof v.count === "number" && Number.isInteger(v.count) && v.count >= 0 ? v.count : undefined;
  const count = written === undefined ? songTicks : written > 0 ? written : undefined;
  return { mml: { text: v.text, ...(offset ? { offset } : {}), ...(count !== undefined ? { count } : {}) } };
}

/** 원문을 잃은 트랙에 담아 둔 주석·줄바꿈 (Track.comments). 모르는 모양의 칸은 버린다 */
function readComments(v: unknown): { comments?: TrackComment[] } {
  const out: TrackComment[] = [];
  for (const c of list(v)) {
    if (!isObject(c)) continue;
    const at = readRat(c.at);
    if (!at || at.n < 0) continue;
    if (c.kind === "comment" && typeof c.text === "string" && !c.text.includes("*/"))
      out.push({ kind: "comment", at, text: c.text, ...(typeof c.memo === "string" && c.memo ? { memo: c.memo } : {}) });
    else if (c.kind === "break" && Number.isSafeInteger(c.lines) && (c.lines as number) > 0) out.push({ kind: "break", at, lines: c.lines as number });
  }
  return out.length > 0 ? { comments: out } : {};
}

/** 원문 글 속 메모 주석의 메모 id 목록 (Track.memoIds). 모양이 틀리면 버린다 (열 때 메모 맞추기가 글로 다시 짝짓는다) */
function readMemoIds(v: unknown): { memoIds?: NonNullable<Track["memoIds"]> } {
  if (!isObject(v) || typeof v.text !== "string" || !Array.isArray(v.ids) || !v.ids.every((x) => typeof x === "string")) return {};
  return { memoIds: { text: v.text, ids: v.ids as string[] } };
}

function readMix(v: unknown): { mix?: NonNullable<Track["mix"]> } {
  if (!isObject(v)) return {};
  const ok = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= 127;
  const mix = {
    ...(ok(v.volume) ? { volume: v.volume } : {}),
    ...(ok(v.pan) ? { pan: v.pan } : {}),
    // 마비꼬 트랙 보이기는 숨긴 트랙(false)만 적는다
    ...(v.visible === false ? { visible: false } : {}),
  };
  return Object.keys(mix).length > 0 ? { mix } : {};
}
