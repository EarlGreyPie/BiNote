import { ProjectError, readProject, writeProject } from "@mmlce/fileio";
import type { Song } from "@mmlce/core";
import { PHRASE_LIMITS, phraseShape } from "@mmlce/mml";
import { safeNamePart } from "./entryNames";
import { loadStored, parseJson, saveStored } from "./persist";

/**
 * 악구 보관함 (실험실 phraseBank)의 저장: 저장 칸 읽고 쓰기, 한도, 합치기, 지운 기록, 악구 파일.
 * 악구는 프로젝트 글(.mme)로 두고 template 표시 "phrase"를 단다. 그래서 읽을 때 곡 파일과 같은 검사를 거치고,
 * 파일로 내보낸 것은 그 글 그대로다. 넣은 음은 보관함과 이어지지 않는다
 */
export const PHRASES_KEY = "mmlce.phrases";
export const PHRASE_STORE = {
  items: 200,
  /** 저장 칸의 글자 수 */
  chars: 1024 * 1024,
  name: 40,
  /** 지운 기록을 남기는 날 수 */
  goneDays: 90,
} as const;

/** 목록에 보일 요약 (악구 글을 풀지 않고 거르고 보이게) */
export interface PhraseInfo {
  readonly instrument: string;
  readonly tracks: number;
  readonly notes: number;
  readonly meter: readonly [number, number];
  readonly bars: number;
}
export interface StoredPhrase {
  /** 기기와 상관없이 겹치지 않는 id */
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
  /** 이름이나 내용을 고친 시각. 합칠 때 늦은 쪽을 남긴다 */
  readonly updatedAt: number;
  /** 마지막으로 넣은 시각 (없으면 0). 목록 차례에만 쓰고 합치기와는 상관없다 */
  readonly usedAt: number;
  readonly info: PhraseInfo;
  readonly project: string;
}
export interface PhraseStore {
  readonly items: readonly StoredPhrase[];
  /** 지운 악구의 id와 지운 시각. 다른 기기의 파일에서 지운 악구가 되살아나지 않게 한다 */
  readonly gone: readonly { readonly id: string; readonly at: number }[];
}
export const NO_PHRASES: PhraseStore = { items: [], gone: [] };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

function infoOf(song: Song): PhraseInfo {
  const { instrument, tracks, notes, meter, bars } = phraseShape(song);
  return { instrument, tracks, notes, meter, bars };
}

function item(v: unknown): StoredPhrase | undefined {
  if (!isObject(v) || typeof v.id !== "string" || !v.id || typeof v.name !== "string" || typeof v.project !== "string") return undefined;
  if (!count(v.createdAt) || !count(v.updatedAt) || !isObject(v.info)) return undefined;
  const i = v.info;
  const meter = i.meter;
  if (typeof i.instrument !== "string" || !count(i.tracks) || !count(i.notes) || !count(i.bars) || !Array.isArray(meter) || meter.length !== 2 || !meter.every(count)) return undefined;
  return {
    id: v.id,
    name: v.name,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    usedAt: count(v.usedAt) ? v.usedAt : 0,
    info: { instrument: i.instrument, tracks: i.tracks, notes: i.notes, meter: [meter[0] as number, meter[1] as number], bars: i.bars },
    project: v.project,
  };
}

/** 저장 칸의 글을 읽는다. 깨진 줄과 같은 id의 뒤 줄은 뺀다 */
export function parsePhrases(raw: string | null): PhraseStore {
  const v = parseJson(raw);
  if (!isObject(v) || v.v !== 1) return NO_PHRASES;
  const items = new Map<string, StoredPhrase>();
  for (const x of Array.isArray(v.items) ? v.items : []) {
    const p = item(x);
    if (p && !items.has(p.id)) items.set(p.id, p);
  }
  const gone = (Array.isArray(v.gone) ? v.gone : []).flatMap((g: unknown) => (isObject(g) && typeof g.id === "string" && count(g.at) ? [{ id: g.id, at: g.at }] : []));
  return { items: [...items.values()], gone };
}

export const phrasesText = (s: PhraseStore): string => JSON.stringify({ v: 1, items: s.items, gone: s.gone });
export const loadPhrases = (): PhraseStore => loadStored(PHRASES_KEY, parsePhrases);

