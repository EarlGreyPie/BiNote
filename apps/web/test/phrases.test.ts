import { describe, expect, it } from "vitest";
import { newSong } from "@mmlce/mml";
import { writeProject } from "@mmlce/fileio";
import { BACKUP_MANIFEST, BACKUP_PHRASES, buildBackup, readBackup } from "../src/lib/backupFile";
import { addPhrase, freePhraseName, looksLikePhrase, mergePhrases, NO_PHRASES, parsePhrases, PHRASE_STORE, PHRASES_KEY, phraseText, phrasesText, putBackPhrase, readPhrase, readPhraseFile, removePhrase, renamePhrase, sortedPhrases, usePhrase, type PhraseStore, type StoredPhrase } from "../src/lib/phrases";
import { exportSettings, groupsIn, planImport, planReset, planRestore, readSettings, writePlan } from "../src/lib/settingsFile";
import { SETTING_GROUPS } from "../src/lib/settingsRegistry";
import { listZip, readZipItem } from "../src/lib/zipRead";
import { makeZip } from "../src/lib/zipStore";
import { testPhrase } from "./phraseSongs";

// 악구 보관함의 저장: 한도, 합치기, 지운 기록, 악구 파일, 설정 파일과 백업

const song = testPhrase();
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const put = (s: PhraseStore, name: string, now = NOW) => {
  const r = addPhrase(s, { name, song, now });
  if (!r.ok) throw new Error(r.problem);
  return r;
};
const names = (s: PhraseStore) => s.items.map((p) => p.name);

describe("담기와 지우기", () => {
  it("담은 글을 다시 읽으면 같은 음이고, 요약과 이름을 적는다", () => {
    const { store, item } = put(NO_PHRASES, "  첫 악구 ");
    expect(item).toMatchObject({ name: "첫 악구", info: { instrument: "lute", tracks: 2, notes: 7, meter: [4, 4], bars: 1 }, usedAt: 0 });
    const read = readPhrase(parsePhrases(phrasesText(store)).items[0]!.project)!;
    expect(read.tracks.map((t) => t.notes)).toEqual(song.tracks.map((t) => t.notes));
    expect(read.keys).toEqual(song.keys);
    expect(read.players[0]!.tab).toEqual(song.players[0]!.tab);
  });
  it("같은 이름은 2를 붙이고 40자를 넘지 않는다", () => {
    const s = put(put(NO_PHRASES, "반주").store, "반주").store;
    expect(names(put(s, "반주").store)).toEqual(["반주", "반주 2", "반주 3"]);
    const long = "가".repeat(60);
    const twice = put(put(NO_PHRASES, long).store, long).store;
    expect(names(twice).map((n) => n.length)).toEqual([40, 40]);
    expect(freePhraseName(twice.items, "새")).toBe("새");
  });
  it("200개와 저장 칸 한도를 넘으면 담지 않는다", () => {
    const one = put(NO_PHRASES, "x").item;
    const full = { items: Array.from({ length: PHRASE_STORE.items }, (_, k): StoredPhrase => ({ ...one, id: `p${k}` })), gone: [] };
    expect(addPhrase(full, { name: "y", song, now: NOW })).toEqual({ ok: false, problem: "full" });
    const big = { items: [{ ...one, project: "x".repeat(PHRASE_STORE.chars - 1000) }], gone: [] };
    expect(addPhrase(big, { name: "y", song, now: NOW })).toEqual({ ok: false, problem: "big" });
  });
  it("지우면 기록을 90일 남기고, 되돌리면 그대로 돌아온다", () => {
    const { store, item } = put(NO_PHRASES, "가");
    const gone = removePhrase(store, item.id, NOW + 1);
    expect(gone).toEqual({ items: [], gone: [{ id: item.id, at: NOW + 1 }] });
    expect(putBackPhrase(gone, item, NOW + 2)).toEqual({ items: [{ ...item, updatedAt: NOW + 2 }], gone: [] });
    expect(put(gone, "나", NOW + 89 * DAY).store.gone).toHaveLength(1);
    expect(put(gone, "나", NOW + 91 * DAY).store.gone).toHaveLength(0);
  });
  it("이름을 바꾸면 악구 글의 이름도 바뀌고, 최근에 쓴 것이 앞에 온다", () => {
    const a = put(NO_PHRASES, "가", NOW);
    const b = put(a.store, "나", NOW + 1);
    const s = renamePhrase(b.store, a.item.id, "다", NOW + 5);
    expect(s.items[0]).toMatchObject({ name: "다", updatedAt: NOW + 5, createdAt: NOW });
    expect(readPhraseFile(s.items[0]!.project, "x.mme")).toMatchObject({ name: "다" });
    expect(sortedPhrases(s.items).map((p) => p.name)).toEqual(["나", "다"]);
    expect(sortedPhrases(usePhrase(s, a.item.id, NOW + 9).items).map((p) => p.name)).toEqual(["다", "나"]);
  });
  it("깨진 줄은 뺀다", () => {
    const { store } = put(NO_PHRASES, "가");
    const raw = JSON.stringify({ v: 1, items: [5, { id: "x" }, ...store.items, { ...store.items[0], name: "같은 id" }], gone: [{ id: 3 }, { id: "g", at: 1 }] });
    expect(parsePhrases(raw)).toEqual({ items: store.items, gone: [{ id: "g", at: 1 }] });
    for (const bad of [null, "{깨짐", "[]", '{"v":2,"items":[]}']) expect(parsePhrases(bad)).toEqual(NO_PHRASES);
  });
});

