<script lang="ts">
  import { barAt, barBeatAt, isPending, isSoloInstrument, toFloat, trackInstrument, type Command, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { fitPlanSong, trackLimits, limitOf, widestLimit, type FitPlan, type FitPlanCut, type FitPlanDrop, type FitPlanFix, type FitPlanKnown, type FitPlanOption, type FitPlanProgress, type FitPlanRow, type FitPlanStep, type FitPlanWay, type ProgramForPack } from "@mmlce/mml";
  import { untrack } from "svelte";
  import { barViewNotes, listenBarOf, MERGE_LEVEL_KEY, mergeListenSong, parseMergeLevel, pitchLabel, type MergeListenMode } from "./chordTools";
  import { DropListen } from "./dropListen.svelte";
  import DropListenRow from "./DropListenRow.svelte";
  import { boundPlan, FIT_PLAN_MOST, FIT_PLAN_TARGET_KEY, fitInstruments, fitTargets, foldedCount, instrumentKey, otherTargets, parseFitTarget, planDropped, planMarks, planTouched, widerCuts, withInstruments, type FitInstruments, type FitPlanMarks } from "./fitPlanJob";
  import HitFit from "./HitFit.svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import { fitPlanJob } from "./jobs";
  import MergeBarView from "./MergeBarView.svelte";
  import { BLOCK_LABEL } from "./mergeJoin";
  import { loadStored, saveStored } from "./persist";
  import type { FitTab } from "./splitView";

  /**
   * 곡 전체 계획 칸 (실험실 fitPlan, 글자 수 맞추기 창의 첫 칸). 곡 전체 트랙 수 목표를 정하면 악기마다 할 일과 결과를 표로 보여 주고 한 번에 적용한다.
   * 줄마다 "추천"과 "직접"이 있다. 직접 정한 줄은 그대로 두고 나머지만 다시 계산한다. 계산은 워커에서 하고, 센 값은 이 칸이 열려 있는 동안 다시 쓴다.
   * 곡은 적용을 눌러야 바뀐다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    colors?: ReadonlyMap<string, string>;
    locked: ReadonlySet<string>;
    activeTrackId?: string | undefined;
    where: (trackId: string) => string;
    /** 악기를 바꿀 때 사운드팩에 맞는 번호 (트랙 패널의 악기 바꾸기와 같게) */
    programFor?: ProgramForPack | undefined;
    cursor?: Rat | undefined;
    listening: boolean;
    listenAt?: number | undefined;
    onlisten?: ((song: Song, opts: { from?: Rat | undefined; range?: readonly [Rat, Rat] | undefined; keep?: boolean }) => Promise<boolean>) | undefined;
    onstoplisten?: (() => void) | undefined;
    onmarks?: ((marks: FitPlanMarks | undefined) => void) | undefined;
    ontrack?: ((trackId: string) => void) | undefined;
    onseek: (at: Rat) => void;
    ontab: (tab: FitTab, target?: number) => void;
    onapply: (command: Command, into?: string) => void;
  }
  let { song, profile, colors, locked, activeTrackId, where, programFor, cursor, listening, listenAt, onlisten, onstoplisten, onmarks, ontrack, onseek, ontab, onapply }: Props = $props();

  const CUTS = [
    { id: "none", label: "ui.fitPlanCutNone" },
    { id: "double", label: "ui.trimLevelDouble" },
    { id: "inner", label: "ui.trimLevelInner" },
  ] as const satisfies readonly { id: FitPlanCut; label: string }[];
  const SHORT_LABEL = { none: "ui.fitPlanShortNone", double: "ui.fitPlanShortDouble", inner: "ui.fitPlanShortInner" } as const satisfies Record<FitPlanCut, string>;
  const WHY_LABEL = { double: "ui.mergeReasonDoubled", inner: "ui.mergeReasonMiddle", high: "ui.trimReasonHigh", low: "ui.trimReasonLow", join: "ui.trimReasonJoin", hit: "ui.trimReasonHit", room: "ui.mergeReasonRoom" } as const satisfies Record<FitPlanDrop["why"], string>;
  const PAGE = 60;

  const targets = $derived(fitTargets(profile));
  let target = $state(loadStored(FIT_PLAN_TARGET_KEY, parseFitTarget));
  // 음 빼기 처음 값은 화음 병합 칸에서 기억한 단계. 여기서 바꿔도 그 칸의 기억은 바꾸지 않는다
  let cut = $state<FitPlanCut>(loadStored(MERGE_LEVEL_KEY, (raw) => CUTS[parseMergeLevel(raw) - 1]!.id));
  let books = $state(false);
  let moreRest = $state(false);
  let fixed = $state.raw<Readonly<Record<string, FitPlanFix>>>({});
  let keepHits = $state.raw<ReadonlySet<string>>(new Set());

  /** 직접 바꾼 악기. 계획은 악기를 바꾼 곡(base)으로 계산한다. 음은 같은 객체라 듣기와 표시는 지금 곡과 견준다 */
  let instruments = $state.raw<FitInstruments>({});
  const base = $derived(Object.keys(instruments).length > 0 ? withInstruments(song, instruments, instrumentName, programFor) : song);

  // ── 계산 ──
  const job = fitPlanJob();
  const otherJob = fitPlanJob();
  /** 센 값. 목표나 고정을 바꿔도 다시 쓴다. 악기를 바꾸면 그 악기 조합의 값을 따로 둔다 */
  const store = new Map<string, FitPlanKnown>();
  let progress = $state.raw<FitPlanProgress | undefined>(undefined);
  let busy = $state(false);
  let ended = $state<"stopped" | "failed" | undefined>(undefined);
  let again = $state(0);
  let plan = $state.raw<FitPlan | undefined>(undefined);
  let others = $state.raw<readonly { readonly target: number; readonly dropped: number }[]>([]);
  /** 목표에 못 닿았을 때, 음을 더 빼면 몇 트랙까지 되고 얼마나 빠지는지. 단계는 사용자가 골라야 바뀐다 */
  let wider = $state.raw<readonly { readonly cut: FitPlanCut; readonly tracks?: number; readonly dropped?: number }[]>([]);
  $effect(() => {
    void again;
    const start = base;
    const kind = JSON.stringify(Object.entries(instruments).sort());
    let known = store.get(kind) ?? {};
    const learn = (more: FitPlanKnown) => store.set(kind, (known = { ...known, ...more }));
    const request = { song: start, profile, target, cut, books, moreRest, fixed, locked: [...locked], keepHits: [...keepHits] };
    const goals = targets;
    let live = true;
    untrack(() => {
      progress = undefined;
      ended = undefined;
      others = [];
      wider = [];
      busy = true;
    });
    void (async () => {
      const found = await job.run({ ...request, known }, (p) => {
        learn(p.known);
        if (live) progress = p;
      });
      if (!live || !busy) return;
      busy = false;
      if (!found) return void (ended = "failed");
      learn(found.known);
      plan = boundPlan(start, found);
      if (found.problem) return;
      if (found.tracks > request.target) {
        wider = widerCuts(request.cut).map((id) => ({ cut: id }));
        for (const { cut: id } of wider) {
          const more = await otherJob.run({ ...request, cut: id, known }, (p) => learn(p.known));
          if (!live || !more) return;
          learn(more.known);
          // 더 빼도 트랙이 줄지 않는 단계는 권하지 않는다
          wider = more.problem || more.tracks >= found.tracks ? wider.filter((w) => w.cut !== id) : wider.map((w) => (w.cut === id ? { cut: id, tracks: more.tracks, dropped: more.dropped } : w));
        }
      }
      // 견줄 수 있게 다른 목표의 합계도 이어서 계산한다
      for (const goal of otherTargets(goals, request.target, found.before.tracks)) {
        const more = await otherJob.run({ ...request, target: goal, known }, (p) => learn(p.known));
        if (!live || !more) return;
        learn(more.known);
        // 그 목표에도 못 닿으면 "그 트랙 수면 음이 이만큼 빠진다"고 말할 수 없다
        if (!more.problem && more.tracks <= goal) others = [...others, { target: goal, dropped: more.dropped }];
      }
    })();
    return () => {
      live = false;
      job.cancel();
      otherJob.cancel();
    };
  });
  $effect(() => () => {
    job.dispose();
    otherJob.dispose();
  });
  function stop() {
    busy = false;
    ended = "stopped";
    job.cancel();
  }
  const percent = $derived(Math.min(99, Math.floor((progress?.fraction ?? 0) * 100)));

  // ── 정하기 ──
  function pickTarget(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > FIT_PLAN_MOST) return;
    target = n;
    saveStored(FIT_PLAN_TARGET_KEY, String(n));
  }
  const fixOf = (key: string): FitPlanFix => fixed[key] ?? {};
  function setFix(key: string, change: FitPlanFix) {
    fixed = { ...fixed, [key]: { ...fixOf(key), ...change } };
  }
  const byHand = (row: FitPlanRow) => fixOf(row.key).tracks !== undefined;
  /** 직접: 지금 추천한 값에서 시작한다 */
  const toHand = (row: FitPlanRow) => setFix(row.key, { tracks: Math.min(row.before.tracks, Math.max(row.after.tracks, row.range.least)), way: row.way });
  const toAuto = (row: FitPlanRow) => setFix(row.key, { tracks: undefined, way: undefined });
  const choiceKey = (tracks: number, way?: FitPlanWay) => `${way ?? ""}:${tracks}`;
  function pickChoice(row: FitPlanRow, value: string) {
    const [way, tracks] = value.split(":");
    setFix(row.key, { tracks: Number(tracks), way: way ? (way as FitPlanWay) : undefined });
  }
  /** 직접 고를 수 있는 트랙 수. 세어 본 것에는 빠지는 음을 함께 적는다 */
  function choices(row: FitPlanRow, way?: FitPlanWay): { readonly tracks: number; readonly found: FitPlanOption | undefined }[] {
    const [most, least] = way === "together" ? [row.range.together!, 1] : [row.before.tracks, row.range.least];
    return Array.from({ length: Math.max(0, most - least + 1) }, (_, i) => most - i).map((tracks) => ({ tracks, found: row.options.find((o) => o.tracks === tracks && o.way === way) }));
  }
  const lossText = (o: Pick<FitPlanOption, "dropped">) => (o.dropped > 0 ? t("ui.mergeTargetDrop", { count: o.dropped }) : t("ui.mergeTargetNoDrop"));

  /** 줄에 든 악보마다 바꿀 수 있는 악기 (지금 곡의 악기로 묶는다) */
  function scoresOf(row: FitPlanRow): { readonly key: string; readonly playerId: string; readonly from: string; readonly to: string; readonly can: boolean }[] {
    return row.players.flatMap((playerId) => {
      const own = song.tracks.filter((tr) => tr.playerId === playerId && row.trackIds.includes(tr.id));
      return [...new Set(own.map((tr) => trackInstrument(song, tr).canonical))].map((from) => {
        const key = instrumentKey(playerId, from);
        // 잠근 트랙과 장식품 악기(오르골, 축음기)는 여기서 바꾸지 않는다
        const can = !isSoloInstrument(profile, from) && !own.some((tr) => locked.has(tr.id));
        return { key, playerId, from, to: instruments[key] ?? from, can };
      });
    });
  }
  function setInstrument(key: string, from: string, to: string) {
    const { [key]: _old, ...rest } = instruments;
    instruments = to === from ? rest : { ...rest, [key]: to };
  }
  const swapped = (row: FitPlanRow) => scoresOf(row).filter((x) => x.to !== x.from);
  /** 악기를 바꾼 줄에서, 새 악기의 음역을 벗어나 옥타브가 바뀌어 나는 음 */
  const folded = (row: FitPlanRow) => (good && swapped(row).length > 0 ? foldedCount(good.song, good.song.tracks.filter((tr) => row.trackIds.includes(tr.id)).map((tr) => tr.id), profile) : 0);

  // ── 이름 ──
  const color = (id: string) => colors?.get(id) ?? song.tracks.find((tr) => tr.id === id)?.color ?? "var(--muted)";
  const trackName = (id: string) => song.tracks.find((tr) => tr.id === id)?.name ?? "";
  function scoreName(playerId: string): string {
    const called = base.players.find((x) => x.id === playerId)?.name ?? "";
    if (base.players.filter((x) => x.name === called).length < 2) return called;
    const first = song.tracks.find((x) => x.playerId === playerId);
    return first ? `${where(first.id)} ${called}` : called;
  }
  function rowName(row: FitPlanRow): string {
    const names = row.players.map(scoreName).join(" + ");
    const mixed = plan?.rows.some((r) => r !== row && r.players.some((id) => row.players.includes(id)));
    return mixed || swapped(row).some((x) => scoreName(x.playerId) !== instrumentName(row.instrument)) ? `${names} · ${instrumentName(row.instrument)}` : names;
  }
  const DIGITS = "①②③④⑤⑥⑦⑧⑨";
  function stepText(step: FitPlanStep, row: FitPlanRow): string {
    switch (step.kind) {
      case "join":
        return t("ui.fitPlanStepJoin", { name: step.from.map(scoreName).join(", "), tracks: step.tracks });
      case "merge":
        return row.players.length > 1 ? `${scoreName(step.playerId)}: ${t("ui.fitPlanStepMerge", { tracks: step.tracks })}` : t("ui.fitPlanStepMerge", { tracks: step.tracks });
      case "duo":
        return t("ui.duoPlay");
      case "spread":
        return t("ui.fitPlanStepSpread", { moved: step.moved });
      case "lighten":
        return t("ui.fitPlanStepLighten", { chars: step.chars });
      case "add":
        return t("ui.fitPlanStepAdd", { count: step.count });
      case "trim":
        return t("ui.fitPlanStepTrim", { dropped: step.dropped });
      case "book":
        return t("ui.fitPlanStepBook", { books: step.books });
    }
  }
  const place = (at: Rat) => {
    const b = barBeatAt(song.timeSig, at);
    return t("ui.checkPlace", { bar: b.bar, beat: b.beat });
  };
  const limits = $derived(trackLimits(song, profile));
  const limitText = (row: FitPlanRow) => Math.max(...row.trackIds.map((id) => limitOf(limits, id, profile)));

  function go(row: FitPlanRow) {
    if (!row.trackIds.includes(activeTrackId ?? "")) ontrack?.(row.trackIds[0]!);
  }
  function detail(row: FitPlanRow) {
    go(row);
    ontab("merge", row.after.tracks < row.before.tracks ? row.after.tracks : undefined);
  }

  // ── 들어 보기 ──
  const good = $derived(plan && !plan.problem ? plan : undefined);
  const gone = $derived(good ? planDropped(good) : []);
  const touched = $derived(good ? planTouched(good) : []);
  const heard = $derived({ song: good?.song ?? song, dropped: gone, trimmed: good?.merges.flatMap((m) => m.trimmed) ?? [], reshaped: good?.merges.flatMap((m) => m.reshaped) ?? [], moves: [] });
  const everyTrack = $derived(song.tracks.map((tr) => tr.id));
  const canListen = $derived(!!onlisten && touched.length > 0);
  const make = (mode: MergeListenMode) => mergeListenSong(song, heard, everyTrack, mode, false, profile);
  const ear = new DropListen(() => ({ song, can: canListen, notes: gone.length > 0 ? gone.map((d) => d.note) : touched, cursor, listening, make, onlisten, onstop: onstoplisten }));
  const silent = $derived(gone.length > 0 && gone.every((d) => d.note.vol <= 0));
  const barView = $derived(good && ear.shownBar !== undefined && ear.bars[ear.shownBar] ? barViewNotes(song, heard, everyTrack.filter((id) => song.tracks.some((tr) => tr.id === id && !tr.mute)), ear.bars[ear.shownBar]!) : undefined);
  const barHead = $derived.by(() => {
    const b = ear.shownBar !== undefined ? ear.bars[ear.shownBar] : undefined;
    if (!b || !ear.barListening || ear.barIndex !== ear.shownBar || listenAt === undefined) return undefined;
    const from = toFloat(b.from);
    const length = toFloat(b.to) - from;
    return length > 0 ? Math.min(1, Math.max(0, (listenAt - from) / length)) : undefined;
  });
  $effect(() => {
    void plan;
    untrack(() => ear.reset());
  });
  $effect(() => () => untrack(() => onstoplisten?.()));
  // 세 보기에 빠지는 음, 끝이 바뀌는 음, 많이 빠지는 마디를 표시하게 알린다
  $effect(() => {
    const marks = good ? planMarks(base, good) : undefined;
    untrack(() => onmarks?.(marks));
  });
  $effect(() => () => untrack(() => onmarks?.(undefined)));

  /** 빠지는 음을 악기 줄마다 */
  const lists = $derived(good?.rows.map((row) => ({ row, drops: good.drops.filter((d) => row.trackIds.includes(d.trackId)) })).filter((x) => x.drops.length > 0) ?? []);
  let more = $state<Record<string, number>>({});

  const changed = $derived(good !== undefined && (good.changed || base !== song));
  function apply() {
    if (!good || !changed || busy) return;
    // 보던 악보가 없어지면 합쳐진 악보로 간다
    const playerId = song.tracks.find((tr) => tr.id === activeTrackId)?.playerId;
    const into = good.rows.find((r) => r.players.includes(playerId ?? ""))?.players.find((id) => good.song.players.some((x) => x.id === id));
    onapply(fitPlanSong(song, good.song, t("ui.fitPlan")), into);
  }
  const blockedRows = $derived(good?.rows.filter((r) => r.blocked) ?? []);
  const chars = (n: number) => t("ui.fitPlanChars", { count: n.toLocaleString() });
