import { add, cmp, rat, ZERO, type Rat } from "./rat.js";
import { hexColor, trackColor as defaultTrackColor } from "./color.js";
import { isObject, MME_FIELDS as F, NOTE_INNER, PLAYER_INNER, TRACK_INNER, withExtras, type Obj } from "./fields.js";
import type {
  MmeExtras,
  MmeInstrumentRef,
  MmeKeyEvent,
  MmeMadeNotes,
  MmeMadeRecord,
  MmeSeatRole,
  MmeMarker,
  MmeNote,
  MmeNoteHeard,
  MmeNotePlayed,
  MmeNoteLab,
  MmePlayer,
  MmePlayerTab,
  MmeSong,
  MmeSourceRef,
  MmeSpellingHints,
  MmeTempoEvent,
  MmeTimeSigEvent,
  MmeTrack,
  MmeTrackComment,
  MmeTrackRole,
} from "./types.js";

/**
 * BiNote 곡 파일(.mme) 읽기.
 * .mme는 곡을 그대로 적은 JSON이다 (사람이 읽고 견줄 수 있게 들여쓰고, 음은 한 줄에 하나씩).
 *
 * 판 정책: 새 정보는 필드를 더하는 것으로만 넣는다 (곡은 song 안, 화면 상태는 editor 안).
 * 이 판이 모르는 필드는 읽을 때 extras로 들고 있다가 저장할 때 그대로 다시 적는다 (옛 앱으로 열고 저장해도 사라지지 않게)
 */

/** 파일의 format 값. 출시 이름이 바뀌어도 "mmlce" 그대로 둔다 */
export const PROJECT_FORMAT = "mmlce";
/**
 * 이 코드가 아는 판 (파일의 version). 1.0.0-beta.32까지의 앱은 version이 1보다 크면 열지 않는다.
 * 필드를 더하기만 하면 그대로 두고, 옛 앱이 읽으면 뜻이 틀어지게 바뀔 때만 올린다.
 * 올리면 PROJECT_MIGRATIONS에 한 칸 더한다
 */
export const PROJECT_VERSION = 1;
/**
 * 이 판이 쓴 파일을 열 수 있는 가장 낮은 판 (파일의 minReader). version을 올려도 앞 판이 모르는 필드를
 * 건너뛰고 읽어도 되면 그대로 둔다. 그러면 minReader를 아는 앞 판은 거부하지 않고 경고와 함께 연다
 */
export const PROJECT_MIN_READER = 1;
/** 저장할 때 붙이는 확장자 */
export const PROJECT_EXTENSION = ".mme";
/** 곡 파일로 읽는 확장자 (저장 확장자 포함). .mmlce는 처음 쓰던 확장자 */
export const PROJECT_EXTENSIONS: readonly string[] = [PROJECT_EXTENSION, ".mmlce"];