describe("합치기", () => {
  const { store, item } = put(NO_PHRASES, "가");
  it("없는 것은 더하고, 같은 id는 늦게 고친 쪽을 남긴다", () => {
    expect(mergePhrases(NO_PHRASES, store.items)).toMatchObject({ added: [item.id], replaced: 0 });
    const later = renamePhrase(store, item.id, "고친 이름", NOW + 10).items;
    expect(names(mergePhrases(store, later).store)).toEqual(["고친 이름"]);
    expect(mergePhrases({ items: later, gone: [] }, store.items)).toMatchObject({ added: [], replaced: 0, store: { items: later } });
  });
  it("이 기기에서 지운 뒤로 고치지 않은 악구는 들이지 않는다", () => {
    const gone = removePhrase(store, item.id, NOW + 5);
    expect(mergePhrases(gone, store.items)).toMatchObject({ added: [], deleted: 1, store: gone });
    const later = renamePhrase(store, item.id, "나중", NOW + 6).items;
    expect(mergePhrases(gone, later)).toMatchObject({ added: [item.id], deleted: 0, store: { gone: [] } });
  });
  it("한도를 넘는 것과 읽을 수 없는 것은 빼고 센다", () => {
    const full = { items: Array.from({ length: PHRASE_STORE.items }, (_, k): StoredPhrase => ({ ...item, id: `p${k}` })), gone: [] };
    expect(mergePhrases(full, [{ ...item, id: "new", name: "넘침" }])).toMatchObject({ added: [], dropped: ["넘침"] });
    expect(mergePhrases(NO_PHRASES, [{ ...item, project: "{}" }])).toMatchObject({ added: [], broken: 1 });
  });
});

describe("악구 파일", () => {
  it("표시를 알아보고, 곡 파일은 악구가 아니라고 한다.", () => {
    const text = phraseText("한 마디", song);
    expect(looksLikePhrase(text)).toBe(true);
    expect(readPhraseFile(text, "a.mme")).toMatchObject({ name: "한 마디" });
    const plain = writeProject(newSong({ playerName: "phrase", trackName: "t" }));
    expect(looksLikePhrase(plain)).toBe(false);
    expect(readPhraseFile(plain, "a.mme")).toBe("notPhrase");
    expect(readPhraseFile("{}", "a.mme")).toBe("notPhrase");
    expect(readPhraseFile(writeProject(newSong({ playerName: "p", trackName: "t" }), { template: { kind: "phrase", name: "빈 악구" } }), "a.mme")).toBe("broken");
  });
});

