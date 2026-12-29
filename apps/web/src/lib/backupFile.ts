/**
 * 전체 백업 파일 (.zip) 만들기와 읽기 (1.1.5, 설계_자동버전과_전체백업.md 5장). 화면과 저장소를 모르는 순수 함수다.
 *
 * 곡마다 .mme 하나와 목록 파일(binote-backup.json)을 담는다. 악구 보관함은 고르면 파일 하나로 담는다. 곡은 자동 보존 기록의 글을 그대로 적는다 (다시 읽고 쓰지 않는다).
 * 목록 파일이 없거나 깨져도 곡은 열린다. 파일은 남에게 건넬 수 있으므로 이름·메일·기기 이름·브라우저 정보는 적지 않는다
 */
import { BACKUP_LIMITS } from "./backupLimits";
import type { DeviceKind } from "./deviceKind";
import { safeNamePart, uniqueNames } from "./entryNames";
import { parsePhrases, phrasesText, readPhrase, type StoredPhrase } from "./phrases";
import type { WorkRecord } from "./workStore";
import { listZip, readZipItem, ZipReadError, type ZipItem } from "./zipRead";
import { makeZip, type ZipEntry } from "./zipStore";

const FORMAT = "binote-backup";
const VERSION = 1;
export const BACKUP_MANIFEST = "binote-backup.json";
/**
 * 악구 보관함 파일. 저장 칸과 같은 모양의 글 하나다. 악구마다 파일로 두지 않는 까닭: 1.1.x의 백업 열기는
 * 폴더 안의 .mme도 곡으로 세고, 항목이 64개를 넘는 백업(BACKUP_LIMITS)은 아예 열지 못한다
 */
export const BACKUP_PHRASES = "악구 보관함/binote-phrases.json";

/** 목록 파일의 곡 한 줄. workId와 savedAt은 두 기기의 같은 작업을 견줄 때 쓴다 */
interface ManifestSong {
  readonly file: string;
  readonly workId: string;
  readonly savedAt: number;
  readonly title: string;
  readonly fileName: string;
  readonly tracks: number;
  readonly notes: number;
  readonly versions: number;
  readonly bytes: number;
}

const two = (n: number) => String(n).padStart(2, "0");
const dateOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** 받는 파일 이름. 날짜는 이 기기 시간 */
export const backupFileName = (now: Date): string => `${FORMAT}-${dateOf(now)}.zip`;