/** 파일 이름이 곡 파일 확장자인지 */
export function isProjectFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return PROJECT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** 글이 곡 파일로 보이는지 (확장자가 없거나 다를 때) */
export function looksLikeProject(text: string): boolean {
  return /^\s*\{[\s\S]{0,200}"format"\s*:\s*"mmlce"/.test(text);
}

/** 편집 화면 상태 (고른 트랙, 격자, 원곡 맞춤 등). BiNote가 정하고 BiNote가 검사한다 */
export type ProjectEditor = Readonly<Record<string, unknown>>;

/** 템플릿 파일 표시 (파일 맨 위 template 칸). song = 곡 템플릿, track = 트랙 템플릿, phrase = 악구 보관함의 악구 */
export interface ProjectTemplateMark {
  readonly kind: "song" | "track" | "phrase";
  readonly name: string;
}

/** 파일 맨 위 객체의 모양. song은 곡에서 extras를 풀어 제자리에 적은 모양 */
export interface MmeFile {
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

/** 곡 스냅샷: 이름 붙여 남긴 곡 한 판. 파일 맨 위 snapshots 칸에 적는다 */
export interface MmeSnapshot<Tool extends string = string> {
  readonly id: string;
  readonly name: string;
  /** 남긴 시각 (ISO 문자열) */
  readonly savedAt: string;
  /** 앱이 저절로 남긴 판. 값은 늘 "restore"다: 1.1.0이 다른 값을 이름 붙인 판으로 읽어서, 무엇을 하기 직전인지는 task에 적는다 */
  readonly auto?: "restore";
  /** 저절로 남긴 판이 어떤 작업 직전인지 ("merge", "tempo" 등). 없으면 다른 판으로 되살리기 직전. 모르는 값도 그대로 둔다 */
  readonly task?: string;
  readonly song: MmeSong<Tool>;
  readonly extras?: MmeExtras;
}

/** 읽다가 고친 문제 하나. code는 BiNote 화면 문구 키(diag.<code>)이고, where는 트랙 이름이나 칸 이름 */
export interface MmeDiagnostic {
  readonly level: "warning";
  readonly code: string;
  readonly span: readonly [number, number];
  readonly where: string;
  readonly params?: Readonly<Record<string, string | number>>;
}

export interface MmeReadResult<Tool extends string = string> {
  readonly song: MmeSong<Tool>;
  readonly editor: ProjectEditor;
  readonly savedAt?: string;
  /** 곡 스냅샷. 없으면 빈 목록 */
  readonly snapshots: readonly MmeSnapshot<Tool>[];
  readonly template?: ProjectTemplateMark;
  /** 파일 맨 위의 모르는 필드 (더 새 판이 더한 것) */
  readonly extras?: MmeExtras;
  readonly diagnostics: MmeDiagnostic[];
}

/** 읽기에 쓰는 게임 값 (곡의 게임 프로필에서) */
export interface MmeProfile {
  /** 그 게임의 v 범위. 범위 밖 값은 가까운 끝으로 맞춘다 */
  readonly volume: { readonly min: number; readonly max: number };
  /** 그 게임의 틱 셈 (온음표 하나의 틱 수). 분수 셈 게임(모바일)이면 없음 */
  readonly ticks?: number | undefined;
}

/**
 * 읽기 설정. 다 비워도 읽는다. 게임 값은 이 묶음에 박지 않으므로, 쓰는 쪽이 게임 프로필을 알면 profile로 넘긴다.
 * profile이 없으면 v는 반올림만 하고 범위를 맞추지 않으며, 셈 칸이 없는 옛 PC 곡 원문은 분수 셈으로 본다
 */
export interface MmeReadOptions<Tool extends string = string> {
  /** 게임 프로필 id → 그 게임 값. 모르는 id면 undefined (그때는 경고하고 defaultProfileId로 연다) */
  readonly profile?: (id: string) => MmeProfile | undefined;
  /** profileId가 없거나 모를 때 쓸 프로필 id */
  readonly defaultProfileId?: string;
  /** 받는 만든 기록 도구 이름. 주면 다른 이름의 기록은 버린다 (없으면 빈 이름만 빼고 다 받는다) */
  readonly madeTools?: readonly Tool[];
  /** 색이 없거나 못 읽는 트랙의 색 (차례 번호 → 색) */
  readonly trackColor?: (index: number) => string;
}

/** 열 수 없는 곡 파일. code는 BiNote 화면 문구 키(diag.project-*)에 쓴다 */
export class ProjectError extends Error {
  constructor(
    readonly code: "project-json" | "project-format" | "project-newer" | "project-broken",
    readonly params: Readonly<Record<string, string | number>> = {},
  ) {
    super(code);
    this.name = "ProjectError";
  }
}

/** 판 하나 올리기: 판 v 파일 객체를 받아 판 v + 1 모양으로 (version도 고쳐 적는다) */
export type ProjectMigration = (raw: Readonly<Record<string, unknown>>) => Record<string, unknown>;

/**
 * 판 올림 사슬. PROJECT_MIGRATIONS[v - 1]이 판 v → v + 1이다. PROJECT_VERSION을 올릴 때 한 칸씩 더한다
 * (길이는 늘 PROJECT_VERSION - 1). 지금은 판 1뿐이라 비어 있다.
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

/** 곡 파일 글을 읽는다. 고칠 수 있는 문제는 고치고 진단으로 남기며, 열 수 없으면 ProjectError */
export function readMme<Tool extends string = string>(text: string, options: MmeReadOptions<Tool> = {}): MmeReadResult<Tool> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectError("project-json");
  }
  return mmeFromObject(raw, options);
}