describe("설정 파일", () => {
  const map = (init: Record<string, string> = {}) => {
    const m = new Map(Object.entries(init));
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  const { store, item } = put(NO_PHRASES, "가");
  const out = exportSettings(map({ [PHRASES_KEY]: phrasesText(store) }).getItem, { groups: new Set(SETTING_GROUPS), app: "x", device: "pc", now: new Date(NOW), used: {} });
  const read = readSettings(out.text, out.text.length);
  if (read.kind !== "ok") throw new Error(read.kind);
  const all = new Set(SETTING_GROUPS);

  it("묶음으로 내보내고 있던 것에 더한다. 되돌리면 이번에 더한 것만 빠지고 다시 가져올 수 있다", () => {
    expect(groupsIn(read.file)).toContain("phrases");
    const mine = put(NO_PHRASES, "내 것", NOW + 1);
    const to = map({ [PHRASES_KEY]: phrasesText(mine.store) });
    const before = to.getItem(PHRASES_KEY);
    expect(planImport(read.file, new Set(["keys"] as const), to.getItem).changes.has(PHRASES_KEY)).toBe(false);
    expect(writePlan(planImport(read.file, all, to.getItem), to)).toBe(true);
    expect(names(parsePhrases(to.getItem(PHRASES_KEY)))).toEqual(["내 것", "가"]);
    writePlan(planRestore(to.getItem)!, to);
    expect(to.getItem(PHRASES_KEY)).toBe(before);
    expect(planImport(read.file, all, to.getItem).changes.has(PHRASES_KEY)).toBe(true);
  });
  it("파일의 더 새로운 악구로 바뀐 것도 되돌리면 바뀌기 전으로 돌아온다. 그 뒤에 또 고친 것은 그대로 둔다", () => {
    const old = renamePhrase(store, item.id, "이 기기 이름", item.updatedAt);
    const start = () => map({ [PHRASES_KEY]: phrasesText({ ...old, items: old.items.map((p) => ({ ...p, updatedAt: item.updatedAt - 5 })) }) });
    const to = start();
    const before = to.getItem(PHRASES_KEY);
    writePlan(planImport(read.file, all, to.getItem), to);
    expect(names(parsePhrases(to.getItem(PHRASES_KEY)))).toEqual(["가"]);
    writePlan(planRestore(to.getItem)!, to);
    expect(to.getItem(PHRASES_KEY)).toBe(before);

    const edited = start();
    writePlan(planImport(read.file, all, edited.getItem), edited);
    edited.setItem(PHRASES_KEY, phrasesText(renamePhrase(parsePhrases(edited.getItem(PHRASES_KEY)), item.id, "또 고친 이름", NOW + 50)));
    writePlan(planRestore(edited.getItem)!, edited);
    expect(names(parsePhrases(edited.getItem(PHRASES_KEY)))).toEqual(["또 고친 이름"]);
  });
  it("이 기기에서 지운 악구는 더하지 않고 수를 알린다. 기본값으로 되돌리기는 보관함을 지우지 않는다", () => {
    const to = map({ [PHRASES_KEY]: phrasesText(removePhrase(store, item.id, NOW + 1)) });
    const plan = planImport(read.file, all, to.getItem);
    expect(plan.deletedPhrases).toBe(1);
    expect(plan.changes.has(PHRASES_KEY)).toBe(false);
    expect(planReset(to.getItem).changes.has(PHRASES_KEY)).toBe(false);
  });
});

describe("전체 백업", () => {
  const info = { app: "1.2.0-beta.1", now: new Date(NOW), device: "pc", untitled: "제목 없음" } as const;
  const base = newSong({ playerName: "p", trackName: "t" });
  const work = { id: "w", title: "곡", fileName: "", savedAt: 1, trackCount: 1, noteCount: 0, project: writeProject(base) } as Parameters<typeof buildBackup>[0][number];
  const { store } = put(put(NO_PHRASES, "가").store, "나");
  it("보관함을 파일 하나로 담고 그대로 읽는다. 곡 수와 형식 번호는 그대로다", async () => {
    const blob = await buildBackup([work], info, store.items);
    const items = await listZip(blob, { entries: 64, entryBytes: 1e6 });
    expect(items.map((i) => i.name)).toContain(BACKUP_PHRASES);
    // 1.1.x는 이름이 .mme로 끝나는 항목을 모두 곡으로 센다
    expect(items.filter((i) => /\.mme$/i.test(i.name))).toHaveLength(1);
    const manifest = JSON.parse(new TextDecoder().decode(await readZipItem(blob, items.find((i) => i.name === BACKUP_MANIFEST)!, 1e6))) as Record<string, unknown>;
    expect(manifest).toMatchObject({ version: 1, phrases: { file: BACKUP_PHRASES, count: 2 } });
    const got = await readBackup(blob);
    expect(got.songs).toHaveLength(1);
    expect(got.phrases).toEqual(store.items);
  });
  it("보관함이 없는 백업은 전과 같고, 곡 없이 보관함만 있어도 열린다. 깨진 보관함은 곡을 막지 않는다", async () => {
    const plain = await buildBackup([work], info);
    expect((await listZip(plain, { entries: 64, entryBytes: 1e6 })).map((i) => i.name)).not.toContain(BACKUP_PHRASES);
    expect((await readBackup(plain)).phrases).toEqual([]);
    expect(await readBackup(await buildBackup([], info, store.items))).toMatchObject({ songs: [], phrases: store.items });
    const bad = await makeZip([{ name: "01 곡.mme", data: new TextEncoder().encode(work.project) }, { name: BACKUP_PHRASES, data: new TextEncoder().encode("{깨짐") }], new Date(NOW));
    expect(await readBackup(bad)).toMatchObject({ songs: [{ name: "곡" }], phrases: [] });
  });
});
