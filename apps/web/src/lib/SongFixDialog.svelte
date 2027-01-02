<script lang="ts" module>
  import type { SongFixItem } from "@mmlce/mml";

  /** 창에서 고른 것 (이 기기에 기억). 항목 켜기와 꼬리 줄이기 칸 */
  export interface SongFixChoice {
    readonly enabled: readonly SongFixItem[];
    readonly keepGrow: boolean;
    readonly fadeDb: number;
    readonly keepSolo: boolean;
  }
</script>

<script lang="ts">
  import { floatWindow } from "./floatWindow";
  import { barBeatAt, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import {
    barSpans,
    limitOf,
    planSongFix,
    SONG_FIX_DEFAULT_ON,
    SONG_FIX_FADE_CHOICES,
    trackLimits,
    type SongFixHit,
    type SongFixOptions,
    type SongFixPlan,
    type SongFixSkip,
  } from "@mmlce/mml";
  import type { MessageKey } from "@mmlce/i18n";
  import BarTargetRow, { barTarget, initialBarMode, type BarMode } from "./BarTargetRow.svelte";
  import DialogFrame from "./DialogFrame.svelte";
  import LinePicker from "./LinePicker.svelte";
  import { t } from "./i18n.svelte";
  import { audible, listenState } from "./listenState";
  import { loadStored, saveStored } from "./persist";

  /**
   * 곡 교정 창 (실험실 songFix, 설계_곡_다듬기_창.md). 범위(마디·트랙)와 항목을 고르면 곳 수·글자 수를 바로 다시 세고,
   * [적용]이 켠 항목을 차례로 건 곡을 실행 취소 한 칸으로 넣는다. 규칙은 @mmlce/mml의 song-fix.ts 한 곳에 있다.
   * 곡을 보면서 쓰도록 화면을 막지 않는 창(show)으로 띄운다 (단축키를 삼키지 않는다, modalOpen.ts)
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    locked: ReadonlySet<string>;
    canonicalOf: NonNullable<SongFixOptions["canonicalOf"]>;
    maxChords: (playerId: string) => number;
    /** 반복 구간이 걸친 마디, 마디선에 안 맞는 반복 구간 표시와 그 구간 */
    loopBars?: readonly [number, number] | undefined;
    loopRange?: string | undefined;
    loopSpan?: readonly [Rat, Rat] | undefined;
    colors?: ReadonlyMap<string, string> | undefined;
    ongo: (hit: SongFixHit) => void;
    /** 고른 자리 둘레를 그대로(before) 또는 고친 곡(after)으로 듣기 */
    onlisten: (target: Song, hit: SongFixHit) => void;
    onapply: (plan: SongFixPlan, replan: (song: Song) => SongFixPlan) => void;
    onopen: (kind: "offgrid" | "loose" | "fold" | "fastRun") => void;
    onclose: () => void;
  }

  let { song, profile, locked, canonicalOf, maxChords, loopBars, loopRange, loopSpan, colors, ongo, onlisten, onapply, onopen, onclose }: Props = $props();

  let dialog: HTMLDialogElement;

  const KEY = "mmlce.songFix";
  const initial = loadStored<SongFixChoice>(KEY, (raw) => {
    const fallback: SongFixChoice = { enabled: [...SONG_FIX_DEFAULT_ON], keepGrow: true, fadeDb: SONG_FIX_FADE_CHOICES[0]!, keepSolo: true };
    try {
      const v = raw ? (JSON.parse(raw) as Partial<SongFixChoice>) : {};
      return {
        enabled: Array.isArray(v.enabled) ? v.enabled.filter((x): x is SongFixItem => typeof x === "string") : fallback.enabled,
        keepGrow: typeof v.keepGrow === "boolean" ? v.keepGrow : true,
        fadeDb: typeof v.fadeDb === "number" && SONG_FIX_FADE_CHOICES.includes(v.fadeDb) ? v.fadeDb : fallback.fadeDb,
        keepSolo: typeof v.keepSolo === "boolean" ? v.keepSolo : true,
      };
    } catch {
      return fallback;
    }
  });
  let enabled = $state<ReadonlySet<SongFixItem>>(new Set(initial.enabled));
  let keepGrow = $state(initial.keepGrow);
  let fadeDb = $state(initial.fadeDb);
  let keepSolo = $state(initial.keepSolo);
  $effect(() => {
    saveStored(KEY, JSON.stringify({ enabled: [...enabled], keepGrow, fadeDb, keepSolo } satisfies SongFixChoice));
  });

  // 창을 열 때의 반복 구간으로 처음 칸을 고른다
  // svelte-ignore state_referenced_locally
  let barMode = $state<BarMode>(initialBarMode(loopBars, loopRange));
  let barText = $state("");
  let excluded = $state<ReadonlySet<string>>(new Set());

  /** 고른 마디 구간. 곡 전체면 undefined, 적은 마디를 읽을 수 없으면 null */
  const spans = $derived.by((): readonly (readonly [Rat, Rat])[] | undefined | null => {
    const target = barTarget(barMode, barText);
    if (!target) return null;
    if (target.kind === "all") return undefined;
    if (target.kind === "loop") return loopSpan ? [loopSpan] : null;
    if (target.kind === "loopBars") return loopBars ? barSpans(song, [loopBars]) : null;
    return barSpans(song, target.bars);
  });

  const options = $derived<SongFixOptions>({
    canonicalOf,
    maxChords,
    keepGrow,
    fadeDb,
    keepSolo,
    scope: {
      trackIds: new Set(song.tracks.filter((tr) => !excluded.has(tr.id)).map((tr) => tr.id)),
      ...(spans ? { spans } : {}),
      locked,
    },
  });
  const plan = $derived(spans === null ? undefined : planSongFix(song, profile, enabled, options));
  const replan = (s: Song) => planSongFix(s, profile, enabled, options);

  function toggle(item: SongFixItem, on: boolean) {
    const next = new Set(enabled);
    if (on) next.add(item);
    else next.delete(item);
    enabled = next;
  }

  interface Row {
    readonly item: SongFixItem;
    readonly label: MessageKey;
    readonly help: MessageKey;
    readonly pending?: boolean;
    readonly detail?: "offgrid" | "loose" | "fastRun";
    readonly note?: MessageKey;
  }
  const groups: readonly { readonly title: MessageKey; readonly rows: readonly Row[] }[] = [
    {
      title: "ui.songFixGroupSame",
      rows: [
        { item: "sampleTail", label: "ui.songFixSampleTail", help: "ui.songFixSampleTailHelp" },
        { item: "timbreTie", label: "ui.breakTimbreTies", help: "ui.breakTimbreTiesHelp" },
      ],
    },
    {
      title: "ui.songFixGroupChange",
      rows: [
        { item: "offgrid", label: "ui.offgrid", help: "ui.offgridHelp", detail: "offgrid", note: "ui.songFixOffgridNote" },
        { item: "looseEnd", label: "ui.songFixLooseEnd", help: "ui.looseGroupEndHelp", detail: "loose", note: "ui.songFixLooseEndNote" },
        { item: "fadedTail", label: "ui.songFixFadedTail", help: "ui.songFixFadedTailHelp", pending: true },
        { item: "fastRun", label: "ui.fastRunFix", help: "ui.labNoteDropHelp", pending: true, detail: "fastRun" },
      ],
    },
    { title: "ui.songFixGroupText", rows: [{ item: "compact", label: "ui.songFixCompact", help: "ui.songFixCompactHelp", note: "ui.songFixCompactNote" }] },
  ];

  const passOf = (item: SongFixItem) => plan?.passes.find((p) => p.item === item);
  const SKIPS: readonly SongFixSkip[] = ["locked", "made", "unwritable", "grow", "slide", "trackEnd", "solo", "frozen", "limit", "kept"];
  function skippedText(item: SongFixItem): string {
    const sk = passOf(item)?.skipped ?? {};
    return SKIPS.filter((k) => (sk[k] ?? 0) > 0)
      .map((k) => t(`ui.songFixSkip_${k}` as MessageKey, { n: sk[k]! }))
      .join(" · ");
  }

  /** 자리 목록을 펼친 항목 (자리 보기) */
  let shown = $state<SongFixItem | "folds" | "overlaps" | undefined>(undefined);
  let showAll = $state(false);
  const SHOWN = 12;
  /** 듣기에 쓸 자리 (자리 단추를 마지막으로 누른 곳, 없으면 첫 자리) */
  let focus = $state<{ item: SongFixItem; hit: SongFixHit } | undefined>(undefined);
  const placeOf = (hit: SongFixHit) => {
    const { bar, beat } = barBeatAt(song.timeSig, hit.at);
    const track = song.tracks.find((tr) => tr.id === hit.trackId)?.name ?? "";
    return { track, place: t("ui.checkPlace", { bar, beat: Number.isInteger(beat) ? beat : beat.toFixed(2) }) };
  };
  const hitsOf = (key: SongFixItem | "folds" | "overlaps"): readonly SongFixHit[] =>
    key === "folds" ? (plan?.notices.folds ?? []) : key === "overlaps" ? (plan?.notices.overlaps ?? []) : (passOf(key)?.hits ?? []);
  function go(item: SongFixItem | "folds" | "overlaps", hit: SongFixHit) {
    if (item !== "folds" && item !== "overlaps") focus = { item, hit };
    ongo(hit);
  }
  function listen(item: SongFixItem, fixed: boolean) {
    if (!plan) return;
    const hit = focus?.item === item ? focus.hit : passOf(item)?.hits[0];
    if (!hit) return;
    if (!fixed) return onlisten(song, hit);
    // 이 항목까지 건 곡 (끈 항목이면 켰다고 치고)
    const target = enabled.has(item) ? passOf(item)!.song : (planSongFix(song, profile, new Set([...enabled, item]), options).passes.find((p) => p.item === item)?.song ?? song);
    onlisten(target, hit);
  }

  const listenInfo = $derived(listenState(song, (n) => t("ui.newTrackName", { n })));
  const listenNote = $derived(
    [
      ...(listenInfo.solo.length > 0 ? [t("ui.offgridListenSolo", { names: listenInfo.solo.join(", ") })] : []),
      ...(listenInfo.muted.length > 0 ? [t("ui.offgridListenMuted", { names: listenInfo.muted.join(", ") })] : []),
    ].join(" · "),
  );

  /** 요약 줄: 울리는 음, 가장 긴 트랙(한도), 모든 트랙 합, 한도를 넘게 되는 트랙 */
  const summary = $derived.by(() => {
    if (!plan) return undefined;
    const limits = trackLimits(plan.after, profile);
    const longest = (m: ReadonlyMap<string, number>) => Math.max(0, ...m.values());
    const sum = (m: ReadonlyMap<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    const over = [...plan.chars.after].filter(([id, n]) => n > limitOf(limits, id, profile) && n > (plan.chars.before.get(id) ?? 0));
    const longestId = [...plan.chars.after].sort((a, b) => b[1] - a[1])[0]?.[0];
    return {
      sounding: plan.sounding,
      longest: { before: longest(plan.chars.before), after: longest(plan.chars.after), limit: longestId ? limitOf(limits, longestId, profile) : 0 },
      total: { before: sum(plan.chars.before), after: sum(plan.chars.after) },
      over: over.map(([id]) => song.tracks.find((tr) => tr.id === id)?.name ?? id),
    };
  });
  const fmt = (n: number) => n.toLocaleString();
  const changes = $derived(plan ? plan.after !== plan.before : false);
</script>

<dialog bind:this={dialog} use:floatWindow={{ id: "songFix" }} {onclose} aria-labelledby="song-fix-title">
<DialogFrame>
{#snippet head()}
  <h2 id="song-fix-title">{t("ui.songFix")}</h2>
{/snippet}
  <p class="muted">{t("ui.songFixIntro")}</p>
  <BarTargetRow name="song-fix-bars" {loopBars} {loopRange} bind:mode={barMode} bind:text={barText} />
  <LinePicker
    tracks={song.tracks.map((tr) => ({ id: tr.id, name: locked.has(tr.id) ? `${tr.name} 🔒` : tr.name, color: tr.color }))}
    {excluded}
    {colors}
    label={t("ui.songFixTracks")}
    help={t("ui.songFixTracksHelp")}
    onchange={(next) => (excluded = next)}
  />
  {#if spans === null}<p class="msg-error">{t("ui.songFixBadBars")}</p>{/if}

  {#each groups as g (g.title)}
    <h3>{t(g.title)}</h3>
    <ul>
      {#each g.rows as row (row.item)}
        {@const pass = passOf(row.item)}
        {@const n = pass?.hits.length ?? 0}
        <li>
          <!-- "적용"을 눌러야 쓰이는 값이라 스위치가 아니라 체크 상자 (공통 UI 규격 2판 덧붙임 7-2) -->
          <label class="name" title={t(row.help)}>
            <input type="checkbox" checked={enabled.has(row.item)} onchange={(e) => toggle(row.item, e.currentTarget.checked)} />
            {t(row.label)}
            {#if row.pending}<span class="pending" title={t("ui.songFixPendingHelp")}>{t("ui.pendingTag")}</span>{/if}
          </label>
          <!-- 연주 누락음은 자리가 아니라 고칠 음을 센다. 다른 줄의 "곳"과 섞이지 않게 단위를 함께 적는다 -->
          <span class="count">{row.item === "fastRun" ? t("ui.songFixVoiceNote", { n, left: pass?.left ?? 0 }) : t("ui.songFixCount", { n })}</span>
          {#if pass && enabled.has(row.item) && pass.chars.after !== pass.chars.before}
            <span class="muted">{t("ui.songFixChars", { delta: (pass.chars.after > pass.chars.before ? "+" : "") + (pass.chars.after - pass.chars.before) })}</span>
          {/if}
          <span class="buttons">
            {#if n > 0}
              <button class="small" aria-expanded={shown === row.item} onclick={() => ((shown = shown === row.item ? undefined : row.item), (showAll = false))}>{t("ui.songFixPlaces")}</button>
              {#if row.item !== "compact"}
                <button class="small" onclick={() => listen(row.item, false)}>{t("ui.offgridListenBefore")}</button>
                <button class="small" onclick={() => listen(row.item, true)}>{t("ui.offgridListenAfter")}</button>
              {/if}
            {/if}
            {#if row.detail}<button class="small" onclick={() => onopen(row.detail!)}>{row.detail === "fastRun" ? `${t("ui.fastRunFix")}…` : t("ui.songFixDetail")}</button>{/if}
          </span>
          {#if row.note}<p class="fine muted">{t(row.note)}</p>{/if}
          {#if skippedText(row.item)}<p class="fine muted">{t("ui.songFixSkipped", { list: skippedText(row.item) })}</p>{/if}
          {#if row.item === "sampleTail" || row.item === "fadedTail"}
            {#if row.item === "sampleTail"}
              <label class="choice"><input type="checkbox" bind:checked={keepGrow} />{t("ui.songFixKeepGrow")}</label>
            {:else}
              <span class="choice">
                {t("ui.songFixFadeDb")}
                {#each SONG_FIX_FADE_CHOICES as db (db)}
                  <label><input type="radio" name="song-fix-db" value={db} checked={fadeDb === db} onchange={() => (fadeDb = db)} />{db} dB</label>
                {/each}
              </span>
              <label class="choice"><input type="checkbox" bind:checked={keepSolo} />{t("ui.songFixKeepSolo")}</label>
            {/if}
          {/if}
          {#if shown === row.item}{@render places(row.item)}{/if}
        </li>
      {/each}
    </ul>
  {/each}

  <h3>{t("ui.songFixGroupNotice")}</h3>
  <ul>
    <li>
      <span class="name">{t("ui.songFixFolds")}</span>
      <span class="count">{t("ui.songFixCount", { n: plan?.notices.folds.length ?? 0 })}</span>
      <span class="buttons">
        {#if (plan?.notices.folds.length ?? 0) > 0}<button class="small" onclick={() => ((shown = shown === "folds" ? undefined : "folds"), (showAll = false))}>{t("ui.songFixPlaces")}</button>{/if}
        <button class="small" onclick={() => onopen("fold")}>{t("ui.foldReview")}…</button>
      </span>
      {#if shown === "folds"}{@render places("folds")}{/if}
    </li>
    <!-- 동시에 나는 수를 잰 게임은 연주 누락음 고치기 줄이 대신한다 -->
    {#if !profile.voiceLimit}
    <li>
      <span class="name">{t("ui.songFixOverlaps")} <span class="pending" title={t("ui.songFixOverlapsHelp")}>{t("ui.pendingTag")}</span></span>
      <span class="count">{t("ui.songFixCount", { n: plan?.notices.overlaps.length ?? 0 })}</span>
      <span class="buttons">
        {#if (plan?.notices.overlaps.length ?? 0) > 0}<button class="small" onclick={() => ((shown = shown === "overlaps" ? undefined : "overlaps"), (showAll = false))}>{t("ui.songFixPlaces")}</button>{/if}
      </span>
      {#if shown === "overlaps"}{@render places("overlaps")}{/if}
    </li>
    {/if}
  </ul>

  {#if listenNote}<p class="fine muted">{listenNote}</p>{/if}
{#snippet note()}
  {#if summary}
    <p class="summary" aria-live="polite">
      {t("ui.songFixSounding", { n: fmt(summary.sounding.after) })}{#if summary.sounding.after !== summary.sounding.before}<span class="warn"> ({fmt(summary.sounding.before)})</span>{/if}
      · {t("ui.songFixLongest", { before: fmt(summary.longest.before), after: fmt(summary.longest.after), limit: fmt(summary.longest.limit) })}
      · {t("ui.songFixTotal", { before: fmt(summary.total.before), after: fmt(summary.total.after) })}
    </p>
    {#if summary.over.length > 0}<p class="msg-warn fine">{t("ui.songFixOver", { names: summary.over.join(", ") })}</p>{/if}
  {/if}
{/snippet}
{#snippet foot()}
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    <button class="primary" disabled={!plan || !changes} onclick={() => plan && onapply(plan, replan)}>{t("ui.songFixApply")}</button>
{/snippet}
</DialogFrame>
</dialog>

{#snippet places(key: SongFixItem | "folds" | "overlaps")}
  {@const hits = hitsOf(key)}
  <div class="places">
    {#each showAll ? hits : hits.slice(0, SHOWN) as hit, k (k)}
      {@const p = placeOf(hit)}
      <button class="small place" class:silent={!audible(song, hit.trackId)} title={`${p.track} · ${t("ui.checkGo")}`} onclick={() => go(key, hit)}>{p.track} {p.place}</button>
    {/each}
    {#if hits.length > SHOWN && !showAll}<button class="small" onclick={() => (showAll = true)}>{t("ui.checkMore", { count: hits.length - SHOWN })}</button>{/if}
  </div>
{/snippet}

<style>
  dialog {
    position: fixed;
    inset: auto 16px 16px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    width: min(640px, calc(100vw - 32px));
    max-height: min(80vh, 760px);
  }
  h2 {
    margin: 0 0 6px;
  }
  h3 {
    margin: 12px 0 0;
    font-size: var(--size-label);
    color: var(--muted);
  }
  p {
    margin: 4px 0;
  }
  .fine {
    flex-basis: 100%;
    font-size: var(--size-label);
  }
  .pending {
    margin-left: 6px;
    padding: 0 5px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    font-size: var(--size-label);
    font-weight: normal;
    color: var(--muted);
    cursor: help;
  }
  .warn {
    color: var(--danger);
  }
  ul {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    padding: 6px 0;
    border-top: 1px solid var(--line);
  }
  .name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 13em;
  }
  .count {
    font-variant-numeric: tabular-nums;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-left: auto;
  }
  .choice {
    display: flex;
    flex-basis: 100%;
    align-items: center;
    gap: 6px;
    margin-left: 2.5em;
    font-size: var(--size-label);
  }
  .places {
    display: flex;
    flex-basis: 100%;
    flex-wrap: wrap;
    gap: 4px;
  }
  .place.silent {
    opacity: 0.6;
  }
  .summary {
    margin: 0;
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
  }
</style>