/** 이미 JSON으로 풀린 곡 파일 객체를 읽는다 */
export function mmeFromObject<Tool extends string = string>(raw: unknown, options: MmeReadOptions<Tool> = {}): MmeReadResult<Tool> {
  if (!isObject(raw) || raw.format !== PROJECT_FORMAT) throw new ProjectError("project-format");
  const version = raw.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) throw new ProjectError("project-format");
  const diagnostics: MmeDiagnostic[] = [];
  let file = raw;
  if (version > PROJECT_VERSION) {
    // 더 새 앱이 쓴 파일. 그 앱이 이 판도 읽을 수 있다고 적었을 때만(minReader) 열고, 모르는 필드는 extras로 들고 있는다.
    // minReader가 없으면(옛 앱이 쓴 파일 모양) version까지 알아야 연다고 본다
    const minReader = raw.minReader;
    if (!Number.isInteger(minReader) || (minReader as number) < 1 || (minReader as number) > PROJECT_VERSION) throw new ProjectError("project-newer", { version });
    warn(diagnostics, "project-newer-open", "", { version });
  } else file = migrateProject(raw, version);
  if (!isObject(file.song)) throw new ProjectError("project-broken");
  const reader = new Reader(options);
  const song = reader.song(file.song, diagnostics);
  const template = readTemplateMark(file.template);
  return {
    song,
    editor: isObject(file.editor) ? file.editor : {},
    ...(typeof file.savedAt === "string" ? { savedAt: file.savedAt } : {}),
    snapshots: reader.snapshots(file.snapshots, file.snapshotTracks, diagnostics),
    ...(template ? { template } : {}),
    ...withExtras(file, F.file),
    diagnostics,
  };
}