/** 저장 칸에 적는다. 한도를 넘거나 저장소가 꽉 찼거나 막혔으면 앞의 글을 그대로 두고 false */
export function storePhrases(s: PhraseStore): boolean {
  const text = phrasesText(s);
  if (text.length > PHRASE_STORE.chars) return false;
  saveStored(PHRASES_KEY, text);
  return loadStored(PHRASES_KEY, (raw) => raw === text);
}

/** 읽은 악구 곡. 깨졌거나 악구의 한도(악보 하나, 트랙 수, 음 수)를 넘으면 undefined */
export function readPhrase(project: string): Song | undefined {
  try {
    const { song } = readProject(project);
    const { tracks, notes } = phraseShape(song);
    return song.players.length === 1 && notes > 0 && tracks <= PHRASE_LIMITS.tracks && song.tracks.length <= PHRASE_LIMITS.tracks && notes <= PHRASE_LIMITS.notes ? song : undefined;
  } catch {
    return undefined;
  }
}

/** 악구를 프로젝트 글로 (파일로 내보내는 글과 같다). 제목에도 이름을 적어 악구를 모르는 옛 판에서 열어도 이름이 보인다 */
export function phraseText(name: string, song: Song, app?: string): string {
  return writeProject({ ...song, meta: { ...song.meta, title: name } }, { template: { kind: "phrase", name }, ...(app ? { app } : {}) });
}

export const phraseName = (text: string): string => [...text.trim()].slice(0, PHRASE_STORE.name).join("");

/** 같은 이름이 있으면 뒤에 2, 3을 붙인다 */
export function freePhraseName(items: readonly StoredPhrase[], wanted: string): string {
  const used = new Set(items.map((p) => p.name));
  if (!used.has(wanted)) return wanted;
  for (let k = 2; ; k++) {
    const tail = ` ${k}`;
    const name = `${[...wanted].slice(0, PHRASE_STORE.name - tail.length).join("")}${tail}`;
    if (!used.has(name)) return name;
  }
}

export function phraseId(now: number, random: () => number = Math.random): string {
  const part = () => Math.floor(random() * 36 ** 5).toString(36).padStart(5, "0");
  return `ph${now.toString(36)}-${part()}${part()}`;
}

const live = (gone: PhraseStore["gone"], now: number) => gone.filter((g) => now - g.at < PHRASE_STORE.goneDays * 86_400_000);

export type AddProblem = "full" | "big";
/** 새 악구를 더한다. 있는 것을 덮어쓰지 않는다 */
export function addPhrase(s: PhraseStore, o: { readonly name: string; readonly song: Song; readonly now: number; readonly app?: string }): { readonly ok: true; readonly store: PhraseStore; readonly item: StoredPhrase } | { readonly ok: false; readonly problem: AddProblem } {
  if (s.items.length >= PHRASE_STORE.items) return { ok: false, problem: "full" };
  const name = freePhraseName(s.items, phraseName(o.name));
  const added: StoredPhrase = { id: phraseId(o.now), name, createdAt: o.now, updatedAt: o.now, usedAt: 0, info: infoOf(o.song), project: phraseText(name, o.song, o.app) };
  const store = { items: [...s.items, added], gone: live(s.gone, o.now) };
  return phrasesText(store).length > PHRASE_STORE.chars ? { ok: false, problem: "big" } : { ok: true, store, item: added };
}

export function renamePhrase(s: PhraseStore, id: string, wanted: string, now: number, app?: string): PhraseStore {
  const was = s.items.find((p) => p.id === id);
  const song = was && readPhrase(was.project);
  if (!was || !song || !phraseName(wanted) || phraseName(wanted) === was.name) return s;
  const name = freePhraseName(s.items.filter((p) => p.id !== id), phraseName(wanted));
  return { ...s, items: s.items.map((p) => (p.id === id ? { ...p, name, updatedAt: now, project: phraseText(name, song, app) } : p)) };
}

export function removePhrase(s: PhraseStore, id: string, now: number): PhraseStore {
  return { items: s.items.filter((p) => p.id !== id), gone: [...live(s.gone, now).filter((g) => g.id !== id), { id, at: now }] };
}

/** 지운 악구를 그대로 되살린다 (알림의 되돌리기). 그사이 한도가 찼으면 그대로 둔다 */
export function putBackPhrase(s: PhraseStore, was: StoredPhrase, now: number): PhraseStore {
  if (s.items.some((p) => p.id === was.id) || s.items.length >= PHRASE_STORE.items) return s;
  return { items: [...s.items, { ...was, updatedAt: now }], gone: s.gone.filter((g) => g.id !== was.id) };
}

