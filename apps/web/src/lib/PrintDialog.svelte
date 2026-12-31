<script lang="ts">
  import { barAt, barBreaks, barRehearsals, mergesOnStaff, pedalMarks, scoreParts, songChordNames, trackInstrument, type GameProfile, type PrintBreak, type Rat, type Song } from "@mmlce/core";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { chordLabels } from "./chordRow";
  import { chordRowOn, chordRowPrefs } from "./chordRow.svelte";
  import type { PartTag } from "./duoPlay";
  import { fonts } from "./fonts.svelte";
  import { i18n, instrumentName, t } from "./i18n.svelte";
  import { drumRow, drumStaffOn } from "./drumStaff.svelte";
  import { partPrefs, setPartPref, staffStyle, TIDY_LIMITS, tidyPrefs, tidyRule, type TidyLimit, type TidyPrefs } from "./staffStyle.svelte";
  import { noteSymbolsOn, symbolsOf } from "./noteSymbols.svelte";
  import { loadPrintPrefs, NOTE_SIZES, PRINT_KINDS, savePrintPrefs, type NoteSize, type PrintKind } from "./printLayout";
  import { clearPrint, installPaper, planPrint, printAll, printFont, printPage, type PrintScore } from "./printPages";
  import type { ScoreGroup } from "./scores";
  import { songInfoOf, type SongInfo } from "./songInfo";
  import { loadVexFlow, type VexFlowModule } from "./staffDraw";
  import { CUSTOM_TUNING, stringsLabel, tuningStrings, TUNINGS, type ScoreTuning } from "./tunings";
  import type { ViewMode } from "./viewRules";

  /**
   * 실험실 악보 인쇄 창: 오선보·타브·화음 이름을 A4에 쪽으로 나눠 보여 주고 브라우저 인쇄로 넘긴다.
   * 쪽 나누기와 그리기는 printPages.ts에 있고 미리 보기도 같은 쪽을 줄여 보여 준다. 곡은 바꾸지 않는다(제목·지은이만 곡 정보로 고친다).
   * 세 보기에서 같은 창이고, 악보의 종류와 트랙의 처음 값만 여는 보기를 따른다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    groups: readonly ScoreGroup[];
    parts?: ReadonlyMap<string, PartTag> | undefined;
    view: ViewMode;
    /** 지금 보기에 보이는 트랙 (처음 값) */
    shownIds: readonly string[];
    /** 오선보를 파트로 보고 있었다 (인쇄도 파트마다로 시작한다) */
    partView?: boolean;
    /** 밝은 화면의 트랙 색 */
    colors: ReadonlyMap<string, string>;
    tuningOf: (playerId: string) => ScoreTuning;
    oninfo: (info: SongInfo) => void;
    /** 자리 at이 든 마디에 인쇄 줄바꿈을 넣거나 지운다 (곡에 저장, 되돌리기 하나) */
    onbreak: (at: Rat, kind: PrintBreak | undefined) => void;
    onclearbreaks: () => void;
    onmusicxml: () => void;
    onclose: () => void;
  }
  let { song, profile, groups, parts, view, shownIds, partView = false, colors, tuningOf, oninfo, onbreak, onclearbreaks, onmusicxml, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const removePaper = installPaper();
  const KIND_LABEL = { staff: "ui.staffView", tab: "ui.printTab", both: "ui.printBoth" } as const;
  const SIZE_LABEL = { small: "ui.printSmall", normal: "ui.printNormal", large: "ui.printLarge" } as const;
  const MANY_PAGES = 100;

  const prefs = loadPrintPrefs();
  // svelte-ignore state_referenced_locally
  let kind = $state<PrintKind>(view === "tab" ? "tab" : "staff");
  let withChords = $state(chordRowOn());
  let size = $state<NoteSize>(prefs.size);
  let colored = $state(prefs.colored);
  /** 모아서, 악보마다, 파트마다 */
  type Split = "together" | "score" | "part";
  // svelte-ignore state_referenced_locally
  let split = $state<Split>(partView ? "part" : "together");
  // svelte-ignore state_referenced_locally
  let picked = $state.raw<ReadonlySet<string>>(new Set(shownIds.filter((id) => !song.tracks.find((tr) => tr.id === id)?.mute)));
  let hideRests = $state(prefs.hideRests);
  let withMarks = $state(true);
  /** 보기 정리: 화면의 설정에서 시작하고, 여기서 바꿔도 화면은 그대로다 */
  let tidy = $state<TidyPrefs>({ ...tidyPrefs });
  $effect(() => savePrintPrefs({ size, colored, hideRests }));

  const info = $derived(songInfoOf(song.meta));
  // svelte-ignore state_referenced_locally
  let title = $state(info.title);
  // svelte-ignore state_referenced_locally
  let author = $state(info.author);
  function applyInfo() {
    oninfo({ ...info, title, author });
  }

  let vf = $state.raw<VexFlowModule | undefined>(undefined);
  let failed = $state(false);
  loadVexFlow().then(
    (m) => (vf = m),
    () => (failed = true),
  );

  // ── 인쇄할 것 ──
  const nameOf = (g: ScoreGroup) => {
    const player = song.players.find((p) => p.id === g.playerId);
    const instruments = [...new Set(g.trackIds.map((id) => instrumentName(trackInstrument(song, song.tracks.find((tr) => tr.id === id)!).canonical)))].join(", ");
    return player && player.name !== "" && player.name !== instruments ? `${player.name} · ${instruments}` : instruments;
  };
  const scoreName = (g: ScoreGroup) => `${t("ui.scoreN", { n: g.number })} · ${nameOf(g)}`;
  const tuningText = (playerId: string) => {
    const tuning = tuningOf(playerId);
    const name = tuning.tuning === CUSTOM_TUNING ? stringsLabel(tuningStrings(tuning)) : t(TUNINGS[tuning.tuning].key);
    return tuning.capo > 0 ? `${name} · ${t("ui.capoN", { n: tuning.capo })}` : name;
  };
  const used = $derived(groups.map((g) => ({ g, ids: g.trackIds.filter((id) => picked.has(id)) })).filter((x) => x.ids.length > 0));
  /** 파트마다 인쇄할 것 (음이 없는 파트는 뺀다). 드럼보로 모아 보면 타악기는 악보가 달라도 한 파트다. 타브만 인쇄하면 드럼보가 없어 악보대로 */
  const printParts = $derived(
    scoreParts(song, { trackIds: song.tracks.filter((tr) => picked.has(tr.id)).map((tr) => tr.id), drums: drumStaffOn() && kind !== "tab" }).filter((p) => p.trackIds.some((id) => song.tracks.find((tr) => tr.id === id)!.notes.length > 0)),
  );
  /** 한 단에 모을 현악기가 있는 파트 */
  const stringParts = $derived(kind !== "tab" && printParts.some((p) => p.trackIds.length > 1 && mergesOnStaff(p.canonical)));
  const splits = $derived<Split[]>(["together", ...(used.length > 1 ? (["score"] as const) : []), ...(printParts.length > 1 || stringParts ? (["part"] as const) : [])]);
  /** 고른 트랙이 바뀌어 없어진 방법이면 모아서 */
  const splitNow = $derived<Split>(splits.includes(split) ? split : "together");
  const SPLIT_LABEL = { together: "ui.printTogether", score: "ui.printSeparate", part: "ui.printParts" } as const;
  const scores = $derived.by((): PrintScore[] => {
    const lines = (list: typeof used): string[] => {
      const names = [...new Set(list.map((x) => nameOf(x.g)))].join(" / ");
      if (kind === "staff") return [names];
      const tunings = [...new Set(list.map((x) => tuningText(x.g.playerId)))];
      return [names, tunings.join(" / ")];
    };
    if (splitNow === "part") {
      return printParts.map((p) => {
        const g = groups.find((x) => x.playerId === p.playerId)!;
        // 쪽마다 누구 몫인지 알 수 있게 "악보 번호 · 악기". 드럼보는 악보가 섞이므로 이름만
        const name = p.drums && p.trackIds.length > 1 ? t("ui.staffDrums") : `${t("ui.scoreN", { n: g.number })} · ${instrumentName(p.canonical)}`;
        return { trackIds: p.trackIds, name, lines: kind === "staff" ? [name] : [name, tuningText(p.playerId)] };
      });
    }
    if (splitNow === "score") return used.map((x) => ({ trackIds: x.ids, lines: lines([x]) }));
    // 트랙 순서는 보기와 같게 곡의 순서로
    const ids = song.tracks.filter((tr) => picked.has(tr.id)).map((tr) => tr.id);
    return ids.length > 0 ? [{ trackIds: ids, lines: lines(used) }] : [];
  });
  const chords = $derived(withChords ? chordLabels(songChordNames(song), { sevenths: chordRowPrefs.sevenths, weak: chordRowPrefs.weak }) : undefined);
  const symbols = $derived(noteSymbolsOn() ? symbolsOf(song) : undefined);
  const plan = $derived(
    planPrint({
      song,
      profile,
      scores,
      title: info.title,
      author: info.author,
      kind,
      size,
      chords,
      colors: colored ? colors : undefined,
      tuningOf,
      pedals: pedalMarks(song),
      symbols,
      parts,
      drums: drumRow(),
      style: { ...staffStyle({ oneStaff: splitNow === "part", sounding: kind !== "tab" }), tidy: kind === "tab" ? undefined : tidyRule(tidy) },
      rehearsals: withMarks,
      hideRests,
      note: (done) => t(done.gaps > 0 ? (done.overlaps > 0 ? "ui.printTidied" : "ui.printTidiedGap") : "ui.printTidiedOverlap"),
    }),
  );
  const hasMarks = $derived(barRehearsals(song.markers, plan.bars).size > 0);
  // 줄바꿈: 마디 번호는 화면의 마디 번호와 같다
  const barNumber = (i: number) => barAt(song.timeSig, plan.bars[i]!.start);
  const breaks = $derived([...barBreaks(song.markers, plan.bars)].map(([i, kind]) => ({ at: plan.bars[i]!.start, bar: barNumber(i), name: t(kind === "page" ? "ui.printBreakPage" : "ui.printBreakLine") })));
  let breakBar = $state<number | null>(null);
  const breakAt = $derived(breakBar === null ? undefined : plan.bars.find((b, i) => i > 0 && barNumber(i) === breakBar)?.start);
  function addBreak(kind: PrintBreak) {
    if (breakAt) onbreak(breakAt, kind);
  }
  const summary = $derived(t("ui.printSummary", { pages: plan.pageCount, bars: plan.bars.length, lines: plan.perPage }));

  function pick(ids: readonly string[], on: boolean) {
    const next = new Set(picked);
    for (const id of ids) if (on) next.add(id);
      else next.delete(id);
    picked = next;
  }
  /** 폰의 악보 선택 칸: "all", 악보 번호, 트랙을 골라 둔 상태면 "some" */
  const phoneScore = $derived.by(() => {
    if (groups.length > 1 && song.tracks.every((tr) => picked.has(tr.id))) return "all";
    const only = groups.find((g) => g.trackIds.length === picked.size && g.trackIds.every((id) => picked.has(id)));
    return only ? String(only.number) : "some";
  });
  function pickScore(value: string) {
    const g = groups.find((x) => String(x.number) === value);
    if (g) picked = new Set(g.trackIds);
    else if (value === "all") picked = new Set(song.tracks.map((tr) => tr.id));
  }

  // ── 미리 보기 ──
  let page = $state(0);
  let width = $state(0);
  let height = $state(0);
  let sheets: HTMLDivElement = $state(undefined as unknown as HTMLDivElement);
  let narrow = $state(false);
  onMount(() => {
    dialog.showModal();
    const wide = matchMedia("(max-width: 700px)");
    const follow = () => (narrow = wide.matches);
    follow();
    wide.addEventListener("change", follow);
    return () => wide.removeEventListener("change", follow);
  });
  const PAGE_W = (210 * 96) / 25.4;
  const PAGE_H = (296.5 * 96) / 25.4;
  const GAP = 16;
  const perView = $derived(narrow ? 1 : 2);
  const zoom = $derived(Math.max(0.1, Math.min((width - GAP * (perView - 1)) / perView / PAGE_W, height / PAGE_H)));
  const first = $derived(Math.max(0, Math.min(page - (page % perView), plan.pageCount - 1 - ((plan.pageCount - 1) % perView))));
  const last = $derived(Math.min(plan.pageCount, first + perView));
  $effect(() => {
    void fonts.loaded;
    void i18n.locale;
    const [m, p, a, b] = [vf, plan, first, last];
    if (!m || !sheets) return;
    untrack(() => {
      const font = printFont();
      sheets.replaceChildren();
      for (let k = a; k < b; k++) {
        const frame = document.createElement("div");
        frame.className = "print-frame";
        frame.append(printPage(m, p, k, font));
        sheets.append(frame);
      }
    });
  });
  // 설정을 바꾸면 앞서 인쇄하려고 만든 쪽은 버린다
  $effect(() => {
    void plan;
    untrack(clearPrint);
  });

  // ── 인쇄 ──
  let progress = $state<number | undefined>(undefined);
  let stop = false;
  const ready = $derived(!!vf && plan.pageCount > 0 && progress === undefined);
  async function print() {
    // 방금 고친 제목이 쪽에 들어가고, 앞서 만든 쪽을 버리는 일이 새로 만드는 쪽을 지우지 않게 먼저 기다린다
    await tick();
    if (!vf || !ready) return;
    stop = false;
    progress = 0;
    try {
      await printAll(vf, plan, (n) => (progress = n), () => stop);
    } finally {
      progress = undefined;
    }
  }
  onDestroy(() => {
    stop = true;
    clearPrint();
    removePaper();
  });
  function onkeydown(e: KeyboardEvent) {
    // 창 안에서 한 번 더 누르면 인쇄한다 (브라우저의 화면 인쇄가 열리지 않게)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === "KeyP") {
      e.preventDefault();
      e.stopPropagation();
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      void print();
    }
  }