function readTemplateMark(raw: unknown): ProjectTemplateMark | undefined {
  if (!isObject(raw) || (raw.kind !== "song" && raw.kind !== "track" && raw.kind !== "phrase")) return undefined;
  return { kind: raw.kind, name: str(raw.name) };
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

function warn(out: MmeDiagnostic[], code: string, where: string, params?: Record<string, string | number>) {
  out.push({ level: "warning", code, span: [0, 0], where, ...(params ? { params } : {}) });
}

function readInstrument(v: unknown): MmeInstrumentRef | undefined {
  if (!isObject(v) || typeof v.canonical !== "string" || v.canonical === "") return undefined;
  return {
    canonical: v.canonical,
    ...(typeof v.packId === "string" ? { packId: v.packId } : {}),
    ...(typeof v.program === "number" && Number.isInteger(v.program) ? { program: v.program } : {}),
  };
}

function freshId(base: string, used: ReadonlySet<string>): string {
  if (!used.has(base)) return base;
  for (let k = 2; ; k++) if (!used.has(`${base}_${k}`)) return `${base}_${k}`;
}

/**
 * 떼어 낸 악보 표시(splitFrom)는 곡에 있는 다른 악보만 가리키게 한다. 없는 악보·자기 자신·돌고 도는 연결은 지운다
 * (나중에 같은 id로 만든 새 악보를 원래 악보로 잘못 보고 트랙을 합치지 않게)
 */
function cleanSplitFrom(players: MmePlayer[]): void {
  const byId = new Map(players.map((p) => [p.id, p]));
  const cyclic = (start: MmePlayer): boolean => {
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
function readTab(raw: unknown): MmePlayerTab | undefined {
  if (!isObject(raw) || typeof raw.tuning !== "string" || !raw.tuning) return undefined;
  const capo = raw.capo;
  if (typeof capo !== "number" || !Number.isInteger(capo) || capo < 0 || capo > 24) return undefined;
  if (raw.tuning !== "custom") return { tuning: raw.tuning, capo };
  const strings = raw.strings;
  if (!Array.isArray(strings) || strings.length < 1 || strings.length > 12) return undefined;
  if (!strings.every((v): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 127)) return undefined;
  return { tuning: "custom", capo, strings: [...strings] };
}

type Volume = { readonly min: number; readonly max: number };
/** 게임 값을 모를 때: 범위를 맞추지 않는다 */
const ANY_VOLUME: Volume = { min: -Infinity, max: Infinity };

const CLEFS = ["treble", "bass", "alto", "tenor"] as const;
const ROLES: readonly MmeTrackRole[] = ["melody", "harmony", "bass", "free"];

/** 읽기 설정을 들고 곡 하나(본 곡과 스냅샷 곡)를 읽는다 */
class Reader<Tool extends string> {
  constructor(private readonly options: MmeReadOptions<Tool>) {}

  /**
   * 파일의 스냅샷 목록을 읽는다. 곡은 본 곡과 같은 검사를 거친다. 칸이 모자라 읽을 수 없는 판은 빼고 한 번 알린다.
   * 스냅샷 곡을 고친 진단은 본 곡 진단에 섞지 않는다 (되살릴 때 곡이 이미 고쳐진 모양이다)
   */
  snapshots(raw: unknown, poolRaw: unknown, diagnostics: MmeDiagnostic[]): MmeSnapshot<Tool>[] {
    const pool = isObject(poolRaw) ? poolRaw : {};
    const out: MmeSnapshot<Tool>[] = [];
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
      let song: MmeSong<Tool>;
      try {
        song = this.song(songRaw, []);
      } catch {
        broken++;
        continue;
      }
      ids.add(item.id);
      out.push({
        id: item.id,
        name: str(item.name),
        savedAt: str(item.savedAt),
        ...(item.auto === "restore" ? { auto: "restore" as const, ...(typeof item.task === "string" && item.task !== "" ? { task: item.task } : {}) } : {}),
        song,
        ...withExtras(item, F.snapshot),
      });
    }
    if (broken > 0) warn(diagnostics, "project-snapshot-broken", "snapshots", { count: broken });
    return out;
  }

  /** 곡 하나. 모르는 게임 프로필이면 경고하고 defaultProfileId로 연다 */
  song(raw: Obj, diagnostics: MmeDiagnostic[]): MmeSong<Tool> {
    const { profile: profileOf, defaultProfileId } = this.options;
    const metaRaw = isObject(raw.meta) ? raw.meta : {};
    let profileId = str(metaRaw.profileId) || defaultProfileId || "";
    let profile = profileOf?.(profileId);
    if (profileOf && !profile) {
      warn(diagnostics, "project-unknown-profile", "meta", { profile: profileId });
      if (defaultProfileId !== undefined) {
        profileId = defaultProfileId;
        profile = profileOf(profileId);
      }
    }
    const volume = profile?.volume ?? ANY_VOLUME;
    const meta = {
      title: str(metaRaw.title),
      author: str(metaRaw.author),
      profileId,
      ...(typeof metaRaw.memo === "string" ? { memo: metaRaw.memo } : {}),
      ...withExtras(metaRaw, F.meta),
    };

    // 템포 자리는 음수도 받는다: .mmi의 음수 startDelta 트랙 맨 앞에 적힌 t는 곡 처음보다 앞에 놓인다.
    // 버리면 저장했다 열 때 그 빠르기가 사라져 곡이 기본 빠르기로 바뀐다
    const tempo: MmeTempoEvent[] = [];
    for (const e of list(raw.tempo)) {
      const at = isObject(e) ? readRat(e.at) : undefined;
      const bpm = isObject(e) ? e.bpm : undefined;
      if (at && typeof bpm === "number" && Number.isFinite(bpm) && bpm > 0) tempo.push({ at, bpm, ...withExtras(e as Obj, F.tempo) });
      else warn(diagnostics, "project-dropped", "tempo");
    }
    tempo.sort((a, b) => cmp(a.at, b.at));

    const timeSig: MmeTimeSigEvent[] = [];
    for (const e of list(raw.timeSig)) {
      const at = isObject(e) ? readRat(e.at) : undefined;
      const beats = isObject(e) ? e.beats : undefined;
      const unit = isObject(e) ? e.unit : undefined;
      if (at && cmp(at, ZERO) >= 0 && Number.isInteger(beats) && Number.isInteger(unit) && (beats as number) >= 1 && (unit as number) >= 1)
        timeSig.push({ at, beats: beats as number, unit: unit as number, ...((e as Obj).pickup === true ? { pickup: true } : {}), ...withExtras(e as Obj, F.timeSig) });
      else warn(diagnostics, "project-dropped", "timeSig");
    }
    timeSig.sort((a, b) => cmp(a.at, b.at));

    const markers: MmeMarker[] = [];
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
          // 트랙 메모(주석에서 온 메모)는 범위가 없다
          ...(memo && typeof e.trackId === "string" && e.trackId ? { trackId: e.trackId } : end && cmp(end, at) > 0 ? { end } : {}),
          // 인쇄 줄바꿈은 트랙과 짝이 아닌 메모에만
          ...(memo && !trackMemo && (e.print === "line" || e.print === "page") ? { print: e.print } : {}),
          // 나눌 자리 표시는 구조 마커에만
          ...(!memo && e.cut === true ? { cut: true as const, ...(e.pause === true ? { pause: true as const } : {}) } : {}),
          ...(!memo && e.check === true ? { check: true as const } : {}),
          ...withExtras(e, F.marker),
        });
      } else warn(diagnostics, "project-dropped", "markers");
    }

    // 조표: 같은 자리에 둘이면 뒤의 것을 쓴다
    const keyMap = new Map<string, MmeKeyEvent>();
    for (const e of list(raw.keys)) {
      const at = isObject(e) ? readRat(e.at) : undefined;
      const fifths = isObject(e) ? e.fifths : undefined;
      if (at && cmp(at, ZERO) >= 0 && Number.isInteger(fifths) && (fifths as number) >= -7 && (fifths as number) <= 7)
        keyMap.set(`${at.n}/${at.d}`, { at, fifths: fifths as number, ...withExtras(e as Obj, F.key) });
      else warn(diagnostics, "project-dropped", "keys");
    }
    const keys = [...keyMap.values()].sort((a, b) => cmp(a.at, b.at));

    const players: MmePlayer[] = [];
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
        ...(p.duoPlay === true ? { duoPlay: true as const } : {}),
        ...withExtras(p, F.player, PLAYER_INNER),
      });
    }

    cleanSplitFrom(players);

    const colorOf = this.options.trackColor ?? defaultTrackColor;
    const tracks: MmeTrack[] = [];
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
      const instrument = readInstrument(tr.instrument);
      const notes = readNotes(tr.notes, id, where, noteIds, volume, diagnostics);
      // 음은 있는데 원문이 빈 글이면 원문이 없는 것으로 읽는다 (음에서 코드를 쓴다). 1.1.0의 예제 곡이 이렇게 적혀 있어,
      // 예제에서 시작해 저장한 곡은 MML 칸이 비고 .mmi·.mml로 저장하면 음이 빠졌다. 음은 그대로다
      const mml = notes.length > 0 && isObject(tr.mml) && typeof tr.mml.text === "string" && tr.mml.text.trim() === "" ? undefined : tr.mml;
      tracks.push({
        id,
        playerId,
        name,
        color: goodColor ?? colorOf(i),
        ...(tr.colorPinned === true && goodColor ? { colorPinned: true } : {}),
        role: ROLES.includes(tr.role as MmeTrackRole) ? (tr.role as MmeTrackRole) : "free",
        mute: tr.mute === true,
        solo: tr.solo === true,
        notes,
        spelling: readSpelling(tr.spelling),
        ...readTrackText(mml, profile?.ticks),
        // 담아 둔 주석·줄바꿈은 원문 없는 트랙에만 (원문이 있으면 주석은 원문 글 안에 있다)
        ...(isObject(mml) && typeof mml.text === "string" ? {} : readComments(tr.comments)),
        ...(tr.commentMemos === true ? { commentMemos: true as const } : {}),
        ...readMemoIds(tr.memoIds),
        ...(instrument ? { instrument } : {}),
        ...readMix(tr.mix),
        ...(tr.mmiSong === true ? { mmiSong: true } : {}),
        ...(tr.mmlDialect === "mabiicco" ? { mmlDialect: "mabiicco" as const } : {}),
        ...(CLEFS.includes(tr.staffClef as (typeof CLEFS)[number]) ? { staffClef: tr.staffClef as (typeof CLEFS)[number] } : {}),
        ...withExtras(tr, F.track, TRACK_INNER),
      });
    }

    const sources: MmeSourceRef[] = [];
    for (const [i, s] of list(raw.sources).entries()) {
      if (isObject(s) && (s.kind === "audio" || s.kind === "midi") && typeof s.offsetSec === "number" && Number.isFinite(s.offsetSec))
        sources.push({ id: str(s.id, `s${i + 1}`) || `s${i + 1}`, kind: s.kind, fileName: str(s.fileName), offsetSec: s.offsetSec, ...withExtras(s, F.source) });
      else warn(diagnostics, "project-dropped", "sources");
    }

    const made = this.made(raw.made, volume);
    const roles = readRoles(raw.roles);
    return {
      meta,
      tempo,
      timeSig,
      markers,
      ...(keys.length > 0 ? { keys } : {}),
      players,
      tracks,
      sources,
      ...(made.length > 0 ? { made } : {}),
      ...(raw.colorsKept === true ? { colorsKept: true } : {}),
      ...(roles.length > 0 ? { roles } : {}),
      ...withExtras(raw, F.song),
    };
  }

  /**
   * 만든 기록. 모르는 모양은 조용히 버린다: 기록이 없어도 음은 그대로 들리고, 되돌리기·다시 고치기만 안 된다.
   * 붙은 음이 없는 기록도 그대로 둔다 (BiNote는 열 때 따로 정리한다)
   */
  private made(raw: unknown, volume: Volume): MmeMadeRecord<Tool>[] {
    const tools = this.options.madeTools;
    const out: MmeMadeRecord<Tool>[] = [];
    const ids = new Set<string>();
    const strings = (v: unknown) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : undefined);
    const groups = (v: unknown): MmeMadeNotes[] | undefined => {
      if (!Array.isArray(v)) return undefined;
      const out: MmeMadeNotes[] = [];
      for (const g of v) {
        if (!isObject(g) || typeof g.trackId !== "string" || !g.trackId) return undefined;
        // 기록 안의 음은 곡 음과 따로 읽는다 (id가 곡 음과 같아도 된다). 문제는 진단으로 남기지 않는다
        out.push({ trackId: g.trackId, notes: readNotes(g.notes, g.trackId, g.trackId, new Set(), volume, []) });
      }
      return out;
    };
    for (const r of list(raw)) {
      if (!isObject(r) || typeof r.id !== "string" || !r.id || ids.has(r.id)) continue;
      if (typeof r.tool !== "string" || !r.tool || (tools && !tools.includes(r.tool as Tool))) continue;
      const picked = strings(r.picked);
      const before = groups(r.before);
      const after = groups(r.after);
      const added = r.addedTracks === undefined ? [] : strings(r.addedTracks);
      if (!picked || !before || !after || !added) continue;
      ids.add(r.id);
      out.push({
        id: r.id,
        tool: r.tool as Tool,
        options: r.options ?? null,
        ...(typeof r.trackId === "string" ? { trackId: r.trackId } : {}),
        picked,
        before,
        after,
        ...(added.length > 0 ? { addedTracks: added } : {}),
        ...withExtras(r, F.made),
      });
    }
    return out;
  }
}

