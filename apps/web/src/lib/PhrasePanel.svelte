<script lang="ts" module>
  import type { Song as PhraseSong } from "@mmlce/core";
  import { readPhrase, type StoredPhrase } from "./phrases";

  /** 악구 글을 푼 곡. 이름을 바꾸거나 다시 연 뒤에도 같은 글이면 다시 풀지 않는다 */
  const opened = new Map<string, { readonly text: string; readonly song: PhraseSong | undefined }>();
  export function phraseSong(p: StoredPhrase): PhraseSong | undefined {
    const was = opened.get(p.id);
    if (was?.text === p.project) return was.song;
    const song = readPhrase(p.project);
    opened.set(p.id, { text: p.project, song });
    return song;
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { barBeatAt, div, meterAt, meterGrid, songProfile, toFloat, trackInstrument, ZERO, type PlayerTab, type Rat, type Song } from "@mmlce/core";
  import { fixedPitch, keyShift, phraseShape, phraseTargets, planPhrase, shiftRange, type PasteTarget, type PhrasePlan } from "@mmlce/mml";
  import { keyNames } from "@mmlce/core";
  import { askText } from "./ask.svelte";
  import { fileAccept } from "./fileAccept";
  import { foldedNotes } from "./foldView";
  import { instrumentName, t } from "./i18n.svelte";
  import type { CanonicalOf } from "./instrumentRange";
  import { loadStored, saveStored } from "./persist";
  import PhraseMini from "./PhraseMini.svelte";
  import { heardRange, phraseChars, phraseMarks, type GoodPlan, type PhraseChars } from "./phrasePanel";
  import { phraseShelf } from "./phrases.svelte";
  import { PHRASE_STORE, putBackPhrase, removePhrase, renamePhrase, sortedPhrases, usePhrase } from "./phrases";
  import type { SpanMarks } from "./similarSpans";
  import { toast } from "./toast.svelte";

  /**
   * 악구 보관함 패널 (실험실 phraseBank). PC에서는 작업 칸 오른쪽, 폰에서는 아래 시트. 떠 있는 동안에도 곡을 고치고 커서를 옮길 수 있고,
   * 그러면 넣을 자리와 표시와 수가 따라 바뀐다. 세 보기의 표시는 onshow로 알리고, 그리는 일은 보기가 한다
   */
  interface Props {
    song: Song;
    /** 폰: 아래 시트 */
    sheet: boolean;
    cursor: Rat;
    activeTrackId: string | undefined;
    /** 타브와 오선보: 보고 있는 악보의 첫 트랙. 여러 트랙짜리 악구는 여기부터 차례로 넣는다 */
    scoreFirst: string | undefined;
    locked: ReadonlySet<string>;
    trackName: (id: string) => string;
    /** 악보의 타브 튜닝 (고르지 않았으면 화면이 쓰는 것) */
    tabOf: (playerId: string) => PlayerTab;
    canonicalOf: CanonicalOf;
    hasReference: boolean;
    appVersion: string;
    /** 처음에 고를 악구 (방금 담은 것) */
    focus: string | undefined;
    /** 듣는 중인 것 (악구 id 또는 "after") */
    listening: string | undefined;
    /** 넣을 수 없는 까닭의 글 */
    problemText: (problem: Exclude<Extract<PhrasePlan, { ok: false }>["problem"], "no-place" | "no-notes">) => string;
    onshow: (shown: { readonly marks: SpanMarks; readonly text: string } | undefined) => void;
    onlisten: (key: string, song: Song, from: Rat, to: Rat) => void;
    onstop: () => void;
    /** make: 그 곡에 지금 고른 대로 넣는 계획 */
    oninsert: (make: (target: Song) => PhrasePlan | undefined) => Promise<boolean>;
    onsave: () => void;
    onexport: (phrase: StoredPhrase) => void;
    onfiles: (files: readonly File[]) => void;
    onerror: (text: string) => void;
    onclose: () => void;
  }
  let { song, sheet, cursor, activeTrackId, scoreFirst, locked, trackName, tabOf, canonicalOf, hasReference, appVersion, focus, listening, problemText, onshow, onlisten, onstop, oninsert, onsave, onexport, onfiles, onerror, onclose }: Props = $props();

  const MODE_KEY = "mmlce.phrase.mode";
  const VOLUME_KEY = "mmlce.phrase.volume";
  const uid = $props.id();

  // ── 목록 ──
  let find = $state("");
  let only = $state("");
  let menuOf = $state<string | undefined>(undefined);
  let input: HTMLInputElement;
  const read = $derived(sortedPhrases(phraseShelf.store.items).map((item) => ({ item, song: phraseSong(item) })));
  const rows = $derived(read.filter((r): r is { item: StoredPhrase; song: Song } => !!r.song));
  const broken = $derived(read.length - rows.length);
  const instruments = $derived([...new Set(rows.map((r) => r.item.info.instrument))].sort((a, b) => (instrumentName(a) < instrumentName(b) ? -1 : 1)));
  const instrument = $derived(instruments.includes(only) ? only : "");
  const shown = $derived.by(() => {
    const words = find.trim().toLowerCase().normalize("NFC");
    return rows.filter((r) => (!instrument || r.item.info.instrument === instrument) && r.item.name.toLowerCase().normalize("NFC").includes(words));
  });

  // ── 고른 악구와 넣을 곳 ──
  let picked = $state<string | undefined>(undefined);
  $effect(() => {
    if (focus) picked = focus;
  });
  let sameBar = $state(false);
  let addTracks = $state(true);
  let mode = $state<"overwrite" | "insert">(loadStored(MODE_KEY, (raw) => (raw === "insert" ? "insert" : "overwrite")));
  let volume = $state<"keep" | "fit">(loadStored(VOLUME_KEY, (raw) => (raw === "fit" ? "fit" : "keep")));
  /** 직접 정한 반음 수. 없으면 조표에서 정한 값 */
  let moved = $state<number | undefined>(undefined);
  let chosen = $state.raw<ReadonlyMap<string, PasteTarget>>(new Map());
  let working = $state(false);

  const phrase = $derived(rows.find((r) => r.item.id === picked));
  const shape = $derived(phrase && phraseShape(phrase.song));
  const offset = $derived(!!shape && shape.first.n > 0);
  const start = $derived(shape && shape.tracks > 1 && scoreFirst ? scoreFirst : activeTrackId);
  const targets = $derived(phrase && start ? phraseTargets(song, phrase.song, start, addTracks, chosen) : undefined);
  const scoreTracks = $derived.by(() => {
    const player = song.tracks.find((x) => x.id === start)?.playerId;
    return song.tracks.filter((x) => x.playerId === player);
  });
  const lead = $derived.by(() => {
    for (const to of targets?.map.values() ?? []) if (to.kind === "track") return song.tracks.find((x) => x.id === to.trackId);
    return undefined;
  });
  const fixed = $derived(!!phrase && fixedPitch(phrase.song, songProfile(song)));
  const range = $derived<readonly [number, number]>(phrase ? shiftRange(phrase.song, songProfile(song)) : [0, 0]);
  const clamp = (n: number) => Math.min(range[1], Math.max(range[0], n));
  const fit = $derived(phrase && !fixed ? keyShift(phrase.song, song, cursor) : undefined);
  const semitones = $derived(fixed ? 0 : clamp(moved ?? fit?.semitones ?? 0));
  const planFor = (target: Song) =>
    phrase && targets
      ? planPhrase(target, phrase.song, { at: cursor, sameBar: sameBar && offset, mode, map: targets.map, semitones, volume, tab: lead ? tabOf(lead.playerId) : undefined })
      : undefined;
  const plan = $derived(planFor(song));
  const good = $derived(plan?.ok ? plan : undefined);
  const lockedNames = $derived([...(targets?.map.values() ?? [])].flatMap((to) => (to.kind === "track" && locked.has(to.trackId) ? [trackName(to.trackId)] : [])).join(", "));
  const place = (at: Rat) => {
    const { bar, beat } = barBeatAt(song.timeSig, at);
    return t("ui.checkPlace", { bar, beat: Number.isInteger(beat) ? beat : beat.toFixed(2).replace(/0+$/, "") });
  };
  const folded = $derived(good ? foldedNotes(songProfile(song), good.song, good.song.tracks.flatMap((x) => {
    const mine = good.incoming.find((i) => i.trackId === x.id);
    return mine ? [{ playerId: x.playerId, notes: mine.notes, ...(x.instrument ? { instrument: x.instrument } : {}) }] : [];
  }), canonicalOf).size : 0);
  const pushed = $derived.by(() => {
    if (!good || mode !== "insert") return 0;
    const n = div(good.stats.length, meterGrid(meterAt(song.timeSig, good.options.at)).measure);
    return Math.round((n.n / n.d) * 100) / 100;
  });
  const meterText = (m: { readonly beats: number; readonly unit: number }) => `${m.beats}/${m.unit}`;
  const major = (fifths: number) => t("ui.keyModeMajorName", { name: keyNames(fifths).major });

  // 글자 수는 곡이 크면 걸려서, 커서를 움직이는 동안에는 세지 않고 멈춘 뒤에 센다
  let counted = $state.raw<{ readonly plan: GoodPlan; readonly chars: readonly PhraseChars[] } | undefined>(undefined);
  $effect(() => {
    const now = good;
    if (!now) return;
    const timer = setTimeout(() => (counted = { plan: now, chars: phraseChars(song, now) }), 120);
    return () => clearTimeout(timer);
  });
  const chars = $derived(counted && counted.plan === good ? counted.chars : undefined);
  const over = $derived(chars?.filter((c) => c.after > c.limit).length ?? 0);

  $effect(() => {
    const next = good && phrase ? { marks: phraseMarks(song, good, lead?.id), text: t("ui.phraseStrip", { name: phrase.item.name, place: place(good.from) }) } : undefined;
    untrack(() => onshow(next));
  });
  $effect(() => () => onshow(undefined));

  function choose(id: string) {
    const next = picked === id ? undefined : id;
    if (listening) onstop();
    picked = next;
    moved = undefined;
    chosen = new Map();
    menuOf = undefined;
  }
  function setTarget(source: string, value: string) {
    const next = new Map(chosen);
    if (value === "new") {
      const player = song.tracks.find((x) => x.id === start)?.playerId;
      if (player) next.set(source, { kind: "newTrack", playerId: player });
    } else next.set(source, value === "skip" ? { kind: "skip" } : { kind: "track", trackId: value });
    chosen = next;
  }
  const targetValue = (to: PasteTarget | undefined) => (to?.kind === "track" ? to.trackId : to?.kind === "newTrack" ? "new" : "skip");
  function hear(item: StoredPhrase, of: Song) {
    if (listening === item.id) return onstop();
    const { first, end } = phraseShape(of);
    onlisten(item.id, of, first, end);
  }
  function hearAfter() {
    if (listening === "after") return onstop();
    if (good) onlisten("after", good.song, ...heardRange(good));
  }
  async function insert() {
    if (!good || !phrase || working || lockedNames) return;
    working = true;
    onstop();
    const id = phrase.item.id;
    try {
      // 쓴 차례만 바뀐다. 저장하지 못해도 넣은 것은 그대로다
      if (await oninsert(planFor)) phraseShelf.change((s) => usePhrase(s, id, Date.now()));
    } finally {
      working = false;
    }
  }
  const keep = (done: boolean) => {
    if (!done) onerror(t("ui.phraseNoStore"));
    return done;
  };
  async function rename(item: StoredPhrase) {
    const name = await askText({ title: t("ui.rename"), label: t("ui.phraseName"), initial: item.name, action: t("ui.rename") });
    if (name) keep(phraseShelf.change((s) => renamePhrase(s, item.id, name, Date.now(), appVersion)));
  }
  function remove(item: StoredPhrase) {
    if (listening === item.id) onstop();
    if (!keep(phraseShelf.change((s) => removePhrase(s, item.id, Date.now())))) return;
    if (picked === item.id) picked = undefined;
    toast({ text: t("ui.phraseRemoved"), action: t("ui.phraseRestore"), run: () => void keep(phraseShelf.change((s) => putBackPhrase(s, item, Date.now()))) });
  }
  const info = (p: StoredPhrase) => [instrumentName(p.info.instrument), t("ui.phraseTracks", { count: p.info.tracks }), p.info.meter.join("/"), t("ui.phraseBars", { count: p.info.bars })].join(" · ");
</script>

<aside class="phrase-panel" class:sheet aria-label={t("ui.labPhraseBank")}>
  <header>
    <strong>{t("ui.labPhraseBank")} <small class="lab">{t("ui.labBadge")}</small></strong>
    <button class="small" onclick={onclose}>{t("ui.close")}</button>
  </header>
  <div class="body">
    {#if !sheet}<p class="muted">{t("ui.phraseIntro")}</p>{/if}
    <div class="row">
      <input class="find" type="search" autocomplete="off" bind:value={find} placeholder={t("ui.phraseFind")} aria-label={t("ui.phraseFind")} />
      <select aria-label={t("ui.phraseInstrument")} value={instrument} onchange={(e) => (only = e.currentTarget.value)}>
        <option value="">{t("ui.phraseAllInstruments")}</option>
        {#each instruments as i (i)}<option value={i}>{instrumentName(i)}</option>{/each}
      </select>
    </div>
    <div class="row">
      <button class="small" onclick={onsave}>{t("ui.phraseSavePicked")}</button>
      <button class="small" onclick={() => input.click()}>{t("ui.phraseImport")}</button>
      <span class="grow"></span>
      <span class="muted">{phraseShelf.store.items.length} / {PHRASE_STORE.items}</span>
    </div>
    <input type="file" multiple hidden bind:this={input} data-phrase-input accept={fileAccept(".mme")} onchange={() => {
      const files = [...(input.files ?? [])];
      input.value = "";
      if (files.length > 0) onfiles(files);
    }} />
    {#if broken > 0}<p class="msg-error">{t("ui.phraseBroken", { count: broken })}</p>{/if}
    {#if rows.length === 0}
      <p class="empty">{t("ui.phraseEmpty")}</p>
    {:else if shown.length === 0}
      <p class="empty">{t("ui.phraseNoMatch")}</p>
    {/if}
    <ul class:short={!!phrase}>
      {#each shown as { item, song: of } (item.id)}
        <li class:focused={item.id === picked}>
          <button class="look" aria-pressed={item.id === picked} onclick={() => choose(item.id)}>
            <b>{item.name}</b>
            <span class="muted">{info(item)}</span>
          </button>
          <button class="small" aria-label={t("ui.phraseListenTo", { name: item.name })} onclick={() => hear(item, of)}>{listening === item.id ? `■ ${t("ui.stop")}` : `▶ ${t("ui.spansListen")}`}</button>
          <button class="small" aria-label={t("ui.phraseMore", { name: item.name })} aria-expanded={menuOf === item.id} onclick={() => (menuOf = menuOf === item.id ? undefined : item.id)}>⋯</button>
          {#if menuOf === item.id}
            <span class="wide row">
              <button class="small" onclick={() => void rename(item)}>{t("ui.rename")}</button>
              <button class="small" onclick={() => onexport(item)}>{t("ui.phraseExport")}</button>
              <button class="small" onclick={() => remove(item)}>{t("ui.askRemove")}</button>
            </span>
          {/if}
          {#if !sheet || item.id === picked}<span class="wide"><PhraseMini song={of} /></span>{/if}
        </li>
      {/each}
    </ul>

    {#if phrase && targets}
      <section aria-label={t("ui.phraseWhere")}>
        <strong>{t("ui.phraseWhere")}</strong>
        <div class="line">
          <span class="name">{t("ui.phrasePlace")}</span>
          <span class="row">
            <b>{place(good?.from ?? cursor)}</b>
            {#if offset}
              <label class="check"><input type="checkbox" bind:checked={sameBar} /> {t("ui.phraseSameBar")}</label>
            {:else}<span class="muted">{t("ui.phraseAtCursor")}</span>{/if}
          </span>
        </div>
        <div class="line">
          <span class="name">{t("ui.phraseTrack")}</span>
          <span class="col">
            {#if phrase.song.tracks.length > 1 && lead}<span>{t("ui.phraseFromTrack", { name: trackName(lead.id), count: [...targets.map.values()].filter((x) => x.kind !== "skip").length })}</span>{/if}
            {#each phrase.song.tracks.filter((x) => x.notes.length > 0) as source, k (source.id)}
              {@const to = targets.map.get(source.id)}
              <label class="target">
                {#if phrase.song.tracks.length > 1}<span class="muted">{source.name || k + 1} →</span>{/if}
                <select aria-label={t("ui.phraseTrackFor", { name: source.name || k + 1 })} value={targetValue(to)} onchange={(e) => setTarget(source.id, e.currentTarget.value)}>
                  {#each scoreTracks as x (x.id)}<option value={x.id}>{trackName(x.id)}</option>{/each}
                  {#if to?.kind === "newTrack" || targets.room > 0}<option value="new">{t("ui.phraseNewTrack")}</option>{/if}
                  <option value="skip">{t("ui.phraseSkip")}</option>
                </select>
              </label>
            {/each}
            {#if targets.room > 0}
              <span class="row">
                <label class="check"><input type="radio" name="{uid}-new" checked={addTracks} onchange={() => (addTracks = true)} /> {t("ui.phraseAddTracks", { count: targets.room })}</label>
                <label class="check"><input type="radio" name="{uid}-new" checked={!addTracks} onchange={() => (addTracks = false)} /> {t("ui.phraseOnlyHere")}</label>
              </span>
            {/if}
            {#if targets.short > targets.room}<span class="msg-warn">{t("ui.phraseNoRoom")}</span>{/if}
          </span>
        </div>
        <div class="line" role="radiogroup" aria-label={t("ui.phraseMode")}>
          <span class="name">{t("ui.phraseMode")}</span>
          <span class="row">
            <label class="check"><input type="radio" name="{uid}-mode" checked={mode === "overwrite"} onchange={() => ((mode = "overwrite"), saveStored(MODE_KEY, mode))} /> {t("ui.phraseOverwrite")}</label>
            <label class="check"><input type="radio" name="{uid}-mode" checked={mode === "insert"} onchange={() => ((mode = "insert"), saveStored(MODE_KEY, mode))} /> {t("ui.phraseInsertMode")}</label>
          </span>
        </div>
        <div class="line" role="group" aria-label={t("ui.phrasePitch")}>
          <span class="name">{t("ui.phrasePitch")}</span>
          {#if fixed}
            <span class="muted">{t("ui.phraseFixedPitch")}</span>
          {:else}
            <span class="row">
              <button class="small" disabled={semitones <= range[0]} aria-label={t("ui.phraseDown")} onclick={() => (moved = clamp(semitones - 1))}>−</button>
              <output aria-label={t("ui.phraseSemitones")}>{semitones > 0 ? `+${semitones}` : String(semitones).replace("-", "−")}</output>
              <button class="small" disabled={semitones >= range[1]} aria-label={t("ui.phraseUp")} onclick={() => (moved = clamp(semitones + 1))}>+</button>
              <span class="muted">{t("ui.phraseOctave")}</span>
              <button class="small" disabled={semitones - 12 < range[0]} aria-label={t("ui.phraseOctaveDown")} onclick={() => (moved = semitones - 12)}>−</button>
              <button class="small" disabled={semitones + 12 > range[1]} aria-label={t("ui.phraseOctaveUp")} onclick={() => (moved = semitones + 12)}>+</button>
              {#if fit && fit.from !== fit.to && semitones === fit.semitones}<span class="muted">{t("ui.phraseKeyFit", { from: major(fit.from), to: major(fit.to) })}</span>{/if}
            </span>
          {/if}
        </div>
        <div class="line" role="radiogroup" aria-label={t("ui.phraseVolume")}>
          <span class="name">{t("ui.phraseVolume")}</span>
          <span class="row">
            <label class="check"><input type="radio" name="{uid}-volume" checked={volume === "keep"} onchange={() => ((volume = "keep"), saveStored(VOLUME_KEY, volume))} /> {t("ui.phraseVolumeKeep")}</label>
            <label class="check"><input type="radio" name="{uid}-volume" checked={volume === "fit"} onchange={() => ((volume = "fit"), saveStored(VOLUME_KEY, volume))} /> {t("ui.phraseVolumeFit")}</label>
          </span>
        </div>

        <div class="result" aria-live="polite">
          {#if lockedNames}<p class="msg-warn">{t("ui.phraseLocked", { names: lockedNames })}</p>{/if}
          {#if good}
            <p>{t("ui.phraseIncoming", { count: good.stats.incoming })} · {t("ui.phraseRemovedNotes", { count: good.stats.removed })} · <span title={t("ui.phraseFoldedHelp")}>{t("ui.phraseFolded", { count: folded })}</span></p>
            {#if mode === "overwrite" && good.stats.cut > 0}<p>{t("ui.phraseCut", { count: good.stats.cut })}</p>{/if}
            {#if chars}
              {#each chars as c (c.id)}
                <p class:problem={c.after > c.limit}>{t("ui.spansChars", { track: c.fresh ? t("ui.phraseNewTrack") : trackName(c.id), before: c.before.toLocaleString(), after: c.after.toLocaleString(), limit: c.limit.toLocaleString() })}</p>
              {/each}
              {#if over > 0}<p class="msg-warn">{t("ui.spansOver", { count: over })}</p>{/if}
            {:else}<p class="muted">{t("ui.spansCounting")}</p>{/if}
            {#if good.stats.meterDiffers}<p class="msg-warn">{t("ui.phraseMeter", { from: meterText(meterAt(phrase.song.timeSig, ZERO)), to: meterText(meterAt(song.timeSig, good.from)) })}</p>{/if}
            {#if pushed > 0}<p class="msg-warn">{t("ui.phrasePushed", { count: pushed })}{#if hasReference}{" "}{t("ui.phrasePushedReference")}{/if}</p>{/if}
            {#if good.clamped > 0}<p>{t("ui.phraseClamped", { count: good.clamped })}</p>{/if}
            {#if good.octaves > 0}<p class="msg-warn">{t("ui.pasteOctaves", { count: good.octaves })}</p>{/if}
            {#if good.stats.made > 0}<p>{t("ui.spansMade", { count: good.stats.made })}</p>{/if}
            {#if lead && trackInstrument(song, lead).canonical !== phrase.item.info.instrument}<p class="muted">{t("ui.phraseOrigin", { name: instrumentName(phrase.item.info.instrument) })}</p>{/if}
          {:else if plan && !plan.ok}
            <p class="msg-warn">{plan.problem === "no-notes" ? t("ui.phrasePickTrack") : plan.problem === "no-place" ? t("ui.phraseNoPlace") : `${t("ui.phraseRefused")} ${problemText(plan.problem)}`}</p>
          {/if}
        </div>
      </section>
    {/if}
    <p class="muted">{t("ui.phraseFoot")}</p>
  </div>
  <footer>
    <button class="small" disabled={!good} title={t("ui.phraseListenAfterHelp")} onclick={hearAfter}>{listening === "after" ? `■ ${t("ui.stop")}` : `▶ ${t("ui.phraseListenAfter")}`}</button>
    <button class="primary" disabled={!good || !!lockedNames || working} onclick={() => void insert()}>{t("ui.phraseInsert")}</button>
  </footer>
</aside>

<style>
  .phrase-panel {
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
    /* 상태줄 위 알림(30)이 넣기 버튼을 가리지 않게 그 위에 둔다. 위 띠의 메뉴(49)보다는 아래 */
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
  .grow,
  .find {
    flex: 1;
  }
  .find {
    min-width: 8em;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .row > select {
    max-width: 10em;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .problem {
    color: var(--danger);
  }
  .empty {
    padding: 14px 4px;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 1px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  /* 악구를 선택하면 넣을 곳이 함께 보이게 목록을 줄여 따로 넘긴다 */
  .short {
    max-height: max(11rem, 30vh);
    overflow-y: auto;
  }
  .sheet .short {
    max-height: 9rem;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 6px;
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
    height: auto;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .wide {
    grid-column: 1 / -1;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .line {
    display: grid;
    grid-template-columns: 3.6em minmax(0, 1fr);
    align-items: baseline;
    gap: 8px;
  }
  .name {
    color: var(--muted);
  }
  .target {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .target > span {
    flex: none;
    max-width: 8em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .target select {
    min-width: 0;
    flex: 1;
  }
  output {
    min-width: 2.2em;
    text-align: center;
    font-variant-numeric: tabular-nums;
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
