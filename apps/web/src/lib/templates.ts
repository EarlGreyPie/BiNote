import {
  cmp,
  isSoloInstrument,
  sectionMarkers,
  trackInstrument,
  ZERO,
  type Command,
  type GameProfile,
  type InstrumentRef,
  type Song,
  type Track,
} from "@mmlce/core";
import { addPlayer, addTrack, newSong } from "@mmlce/mml";
import { readProject, writeProject, type ProjectTemplateMark } from "@mmlce/fileio";
import { loadStored, parseJson, saveStored } from "./persist";

/**
 * 템플릿 (실험실 "템플릿"): 음을 뺀 곡 한 벌을 남겨 두고 새 곡을 그것으로 시작한다.
 * - 곡 템플릿: 악보(연주자)와 악기·타브 조율, 트랙 이름·색·역할·트랙 악기, 곡 처음의 템포·박자·조표, 게임 이름표. 구조 마커는 고르면 넣는다
 * - 트랙 템플릿: 트랙 하나의 이름·색·역할·악기 (조율은 악보에 딸려 있어 곡 템플릿에 담긴다)
 * 두 템플릿 모두 곡 모양(Song)으로 두고 프로젝트 글(.mme)로 적는다. 그래서 읽을 때 프로젝트와 같은 검사를 거치고,
 * 템플릿 파일로 내보낸 것도 프로젝트 파일에 template 표시만 단 것이다 (열면 늘 이름 없는 새 곡이 된다)
 */

/** 악구(phrase)는 템플릿이 아니라 악구 보관함의 것이다 (phrases.ts) */
export type TemplateKind = Exclude<ProjectTemplateMark["kind"], "phrase">;

/** 이 브라우저에 남긴 템플릿 하나 */
export interface StoredTemplate {
  readonly id: string;
  readonly kind: TemplateKind;
  readonly name: string;
  /** 남긴 시각 (ms) */
  readonly createdAt: number;
  /** 프로젝트 글 (writeProject, template 표시 포함) */
  readonly project: string;
}

/** 템플릿 하나 (읽은 곡과 함께) */
export interface Template {
  readonly id: string;
  readonly kind: TemplateKind;
  readonly name: string;
  readonly song: Song;
  /** 앱에 딸린 템플릿 (지우거나 이름을 바꿀 수 없다) */
  readonly builtIn?: boolean;
}

const sameInstrument = (a: InstrumentRef, b: InstrumentRef) => a.canonical === b.canonical && a.packId === b.packId && a.program === b.program;

const STORE_KEY = "mmlce.templates";
/** 이 브라우저에 남길 수 있는 템플릿 수 (곡·트랙 합쳐서) */
export const TEMPLATE_MAX = 50;

/** 곡 처음(0)의 이벤트만. 못갖춘마디(0의 pickup)는 다음 박자표가 있어야 뜻이 있어 그것까지 둔다 */
function opening<E extends { readonly at: { n: number; d: number } }>(events: readonly E[], keepNext?: (e: E) => boolean): E[] {
  const sorted = [...events].sort((a, b) => cmp(a.at, b.at));
  const first = sorted.filter((e) => cmp(e.at, ZERO) <= 0);
  const last = first[first.length - 1];
  if (last && keepNext?.(last)) {
    const next = sorted.find((e) => cmp(e.at, ZERO) > 0);
    if (next) first.push(next);
  }
  return first;
}

/** 트랙에서 음·원문·파일에서 온 값을 뺀 빈 트랙 */
function emptied(t: Track): Track {
  return {
    id: t.id,
    playerId: t.playerId,
    name: t.name,
    color: t.color,
    ...(t.colorPinned ? { colorPinned: true } : {}),
    role: t.role,
    mute: false,
    solo: false,
    notes: [],
    spelling: t.spelling,
    ...(t.instrument ? { instrument: t.instrument } : {}),
  };
}

/** 지금 곡을 곡 템플릿 모양으로 (음·원문·만든 기록·원곡·작업 메모를 뺀다. 구조 마커는 markers일 때만) */
export function songTemplateOf(song: Song, o: { readonly markers: boolean }): Song {
  const keys = song.keys ? opening(song.keys) : [];
  return {
    meta: { title: "", author: song.meta.author, profileId: song.meta.profileId },
    tempo: opening(song.tempo),
    timeSig: opening(song.timeSig, (e) => !!e.pickup),
    markers: o.markers ? sectionMarkers(song.markers).map(({ extras: _e, ...m }) => m) : [],
    ...(keys.length > 0 ? { keys } : {}),
    players: song.players.map(({ extras: _e, ...p }) => p),
    tracks: song.tracks.map(emptied),
    sources: [],
    ...(song.colorsKept ? { colorsKept: true } : {}),
  };
}

/** 트랙 하나를 트랙 템플릿 모양으로 (악보 하나 + 트랙 하나. 트랙 악기는 실제로 쓰는 악기로 적는다) */
export function trackTemplateOf(song: Song, trackId: string): Song | undefined {
  const track = song.tracks.find((t) => t.id === trackId);
  const player = song.players.find((p) => p.id === track?.playerId);
  if (!track || !player) return undefined;
  const instrument = trackInstrument(song, track);
  return {
    meta: { title: "", author: "", profileId: song.meta.profileId },
    tempo: [],
    timeSig: opening(song.timeSig, (e) => !!e.pickup),
    markers: [],
    players: [{ id: player.id, name: player.name, instrument }],
    tracks: [{ ...emptied(track), instrument }],
    sources: [],
    ...(song.colorsKept ? { colorsKept: true } : {}),
  };
}