/** 이 기기 시간대를 적은 ISO 시각 */
function localIso(d: Date): string {
  const offset = -d.getTimezoneOffset();
  const abs = Math.abs(offset);
  return `${dateOf(d)}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}${offset < 0 ? "-" : "+"}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

const withoutExt = (name: string) => name.replace(/\.[^.]+$/, "");

/** 곡 이름: 제목 → 저장한 파일 이름 → 제목 없음 */
const songName = (title: string, fileName: string, untitled: string) => safeNamePart(title) || safeNamePart(withoutExt(fileName)) || untitled;

/** 프로젝트 글에 든 버전 수. 읽을 수 없는 글도 곡은 그대로 담으므로 0으로 둔다 */
function versionsIn(project: string): number {
  try {
    const list = (JSON.parse(project) as { snapshots?: unknown } | null)?.snapshots;
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
}

export interface BackupInfo {
  /** 앱 버전 */
  readonly app: string;
  readonly now: Date;
  readonly device: DeviceKind;
  /** 제목도 파일 이름도 없는 곡의 이름 */
  readonly untitled: string;
}

/** 작업 기록들을 적힌 차례(최근 것부터)대로 백업 파일 하나로 묶는다 */
export async function buildBackup(records: readonly WorkRecord[], info: BackupInfo, phrases: readonly StoredPhrase[] = []): Promise<Blob> {
  const width = Math.max(2, String(records.length).length);
  const files = uniqueNames(records.map((r, i) => `${String(i + 1).padStart(width, "0")} ${songName(r.title, r.fileName, info.untitled)}.mme`));
  const entries: ZipEntry[] = [];
  const songs: ManifestSong[] = [];
  for (const [i, r] of records.entries()) {
    const data = new TextEncoder().encode(r.project);
    entries.push({ name: files[i]!, data, deflate: true });
    songs.push({
      file: files[i]!,
      workId: r.id,
      savedAt: r.savedAt,
      title: r.title,
      fileName: r.fileName,
      tracks: r.trackCount,
      notes: r.noteCount,
      versions: versionsIn(r.project),
      bytes: data.length,
    });
  }
  const manifest = { format: FORMAT, version: VERSION, app: info.app, savedAt: localIso(info.now), device: { kind: info.device }, songs, ...(phrases.length > 0 ? { phrases: { file: BACKUP_PHRASES, count: phrases.length } } : {}) };
  if (phrases.length > 0) entries.push({ name: BACKUP_PHRASES, data: new TextEncoder().encode(phrasesText({ items: phrases, gone: [] })), deflate: true });
  entries.push({ name: BACKUP_MANIFEST, data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)), deflate: true });
  return makeZip(entries, info.now);
}

/** 백업에서 읽은 곡 한 줄. 목록 파일에 없는 곡은 이름만 있다 */
export interface BackupSong {
  readonly item: ZipItem;
  /** 곡 제목. 없으면 파일 이름, 그것도 없으면 "" */
  readonly name: string;
  /** 열 때 쓰는 파일 이름 (.mme). 차례 번호는 뺀다 */
  readonly openAs: string;
  readonly workId?: string;
  readonly savedAt?: number;
  readonly tracks?: number;
  readonly notes?: number;
  readonly versions?: number;
}

export interface BackupContent {
  /** 만든 앱 버전 (모르면 "") */
  readonly app: string;
  readonly device: DeviceKind | undefined;
  readonly songs: readonly BackupSong[];
  /** 목록에는 있는데 압축 파일에 없는 곡 수 */
  readonly missing: number;
  /** 악구 보관함의 악구 (읽을 수 있는 것만) */
  readonly phrases: readonly StoredPhrase[];
}

/** 바이노트 백업이 아닌 압축 파일 (.mme도 악구 보관함도 없다) */
export class NotBackupError extends Error {
  constructor() {
    super("backup: no songs");
    this.name = "NotBackupError";
  }
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const count = (v: unknown): number | undefined => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : undefined);

/** 폴더째 다시 압축한 파일도 읽게 마지막 이름만 견준다. 맥은 한글을 풀어 적으므로(NFD) 모아 적는다 */
const leaf = (name: string) => name.slice(name.lastIndexOf("/") + 1).normalize("NFC");
/** 맥의 압축이 끼워 넣는 숨은 파일 */
const hidden = (name: string) => name.startsWith("__MACOSX/") || leaf(name).startsWith("._");

async function readManifest(blob: Blob, item: ZipItem | undefined): Promise<Json | undefined> {
  if (!item) return undefined;
  try {
    const raw: unknown = JSON.parse(new TextDecoder().decode(await readZipItem(blob, item, BACKUP_LIMITS.entryBytes)));
    return isObject(raw) && raw.format === FORMAT && Array.isArray(raw.songs) ? raw : undefined;
  } catch {
    return undefined;
  }
}

/** 깨졌거나 없으면 빈 목록 (곡은 그대로 열린다) */
async function readPhrases(blob: Blob, item: ZipItem | undefined): Promise<readonly StoredPhrase[]> {
  if (!item) return [];
  try {
    return parsePhrases(new TextDecoder().decode(await readZipItem(blob, item, BACKUP_LIMITS.entryBytes))).items.filter((p) => readPhrase(p.project));
  } catch {
    return [];
  }
}

/** 백업 파일의 목록을 읽는다. 곡은 아직 풀지 않는다. 읽을 수 없으면 ZipReadError나 NotBackupError */
export async function readBackup(blob: Blob): Promise<BackupContent> {
  const items = (await listZip(blob, BACKUP_LIMITS)).filter((i) => !hidden(i.name));
  const songItems = items.filter((i) => /\.mme$/i.test(i.name));
  const phrases = await readPhrases(blob, items.find((i) => leaf(i.name) === leaf(BACKUP_PHRASES)));
  if (songItems.length + phrases.length === 0) throw new NotBackupError();
  const manifest = await readManifest(
    blob,
    items.find((i) => leaf(i.name) === BACKUP_MANIFEST),
  );
  const left = new Set(songItems);
  const songs: BackupSong[] = [];
  let missing = 0;
  for (const row of (manifest?.songs as unknown[] | undefined) ?? []) {
    if (!isObject(row)) continue;
    const file = text(row.file).normalize("NFC");
    const item = [...left].find((i) => leaf(i.name) === file);
    if (!item) {
      missing++;
      continue;
    }
    left.delete(item);
    const [title, fileName, workId, savedAt] = [text(row.title), text(row.fileName), text(row.workId), count(row.savedAt)];
    const [tracks, notes, versions] = [count(row.tracks), count(row.notes), count(row.versions)];
    songs.push({
      item,
      name: title || fileName,
      openAs: `${safeNamePart(withoutExt(fileName)) || safeNamePart(title) || withoutNumber(file)}.mme`,
      ...(workId ? { workId } : {}),
      ...(savedAt !== undefined ? { savedAt } : {}),
      ...(tracks !== undefined ? { tracks } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(versions !== undefined ? { versions } : {}),
    });
  }
  // 목록에 없는 .mme는 이름 차례로 뒤에 붙인다 (사람이 더 넣었거나 목록 파일이 없다)
  const rest = [...left].sort((a, b) => (leaf(a.name) < leaf(b.name) ? -1 : 1));
  for (const item of rest) songs.push({ item, name: withoutNumber(leaf(item.name)), openAs: `${withoutNumber(leaf(item.name))}.mme` });
  const kind = isObject(manifest?.device) ? manifest.device.kind : undefined;
  return { app: text(manifest?.app), device: kind === "pc" || kind === "tablet" || kind === "phone" ? kind : undefined, songs, missing, phrases };
}

/** 백업에 적은 이름에서 차례 번호와 확장자를 뺀다. 남는 것이 없으면 그대로 */
function withoutNumber(file: string): string {
  const name = withoutExt(file);
  return name.replace(/^\d{2,} /, "") || name;
}

/** 곡 하나를 풀어 프로젝트 파일로 돌려준다. 바이트는 백업할 때의 기록과 같다 */
export async function readBackupSong(blob: Blob, song: BackupSong): Promise<File> {
  return new File([await readZipItem(blob, song.item, BACKUP_LIMITS.entryBytes)], song.openAs);
}

export { ZipReadError };