</script>

<section class="plan" aria-label={t("ui.fitPlan")}>
  <p class="muted">{t("ui.fitPlanIntro", { limit: widestLimit(profile) })}</p>
  <div class="row">
    <strong id="fit-plan-target">{t("ui.fitPlanTarget")}</strong>
    <span class="pick" role="group" aria-labelledby="fit-plan-target">
      {#each targets as n (n)}<button class:on={target === n} aria-pressed={target === n} onclick={() => pickTarget(n)}>{n}</button>{/each}
    </span>
    <label>{t("ui.fitPlanOwn")} <input class="own" type="number" min="1" max={FIT_PLAN_MOST} step="1" value={target} onchange={(e) => pickTarget(e.currentTarget.valueAsNumber)} /></label>
    {#if plan}<span class="muted">{t("ui.fitPlanNow", plan.before)}</span>{/if}
  </div>
  <div class="row">
    <span class="row" role="radiogroup" aria-label={t("ui.fitPlanTrim")}>
      <strong>{t("ui.fitPlanTrim")}</strong>
      {#each CUTS as c (c.id)}<label><input type="radio" name="fit-plan-cut" checked={cut === c.id} onchange={() => (cut = c.id)} /> {t(c.label)}</label>{/each}
    </span>
    <label><input type="checkbox" bind:checked={books} /> {t("ui.fitPlanBooks")}</label>
    <label title={t("ui.trimMoreRestHelp")}><input type="checkbox" bind:checked={moreRest} /> {t("ui.trimMoreRest")}</label>
  </div>

  {#if busy}
    <div class="row" role="status">
      <progress max="100" value={percent} aria-label={t("ui.fitPlan")}></progress>
      <span>{t(progress?.stage === "fit" ? "ui.fitPlanBusyFit" : "ui.fitPlanBusy", { percent })}</span>
      <button class="small" onclick={stop}>{t("ui.mergeTargetStop")}</button>
    </div>
  {:else if ended}
    <div class="row" role="status">
      <span class:warn={ended === "failed"}>{t(ended === "failed" ? "ui.fitPlanFailed" : "ui.fitPlanStopped")}</span>
      <button class="small" onclick={() => again++}>{t("ui.fitPlanAgain")}</button>
    </div>
  {/if}

  {#if plan?.problem}
    <p class="warn" role="status">
      {plan.problem.kind === "solo" ? t("ui.fitPlanSolo", { count: plan.problem.instruments, target }) : t("ui.fitPlanTooFew", { count: plan.problem.least, target })}
      {#if Object.keys(fixed).length > 0}<button class="small" onclick={() => (fixed = {})}>{t("ui.fitPlanAllAuto")}</button>{/if}
    </p>
  {/if}

  {#if good && good.tracks > target}
    <div class="short" class:old={busy} role="status" aria-label={t("ui.fitPlanShort")}>
      <span class="warn">{t(SHORT_LABEL[cut], { tracks: good.tracks, target })}{#if good.rows.some((r) => fixOf(r.key).keep || byHand(r))}{" "}{t("ui.fitPlanShortFixed")}{/if}</span>
      {#each wider as w (w.cut)}
        <span class="row">
          <button class="small" disabled={busy} onclick={() => (cut = w.cut)}>{t("ui.fitPlanShortUse", { level: t(CUTS.find((c) => c.id === w.cut)!.label) })}</button>
          <span class="small" class:muted={w.tracks === undefined}>{w.tracks === undefined ? t("ui.trimWaiting") : `${t("ui.fitPlanTracks", { count: w.tracks })} · ${lossText({ dropped: w.dropped ?? 0 })}`}</span>
        </span>
      {/each}
    </div>
  {/if}

  {#if good}
    <ul class="rows" class:old={busy} aria-label={t("ui.fitPlanRows")}>
      {#each good.rows as row (row.key)}
        {@const fix = fixOf(row.key)}
        {@const hand = byHand(row)}
        {@const name = rowName(row)}
        {@const scores = scoresOf(row)}
        {@const swaps = scores.filter((x) => x.to !== x.from)}
        {@const out = folded(row)}
        <li aria-label={name}>
          <div class="cell who">
            <button class="link" title={t("ui.fitPlanGo")} onclick={() => go(row)}><span class="dot" style:background={color(row.trackIds[0]!)}></span><strong>{name}</strong></button>
            {#if row.percussion}<span class="tag">{t("ui.fitPlanPercTag")}</span>{/if}
            <span class="muted small">
              {t("ui.fitPlanWas")} {t("ui.fitPlanTracks", { count: row.before.tracks })} · <span class:warn={row.before.over}>{chars(row.before.longest)}</span>{#if row.before.over}{" "}{t("ui.fitPlanLimit", { limit: limitText(row).toLocaleString() })}{/if}
            </span>
            {#each scores as x (x.key)}
              <label class="small">
                {scores.length > 1 ? scoreName(x.playerId) : t("ui.instrument")}
                <select value={x.to} disabled={!x.can} title={x.can ? undefined : t("ui.fitPlanSwapNo")} aria-label={`${scoreName(x.playerId)} ${t("ui.instrument")}`} onchange={(e) => setInstrument(x.key, x.from, e.currentTarget.value)}>
                  {#each x.can ? fitInstruments(profile) : [x.from] as id (id)}<option value={id}>{instrumentName(id)}{isPending(profile, "newInstrumentValues", id) ? ` (${t("ui.pickPending")})` : ""}</option>{/each}
                </select>
              </label>
            {/each}
          </div>
          <div class="cell what">
            {#each swaps as x (x.key)}<span>{row.players.length > 1 ? `${scoreName(x.playerId)}: ` : ""}{t("ui.fitPlanSwap", { from: instrumentName(x.from), to: instrumentName(x.to) })}</span>{/each}
            {#if row.steps.length === 0 && swaps.length === 0}<span class="muted">{t("ui.fitPlanNone")}</span>{/if}
            {#each row.steps as step, i (i)}<span>{DIGITS[i]} {stepText(step, row)}</span>{/each}
            {#if row.missed}<span class="warn small">{t("ui.fitPlanMissed")}</span>{/if}
          </div>
          <div class="cell">
            <span><span class="muted small">{t("ui.fitPlanResult")}</span> {t("ui.fitPlanTracks", { count: row.after.tracks })}{#if row.tempoTrack}{" "}{t("ui.fitPlanTempoTrack")}{/if} · {chars(row.after.longest)}</span>
            {#if row.after.dropped > 0}<span class="lost">{t("ui.mergeTargetDrop", { count: row.after.dropped })}</span>{:else}<span class="muted small">{t("ui.mergeTargetNoDrop")}</span>{/if}
            {#if row.after.trimmed > 0}<span class="muted small">{t("ui.fitPlanShorter", { count: row.after.trimmed })}</span>{/if}
            {#if row.after.toBack > 0}<span class="muted small">{t("ui.fitPlanToBack", { count: row.after.toBack })}</span>{/if}
          </div>
          <div class="cell choose">
            <span class="pick" role="group" aria-label={`${name} ${t("ui.fitPlanCount")}`}>
              <button class:on={!hand && !fix.keep} aria-pressed={!hand && !fix.keep} disabled={fix.keep ?? false} onclick={() => toAuto(row)}>{t("ui.fitPlanAuto")}</button>
              <button class:on={hand && !fix.keep} aria-pressed={hand && !fix.keep} disabled={fix.keep ?? false} onclick={() => !hand && toHand(row)}>{t("ui.fitPlanHand")}</button>
            </span>
            {#if hand && !fix.keep}
              <select aria-label={`${name} ${t("ui.fitPlanCount")}`} value={choiceKey(fix.tracks!, fix.way)} onchange={(e) => pickChoice(row, e.currentTarget.value)}>
                {#if row.range.together !== undefined}
                  <optgroup label={t("ui.fitPlanTogether")}>
                    {#each choices(row, "together") as c (c.tracks)}<option value={choiceKey(c.tracks, "together")}>{t("ui.fitPlanTracks", { count: c.tracks })}{c.found ? ` · ${lossText(c.found)}` : ""}</option>{/each}
                  </optgroup>
                  <optgroup label={t("ui.fitPlanApart")}>
                    {#each choices(row, "apart") as c (c.tracks)}<option value={choiceKey(c.tracks, "apart")}>{t("ui.fitPlanTracks", { count: c.tracks })}{c.found?.split ? ` (${c.found.split.join(" + ")})` : ""}{c.found ? ` · ${lossText(c.found)}` : ""}</option>{/each}
                  </optgroup>
                {:else}
                  {#each choices(row) as c (c.tracks)}<option value={choiceKey(c.tracks)}>{t("ui.fitPlanTracks", { count: c.tracks })}{c.found ? ` · ${lossText(c.found)}` : ""}</option>{/each}
                {/if}
              </select>
            {/if}
            <label class="small" title={t("ui.fitPlanKeepHelp")}><input type="checkbox" checked={fix.keep ?? false} onchange={(e) => setFix(row.key, { keep: e.currentTarget.checked })} /> {t("ui.fitPlanKeep")}</label>
            {#if row.duo.can || row.duo.on}
              <label class="small"><input type="checkbox" checked={fix.duo ?? row.duo.on} onchange={(e) => setFix(row.key, { duo: e.currentTarget.checked })} /> {t("ui.duoPlay")}</label>
            {/if}
          </div>
          {#if swaps.length > 0}
            <div class="wide small" role="status">
              {#if row.percussion}{t("ui.fitPlanSwapPitchless", { name: instrumentName(row.instrument) })}{:else if out > 0}<span class="warn">{t("ui.fitPlanSwapFolded", { name: instrumentName(row.instrument), count: out })}</span>{:else}<span class="muted">{t("ui.fitPlanSwapInRange", { name: instrumentName(row.instrument) })}</span>{/if}
            </div>
          {/if}
          {#if row.blocked}
            <div class="wide warn" role="status">
              {row.blocked.kind === "over" ? t(cut === "none" || fix.keep ? "ui.fitPlanNoFit" : "ui.fitPlanNoFitAll", { left: row.blocked.left }) : t("ui.trimStuckText", { list: row.blocked.trackIds.map(trackName).join(", ") })}
              {#if row.blocked.kind === "over"}
                {#if cut !== "inner" && !fix.keep}<button class="small" onclick={() => (cut = "inner")}>{t("ui.fitPlanAllowTrim")}</button>{/if}
                <button class="small" onclick={() => (books = true)}>{t("ui.fitPlanBooks")}</button>
              {/if}
            </div>
          {/if}
          {#if row.apart}<div class="wide muted small">{t(BLOCK_LABEL[row.apart], { name })}</div>{/if}
          {#if row.empty > 0 || row.locked > 0}
            <div class="wide muted small">{#if row.empty > 0}{t("ui.fitPlanEmpty", { count: row.empty })}{" "}{/if}{#if row.locked > 0}{t("ui.fitPlanLocked", { count: row.locked })}{/if}</div>
          {/if}
          {#if row.percussion && (row.before.over || row.lengths.length > 0 || fix.split || (fix.longer ?? "none") !== "none")}
            <div class="wide perc" role="group" aria-label={`${name} ${t("ui.fitPlanPerc")}`}>
              <div class="row">
                <label><input type="radio" name={`perc-${row.key}`} checked={!fix.split} onchange={() => setFix(row.key, { split: false })} /> {t("ui.fitPlanPercOne")}</label>
                <label><input type="radio" name={`perc-${row.key}`} checked={fix.split ?? false} onchange={() => setFix(row.key, { split: true })} /> {t("ui.fitPlanPercSplit")}</label>
                <span class="muted small">{t("ui.fitPlanPercSplitHelp")}</span>
              </div>
              <HitFit
                longer={fix.longer ?? "none"}
                onlonger={(longer) => setFix(row.key, { longer })}
                lengths={row.lengths}
                hits={row.hits}
                onkeep={(key, keep) => {
                  const next = new Set(keepHits);
                  if (keep) next.add(key);
                  else next.delete(key);
                  keepHits = next;
                }}
                name={trackName}
              />
            </div>
          {/if}
          {#if row.options.length > 1}
            <details class="wide small">
              <summary>{t("ui.fitPlanOptions")}</summary>
              <ul class="options">
                {#each row.options as o (choiceKey(o.tracks, o.way))}
                  <li>
                    {t("ui.fitPlanTracks", { count: o.tracks })}{#if o.way}{" "}({o.way === "together" ? t("ui.fitPlanTogether") : (o.split?.join(" + ") ?? t("ui.fitPlanApart"))}){/if} · {lossText(o)}{#if o.trimmed > 0}{" · "}{t("ui.fitPlanShorter", { count: o.trimmed })}{/if}
                  </li>
                {/each}
              </ul>
              <button class="small" onclick={() => detail(row)}>{t("ui.fitPlanDetail")}</button>
            </details>
          {/if}
        </li>
      {/each}
    </ul>

    <div class="total" class:old={busy} role="status" aria-label={t("ui.fitPlanSum")}>
      <div class="row">
        <strong class="big">{t("ui.fitPlanFromTo", { from: good.before.tracks, to: good.tracks })}</strong>
        {#if good.dropped > 0}<span class="lost">{t("ui.mergeTargetDrop", { count: good.dropped })}</span>{:else}<span>{t("ui.mergeTargetNoDrop")}</span>{/if}
        {#if good.trimmed > 0}<span>{t("ui.fitPlanShorter", { count: good.trimmed })}</span>{/if}
        <span>{t("ui.fitPlanVolumes", { count: good.books })}</span>
        <span>{t("ui.fitPlanPeople", { count: good.people })}</span>
      </div>
      {#if good.tracks < target}<span class="muted small">{t("ui.fitPlanSpare", { count: target - good.tracks })}</span>{/if}
      {#each others as o (o.target)}
        <span class="muted small">{o.dropped > 0 ? t("ui.fitPlanOther", { target: o.target, dropped: o.dropped }) : t("ui.fitPlanOtherNone", { target: o.target })}</span>
      {/each}
      {#if blockedRows.length > 0}<span class="warn small">{t("ui.fitPlanLeft", { list: blockedRows.map(rowName).join(", ") })}</span>{/if}
    </div>

    {#if canListen}
      <DropListenRow
        {ear}
        modes={[
          { id: "before", label: "ui.trimBefore" },
          { id: "after", label: "ui.trimAfter" },
          { id: "dropped", label: "ui.mergeListenDropped", disabled: gone.length === 0 },
        ]}
        {listening}
        {silent}
      >
        {#if barView && ear.shownBar !== undefined}
          <MergeBarView view={barView} title={t("ui.mergeListenBar", { bar: ear.barLabel(ear.shownBar), n: ear.shownBar + 1, count: ear.bars.length })} mode={ear.mode} head={barHead} {color} onpick={(note) => onseek(note.start)} />
        {/if}
      </DropListenRow>
    {/if}
    {#if good.heavy.length > 0}<p class="small warn">{t("ui.fitPlanHeavy", { list: [...new Set(good.heavy.map((h) => h.bar))].slice(0, 12).join(", "), count: new Set(good.heavy.map((h) => h.bar)).size })}</p>{/if}
    {#each lists as { row, drops } (row.key)}
      {@const shown = more[row.key] ?? PAGE}
      <details>
        <summary>{t("ui.trimList")}: {rowName(row)} ({row.after.dropped})</summary>
        <ul class="drops">
          {#each drops.slice(0, shown) as d (d.notes[0]!.id)}
            {@const head = d.notes[0]!}
            {@const at = canListen ? listenBarOf(ear.bars, song, head) : -1}
            <li>
              {#if at >= 0}<button class="small" aria-pressed={ear.barListening && ear.barIndex === at} title={t("ui.mergeListenThisBar")} aria-label={`${t("ui.trimBar", { bar: barAt(song.timeSig, head.start) })} ${t("ui.mergeListenThisBar")}`} onclick={() => ear.listenBar(at)}>{ear.barListening && ear.barIndex === at ? "■" : "▶"}</button>{/if}
              <button class="small" onclick={() => onseek(head.start)}>{place(head.start)}</button>
              <span><span class="dot" style:background={color(d.trackId)}></span>{trackName(d.trackId)}{#if !row.percussion}{" · "}{pitchLabel(head.pitch)}{/if} <span class="muted">v{head.vol} · {t(WHY_LABEL[d.why])}</span></span>
            </li>
          {/each}
        </ul>
        {#if drops.length > shown}<button class="small" onclick={() => (more = { ...more, [row.key]: shown + PAGE })}>{t("ui.fitPlanMore", { count: Math.min(PAGE, drops.length - shown) })}</button>{/if}
      </details>
    {/each}
    <footer>
      <span class="muted small">{changed ? t("ui.fitPlanBefore") : t("ui.fitPlanSame")}</span>
      <button class="primary" disabled={busy || !changed} onclick={apply}>{good.dropped > 0 ? t("ui.trimApply", { count: good.dropped }) : t("ui.apply")}</button>
    </footer>
  {/if}
</section>

<style>
  .plan {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  p,
  ul {
    margin: 0;
    padding: 0;
  }
  ul {
    list-style: none;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }
  .own {
    width: 4.5em;
  }
  .pick {
    display: inline-flex;
  }
  .pick button {
    border-radius: 0;
    margin-left: -1px;
  }
  .pick button:first-child {
    border-radius: var(--radius-inner) 0 0 var(--radius-inner);
    margin-left: 0;
  }
  .pick button:last-child {
    border-radius: 0 var(--radius-inner) var(--radius-inner) 0;
  }
  .pick button.on {
    background: var(--accent-soft);
    border-color: var(--accent-focus);
    font-weight: 600;
  }
  .rows > li {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.1fr);
    gap: 4px 12px;
    padding: 8px 4px;
    border-top: 1px solid var(--line);
  }
  .rows > li:last-child {
    border-bottom: 1px solid var(--line);
  }
  .cell {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-width: 0;
    font-variant-numeric: tabular-nums;
  }
  .choose {
    flex-flow: row wrap;
    align-items: center;
    align-content: flex-start;
    gap: 4px 10px;
  }
  .choose select {
    max-width: 100%;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .perc {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  .link {
    max-width: 100%;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    white-space: normal;
  }
  .tag {
    padding: 0 6px;
    border-radius: var(--radius-inner);
    background: var(--accent-soft);
    font-size: var(--size-label);
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 4px;
    border-radius: 50%;
    vertical-align: middle;
  }
  .total {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    font-variant-numeric: tabular-nums;
  }
  .big {
    font-size: var(--size-title);
  }
  .short {
    display: grid;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  .old {
    opacity: 0.6;
  }
  .warn {
    color: var(--danger);
  }
  .lost {
    font-weight: 600;
  }
  .small {
    font-size: var(--size-label);
  }
  .options {
    margin: 4px 0;
  }
  .drops {
    max-height: 30dvh;
    overflow-y: auto;
  }
  .drops li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 1px 0;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
  }
  @media (max-width: 640px) {
    .rows > li {
      grid-template-columns: 1fr;
      padding: 10px;
      margin-bottom: 8px;
      border: 1px solid var(--line);
      border-radius: var(--radius-inner);
    }
  }
</style>
