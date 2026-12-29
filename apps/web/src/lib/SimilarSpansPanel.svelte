<script lang="ts">
  import { untrack } from "svelte";
  import type { Rat, Song } from "@mmlce/core";
  import { parsePlaceText, parseSpanText, spanPlaceProblem, spanText, type SpanSource } from "@mmlce/mml";
  import { t } from "./i18n.svelte";
  import { spansJob } from "./jobs";
  import { loadStored, saveStored } from "./persist";
  import { liveSource, marksAfter, marksOfRow, namedSections, onlyTracks, rowKey, spanRows, type SpanMarks, type SpanRow, type SpansReply, type SpansRequest } from "./similarSpans";
  import SpanMini from "./SpanMini.svelte";

  /**
   * 비슷한 구간 찾기 패널 (실험실 similarSpans). PC에서는 작업 칸 오른쪽, 폰에서는 아래 시트. 떠 있는 동안에도 곡을 고칠 수 있고, 고치면 목록을 다시 센다.
   * 세 보기에 줄 표시(marks)와 옮긴 곡(after)은 onshow로 알리고, 그리는 일은 보기가 한다
   */
  interface Props {
    song: Song;
    start: SpanSource;
    /** 폰: 아래 시트 */
    sheet: boolean;
    trackName: (id: string) => string;
    /** 세 보기의 "지금 / 옮긴 모습" */
    afterMode: boolean;
    /** 듣는 중인 것 (rowKey 또는 "after") */
    listening: string | undefined;
    /** 편집 화면에서 지금 선택한 음으로 정한 원본 */
    pick: () => SpanSource | undefined;
    onshow: (shown: { readonly marks: SpanMarks; readonly after: Song | undefined; readonly source: string; readonly place: string } | undefined) => void;
    onjump: (row: SpanRow, source: SpanSource) => void;
    onlisten: (key: string, song: Song, from: Rat, to: Rat) => void;
    onstop: () => void;
    onapply: (source: SpanSource, places: readonly Rat[], volumes: boolean) => Promise<boolean>;
    onclose: () => void;
  }
  let { song, start, sheet, trackName, afterMode, listening, pick, onshow, onjump, onlisten, onstop, onapply, onclose }: Props = $props();

  const VOLUMES_KEY = "mmlce.similarSpans.volumes";
  let source = $state.raw(untrack(() => start));
  let text = $state(untrack(() => spanText(song, start.from, start.to)));
  let textBad = $state(false);
  let far = $state(false);
  let manual = $state.raw<readonly Rat[]>([]);
  let checked = $state.raw<ReadonlySet<string>>(new Set());
  let focus = $state<string | undefined>(undefined);
  let volumes = $state(loadStored(VOLUMES_KEY, (raw) => raw === "1"));
  let alone = $state(false);
  let adding = $state(false);
  let addText = $state("");
  let addProblem = $state("");
  let applying = $state(false);

  const live = $derived(liveSource(song, source));
  const list = $derived(live ? spanRows(song, live, { far, manual, volumes }) : { rows: [], problem: "bad-range" as const });
  const rows = $derived(list.rows as readonly SpanRow[]);
  const sections = $derived(namedSections(song));
  const sourceText = $derived(live ? spanText(song, live.from, live.to) : "");
  const names = $derived(live ? (live.trackIds.length === 1 ? trackName(live.trackIds[0]!) : t("ui.spansTracks", { count: live.trackIds.length })) : "");

  // ── 옮기는 계산 (웹 워커) ──
  const focused = $derived(rows.find((r) => r.key === focus));
  const request = $derived.by<SpansRequest | undefined>(() =>
    live && rows.length > 0
      ? {
          song,
          source: live,
          places: rows.filter((r) => checked.has(r.key) && !r.diff.unchanged).map((r) => r.at),
          focus: focused?.at,
          rows: rows.filter((r) => !r.diff.unchanged).map((r) => r.at),
          volumes,
        }
      : undefined,
  );
  const job = spansJob();
  let reply = $state.raw<{ readonly request: SpansRequest; readonly value: SpansReply } | undefined>(undefined);
  let failed = $state(false);
  let busy = false;
  let closed = false;
  async function work() {
    if (busy) return;
    busy = true;
    while (!closed && request && reply?.request !== request) {
      const now = request;
      const value = await job.run(now);
      if (closed) break;
      if (!value) {
        // 계산이 실패했다. 같은 요청을 되풀이하지 않는다
        failed = request === now;
        if (failed) break;
        continue;
      }
      failed = false;
      reply = { request: now, value };
    }
    busy = false;
  }
  $effect(() => {
    void request;
    untrack(() => void work());
  });
  $effect(() => () => {
    closed = true;
    job.cancel();
    onshow(undefined);
  });
  const fresh = $derived(reply && reply.request === request ? reply.value : undefined);
  /** 옮길 수 없는 줄. 다시 세는 동안에도 같은 곡·원본의 앞 답을 쓴다 */
  const refused = $derived(new Set(reply && reply.request.song === song && reply.request.source === live && reply.request.volumes === volumes ? reply.value.refused.map((x) => rowKey(x.at)) : []));
  const usable = (r: SpanRow) => !r.diff.unchanged && !refused.has(r.key);
  const picked = $derived(rows.filter((r) => checked.has(r.key) && usable(r)));
  const sum = (f: (r: SpanRow) => number) => picked.reduce((s, r) => s + f(r), 0);

  // ── 세 보기의 표시 ──
  $effect(() => {
    const row = focused;
    const src = live;
    if (!row || !src) return untrack(() => onshow(undefined));
    // 앞 요청의 답이라도 곡·원본이 같고 보고 있는 곳이 같으면 깜빡이지 않게 그대로 보인다
    const after = afterMode ? fresh?.shown : undefined;
    const marks = after ? marksAfter(song, after, src, row) : marksOfRow(song, src, row, volumes);
    untrack(() => onshow({ marks, after, source: sourceText, place: spanText(song, row.at, row.end) }));
  });

  function retake(next: SpanSource) {
    source = next;
    text = spanText(song, next.from, next.to);
    textBad = false;
    manual = [];
    checked = new Set();
    focus = undefined;
    addProblem = "";
    onstop();
  }
  function typed() {
    if (!live) return;
    const range = parseSpanText(song, text);
    textBad = !range;
    if (range && spanText(song, range[0], range[1]) !== sourceText) retake({ ...live, from: range[0], to: range[1] });
  }
  function takePicked() {
    const next = pick();
    if (next) retake(next);
  }
  function toggle(row: SpanRow, on: boolean) {
    const next = new Set(checked);
    if (on) next.add(row.key);
    else next.delete(row.key);
    checked = next;
  }
  const allPicked = $derived(rows.some(usable) && rows.every((r) => !usable(r) || checked.has(r.key)));
  function look(row: SpanRow) {
    focus = row.key;
    if (live) onjump(row, live);
  }
  function listen(row: SpanRow) {
    if (listening === row.key) return onstop();
    if (focus !== row.key) look(row);
    if (live) onlisten(row.key, alone ? onlyTracks(song, live.trackIds) : song, row.at, row.end);
  }
  function listenAfter() {
    if (listening === "after") return onstop();
    const row = focused ?? picked[0];
    if (!row || !live || !fresh) return;
    onlisten("after", alone ? onlyTracks(fresh.shown, live.trackIds) : fresh.shown, row.at, row.end);
  }
  function addPlace() {
    if (!live) return;
    const at = parsePlaceText(song, addText);
    if (!at) {
      addProblem = t("ui.spansAddBad");
      return;
    }
    const problem = spanPlaceProblem(song, live, at, rows.map((r) => r.at));
    if (problem) {
      addProblem = problem === "meter" ? t("ui.spansAddMeter", { bar: addText.trim() }) : t(problem === "source" ? "ui.spansAddSource" : problem === "overlap" ? "ui.spansAddOverlap" : "ui.spansAddEnd");
      return;
    }
    manual = [...manual, at];
    addText = "";
    addProblem = "";
    adding = false;
    const row = rows.find((r) => r.key === rowKey(at));
    if (row) look(row);
  }
  async function apply() {
    if (!live || picked.length === 0 || applying) return;
    applying = true;
    onstop();
    try {
      if (await onapply(live, picked.map((r) => r.at), volumes)) checked = new Set();
    } finally {
      applying = false;
    }
  }

  const KIND = { same: "ui.spansSame", similar: "ui.spansSimilar", manual: "ui.spansManual" } as const;
  function diffText(r: SpanRow): string {
    const d = r.diff;
    const parts = [
      d.pitch > 0 && t("ui.spansPitch", { count: d.pitch }),
      d.length > 0 && t("ui.spansLength", { count: d.length }),
      d.onlySource > 0 && t("ui.spansOnlySource", { count: d.onlySource }),
      d.onlyHere > 0 && t("ui.spansOnlyHere", { count: d.onlyHere }),
      d.volume > 0 && t("ui.spansVolume", { count: d.volume }),
      d.marks > 0 && t("ui.spansMarks", { count: d.marks }),
    ].filter(Boolean);
    if (d.unchanged) parts.push(t(d.volume > 0 ? "ui.spansOnlyVolume" : "ui.spansUnchanged"));
    return parts.join(" · ");
  }
  const over = $derived(fresh?.chars.filter((c) => c.after > c.limit).length ?? 0);
