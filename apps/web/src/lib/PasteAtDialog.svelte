<script lang="ts">
  import { add, barAt, cmp, isSoloInstrument, maxChordsOf, songProfile, trackInstrument, type GameProfile, type Song, type Track } from "@mmlce/core";
  import { autoMapTracks, barsSpan, gameCharCounts, limitOf, pasteDefaults, planPasteAt, trackLimits as slotLimits, widestLimit, type PasteAtOptions, type PasteProblem, type PasteResult, type PasteTarget } from "@mmlce/mml";
  import DialogFrame from "./DialogFrame.svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import type { LoopSpan } from "./loopTranscribe";

  interface Props {
    /** 지금 열린 곡 */
    song: Song;
    profile: GameProfile;
    /** 지금 곡 파일 이름 (같은 파일을 원본으로 고르면 알린다) */
    fileName: string;
    /** 파일 고르기 창에 보일 확장자 */
    accept: string;
    /** 붙일 마디 처음 값 (마디 눈금에서 열었을 때). 없으면 마지막 음이 끝난 다음 마디 */
    initialBar?: number | undefined;
    /** 커서가 있는 마디 ("커서 마디" 단추). 없으면 단추를 숨긴다 */
    cursorBar?: number | undefined;
    /** 처음 채워 둘 원본 (MML@ 붙여넣기 창에서 넘겨받은 곡) */
    initialSource?: { readonly song: Song; readonly name: string } | undefined;
    /**
     * 줄인 모양 (반복 구간에 넣기): 원본·자리·방법이 이미 정해져 있어 트랙 맞추기와 바뀌는 음 수만 보인다.
     * initialSource의 구간을 같은 자리에 덮어쓰고 템포와 마커는 가져오지 않는다. targets: 트랙마다 처음 고를 곳
     */
    preset?: (LoopSpan & { readonly label: string; readonly targets: ReadonlyMap<string, PasteTarget> }) | undefined;
    /** 고른 파일을 곡으로 읽는다 (지금 열기와 같은 읽기). 못 읽으면 던진다 */
    readFile: (file: File) => Promise<Song>;
    /** MML@ 글을 곡으로 읽는다. MML@ 글이 아니면 undefined */
    readText: (text: string) => Song | undefined;
    /** 붙인다. 붙였으면 undefined, 못 붙였으면 까닭 */
    onapply: (source: Song, options: PasteAtOptions) => Promise<string | undefined>;
    onclose: () => void;
  }

  let { song, profile, fileName, accept, initialBar, cursorBar, initialSource, preset, readFile, readText, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let fileInput = $state<HTMLInputElement>();
  // svelte-ignore state_referenced_locally
  let source = $state.raw<{ song: Song; name: string } | undefined>(initialSource);
  let text = $state("");
  let readError = $state("");
  /** 마디 칸 (원본을 고르면 처음 값으로 다시 채운다) */
  let atBar = $state(1);
  let fromBar = $state(1);
  let toBar = $state(1);
  /** 사용자가 고른 방법 (고르기 전에는 곡을 보고 정한다) */
  let modeChoice = $state<"overwrite" | "insert" | undefined>(undefined);
  // svelte-ignore state_referenced_locally
  let tempo = $state(!preset);
  // svelte-ignore state_referenced_locally
  let markers = $state(!preset);
  /** 트랙 맞춤에서 사용자가 바꾼 줄 (원본 트랙 id → 고른 값) */
  let overrides = $state<Record<string, string>>({});
  let applyError = $state("");

  function fill(next: { song: Song; name: string }, keepAt: boolean) {
    source = next;
    const d = pasteDefaults(song, next.song);
    if (!keepAt) atBar = initialBar ?? d.atBar;
    fromBar = d.fromBar ?? 1;
    toBar = d.toBar ?? 1;
    overrides = {};
    applyError = "";
  }

  // svelte-ignore state_referenced_locally
  atBar = initialBar ?? pasteDefaults(song, initialSource?.song ?? song).atBar;
  // svelte-ignore state_referenced_locally
  if (initialSource) fill(initialSource, false);

  $effect(() => {
    dialog.showModal();
  });

  async function pickFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    readError = "";
    try {
      fill({ song: await readFile(file), name: file.name }, source !== undefined);
    } catch {
      readError = t("ui.pasteAtReadFailed", { name: file.name });
    }
  }

  function takeText() {
    readError = "";
    const read = readText(text);
    if (!read) readError = t("ui.pasteAtTextInvalid");
    else fill({ song: read, name: "MML@" }, source !== undefined);
  }

  const goodBar = (n: number) => Number.isSafeInteger(n) && n >= 1;
  const span = $derived.by(() => {
    if (preset) return { at: preset.from, from: preset.from, to: preset.to };
    if (!source || !goodBar(atBar) || !goodBar(fromBar) || !goodBar(toBar)) return undefined;
    const [at] = barsSpan(song.timeSig, atBar, atBar);
    const [from, to] = barsSpan(source.song.timeSig, fromBar, toBar);
    return { at, from, to };
  });
  const auto = $derived(preset ? preset.targets : source && span ? autoMapTracks(song, source.song, span.from, span.to) : new Map<string, PasteTarget>());
  const keyOf = (target: PasteTarget) =>
    target.kind === "track" ? `track:${target.trackId}` : target.kind === "newTrack" ? `new:${target.playerId}` : target.kind === "newScore" ? "score" : "skip";
  function targetOf(key: string): PasteTarget {
    if (key.startsWith("track:")) return { kind: "track", trackId: key.slice(6) };
    if (key.startsWith("new:")) return { kind: "newTrack", playerId: key.slice(4) };
    return key === "score" ? { kind: "newScore" } : { kind: "skip" };
  }
  const map = $derived(
    new Map(
      (source?.song.tracks ?? []).map((tr) => [tr.id, overrides[tr.id] !== undefined ? targetOf(overrides[tr.id]!) : (auto.get(tr.id) ?? { kind: "skip" as const })]),
    ),
  );

  /** 붙일 자리 뒤로 울리는 음 수 */
  const after = $derived(span ? song.tracks.reduce((sum, tr) => sum + tr.notes.filter((n) => cmp(add(n.start, n.dur), span.at) > 0).length, 0) : 0);
  const mode = $derived(preset ? "overwrite" : modeChoice ?? (after > 0 ? "insert" : "overwrite"));

  function plan(m: "overwrite" | "insert"): PasteResult | undefined {
    if (!source || !span) return undefined;
    return planPasteAt(song, source.song, { ...span, mode: m, map, tempo, markers });
  }
  const result = $derived(plan(mode));
  /** 뒤에 음이 있을 때 두 방법의 결과를 나란히 보인다 */
  const other = $derived(after > 0 && !preset ? plan(mode === "insert" ? "overwrite" : "insert") : undefined);
  const insertResult = $derived(mode === "insert" ? result : other);
  const overwriteResult = $derived(mode === "overwrite" ? result : other);

  const PROBLEM: Record<PasteProblem, Parameters<typeof t>[0]> = {
    "bad-range": "ui.pasteAtBadRange",
    "no-notes": "ui.pasteAtNoNotes",
    "duplicate-target": "ui.pasteAtDuplicate",
    "missing-target": "ui.pasteAtMissing",
    "solo-score": "ui.pasteAtSolo",
    "length-lost": "ui.pasteAtLengthLost",
    range: "ui.rangeEdit",
    "check-failed": "ui.pasteAtCheckFailed",
  };

  /** 원본 트랙 줄의 음 수·평균 v */
  function rowInfo(tr: Track) {
    if (!span) return { count: 0, vol: 0 };
    const picked = tr.notes.filter((n) => cmp(n.start, span.from) >= 0 && cmp(n.start, span.to) < 0);
    const vol = picked.length ? Math.round((picked.reduce((s, n) => s + n.vol, 0) / picked.length) * 10) / 10 : 0;
    return { count: picked.length, vol };
  }
  function avgVol(tr: Track): number | undefined {
    if (tr.notes.length === 0) return undefined;
    return Math.round((tr.notes.reduce((s, n) => s + n.vol, 0) / tr.notes.length) * 10) / 10;
  }
  const scoreName = (playerId: string) => song.players.find((p) => p.id === playerId)?.name ?? playerId;
  /** 고를 수 있는 곳 (오르골·축음기 악보에 다른 악기 새 트랙은 흐리게) */
  function choices(tr: Track) {
    const sound = trackInstrument(source!.song, tr).canonical;
    return [
      ...song.tracks.map((x) => ({ key: `track:${x.id}`, label: `${scoreName(x.playerId)} / ${x.name}`, disabled: false })),
      ...song.players.map((p) => ({
        key: `new:${p.id}`,
        label: t("ui.pasteAtNewTrackIn", { score: p.name }),
        disabled: isSoloInstrument(profile, p.instrument.canonical) && sound !== p.instrument.canonical,
      })),
      { key: "score", label: t("ui.pasteAtNewScore"), disabled: false },
      { key: "skip", label: t("ui.pasteAtSkip"), disabled: false },
    ];
  }
  /** 이 곡 트랙에 맞췄는데 악기가 다르면 그 두 악기 */
  function instrumentGap(tr: Track, target: PasteTarget): { source: string; here: string } | undefined {
    if (target.kind !== "track") return undefined;
    const here = song.tracks.find((x) => x.id === target.trackId);
    if (!here) return undefined;
    const a = trackInstrument(source!.song, tr).canonical;
    const b = trackInstrument(song, here).canonical;
    return a === b ? undefined : { source: instrumentName(a), here: instrumentName(b) };
  }

  /** 붙인 뒤 악보마다 트랙 수가 한도를 넘는 곳 */
  const trackLimits = $derived.by(() => {
    if (!result?.ok) return [];
    const after = result.song;
    return after.players
      .map((p) => ({ p, count: after.tracks.filter((x) => x.playerId === p.id).length, before: song.tracks.filter((x) => x.playerId === p.id).length, max: maxChordsOf(profile, p.instrument.canonical) }))
      .filter((x) => x.count > x.max && x.count > x.before)
      .map((x) => ({ score: x.p.name, count: x.count, max: x.max }));
  });

  // 글자 수는 곡이 크면 느릴 수 있어 값이 바뀐 뒤 잠깐 기다렸다 센다
  let chars = $state.raw<{ track: string; count: number; max: number }[] | undefined>([]);
  $effect(() => {
    const r = result;
    chars = undefined;
    if (!r?.ok) {
      chars = [];
      return;
    }
    const timer = setTimeout(() => {
      const instrumentOf = (id: string) => r.song.players.find((p) => p.id === id)?.instrument.canonical;
      const counts = gameCharCounts(r.song, (id) => maxChordsOf(profile, instrumentOf(id)), profile.maxChordsPerPlayer, widestLimit(profile));
      const was = gameCharCounts(song, (id) => maxChordsOf(profile, song.players.find((p) => p.id === id)?.instrument.canonical), profile.maxChordsPerPlayer, widestLimit(profile));
      // 한도는 트랙이 붙는 게임 자리의 한도 (자리마다 한도가 다른 게임이 있다)
      const limits = slotLimits(r.song, profile);
      chars = [...counts]
        .filter(([id, count]) => count > limitOf(limits, id, profile) && count > (was.get(id) ?? 0))
        .map(([id, count]) => ({ track: r.song.tracks.find((x) => x.id === id)?.name ?? id, count, max: limitOf(limits, id, profile) }));
    }, 300);
    return () => clearTimeout(timer);
  });

  const deleting = $derived(result?.ok && mode === "overwrite" ? result.stats.removed + result.stats.cut : 0);
  const sameFile = $derived(!!source && !!fileName && source.name === fileName);
  const skippedBars = $derived(source ? Math.max(0, fromBar - 1) : 0);
  const sourceBars = $derived.by(() => {
    if (!source) return 0;
    let last = 0;
    for (const tr of source.song.tracks) for (const n of tr.notes) last = Math.max(last, barAt(source.song.timeSig, n.start));
    return last;
  });

  async function apply() {
    if (!source || !span || !result?.ok) return;
    const why = await onapply(source.song, { ...span, mode, map, tempo, markers });
    if (why) applyError = why;
    else dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
<DialogFrame>
{#snippet head()}
  <h2>{t(preset ? "ui.loopInsertTitle" : "ui.labPasteAt")}</h2>
{/snippet}
  {#if preset}
    <p class="muted">{t("ui.loopInsertHelp", { range: preset.label })}</p>
  {:else}
    <div class="row">
      <button onclick={() => fileInput?.click()}>{t("ui.pasteAtPickFile")}</button>
      <input bind:this={fileInput} type="file" {accept} hidden onchange={pickFile} />
      {#if source}<span class="muted">{t("ui.pasteAtSourceName", { name: source.name })}</span>{/if}
    </div>
    <details>
      <summary>{t("ui.pasteAtText")}</summary>
      <textarea rows="3" bind:value={text} placeholder="MML@...;" aria-label={t("ui.pasteAtText")}></textarea>
      <div class="row"><button disabled={!text.trim()} onclick={takeText}>{t("ui.pasteAtReadText")}</button></div>
    </details>
    {#if readError}<p class="msg-error">{readError}</p>{/if}
    {#if sameFile}<p class="muted small">{t("ui.pasteAtSameFile")}</p>{/if}
  {/if}

  {#if source}
    {#if !preset}
      <div class="row">
        <label>{t("ui.pasteAtHere")} <input class="bar" type="number" min="1" step="1" bind:value={atBar} /></label>
        {#if cursorBar !== undefined}<button onclick={() => (atBar = cursorBar)}>{t("ui.pasteAtCursorBar")}</button>{/if}
      </div>
      <div class="row">
        <label>{t("ui.pasteAtFrom")} <input class="bar" type="number" min="1" step="1" bind:value={fromBar} /></label>
        <label>{t("ui.pasteAtTo")} <input class="bar" type="number" min="1" step="1" bind:value={toBar} /></label>
        <span class="muted small">{t("ui.pasteAtSourceBars", { count: sourceBars })}</span>
      </div>
      {#if skippedBars > 0}<p class="muted small">{t("ui.pasteAtSkippedBars", { count: skippedBars })}</p>{/if}
    {/if}

    <h3>{t("ui.pasteAtTracks")}</h3>
    <table>
      <tbody>
        {#each source.song.tracks as tr (tr.id)}
          {@const info = rowInfo(tr)}
          {@const target = map.get(tr.id) ?? { kind: "skip" as const }}
          {@const gap = instrumentGap(tr, target)}
          {@const here = target.kind === "track" ? song.tracks.find((x) => x.id === target.trackId) : undefined}
          <tr>
            <td>
              <div>{source.song.players.find((p) => p.id === tr.playerId)?.name ?? ""} / {tr.name}</div>
              <div class="muted small">{t("ui.pasteAtRowNotes", { count: info.count, vol: info.vol })}</div>
            </td>
            <td>
              <select
                value={keyOf(target)}
                aria-label={tr.name}
                onchange={(e) => (overrides = { ...overrides, [tr.id]: (e.currentTarget as HTMLSelectElement).value })}
              >
                {#each choices(tr) as c (c.key)}<option value={c.key} disabled={c.disabled}>{c.label}</option>{/each}
              </select>
              {#if target.kind === "skip" && info.count > 0}<div class="msg-warn small">{t("ui.pasteAtRowSkip", { count: info.count })}</div>{/if}
              {#if gap}<div class="muted small">{t("ui.pasteAtRowInstrument", gap)}</div>{/if}
              {#if here && avgVol(here) !== undefined}<div class="muted small">{t("ui.pasteAtRowHereVol", { vol: avgVol(here)! })}</div>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>

    {#if !preset}
      {#if after > 0 && insertResult?.ok && overwriteResult?.ok}
        <p>{t("ui.pasteAtAsk", { bar: atBar, count: after })}</p>
        <ul class="small">
          <li>{t("ui.pasteAtAskInsert", { count: insertResult.stats.pushed })}</li>
          <li>{t("ui.pasteAtAskOverwrite", { removed: overwriteResult.stats.removed, cut: overwriteResult.stats.cut })}</li>
        </ul>
      {:else if after === 0 && result?.ok && result.stats.afterEvents && mode === "overwrite"}
        <p class="muted small">{t("ui.pasteAtNoNotesAfter", { bar: atBar })}</p>
      {/if}
      <div class="row">
        <label><input type="radio" name="mode" value="insert" checked={mode === "insert"} onchange={() => (modeChoice = "insert")} /> {t("ui.pasteAtInsert")}</label>
        <label><input type="radio" name="mode" value="overwrite" checked={mode === "overwrite"} onchange={() => (modeChoice = "overwrite")} /> {t("ui.pasteAtOverwrite")}</label>
      </div>
      <div class="row">
        <label><input type="checkbox" bind:checked={tempo} /> {t("ui.pasteAtTempo")}</label>
        <label><input type="checkbox" bind:checked={markers} /> {t("ui.pasteAtMarkers")}</label>
      </div>
    {/if}

    {#if result && !result.ok}
      <p class="msg-warn">{t(PROBLEM[result.problem])}</p>
    {:else if result?.ok}
      {@const s = result.stats}
      <p>{t("ui.pasteAtIncoming", { count: s.incoming })}</p>
      {#if s.removed > 0}<p class="msg-warn">{t("ui.pasteAtRemoved", { count: s.removed })}</p>{/if}
      {#if s.cut > 0}<p class="msg-warn">{t("ui.pasteAtCut", { count: s.cut })}</p>{/if}
      {#if s.pushed > 0}<p class="muted">{t("ui.pasteAtPushed", { count: s.pushed })}</p>{/if}
      {#if s.split > 0}<p class="muted">{t("ui.pasteAtSplit", { count: s.split })}</p>{/if}
      {#if s.made > 0}<p class="msg-warn">{t("ui.pasteAtMade", { count: s.made })}</p>{/if}
      {#if s.newTracks > 0}<p class="muted">{t("ui.pasteAtNew", { tracks: s.newTracks, scores: s.newScores })}</p>{/if}
      {#if s.straddle > 0 && !preset}<p class="muted">{t("ui.pasteAtStraddle", { count: s.straddle })}</p>{/if}
      {#if s.skipped > 0}<p class="msg-warn">{t("ui.pasteAtSkipped", { count: s.skipped })}</p>{/if}
      {#if s.clamped > 0}<p class="muted">{t("ui.pasteAtClamped", { count: s.clamped })}</p>{/if}
      {#if s.octaves > 0}<p class="msg-warn">{t("ui.pasteOctaves", { count: s.octaves })}</p>{/if}
      {#if !tempo && s.bpm.source !== undefined && s.bpm.source !== s.bpm.here}<p class="msg-warn">{t("ui.pasteAtTempoOff", { source: s.bpm.source, here: s.bpm.here })}</p>{/if}
      {#if s.offBar && !preset}<p class="msg-warn">{t("ui.pasteAtOffBar")}</p>{/if}
      {#if s.tempoOutside > 0}<p class="msg-warn">{t("ui.pasteAtTempoRange", { count: s.tempoOutside, min: songProfile(song).tempo.min, max: songProfile(song).tempo.max })}</p>{/if}
      {#if s.profileDiffers && !preset}<p class="muted">{t("ui.pasteAtProfile")}</p>{/if}
      {#each trackLimits as x (x.score)}<p class="msg-warn">{t("ui.pasteAtTrackLimit", x)}</p>{/each}
      {#if chars === undefined}
        <p class="muted small">{t("ui.pasteAtCounting")}</p>
      {:else}
        {#each chars as x (x.track)}<p class="msg-warn">{t("ui.pasteAtCharLimit", { track: x.track, count: x.count, max: x.max })}</p>{/each}
      {/if}
    {/if}
  {/if}
  {#if applyError}<p class="msg-error">{applyError}</p>{/if}
{#snippet foot()}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class:primary={deleting === 0} class:danger={deleting > 0} disabled={!result?.ok} onclick={apply}>
      {#if preset}
        {deleting > 0 ? t("ui.loopInsertApplyDelete", { count: deleting }) : t("ui.loopInsertApply")}
      {:else}
        {deleting > 0 ? t("ui.pasteAtApplyDelete", { count: deleting }) : t("ui.pasteAtApply")}
      {/if}
    </button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(620px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
  }
  h2 {
    margin: 0 0 8px;
  }
  h3 {
    margin: 12px 0 4px;
    font-size: var(--size-body);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    flex-wrap: wrap;
    margin: 8px 0;
  }
  input.bar {
    width: 5em;
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  td {
    padding: 4px 6px 4px 0;
    vertical-align: top;
    border-top: 1px solid var(--line);
  }
  select {
    max-width: 100%;
  }
  ul {
    margin: 4px 0;
    padding-left: 1.2em;
  }
  p {
    margin: 4px 0;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: var(--size-label);
  }
</style>