function readNotes(raw: unknown, trackId: string, where: string, usedIds: Set<string>, volume: Volume, diagnostics: MmeDiagnostic[]): MmeNote[] {
  const notes: MmeNote[] = [];
  let bad = 0;
  let clamped = 0;
  // 시작이 음수인 음도 받는다: .mmi의 음수 startDelta로 곡 처음보다 앞당겨진 음이다. 버리면 저장할 때 음이 사라진다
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
    const played = readPlayed(n.played, dur);
    const heard = readHeard(n.heard);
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
      ...(played ? { played } : {}),
      ...(heard ? { heard } : {}),
      ...(namesPitch(n.pitchName, pitch as number) ? { pitchName: n.pitchName } : {}),
      ...(n.ottava === 1 || n.ottava === -1 ? { ottava: n.ottava } : {}),
      ...withExtras(n, F.note, NOTE_INNER),
    });
  }
  // 한 트랙은 한 번에 한 음: 시작 순으로 두고 앞 음과 겹치는 음은 뺀다
  notes.sort((a, b) => cmp(a.start, b.start));
  const out: MmeNote[] = [];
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

/** 글자 하나에 올림표나 내림표 두 개까지 붙인 이름이고 그 높이를 가리키는지 (MmeNote.pitchName). 아니면 버린다: 없어도 음은 그대로다 */
function namesPitch(name: unknown, pitch: number): name is string {
  if (typeof name !== "string" || !/^[a-g](#{0,2}|b{1,2})$/.test(name)) return false;
  const marks = name.length - 1;
  const at = [9, 11, 0, 2, 4, 5, 7]["abcdefg".indexOf(name[0]!)]! + (name[1] === "#" ? marks : -marks);
  return (at - pitch) % 12 === 0;
}

/** 연주 시각 (MmeNote.played). 모르는 모양이거나 둘 다 0이거나 연주 끝이 연주 시작보다 앞서면 버린다: 없어도 음은 그대로다 */
function readPlayed(v: unknown, dur: Rat): MmeNotePlayed | undefined {
  if (!isObject(v)) return undefined;
  const dStart = readRat(v.dStart);
  const dEnd = readRat(v.dEnd);
  if (!dStart || !dEnd) return undefined;
  if (cmp(dStart, ZERO) === 0 && cmp(dEnd, ZERO) === 0) return undefined;
  // 연주 길이 = dur + dEnd − dStart 는 0보다 커야 한다
  if (cmp(add(dur, dEnd), dStart) <= 0) return undefined;
  return { dStart, dEnd };
}

/** 원곡에서 받은 길이 (MmeNote.heard). 손 길이를 모르거나 0 이하면 버리고, 페달 끝이 손 끝보다 뒤가 아니면 손 길이만 남긴다 */
function readHeard(v: unknown): MmeNoteHeard | undefined {
  if (!isObject(v)) return undefined;
  const hand = readRat(v.hand);
  if (!hand || cmp(hand, ZERO) <= 0) return undefined;
  const pedal = readRat(v.pedal);
  return { hand, ...(pedal && cmp(pedal, hand) > 0 ? { pedal } : {}) };
}

/** 실험실 표시 (MmeNote.lab). 모르는 모양이면 버린다: 표시가 없어도 음은 그대로 들린다 */
function readLab(v: unknown, volume: Volume): MmeNoteLab | undefined {
  if (!isObject(v)) return undefined;
  const vol = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= volume.min && (x as number) <= volume.max;
  if (v.kind === "ghost") return vol(v.vol) ? { kind: "ghost", vol: v.vol } : undefined;
  if (v.kind !== "harmonic" || (v.type !== "natural" && v.type !== "artificial") || !vol(v.vol)) return undefined;
  if (!Number.isInteger(v.pitch) || (v.pitch as number) < 0 || (v.pitch as number) > 127) return undefined;
  const string = Number.isInteger(v.string) && (v.string as number) >= 1 && (v.string as number) <= 12 ? (v.string as number) : undefined;
  const fret = Number.isInteger(v.fret) && (v.fret as number) >= 0 && (v.fret as number) <= 36 ? (v.fret as number) : undefined;
  return { kind: "harmonic", type: v.type, pitch: v.pitch as number, vol: v.vol, ...(string !== undefined && fret !== undefined ? { string, fret } : {}) };
}

function readSpelling(v: unknown): MmeSpellingHints {
  if (!isObject(v)) return {};
  return {
    ...(typeof v.preferRelativeOctave === "boolean" ? { preferRelativeOctave: v.preferRelativeOctave } : {}),
    ...(typeof v.defaultLength === "number" && Number.isInteger(v.defaultLength) && v.defaultLength > 0 ? { defaultLength: v.defaultLength } : {}),
  };
}

/** songTicks: 곡 게임의 틱 셈 (온음표 하나의 틱 수, 분수 셈 게임이거나 모르면 undefined) */
function readTrackText(v: unknown, songTicks: number | undefined): { mml?: NonNullable<MmeTrack["mml"]> } {
  if (!isObject(v) || typeof v.text !== "string") return {};
  // 원문 시작 자리(offset)는 음수도 받는다. 음수 startDelta로 당겨진 원문이라 음과 같이 남겨야 어긋나지 않는다
  const offset = readRat(v.offset);
  // 원문을 쓴 셈. 0은 분수 셈(새 파일이 틱 셈 곡에 적는다).
  // 칸이 없으면 옛 파일이다: 그때 앱은 원문을 곡 게임의 셈으로 읽었으므로 같게 읽는다 (모바일 곡이면 분수 셈)
  const written = typeof v.count === "number" && Number.isInteger(v.count) && v.count >= 0 ? v.count : undefined;
  const count = written === undefined ? songTicks : written > 0 ? written : undefined;
  return { mml: { text: v.text, ...(offset ? { offset } : {}), ...(count !== undefined ? { count } : {}) } };
}

/** 원문을 잃은 트랙에 담아 둔 주석·줄바꿈. 모르는 모양의 칸은 버린다 */
function readComments(v: unknown): { comments?: MmeTrackComment[] } {
  const out: MmeTrackComment[] = [];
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

/** 원문 글 속 메모 주석의 메모 id 목록. 모양이 틀리면 버린다 */
function readMemoIds(v: unknown): { memoIds?: NonNullable<MmeTrack["memoIds"]> } {
  if (!isObject(v) || typeof v.text !== "string" || !Array.isArray(v.ids) || !v.ids.every((x) => typeof x === "string")) return {};
  return { memoIds: { text: v.text, ids: v.ids as string[] } };
}

/** 자리마다 맡을 사람. 모르는 모양과 빈 이름, 같은 자리의 두 번째 줄은 버린다 (맡을 사람이 없어도 곡은 그대로다) */
function readRoles(v: unknown): MmeSeatRole[] {
  const out: MmeSeatRole[] = [];
  for (const r of list(v)) {
    if (!isObject(r)) continue;
    const seat = str(r.seat);
    const who = str(r.who).trim();
    if (seat && who && !out.some((x) => x.seat === seat)) out.push({ seat, who });
  }
  return out;
}

function readMix(v: unknown): { mix?: NonNullable<MmeTrack["mix"]> } {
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