</script>

<aside class="spans-panel" class:sheet aria-label={t("ui.labSimilarSpans")}>
  <header>
    <strong>{t("ui.labSimilarSpans")} <small class="lab">{t("ui.labBadge")}</small></strong>
    <button class="small" onclick={onclose}>{t("ui.close")}</button>
  </header>
  <div class="body">
    {#if !sheet}<p class="muted">{t("ui.spansIntro")}</p>{/if}
    <div class="source">
      <label>
        <span>{t("ui.spansSource")}</span>
        <input class="range" class:bad={textBad} type="text" autocomplete="off" bind:value={text} aria-label={t("ui.spansSourceBars")} aria-invalid={textBad} title={t("ui.spansSourceHelp")} onchange={typed} onkeydown={(e) => e.key === "Enter" && typed()} />
        <span>{t("ui.spansBarsUnit")}</span>
      </label>
      <select
        aria-label={t("ui.spansTrack")}
        value={live?.trackIds.length === 1 ? live.trackIds[0] : ""}
        onchange={(e) => live && e.currentTarget.value && retake({ ...live, trackIds: [e.currentTarget.value] })}
      >
        {#if live && live.trackIds.length !== 1}<option value="">{names}</option>{/if}
        {#each song.tracks as tr (tr.id)}<option value={tr.id}>{trackName(tr.id)}</option>{/each}
      </select>
      {#if sections.length > 0}
        <select aria-label={t("ui.spansSection")} value="" onchange={(e) => {
          const s = sections[Number(e.currentTarget.value)];
          e.currentTarget.value = "";
          if (s && live) retake({ ...live, from: s.from, to: s.to });
        }}>
          <option value="">{t("ui.spansSection")}</option>
          {#each sections as s, k (k)}<option value={k}>{s.label} · {t("ui.spansBars", { bars: spanText(song, s.from, s.to) })}</option>{/each}
        </select>
      {/if}
      <button class="small" onclick={takePicked}>{t("ui.spansRetake")}</button>
    </div>
    {#if textBad}<p class="problem" role="alert">{t("ui.spansSourceBad")}</p>{/if}

    {#if list.problem}
      <p class="empty">{t(list.problem === "few-notes" ? "ui.spansFewNotes" : "ui.spansSourceBad")}</p>
    {:else}
      <div class="list-head">
        <strong>{t("ui.spansFound", { count: rows.length })}</strong>
        <span class="muted">{t("ui.spansPicked", { picked: picked.length })}</span>
        <span class="grow"></span>
        <label class="check"><input type="checkbox" bind:checked={alone} /> {t("ui.spansAlone")}</label>
        <button class="small" disabled={!rows.some(usable)} onclick={() => (checked = allPicked ? new Set() : new Set(rows.filter(usable).map((r) => r.key)))}>{t(allPicked ? "ui.spansNone" : "ui.spansAll")}</button>
      </div>
      {#if rows.length === 0}
        <p class="empty">{t("ui.spansNothing", { track: names, bars: sourceText })}</p>
      {/if}
      <ul>
        {#each rows as r (r.key)}
          {@const bars = spanText(song, r.at, r.end)}
          <li class:focused={r.key === focus}>
            <input type="checkbox" checked={checked.has(r.key) && usable(r)} disabled={!usable(r)} aria-label={t("ui.spansPick", { bars })} onchange={(e) => toggle(r, e.currentTarget.checked)} />
            <button class="look" aria-pressed={r.key === focus} onclick={() => look(r)}>
              <span class="where"><b>{t("ui.spansBars", { bars })}</b>{#if r.section}<span class="muted">{r.section}</span>{/if}<span class="kind {r.kind}">{t(KIND[r.kind])}</span></span>
              <span class="diff">{diffText(r)}</span>
              {#if refused.has(r.key)}<span class="problem">{t("ui.spansRefused", { bars })}</span>{/if}
              {#if (!sheet || r.key === focus) && live}<SpanMini {song} source={live} row={r} />{/if}
            </button>
            <button class="small listen" aria-label={t("ui.spansListenAt", { bars })} onclick={() => listen(r)}>{listening === r.key ? `■ ${t("ui.stop")}` : `▶ ${t("ui.spansListen")}`}</button>
          </li>
        {/each}
      </ul>
      <div class="more">
        <button class="small" aria-pressed={far} class:on={far} onclick={() => (far = !far)}>{t("ui.spansFar")}</button>
        <button class="small" aria-expanded={adding} onclick={() => ((adding = !adding), (addProblem = ""))}>{t("ui.spansAdd")}…</button>
      </div>
      {#if adding}
        <form class="add" onsubmit={(e) => (e.preventDefault(), addPlace())}>
          <label>{t("ui.spansAddBar")} <input class="range" type="text" autocomplete="off" bind:value={addText} placeholder="101" title={t("ui.spansAddHelp")} /></label>
          <button class="small" disabled={!addText.trim()}>{t("ui.spansAddDo")}</button>
        </form>
        {#if addProblem}<p class="problem" role="alert">{addProblem}</p>{/if}
      {/if}

      <fieldset>
        <legend>{t("ui.spansWhat")}</legend>
        <label class="check"><input type="radio" name="spans-what" checked={!volumes} onchange={() => ((volumes = false), saveStored(VOLUMES_KEY, "0"))} /> {t("ui.spansNotesOnly")} <span class="muted">· {t("ui.spansNotesOnlyHelp")}</span></label>
        <label class="check"><input type="radio" name="spans-what" checked={volumes} onchange={() => ((volumes = true), saveStored(VOLUMES_KEY, "1"))} /> {t("ui.spansWithVolume")}</label>
      </fieldset>

      {#if picked.length > 0}
        <div class="result" aria-live="polite">
          <p>{t("ui.spansResult", { count: picked.length, incoming: sum((r) => r.diff.pitch + r.diff.onlySource), removed: sum((r) => r.diff.pitch + r.diff.onlyHere) })}</p>
          {#if fresh}
            {#each fresh.chars as c (c.id)}
              <p class:over={c.after > c.limit}>{t("ui.spansChars", { track: trackName(c.id), before: c.before.toLocaleString(), after: c.after.toLocaleString(), limit: c.limit.toLocaleString() })}</p>
            {/each}
            {#if over > 0}<p class="problem">{t("ui.spansOver", { count: over })}</p>{/if}
          {:else}
            <p class="muted">{t(failed ? "ui.spansFailed" : "ui.spansCounting")}</p>
          {/if}
          {#if sum((r) => r.diff.ringMissing) > 0}<p>{t("ui.spansRingMissing", { count: sum((r) => r.diff.ringMissing) })}</p>{/if}
          {#if sum((r) => r.diff.blocked) > 0}<p>{t("ui.spansBlocked", { count: sum((r) => r.diff.blocked) })}</p>{/if}
          {#if fresh && fresh.plan.made > 0}<p>{t("ui.spansMade", { count: fresh.plan.made })}</p>{/if}
        </div>
      {/if}
    {/if}
  </div>
  <footer>
    <button class="small" disabled={!fresh || (!focused && picked.length === 0)} title={t("ui.spansListenAfterHelp")} onclick={listenAfter}>{listening === "after" ? `■ ${t("ui.stop")}` : `▶ ${t("ui.spansListenAfter")}`}</button>
    <button class="primary" disabled={picked.length === 0 || !fresh || applying} onclick={() => void apply()}>{t("ui.spansApply", { count: picked.length })}</button>
  </footer>
</aside>

<style>
  .spans-panel {
    position: absolute;
    inset: 6px 8px 6px auto;
    width: var(--spans-w);
    display: flex;
    flex-direction: column;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    font-size: var(--size-body);
    word-break: keep-all;
    /* 상태줄 위 알림(30)이 옮기기 버튼을 가리지 않게 그 위에 둔다. 위 띠의 메뉴(40)보다는 아래 */
    z-index: 31;
  }
  .sheet {
    inset: auto 0 0;
    width: auto;
    height: var(--spans-h);
    border-width: 1px 0 0;
    border-radius: var(--radius-panel) var(--radius-panel) 0 0;
  }
  header,
  footer {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
  }
  footer {
    border-top: 1px solid var(--line);
  }
  .body {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    padding: 0 12px 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .body > :global(*) {
    flex: none;
  }
  .lab {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
  p {
    margin: 0;
  }
  .small,
  .muted {
    font-size: var(--size-label);
  }
  .grow {
    flex: 1;
  }
  .source {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 8px;
    background: var(--bg);
    border-radius: var(--radius-control);
  }
  .source label {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }
  .source select {
    min-width: 0;
    max-width: 11em;
  }
  .range {
    width: 6.5em;
  }
  .bad {
    border-color: var(--danger);
  }
  .problem,
  .over {
    color: var(--danger);
  }
  .empty {
    padding: 14px 4px;
  }
  .list-head,
  .more,
  .add {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .check {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  li.focused {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .look {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    height: auto;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    white-space: normal;
  }
  .where {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 6px;
  }
  .diff {
    font-size: var(--size-label);
  }
  .kind {
    padding: 0 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    font-size: var(--size-caption);
  }
  .kind.same {
    border-color: var(--state-live);
  }
  .kind.similar {
    border-color: var(--state-stale);
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  legend {
    padding: 0 0 4px;
    font-weight: 600;
  }
  .result {
    padding: 8px;
    background: var(--bg);
    border-radius: var(--radius-control);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
</style>