</script>

<dialog bind:this={dialog} class="print-dialog" aria-labelledby="print-dialog-title" {onkeydown} {onclose}>
  <header>
    <h2 id="print-dialog-title">{t("ui.print")} <small class="lab">{t("ui.labBadge")}</small></h2>
  </header>
  <div class="body">
    <div class="settings">
      <section>
        <h3>{t("ui.printWhat")}</h3>
        <div class="seg" role="group" aria-label={t("ui.printWhat")}>
          {#each PRINT_KINDS as k (k)}<button class:on={kind === k} aria-pressed={kind === k} onclick={() => (kind = k)}>{t(KIND_LABEL[k])}</button>{/each}
        </div>
        <label class="check"><input type="checkbox" bind:checked={withChords} /> {t("ui.printChords")}</label>
        <label class="check"><input type="checkbox" bind:checked={colored} /> {t("ui.printColored")}</label>
        {#if kind !== "tab"}
          <label class="check" title={t("ui.partSoundingHelp")}><input type="checkbox" checked={partPrefs.sounding} onchange={(e) => setPartPref("sounding", e.currentTarget.checked)} /> {t("ui.partSoundingShort")}</label>
        {/if}
        {#if hasMarks}
          <label class="check" title={t("ui.printRehearsalsHelp")}><input type="checkbox" bind:checked={withMarks} /> {t("ui.printRehearsals")}</label>
        {/if}
        <label class="check" class:off={!plan.canHide} title={t("ui.printHideRestsHelp")}><input type="checkbox" bind:checked={hideRests} disabled={!plan.canHide} /> {t("ui.printHideRests")}</label>
        {#if kind !== "tab"}
          <label class="check" title={t("ui.tidyGapHelp")}><input type="checkbox" bind:checked={tidy.gap} /> {t("ui.tidyGap")}</label>
          {#if tidy.gap}
            <span class="seg sub" role="group" aria-label={t("ui.tidyGap")}>
              {#each TIDY_LIMITS as n (n)}<button class:on={tidy.limit === n} aria-pressed={tidy.limit === n} onclick={() => (tidy.limit = n satisfies TidyLimit)}>{t(n === 16 ? "ui.tidyLimit16" : "ui.tidyLimit8")}</button>{/each}
            </span>
          {/if}
          <label class="check" title={t("ui.tidyOverlapHelp")}><input type="checkbox" bind:checked={tidy.overlap} /> {t("ui.tidyOverlap")}</label>
        {/if}
      </section>
      <section>
        <h3>{t("ui.printTracks")}</h3>
        {#if narrow}
          <select aria-label={t("ui.printTracks")} value={phoneScore} onchange={(e) => pickScore(e.currentTarget.value)}>
            {#if phoneScore === "some"}<option value="some">{t("ui.printSome", { n: picked.size })}</option>{/if}
            {#if groups.length > 1}<option value="all">{t("ui.printAllScores")}</option>{/if}
            {#each groups as g (g.number)}<option value={String(g.number)}>{scoreName(g)} ({t("ui.printTrackCount", { n: g.trackIds.length })})</option>{/each}
          </select>
        {:else}
          <div class="tracks">
            {#each groups as g (g.number)}
              {@const n = g.trackIds.filter((id) => picked.has(id)).length}
              <label class="score">
                <input type="checkbox" checked={n === g.trackIds.length} indeterminate={n > 0 && n < g.trackIds.length} onchange={(e) => pick(g.trackIds, e.currentTarget.checked)} />
                <span>{scoreName(g)}</span>
              </label>
              {#each g.trackIds as id (id)}
                <label class="track">
                  <input type="checkbox" checked={picked.has(id)} onchange={(e) => pick([id], e.currentTarget.checked)} />
                  <i style:background={colors.get(id)}></i>
                  <span>{song.tracks.find((tr) => tr.id === id)?.name}</span>
                </label>
              {/each}
            {/each}
          </div>
        {/if}
        {#if splits.length > 1}
          {#each splits as s (s)}
            <label class="check"><input type="radio" name="print-split" checked={splitNow === s} onchange={() => (split = s)} /> {t(SPLIT_LABEL[s])}</label>
          {/each}
          {#if splitNow === "part" && stringParts}
            <label class="check sub" title={t("ui.partOneStaffHelp")}><input type="checkbox" checked={partPrefs.oneStaff} onchange={(e) => setPartPref("oneStaff", e.currentTarget.checked)} /> {t("ui.partOneStaffShort")}</label>
          {/if}
        {/if}
      </section>
      <section>
        <h3>{t("ui.printHeader")}</h3>
        <label class="field"><span>{t("ui.songInfoName")}</span><input type="text" bind:value={title} onchange={applyInfo} /></label>
        <label class="field"><span>{t("ui.songInfoAuthor")}</span><input type="text" bind:value={author} onchange={applyInfo} /></label>
        <p class="muted">{t("ui.printHeaderHelp")}</p>
      </section>
      <section>
        <h3>{t("ui.printPaper")}</h3>
        <div class="field"><span>{t("ui.printPaperSize")}</span><span>{t("ui.printA4")}</span></div>
        <div class="field">
          <span>{t("ui.printNoteSize")}</span>
          <span class="seg" role="group" aria-label={t("ui.printNoteSize")}>
            {#each NOTE_SIZES as s (s)}<button class:on={size === s} aria-pressed={size === s} onclick={() => (size = s)}>{t(SIZE_LABEL[s])}</button>{/each}
          </span>
        </div>
      </section>
      <section>
        <h3>{t("ui.printBreaks")}</h3>
        <div class="break">
          <input type="number" min="2" step="1" aria-label={t("ui.printBreakBar")} title={t("ui.printBreakBar")} placeholder={t("ui.printBreakBar")} bind:value={breakBar} />
          <button disabled={!breakAt} onclick={() => addBreak("line")}>{t("ui.printBreakLine")}</button>
          <button disabled={!breakAt} onclick={() => addBreak("page")}>{t("ui.printBreakPage")}</button>
        </div>
        {#if breaks.length > 0}
          <ul class="breaks" aria-label={t("ui.printBreaks")}>
            {#each breaks as b (b.bar)}
              <li>
                <span>{t("ui.printBreakItem", { bar: b.bar })} · {b.name}</span>
                <button aria-label={t("ui.printBreakRemove", { bar: b.bar, name: b.name })} title={t("ui.printBreakRemove", { bar: b.bar, name: b.name })} onclick={() => onbreak(b.at, undefined)}>×</button>
              </li>
            {/each}
          </ul>
          <button class="fix" onclick={onclearbreaks}>{t("ui.printBreakClear")}</button>
        {/if}
        <p class="muted">{t("ui.printBreaksHelp")}</p>
      </section>
      <section class="summary" aria-live="polite">
        {#if plan.empty}
          <p class="msg-warn">{t("ui.printEmpty")}</p>
        {:else if plan.tooTall}
          <p class="msg-warn">{t("ui.printTooTall")}</p>
          {#if splitNow !== "part" && splits.includes("part")}<button class="fix" onclick={() => (split = "part")}>{t("ui.printPartsNow")}</button>{/if}
        {:else}
          <p><b>{summary}</b></p>
          <p class="muted">{t("ui.printPdfHelp")}</p>
          {#if plan.approx > 0}<p class="msg-warn">{t("ui.printApprox", { n: plan.approx })}</p>{/if}
          {#if plan.tidied.gaps + plan.tidied.overlaps > 0}<p class="muted">{t("ui.printTidiedN", { n: plan.tidied.gaps + plan.tidied.overlaps })}</p>{/if}
          {#if plan.hidden > 0}<p class="msg-warn">{t("ui.printHidden", { n: plan.hidden })}</p>{/if}
          {#if plan.missing > 0}<p class="msg-warn">{t("ui.printMissing", { n: plan.missing })}</p>{/if}
          {#if plan.pageCount > MANY_PAGES}<p class="msg-warn">{t("ui.printMany")}</p>{/if}
        {/if}
      </section>
    </div>
    <div class="preview" role="group" aria-label={t("ui.printPreview")}>
      <div class="pager">
        <b>{t("ui.printPreview")}</b>
        {#if plan.pageCount > 0}<span class="at">{t("ui.printPageOf", { n: last > first + 1 ? `${first + 1}, ${last}` : first + 1, total: plan.pageCount })}</span>{/if}
        <span class="spacer"></span>
        <button aria-label={t("ui.printPrev")} title={t("ui.printPrev")} disabled={first === 0} onclick={() => (page = first - perView)}>◀</button>
        <button aria-label={t("ui.printNext")} title={t("ui.printNext")} disabled={last >= plan.pageCount} onclick={() => (page = first + perView)}>▶</button>
      </div>
      <div class="room" bind:clientWidth={width} bind:clientHeight={height}>
        {#if failed}<p>{t("ui.printFailed")}</p>{/if}
        <div class="sheets" bind:this={sheets} style:--page-zoom={zoom}></div>
      </div>
    </div>
  </div>
  <div class="actions">
    {#if progress !== undefined}
      <span role="status">{t("ui.printPreparing", { n: progress, total: plan.pageCount })}</span>
      <span class="spacer"></span>
      <button onclick={() => (stop = true)}>{t("ui.cancel")}</button>
    {:else}
      <button class="link" onclick={onmusicxml}>{t("ui.printMusicXml")}</button>
      <span class="spacer"></span>
      <button onclick={() => dialog.close()}>{t("ui.close")}</button>
      <button class="primary" disabled={!ready} onclick={() => void print()}>{t("ui.printMenu")}</button>
    {/if}
  </div>
</dialog>

<style>
  .print-dialog {
    width: min(1180px, calc(100vw - 32px));
    max-width: none;
    height: min(860px, calc(100dvh - 24px));
    max-height: none;
    padding: 0;
    overflow: hidden;
    flex-direction: column;
    word-break: keep-all;
  }
  .print-dialog[open] {
    display: flex;
  }
  header {
    flex: none;
    padding: 14px 20px 10px;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
  }
  .lab {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-caption);
    font-weight: 600;
    white-space: nowrap;
  }
  h3 {
    margin: 0;
    font-size: var(--size-body);
    font-weight: 600;
  }
  p {
    margin: 0;
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  .settings {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 16px;
    box-sizing: border-box;
    width: 360px;
    padding: 14px 20px;
    overflow-y: auto;
  }
  section {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
  section > .seg {
    align-self: flex-start;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .check.sub {
    padding-left: 24px;
  }
  .check.off {
    opacity: 0.55;
  }
  section > .seg.sub {
    margin-left: 24px;
  }
  .break {
    display: flex;
    gap: 8px;
  }
  .break input {
    flex: 1;
    min-width: 0;
  }
  .break button {
    flex: none;
  }
  .breaks {
    max-height: 132px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .breaks li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 4px 2px 10px;
  }
  .breaks li + li {
    border-top: 1px solid var(--line);
  }
  .fix {
    align-self: flex-start;
  }
  .tracks {
    max-height: 240px;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .tracks label {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
  }
  .tracks label + label {
    border-top: 1px solid var(--line);
  }
  .tracks span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .score {
    background: var(--bg-raised);
    font-weight: 600;
  }
  .tracks .track {
    padding-left: 24px;
  }
  .track i {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .field {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr);
    align-items: center;
    gap: 8px;
  }
  .field input {
    width: 100%;
    box-sizing: border-box;
  }
  .summary {
    gap: 4px;
    padding: 10px 12px;
    border-radius: var(--radius-card);
    background: var(--bg-raised);
  }
  .preview {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 16px 16px;
    border-left: 1px solid var(--line);
    background: color-mix(in srgb, var(--text) 18%, var(--bg));
  }
  .pager {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .spacer {
    flex: 1;
  }
  .room {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .sheets {
    display: flex;
    justify-content: center;
    gap: 16Px;
  }
  .sheets :global(.print-frame) {
    flex: none;
    width: calc(210mm * var(--page-zoom));
    height: calc(296.5mm * var(--page-zoom));
    overflow: hidden;
    box-shadow: var(--shadow-popup);
  }
  .sheets :global(.print-page) {
    transform: scale(var(--page-zoom));
    transform-origin: 0 0;
  }
  .actions {
    flex: none;
    margin: 0;
    padding: 12px 20px;
    border-top: 1px solid var(--line);
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text);
    text-align: left;
  }
  @media (max-width: 700px) {
    .print-dialog {
      width: 100vw;
      height: 100dvh;
      margin: 0;
      border: 0;
      border-radius: 0;
    }
    .body {
      flex-direction: column;
    }
    /* 설정을 고르는 동안에도 미리 보기가 보이게 위에 붙여 둔다 */
    .preview {
      flex: none;
      order: -1;
      box-sizing: border-box;
      height: 44dvh;
      border-left: 0;
    }
    .settings {
      flex: 1;
      min-height: 0;
      width: auto;
    }
    .actions {
      flex-wrap: wrap;
    }
    .link {
      flex: 1 0 100%;
    }
  }
</style>