/** 템플릿에서 새 곡 (음이 없는 곡 그대로. 제목은 비운다) */
export function songFromTemplate(template: Song): Song {
  return { ...template, meta: { ...template.meta, title: "" }, tracks: template.tracks.map(emptied), sources: [] };
}

/** 트랙 템플릿을 더할 때 건너뛴 것: 악보 악기가 장식품 악기(오르골 등)라 트랙 악기를 따로 줄 수 없음 */
export interface TrackTemplateResult {
  readonly command: Command;
  readonly instrumentSkipped: boolean;
}

/**
 * 트랙 템플릿을 악보에 더하는 명령 (트랙 더하기와 같은 길에 이름·색·역할·악기만 얹는다, 실행 취소 한 칸).
 * 악보 악기와 같은 악기면 트랙 악기를 따로 적지 않는다. 악보나 템플릿 악기가 장식품 악기면 트랙 악기는 건너뛴다
 */
export function addTrackFromTemplate(song: Song, playerId: string, template: Song, profile: GameProfile, label: string): TrackTemplateResult | undefined {
  const source = template.tracks[0];
  const player = song.players.find((p) => p.id === playerId);
  if (!source || !player) return undefined;
  const wanted: InstrumentRef = trackInstrument(template, source);
  const same = sameInstrument(wanted, player.instrument);
  const instrumentSkipped = !same && (isSoloInstrument(profile, player.instrument.canonical) || isSoloInstrument(profile, wanted.canonical));
  const instrument = same || instrumentSkipped ? undefined : wanted;
  const base = addTrack(playerId, source.name, label);
  const command: Command = {
    label,
    apply(before) {
      const added = base.apply(before);
      const fresh = added.tracks.find((t) => !before.tracks.some((o) => o.id === t.id));
      if (!fresh) return before;
      return {
        ...added,
        tracks: added.tracks.map((t) => {
          if (t.id !== fresh.id) return t;
          const { instrument: _i, colorPinned: _p, ...rest } = t;
          return { ...rest, color: source.color, ...(source.colorPinned ? { colorPinned: true } : {}), role: source.role, ...(instrument ? { instrument } : {}) };
        }),
      };
    },
    invert: (before) => ({ label, apply: () => before, invert: () => command }),
  };
  return { command, instrumentSkipped };
}

/** 템플릿을 프로젝트 글로 */
export function templateText(kind: TemplateKind, name: string, song: Song, app?: string): string {
  return writeProject(song, { template: { kind, name }, ...(app ? { app } : {}) });
}

/** 저장한 템플릿 하나를 읽는다. 깨졌으면 undefined */
export function readStoredTemplate(stored: StoredTemplate): Template | undefined {
  try {
    const read = readProject(stored.project);
    return { id: stored.id, kind: stored.kind, name: stored.name, song: read.song };
  } catch {
    return undefined;
  }
}

function isStored(v: unknown): v is StoredTemplate {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "string" && (o.kind === "song" || o.kind === "track") && typeof o.name === "string" && typeof o.createdAt === "number" && typeof o.project === "string";
}

/** 저장 칸의 글에서 템플릿 목록을 읽는다 (깨진 줄은 뺀다) */
export function parseTemplates(raw: string | null): StoredTemplate[] {
  const v = parseJson(raw);
  return Array.isArray(v) ? v.filter(isStored) : [];
}

/** 이 브라우저에 남긴 템플릿 목록 */
export function loadTemplates(): StoredTemplate[] {
  return loadStored(STORE_KEY, parseTemplates);
}

/** 템플릿 목록을 적는다. 저장소가 꽉 찼거나 막혀 못 적으면 false */
export function storeTemplates(list: readonly StoredTemplate[]): boolean {
  const text = JSON.stringify(list);
  saveStored(STORE_KEY, text);
  return loadStored(STORE_KEY, (raw) => raw === text);
}

/** 새 템플릿 id */
export function templateId(list: readonly { readonly id: string }[], now: number = Date.now()): string {
  const taken = new Set(list.map((s) => s.id));
  let id = `tpl${now.toString(36)}`;
  for (let k = 2; taken.has(id); k++) id = `tpl${now.toString(36)}-${k}`;
  return id;
}

/** 템플릿 파일 이름 (확장자 .mme). 파일 이름에 못 쓰는 글자는 _로 */
export function templateFileName(name: string, ext: string): string {
  return `${name.replace(/[\\/:*?"<>|]/g, "_").trim() || "template"}${ext}`;
}

/** 앱에 딸린 곡 템플릿: 독주(악보 하나), 2-4인 합주(악보마다 트랙 하나). 새 악보·악보 더하기와 같은 길로 만든다 (피아노, 처음 게임) */
export function builtInTemplates(o: {
  readonly profileId: string;
  readonly solo: string;
  readonly ensemble: (players: number) => string;
  readonly playerName: (n: number) => string;
  readonly trackName: string;
}): Template[] {
  const make = (players: number): Song => {
    let song = newSong({ playerName: o.playerName(1), trackName: o.trackName, profileId: o.profileId });
    for (let n = 2; n <= players; n++) song = addPlayer("piano", o.playerName(n), o.trackName).apply(song);
    return song;
  };
  return [
    { id: "builtin-solo", kind: "song", name: o.solo, song: make(1), builtIn: true },
    ...[2, 3, 4].map((n) => ({ id: `builtin-ensemble-${n}`, kind: "song" as const, name: o.ensemble(n), song: make(n), builtIn: true })),
  ];
}
