import type {
  MmeInstrumentRef,
  MmeKeyEvent,
  MmeMadeRecord,
  MmeMarker,
  MmeNote,
  MmePlayer,
  MmePlayerTab,
  MmeSong,
  MmeSongMeta,
  MmeSourceRef,
  MmeSpellingHints,
  MmeTempoEvent,
  MmeTimeSigEvent,
  MmeTrack,
  MmeTrackText,
  MmeExtras,
} from "./types.js";
import type { MmeFile, MmeSnapshot } from "./read.js";

/**
 * .mme의 아는 필드 이름. 여기 없는 필드는 "모르는 필드"(extras)로 들고 있다가 저장할 때 그대로 다시 적는다.
 * 모델에 필드를 더하면 여기에도 더해야 타입 검사를 지난다 (빠뜨리면 그 필드를 모르는 필드로 본다)
 */
function known<T>(names: Record<Exclude<keyof T, "extras">, true>): ReadonlySet<string> {
  return new Set(Object.keys(names));
}

export type Obj = Record<string, unknown>;

export function isObject(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** 필드 이름 묶음 (읽기와 BiNote의 쓰기가 함께 쓴다) */
export const MME_FIELDS = {
  file: known<MmeFile>({ format: true, version: true, minReader: true, app: true, savedAt: true, song: true, editor: true, snapshots: true, snapshotTracks: true, template: true }),
  snapshot: new Set([...known<MmeSnapshot>({ id: true, name: true, savedAt: true, auto: true, task: true, song: true }), "tracks"]) as ReadonlySet<string>,
  song: known<MmeSong>({ meta: true, tempo: true, timeSig: true, markers: true, keys: true, players: true, tracks: true, sources: true, made: true, colorsKept: true, roles: true }),
  meta: known<MmeSongMeta>({ title: true, author: true, profileId: true, memo: true }),
  tempo: known<MmeTempoEvent>({ at: true, bpm: true }),
  timeSig: known<MmeTimeSigEvent>({ at: true, beats: true, unit: true, pickup: true }),
  made: known<MmeMadeRecord>({ id: true, tool: true, options: true, trackId: true, picked: true, before: true, after: true, addedTracks: true }),
  marker: known<MmeMarker>({ id: true, at: true, label: true, kind: true, done: true, end: true, trackId: true, cut: true, pause: true, check: true, print: true }),
  key: known<MmeKeyEvent>({ at: true, fifths: true }),
  player: known<MmePlayer>({ id: true, name: true, instrument: true, splitFrom: true, tab: true, duoPlay: true }),
  track: known<MmeTrack>({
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
    staffClef: true,
  }),
  note: known<MmeNote>({ id: true, start: true, dur: true, pitch: true, vol: true, tie: true, tabString: true, lab: true, made: true, played: true, heard: true, pitchName: true, ottava: true }),
  source: known<MmeSourceRef>({ id: true, kind: true, fileName: true, offsetSec: true }),
  instrument: known<MmeInstrumentRef>({ canonical: true, packId: true, program: true }),
  tab: known<MmePlayerTab>({ tuning: true, capo: true, strings: true }),
  text: known<MmeTrackText>({ text: true, offset: true, count: true }),
  mix: known<NonNullable<MmeTrack["mix"]>>({ volume: true, pan: true, visible: true }),
  spelling: known<MmeSpellingHints>({ preferRelativeOctave: true, defaultLength: true }),
  /** 실험실 표시는 갈래마다 필드가 달라 모든 갈래의 필드를 함께 적는다 */
  lab: new Set(["kind", "vol", "type", "pitch", "string", "fret"]) as ReadonlySet<string>,
} as const;

/** 아는 필드 안에 든 객체와 그 객체의 아는 필드 이름 (그 안의 모르는 필드도 남기려고) */
export type Inner = Readonly<Record<string, ReadonlySet<string>>>;
export const PLAYER_INNER: Inner = { instrument: MME_FIELDS.instrument, tab: MME_FIELDS.tab };
export const TRACK_INNER: Inner = { mml: MME_FIELDS.text, instrument: MME_FIELDS.instrument, mix: MME_FIELDS.mix, spelling: MME_FIELDS.spelling };
export const NOTE_INNER: Inner = { lab: MME_FIELDS.lab };

/**
 * 아는 필드 안 객체(악기·타브·원문 등)의 모르는 필드는 모델에 자리가 없어서, 부모 extras의 이 칸에 객체 이름별로 들고 있다가
 * 저장할 때 그 객체에 다시 적는다. 파일에는 이 이름으로 적지 않는다
 */
const INNER_MARK = "\u0000inner";

/** 파일 객체에서 아는 필드를 뺀 나머지 (없으면 undefined). __proto__ 같은 이름도 그냥 필드로 담는다 */
function extrasOf(raw: Obj, names: ReadonlySet<string>, inner: Inner = {}): MmeExtras | undefined {
  const rest = Object.entries(raw).filter(([k]) => !names.has(k) && k !== INNER_MARK);
  const kept = Object.entries(inner).flatMap(([k, keys]) => {
    const v = raw[k];
    const extras = isObject(v) ? extrasOf(v, keys) : undefined;
    return extras ? [[k, extras] as const] : [];
  });
  if (kept.length > 0) rest.push([INNER_MARK, Object.fromEntries(kept)]);
  return rest.length > 0 ? Object.fromEntries(rest) : undefined;
}

export function withExtras(raw: Obj, names: ReadonlySet<string>, inner?: Inner): { extras?: MmeExtras } {
  const extras = extrasOf(raw, names, inner);
  return extras ? { extras } : {};
}

/**
 * 읽은 객체를 다시 파일 모양으로: extras를 떼어 그 필드를 맨 뒤에 다시 적는다. 아는 필드 이름은 적지 않는다(아는 값을 덮지 않게).
 * 안쪽 객체(names에 든 필드의 객체)의 모르는 필드는 그 객체가 지금도 있을 때만 다시 적는다
 */
export function unfoldExtras(obj: object, names: ReadonlySet<string>): Obj {
  if (!Object.hasOwn(obj, "extras")) return obj as Obj;
  const { extras, ...rest } = obj as Obj & { extras?: MmeExtras };
  if (!extras) return rest;
  const out: Obj = { ...rest, ...Object.fromEntries(Object.entries(extras).filter(([k]) => !names.has(k) && k !== INNER_MARK && !Object.hasOwn(rest, k))) };
  const inner = extras[INNER_MARK];
  if (isObject(inner))
    for (const [k, more] of Object.entries(inner)) {
      const v = out[k];
      if (isObject(v) && isObject(more)) out[k] = { ...v, ...Object.fromEntries(Object.entries(more).filter(([m]) => !Object.hasOwn(v, m))) };
    }
  return out;
}