export function usePhrase(s: PhraseStore, id: string, now: number): PhraseStore {
  return { ...s, items: s.items.map((p) => (p.id === id ? { ...p, usedAt: now } : p)) };
}

/** 목록 차례: 최근에 쓰거나 담은 것부터 */
export function sortedPhrases(items: readonly StoredPhrase[]): StoredPhrase[] {
  return [...items].sort((a, b) => Math.max(b.usedAt, b.createdAt) - Math.max(a.usedAt, a.createdAt) || (a.name < b.name ? -1 : 1));
}

export interface PhraseMerge {
  readonly store: PhraseStore;
  readonly added: readonly string[];
  /** 더 늦게 고친 것으로 바꾼 수 */
  readonly replaced: number;
  /** 바꾸기 전의 악구 (되돌릴 때 쓴다) */
  readonly before: readonly StoredPhrase[];
  /** 한도 때문에 들이지 못한 이름 */
  readonly dropped: readonly string[];
  /** 이 기기에서 지운 뒤라 들이지 않은 수 */
  readonly deleted: number;
  /** 읽을 수 없어 뺀 수 */
  readonly broken: number;
}
/** 다른 기기의 악구를 더한다 (설정 가져오기, 백업). 같은 id는 늦게 고친 쪽, 지운 기록보다 오래된 것은 들이지 않는다 */
export function mergePhrases(now: PhraseStore, from: readonly StoredPhrase[]): PhraseMerge {
  const items = [...now.items];
  const goneAt = new Map(now.gone.map((g) => [g.id, g.at]));
  const added: string[] = [];
  const dropped: string[] = [];
  const before: StoredPhrase[] = [];
  let [replaced, deleted, broken] = [0, 0, 0];
  let size = phrasesText(now).length;
  for (const f of from) {
    const k = items.findIndex((p) => p.id === f.id);
    const mine = items[k];
    if (mine && mine.updatedAt >= f.updatedAt) continue;
    if (!mine && (goneAt.get(f.id) ?? -1) >= f.updatedAt) {
      deleted++;
      continue;
    }
    const song = readPhrase(f.project);
    if (!song) {
      broken++;
      continue;
    }
    const clean: StoredPhrase = { ...f, name: phraseName(f.name) || f.name.slice(0, PHRASE_STORE.name), info: infoOf(song), usedAt: Math.max(f.usedAt, mine?.usedAt ?? 0) };
    const grown = size + JSON.stringify(clean).length + 1 - (mine ? JSON.stringify(mine).length + 1 : 0);
    if ((!mine && items.length >= PHRASE_STORE.items) || grown > PHRASE_STORE.chars) {
      dropped.push(f.name);
      continue;
    }
    size = grown;
    if (mine) {
      items[k] = clean;
      before.push(mine);
      replaced++;
    } else {
      items.push(clean);
      added.push(clean.id);
      goneAt.delete(clean.id);
    }
  }
  return { store: { items, gone: now.gone.filter((g) => goneAt.has(g.id)) }, added, replaced, before, dropped, deleted, broken };
}

export const phraseFileName = (name: string, ext: string): string => `${safeNamePart(name) || "phrase"}${ext}`;

/** 파일의 글이 악구인지 (맨 위 표시만 본다) */
export function looksLikePhrase(text: string): boolean {
  if (!text.includes('"phrase"')) return false;
  const v = parseJson(text.replace(/^\uFEFF/, ""));
  return isObject(v) && isObject(v.template) && v.template.kind === "phrase";
}

/** 악구 파일을 읽는다. 악구가 아니면 "notPhrase", 읽을 수 없거나 한도를 넘으면 "broken" */
export function readPhraseFile(text: string, fileName: string): { readonly name: string; readonly song: Song } | "notPhrase" | "broken" {
  try {
    const read = readProject(text);
    if (read.template?.kind !== "phrase") return "notPhrase";
    const song = readPhrase(text);
    return song ? { name: phraseName(read.template.name) || phraseName(fileName.replace(/\.[^.]+$/, "")), song } : "broken";
  } catch (e) {
    return e instanceof ProjectError ? "notPhrase" : "broken";
  }
}
