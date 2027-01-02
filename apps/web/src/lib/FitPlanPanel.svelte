<script lang="ts">
  import { barAt, barBeatAt, cmp, isPending, isSoloInstrument, toFloat, trackInstrument, type Command, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { basisKey, FIT_PLAN_CUTS, fitPlanSong, trackLimits, limitOf, widestLimit, type FitPlan, type FitPlanChoice, type FitPlanCut, type FitPlanDrop, type FitPlanFix, type FitPlanKnown, type FitPlanOption, type FitPlanProgress, type FitPlanRow, type FitPlanStep, type FitPlanWay, instrumentKey, instrumentSlots, keySaving, KEY_SHIFTS, soundStats, bestOctave, type InstrumentCase, type SlotAdvice, guessMelody, type VoiceFixWay, type VoicePlace, type FitPlanVoiceFix } from "@mmlce/mml";
  import { untrack } from "svelte";
  import { barViewNotes, listenBarOf, MERGE_LEVEL_KEY, mergeListenSong, parseMergeLevel, pitchLabel, type MergeListenMode } from "./chordTools";
  import { DropListen } from "./dropListen.svelte";
  import DropListenRow from "./DropListenRow.svelte";
  import { boundPlan, heardBy, heardRefs, FIT_PLAN_MOST, FIT_PLAN_TARGET_KEY, fitInstruments, fitTargets, joinsWith, otherTargets, parseFitTarget, planDropped, planMarks, planTouched, richer, roughCount, triedCount, widerCuts, type FitPlanCompare, type FitPlanMarks } from "./fitPlanJob";
  import { fitPlanSession, planKey, type FitPlanTotal } from "./fitPlanSession";
  import LinePicker from "./LinePicker.svelte";
  import VoiceFixMore from "./VoiceFixMore.svelte";
  import { moreOptions, VOICE_FIX_MORE } from "./voiceFixOptions";
  import FitPane from "./FitPane.svelte";
  import FitPart from "./FitPart.svelte";
  import HitFit from "./HitFit.svelte";
  import PlanFaults from "./PlanFaults.svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import { caseKey, signedCount, slotInstrument, slotOctave, withSlot } from "./instrumentKeyJob";
  import { fitAdviceJob, fitPlanJob, fitPlanTableJob, instrumentKeyJob } from "./jobs";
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
    /** 악기를 바꾼 곡 만들기와 악기와 조 비교 창 */
    compare: FitPlanCompare;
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
    /** 연주 누락음이 남은 자리에 표시 마커를 넣은 곡 */
    marked: (song: Song, places: readonly VoicePlace[]) => Song;
  }
  let { song, profile, colors, locked, activeTrackId, where, compare, cursor, listening, listenAt, onlisten, onstoplisten, onmarks, ontrack, onseek, ontab, onapply, marked }: Props = $props();

  const CUTS = [
    { id: "inner", label: "ui.mergeLimitNone" },
    { id: "double", label: "ui.mergeLimitDouble" },
    { id: "none", label: "ui.fitPlanCutNone" },
  ] as const satisfies readonly { id: FitPlanCut; label: string }[];
  const SHORT_LABEL = { none: "ui.fitPlanShortNone", double: "ui.fitPlanShortDouble", inner: "ui.fitPlanShortInner" } as const satisfies Record<FitPlanCut, string>;
  const WHY_LABEL = { double: "ui.mergeReasonDoubled", inner: "ui.mergeReasonMiddle", high: "ui.trimReasonHigh", low: "ui.trimReasonLow", join: "ui.trimReasonJoin", hit: "ui.trimReasonHit", room: "ui.mergeReasonRoom", voice: "ui.fitPlanVoice" } as const satisfies Record<FitPlanDrop["why"], string>;
  const PAGE = 60;

  const targets = $derived(fitTargets(profile));
  let target = $state(loadStored(FIT_PLAN_TARGET_KEY, parseFitTarget));
  // 빼는 음 제한의 처음 값은 화음 병합 칸에서 기억한 값. 여기서 바꿔도 그 칸의 기억은 바꾸지 않는다
  const session = fitPlanSession;
  const was = untrack(() => session.resume(song));
  let cut = $state<FitPlanCut>(was?.cut ?? loadStored(MERGE_LEVEL_KEY, (raw) => FIT_PLAN_CUTS[parseMergeLevel(raw) - 1]!));
  let books = $state(was?.books ?? false);
  let moreRest = $state(was?.moreRest ?? false);
  let fixed = $state.raw<Readonly<Record<string, FitPlanFix>>>(was?.fixed ?? {});
  let keepHits = $state.raw<ReadonlySet<string>>(was?.keepHits ?? new Set());

  // 연주 누락음: 고치는 정도와 방식은 연주 누락음 고치기 창과 같다. 처음 값은 고치지 않음 (음이 바뀌므로 사용자가 켠다)
  const VOICE_STEPS = [
    { id: 0, label: "ui.fitPlanVoiceOff" },
    { id: 1, label: "ui.voiceFixStep1" },
    { id: 2, label: "ui.voiceFixStep2" },
  ] as const;
  const VOICE_WAYS = [
    { id: "less", label: "ui.voiceFixWay_less", help: "ui.voiceFixWay_lessHelp" },
    { id: "safe", label: "ui.voiceFixWay_safe", help: "ui.voiceFixWay_safeHelp" },
  ] as const satisfies readonly { id: VoiceFixWay; label: string; help: string }[];
  let voiceStep = $state<0 | 1 | 2>(was?.voices.step ?? 0);
  let voiceWay = $state<VoiceFixWay>(was?.voices.way ?? "less");
  let voiceMelody = $state.raw<ReadonlySet<string> | undefined>(was?.voices.melody);
  let voiceMore = $state.raw(was?.voices.more ?? VOICE_FIX_MORE);
  let voiceMark = $state(was?.voices.mark ?? true);
  // 화면을 만들 때마다 실제 악기 표가 새로 생기므로, 내용이 같으면 다시 계산하지 않게 글자로 견준다
  const heardText = $derived(JSON.stringify(heardRefs(song, compare.sounding)));
  const realRefs = $derived(JSON.parse(heardText) as ReturnType<typeof heardRefs>);
  const melody = $derived(voiceMelody ?? new Set([voiceStep > 0 ? guessMelody(song, profile, { canonicalOf: heardBy(realRefs) }) : undefined].filter((id) => id !== undefined)));
  const voices = $derived<FitPlanVoiceFix | undefined>(voiceStep > 0 && profile.voiceLimit ? { near: voiceStep === 2, way: voiceWay, melody, ...moreOptions(voiceMore) } : undefined);
  const lines = $derived(song.tracks.map((tr) => ({ id: tr.id, name: tr.name, color: tr.color })));
  const voiceNumbers = $derived({ voices: profile.voiceLimit?.voices ?? 0, left: (profile.voiceLimit?.voices ?? 0) - (profile.voiceLimit?.spare ?? 0), hold: Number(((profile.voiceLimit?.holdMs ?? 0) / 1000).toFixed(2)), clear: Number(((profile.voiceLimit?.clearMs ?? 0) / 1000).toFixed(2)) });

  const SAME: InstrumentCase = { semitones: 0, instruments: {}, octaves: {} };
  /** 바꾼 악기와 옥타브. 계획은 이것을 적용한 곡(base)으로 계산하고, 듣기와 표시는 지금 곡과 견준다 */
  let choice = $state.raw<InstrumentCase>(was?.choice ?? SAME);
  const songOf = (c: InstrumentCase): Song => (caseKey(c) === caseKey(SAME) ? song : untrack(() => compare.songFor(c)) ?? song);
  const base = $derived.by(() => {
    // 사운드팩이 바뀌면 바꾼 악기의 번호도 달라진다
    void heardText;
    return songOf(choice);
  });
  /** 센 값이 기대는 것: 곡, 게임 규칙, 잠금, 실제 악기 */
  const basis = $derived(basisKey({ song, profile, locked, canonicalOf: heardBy(realRefs), choice: { heardText } }));

  // ── 계산 ──
  const job = fitPlanJob();
  const otherJob = fitPlanJob();
  const tableJob = fitPlanTableJob();
  let progress = $state.raw<FitPlanProgress | undefined>(undefined);
  let busy = $state(false);
  let ended = $state<"stopped" | "failed" | undefined>(undefined);
  let again = $state(0);
  let plan = $state.raw<FitPlan | undefined>(undefined);
  const good = $derived(plan && !plan.problem ? plan : undefined);
  /** 보이는 계획을 센 조건. 계산을 멈추면 앞에서 센 계획이 남으므로, 지금 조건과 다르면 적용할 수 없다 */
  let planFor = $state<string | undefined>(undefined);
  let others = $state.raw<readonly { readonly target: number; readonly dropped?: number }[]>([]);
  /** 목표에 못 닿았을 때, 음을 더 빼면 몇 트랙까지 되고 얼마나 빠지는지. 단계는 사용자가 골라야 바뀐다 */
  let wider = $state.raw<readonly { readonly cut: FitPlanCut; readonly tracks?: number; readonly dropped?: number }[]>([]);
  /** 직접 고르는 목록 (묶음 이름 → 트랙 수마다 빠지는 음). 누르지 않아도 뒤에서 모두 센다 */
  let table = $state.raw<Readonly<Record<string, readonly FitPlanChoice[]>>>({});
  let tabling = $state(false);
  /** 빠른 계획을 보여 준 뒤 음이 덜 빠지는 조합을 더 찾는 일: 지금 계획(센 조합 수), 직접 고르는 목록(남은 트랙 수) */
  let digging = $state.raw<{ readonly kind: "plan" | "table"; readonly count: number } | undefined>(undefined);
  let paused = $state(session.paused);
  /** 더 찾기 전에 빠지던 음 수. 더 찾은 결과를 보여 줄 때만 있다 */
  let dugFrom = $state<number | undefined>(undefined);
  /** 듣는 동안 찾은 더 나은 계획. 듣던 것이 바뀌지 않게 멈춘 뒤에 바꾼다 */
  let better = $state.raw<{ readonly plan: FitPlan; readonly from: number } | undefined>(undefined);
  $effect(() => {
    if (!better || listening) return;
    plan = better.plan;
    dugFrom = better.from;
    better = undefined;
  });
  /** 악기와 옥타브를 바꾼 곡마다 센 값을 읽고 더한다 */
  function knownOf(c: InstrumentCase) {
    const kind = caseKey(c);
    return { get: () => session.known.get(kind) ?? {}, learn: (more: FitPlanKnown) => void session.known.set(kind, { ...session.known.get(kind), ...more }) };
  }
  const planName = (key: string) => `${basis}|${key}`;
  const requestFor = (start: Song) => ({ song: start, profile, target, cut, books, moreRest, fixed, locked: [...locked], keepHits: [...keepHits], heard: realRefs, ...(voices ? { voices } : {}) });
  const fresh = $derived(planFor !== undefined && planFor === planName(planKey(requestFor(base), caseKey(choice))));
  $effect(() => {
    session.picks = { cut, books, moreRest, fixed, keepHits, choice, voices: { step: voiceStep, way: voiceWay, melody: voiceMelody, more: voiceMore, mark: voiceMark } };
  });
  $effect(() => {
    void again;
    const start = base;
    session.use(song, basis);
    const counted = knownOf(choice);
    const { learn } = counted;
    const kind = caseKey(choice);
    const tableKey = `${cut}|${kind}`;
    const request = requestFor(start);
    const key = planKey(request, kind);
    const named = planName(key);
    const deepKey = planKey(request, kind, true);
    const ready = session.plan(deepKey) ?? session.plan(key);
    const goals = targets;
    let live = true;
    /** 다른 단계나 목표의 합계. 앞에서 계산한 것은 다시 쓴다 */
    const totalOf = async (change: { readonly cut?: FitPlanCut; readonly target?: number }, deep = false): Promise<FitPlanTotal | undefined> => {
      const other = { ...request, ...change, deep };
      const name = planKey(other, kind, deep);
      const hit = session.totals.get(name);
      if (hit) return hit;
      const found = await otherJob.run({ ...other, known: counted.get() }, (p) => live && learn(p.known));
      if (!live || !found) return undefined;
      learn(found.known);
      return session.count(name, found);
    };
    untrack(() => {
      progress = undefined;
      ended = undefined;
      others = [];
      wider = [];
      table = session.tables.get(tableKey) ?? {};
      tabling = false;
      digging = undefined;
      dugFrom = undefined;
      better = undefined;
      busy = !ready;
      if (ready) [plan, planFor] = [ready, named];
    });
    // 앞에서 만든 계획이 있으면 기다림 없이 이어지므로, 여기서 읽는 것이 다시 계산을 부르지 않게 한다
    const work = async () => {
      let found = ready;
      if (!found) {
        const made = await job.run({ ...request, known: counted.get() }, (p) => {
          if (!live) return;
          learn(p.known);
          progress = p;
        });
        if (!live || !busy) return;
        busy = false;
        if (!made) return void (ended = "failed");
        learn(made.known);
        plan = found = boundPlan(song, made, start);
        planFor = named;
        session.keep(key, found);
      }
      if (found.problem) return;
      const { tracks, before } = found;
      const seen = (change: { readonly cut?: FitPlanCut; readonly target?: number }) => session.totals.get(planKey({ ...request, ...change }, kind, true)) ?? session.totals.get(planKey({ ...request, ...change }, kind));
      // 더 빼도 트랙이 줄지 않는 단계는 권하지 않는다
      const showWider = () => {
        wider = tracks <= request.target ? [] : widerCuts(request.cut).flatMap((id) => {
          const sum = seen({ cut: id });
          return !sum ? [{ cut: id }] : sum.problem || sum.tracks >= tracks ? [] : [{ cut: id, tracks: sum.tracks, dropped: sum.dropped }];
        });
      };
      const rest = otherTargets(goals, request.target, before.tracks);
      // 그 목표에도 못 닿으면 "그 트랙 수면 음이 이만큼 빠진다"고 말할 수 없다
      const showOthers = () => {
        others = rest.flatMap((goal) => {
          const sum = seen({ target: goal });
          return !sum ? [{ target: goal }] : sum.problem || sum.tracks > goal ? [] : [{ target: goal, dropped: sum.dropped }];
        });
      };
      showWider();
      showOthers();
      tabling = true;
      for (const { cut: id } of wider) {
        await totalOf({ cut: id });
        if (!live) return;
        showWider();
      }
      const fill = async (deep: boolean) => {
        const counts = await tableJob.run({ ...request, known: counted.get(), deep }, (p) => {
          if (!live) return;
          learn(p.known);
          table = richer(table, p.rows);
          session.tables.set(tableKey, table);
          if (deep) digging = { kind: "table", count: roughCount(table) };
        });
        if (!live || !counts) return;
        learn(counts.known);
        table = counts.rows;
        session.tables.set(tableKey, table);
      };
      await fill(false);
      if (!live) return;
      tabling = false;
      // 견줄 수 있게 다른 목표의 합계도 이어서 계산한다
      for (const goal of rest) {
        await totalOf({ target: goal });
        if (!live) return;
        showOthers();
      }
      // 여기까지는 조합이 많으면 대표만 세었다. 이어서 음이 덜 빠지는 조합을 찾는다: 지금 계획부터, 다음에 직접 고르는 목록
      const digs = () => live && !untrack(() => paused);
      if (found.rough && digs()) {
        digging = { kind: "plan", count: 0 };
        const made = await otherJob.run({ ...request, known: counted.get(), deep: true }, (p) => {
          if (!digs()) return;
          learn(p.known);
          digging = { kind: "plan", count: triedCount(p.known) };
        });
        if (!live) return;
        if (made) {
          learn(made.known);
          const from = found.dropped;
          found = boundPlan(song, made, start);
          session.keep(deepKey, found);
          better = { plan: found, from };
        }
      }
      if (roughCount(table) > 0 && digs()) {
        digging = { kind: "table", count: roughCount(table) };
        await fill(true);
        for (const goal of rest) {
          if (!digs()) break;
          await totalOf({ target: goal }, true);
          if (live) showOthers();
        }
      }
      if (!live) return;
      digging = undefined;
      // 계산하지 못한 것은 계산하는 중으로 남기지 않는다
      others = others.filter((o) => o.dropped !== undefined);
      wider = wider.filter((w) => w.tracks !== undefined);
    };
    untrack(() => void work());
    return () => {
      live = false;
      job.cancel();
      otherJob.cancel();
      tableJob.cancel();
    };
  });
  $effect(() => () => {
    job.dispose();
    otherJob.dispose();
    tableJob.dispose();
    gainJob.dispose();
    adviceJob.dispose();
    keyJob.dispose();
  });
  function stop() {
    busy = false;
    ended = "stopped";
    job.cancel();
  }
  /** 더 찾기를 멈춘다. 지금까지 찾은 것은 둔다 */
  function pauseDig() {
    session.paused = paused = true;
    otherJob.cancel();
    tableJob.cancel();
  }
  function resumeDig() {
    session.paused = paused = false;
    again++;
  }
  /** 더 찾아볼 것이 남았는지 */
  const undug = $derived(!!good && (good.rough || roughCount(table) > 0));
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
  /** 직접 고를 수 있는 트랙 수와 빠지는 음. 목록을 다 세기 전에는 트랙 수만 있다 */
  function choices(row: FitPlanRow, way?: FitPlanWay): readonly FitPlanChoice[] {
    const listed = table[row.key]?.filter((c) => c.way === way);
    if (listed) return listed;
    const [most, least] = way === "together" ? [row.range.together!, 1] : [row.before.tracks, row.range.least];
    return Array.from({ length: Math.max(0, most - least + 1) }, (_, i) => ({ tracks: most - i, state: "wait" }));
  }
  function choiceText(c: FitPlanChoice): string {
    const tracks = `${t("ui.fitPlanTracks", { count: c.tracks })}${c.state === "ok" && c.split ? ` · ${t("ui.fitPlanSplit", { split: c.split.join(" + ") })}` : ""}`;
    return `${tracks} · ${c.state === "ok" ? lossText(c) : t(c.state === "no" ? "ui.fitPlanChoiceNo" : tabling || busy ? "ui.trimWaiting" : "ui.fitPlanChoiceWait")}`;
  }
  const lossText = (o: Pick<FitPlanOption, "dropped">) => (o.dropped > 0 ? t("ui.mergeTargetDrop", { count: o.dropped }) : t("ui.mergeTargetNoDrop"));

  /** 줄에 든 악보마다 바꿀 수 있는 악기 (지금 곡의 악기로 묶는다) */
  function scoresOf(row: FitPlanRow): { readonly key: string; readonly playerId: string; readonly from: string; readonly to: string; readonly octave: number; readonly can: boolean }[] {
    return row.players.flatMap((playerId) => {
      const own = song.tracks.filter((tr) => tr.playerId === playerId && row.trackIds.includes(tr.id));
      return [...new Set(own.map((tr) => trackInstrument(song, tr).canonical))].map((from) => {
        const key = instrumentKey(playerId, from);
        // 잠근 트랙과 장식품 악기(오르골, 축음기)는 여기서 바꾸지 않는다
        const can = !isSoloInstrument(profile, from) && !own.some((tr) => locked.has(tr.id));
        return { key, playerId, from, to: choice.instruments[key] ?? from, octave: choice.octaves[key] ?? 0, can };
      });
    });
  }
  type Score = ReturnType<typeof scoresOf>[number];
  const slots = $derived(new Map(instrumentSlots(song, profile).map((s) => [s.key, s])));
  /** 이 악보만 악기를 바꾼 경우. 옥타브는 접히는 음이 가장 적은 값으로 정한다 (아직 세지 않았으면 여기서 정한다) */
  function swapCase(key: string, to: string): InstrumentCase {
    const slot = slots.get(key)!;
    return withSlot(choice, slot, to, advised.get(key)?.rows.find((r) => r.canonical === to)?.octave ?? bestOctave(song, profile, slot, to, 0));
  }

  // ── 악기 목록의 접히는 음과 추천 ──
  const adviceJob = fitAdviceJob();
  let advised = $state.raw<ReadonlyMap<string, SlotAdvice>>(new Map());
  $effect(() => {
    const request = { song, profile, sounding: compare.sounding };
    untrack(() => (advised = new Map()));
    void adviceJob.run(request, (a) => (advised = new Map(advised).set(a.key, a)));
    return () => adviceJob.cancel();
  });
  /** 악보마다, 다른 줄과 같은 악기로 바꾸면 그 줄과 함께 병합할 수 있는 악기 */
  const joinable = $derived.by(() => {
    const out = new Map<string, ReadonlySet<string>>();
    for (const row of good?.rows ?? []) {
      if (row.percussion) continue;
      for (const x of scoresOf(row)) {
        if (!x.can) continue;
        const others = good!.rows.filter((r) => r !== row && !r.percussion && r.instrument !== x.to);
        const joins = [...new Set(others.map((r) => r.instrument))].filter((to) =>
          joinsWith(songOf(swapCase(x.key, to)), profile, locked, x.playerId, others.filter((r) => r.instrument === to).flatMap((r) => r.players)),
        );
        if (joins.length > 0) out.set(x.key, new Set(joins));
      }
    }
    return out;
  });
  function instrumentText(x: Score, id: string): string {
    const a = advised.get(x.key);
    const found = a?.rows.find((r) => r.canonical === id);
    const tags = [a?.advice.includes(id) ? t("ui.instrumentKeyAdvice") : "", isPending(profile, "newInstrumentValues", id) ? t("ui.pickPending") : ""].filter(Boolean);
    const octave = id === x.to ? x.octave : (found?.octave ?? 0);
    return [
      `${instrumentName(id)}${tags.length > 0 ? ` (${tags.join(", ")})` : ""}`,
      octave !== 0 ? t("ui.instrumentKeyOctaveN", { n: signedCount(octave) }) : "",
      found?.folded !== undefined && found.octave === octave ? t("ui.fitPlanFolded", { count: found.folded }) : "",
      joinable.get(x.key)?.has(id) ? t("ui.fitPlanJoinable", { name: instrumentName(id) }) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const openCompare = (key: string) => compare.open({ case: choice, slotKey: key, put: (c) => (choice = c) });

  // ── 병합 이득: 추천된 악기 가운데 다른 줄과 함께 병합할 수 있는 것만, 버튼을 눌렀을 때 계산한다 ──
  const gainJob = fitPlanJob();
  interface Gain {
    readonly id: string;
    /** 계산하는 중이면 undefined, 계획을 만들 수 없으면 none */
    readonly result?: { readonly tracks: number; readonly dropped: number } | "none";
  }
  let gains = $state.raw<{ readonly key: string; readonly list: readonly Gain[] } | undefined>(undefined);
  const gainful = (x: Score) => (advised.get(x.key)?.advice ?? []).filter((id) => joinable.get(x.key)?.has(id));
  async function countGains(x: Score) {
    const token = (gains = { key: x.key, list: gainful(x).map((id): Gain => ({ id })) });
    let mine: typeof gains = token;
    for (const { id } of token.list) {
      const c = swapCase(x.key, id);
      const counted = knownOf(c);
      const found = await gainJob.run({ ...requestFor(songOf(c)), known: counted.get() }, (p) => counted.learn(p.known));
      if (gains !== mine) return;
      if (found) counted.learn(found.known);
      const result = !found || found.problem ? ("none" as const) : { tracks: found.tracks, dropped: found.dropped };
      gains = mine = { key: x.key, list: mine.list.map((g) => (g.id === id ? { id, result } : g)) };
    }
  }
  // 계획의 조건이 바뀌면 센 이득은 맞지 않는다
  $effect(() => {
    void [requestFor(base), again];
    untrack(() => {
      gains = undefined;
      gainJob.cancel();
    });
  });

  // ── 조 알림: 넘친 트랙이 있고 조를 옮기면 글자 수가 눈에 띄게 줄 때만. 옮기는 것은 비교 창에서 사용자가 한다 ──
  const keyJob = instrumentKeyJob();
  let saving = $state.raw<ReturnType<typeof keySaving>>(undefined);
  const anyOver = $derived(good?.rows.some((r) => r.before.over) ?? false);
  $effect(() => {
    const c = choice;
    const { sounding, tuning } = compare;
    untrack(() => (saving = undefined));
    if (!anyOver) return;
    const found: { semitones: number; chars: number }[] = [];
    void keyJob
      .run({ song, profile, sounding, tuning, items: KEY_SHIFTS.map((semitones) => ({ id: String(semitones), case: { ...c, semitones } })) }, (row) => {
        if (row.stats) found.push({ semitones: row.case.semitones, chars: row.stats.chars });
      })
      .then((done) => {
        if (done) saving = keySaving(found);
      });
    return () => keyJob.cancel();
  });

  const swapped = (row: FitPlanRow) => scoresOf(row).filter((x) => x.to !== x.from);
  /** 악기를 바꾼 줄에서, 새 악기의 음역을 벗어나 옥타브가 바뀌어 나는 음. 재지 않은 악기면 undefined */
  const folded = (row: FitPlanRow) => (good && swapped(row).length > 0 ? soundStats(good.song, profile, good.song.tracks.filter((tr) => row.trackIds.includes(tr.id))).folded : 0);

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
      case "voice":
        return t("ui.fitPlanStepVoice", { cut: step.cut, removed: step.removed });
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
    const marks = good ? planMarks(song, good) : undefined;
    untrack(() => onmarks?.(marks));
  });
  $effect(() => () => untrack(() => onmarks?.(undefined)));

  /** 빠지는 음을 악기 줄마다 */
  const lists = $derived(good?.rows.map((row) => ({ row, drops: good.drops.filter((d) => row.trackIds.includes(d.trackId)) })).filter((x) => x.drops.length > 0) ?? []);
  let more = $state<Record<string, number>>({});

  const changed = $derived(good !== undefined && (good.changed || base !== song));
  function apply() {
    if (!good || !changed || busy || !fresh || good.faults) return;
    // 보던 악보가 없어지면 합쳐진 악보로 간다
    const playerId = song.tracks.find((tr) => tr.id === activeTrackId)?.playerId;
    const into = good.rows.find((r) => r.players.includes(playerId ?? ""))?.players.find((id) => good.song.players.some((x) => x.id === id));
    const lost = good.voices?.melodyLost ?? [];
    // 고치지 못한 자리와, 이 계획으로 주선율이 새로 빠지는 자리
    const open = voices && voiceMark ? [...(good.voices?.open ?? []), ...lost.filter((p) => !good.voices!.open.some((o) => o.key === p.key))].sort((a, b) => cmp(a.at, b.at)) : [];
    onapply(fitPlanSong(song, open.length > 0 ? marked(good.song, open) : good.song, t("ui.fitPlan")), into);
  }
  const blockedRows = $derived(good?.rows.filter((r) => r.blocked) ?? []);
  const chars = (n: number) => t("ui.fitPlanChars", { count: n.toLocaleString() });
</script>

<section class="plan" aria-label={t("ui.fitPlan")}>
<FitPane>
  <p class="muted">{t("ui.fitPlanIntro", { limit: widestLimit(profile) })} {t("ui.fitPlanBefore")}</p>
  <FitPart kind="choose">
  <div class="row">
    <strong id="fit-plan-target">{t("ui.fitPlanTarget")}</strong>
    <span class="pick" role="group" aria-labelledby="fit-plan-target">
      {#each targets as n (n)}<button class:on={target === n} aria-pressed={target === n} onclick={() => pickTarget(n)}>{n}</button>{/each}
    </span>
    <label>{t("ui.fitPlanOwn")} <input class="own" type="number" min="1" max={FIT_PLAN_MOST} step="1" value={target} onchange={(e) => pickTarget(e.currentTarget.valueAsNumber)} /></label>
    {#if plan}<span class="muted">{t("ui.fitPlanNow", plan.before)}</span>{/if}
  </div>
  <div class="row">
    <span class="row" role="radiogroup" aria-label={t("ui.mergeLimit")}>
      <strong>{t("ui.mergeLimit")}</strong>
      {#each CUTS as c (c.id)}<label><input type="radio" name="fit-plan-cut" checked={cut === c.id} onchange={() => (cut = c.id)} /> {t(c.label)}</label>{/each}
    </span>
    <label><input type="checkbox" bind:checked={books} /> {t("ui.fitPlanBooks")}</label>
    <label title={t("ui.trimMoreRestHelp")}><input type="checkbox" bind:checked={moreRest} /> {t("ui.trimMoreRest")}</label>
  </div>

  {#if profile.voiceLimit}
    <div class="row">
      <span class="row" role="radiogroup" aria-label={t("ui.fitPlanVoice")}>
        <strong>{t("ui.fitPlanVoice")}</strong>
        {#each VOICE_STEPS as x (x.id)}<label><input type="radio" name="fit-plan-voice" checked={voiceStep === x.id} onchange={() => (voiceStep = x.id)} /> {t(x.label)}</label>{/each}
      </span>
      <span class="tag" title={t("ui.fastRunPendingHelp", voiceNumbers)}>{t("ui.pendingTag")}</span>
    </div>
    {#if voiceStep > 0}
      <div class="voice small" role="group" aria-label={t("ui.fastRunFix")}>
        <p class="muted">{t("ui.fitPlanVoiceHelp")}</p>
        <div class="row">
          <span id="fit-plan-voice-way">{t("ui.voiceFixWay")}</span>
          <span class="pick" role="group" aria-labelledby="fit-plan-voice-way">
            {#each VOICE_WAYS as w (w.id)}<button class:on={voiceWay === w.id} aria-pressed={voiceWay === w.id} disabled={melody.size === 0} title={t(w.help)} onclick={() => (voiceWay = w.id)}>{t(w.label)}</button>{/each}
          </span>
        </div>
        {#if melody.size === 0}<p class="muted">{t("ui.voiceFixNoMelody")}</p>{/if}
        <LinePicker tracks={lines} excluded={new Set(lines.filter((x) => !melody.has(x.id)).map((x) => x.id))} {colors} label={t("ui.voiceFixMelody")} help={t("ui.voiceFixMelodyHelp")} onchange={(x) => (voiceMelody = new Set(lines.filter((l) => !x.has(l.id)).map((l) => l.id)))} />
        <VoiceFixMore tracks={lines} {melody} {colors} more={voiceMore} onchange={(x) => (voiceMore = x)} />
        <label><input type="checkbox" bind:checked={voiceMark} /> {t("ui.voiceFixMarkLeft")}</label>
      </div>
    {/if}
  {/if}

  </FitPart>

  {#if plan?.problem || good || busy}
  <FitPart kind="result">
  {#if !plan}<p class="muted">{t("ui.trimWaiting")}</p>{/if}
  {#if plan?.problem}
    <p class="msg-warn" role="status">
      {plan.problem.kind === "solo" ? t("ui.fitPlanSolo", { count: plan.problem.instruments, target }) : t("ui.fitPlanTooFew", { count: plan.problem.least, target })}
      {#if Object.keys(fixed).length > 0}<button class="small" onclick={() => (fixed = {})}>{t("ui.fitPlanAllAuto")}</button>{/if}
    </p>
  {/if}

  {#if good && good.tracks > target}
    <div class="short" class:old={busy || !fresh} role="status" aria-label={t("ui.fitPlanShort")}>
      <span class="msg-warn">{t(SHORT_LABEL[cut], { tracks: good.tracks, target })}{#if good.rows.some((r) => fixOf(r.key).keep || byHand(r))}{" "}{t("ui.fitPlanShortFixed")}{/if}</span>
      {#each wider as w (w.cut)}
        <span class="row">
          <button class="small" disabled={busy} onclick={() => (cut = w.cut)}>{t(w.cut === "double" ? "ui.fitPlanUseDouble" : "ui.fitPlanUseNone")}</button>
          <span class="small" class:muted={w.tracks === undefined}>{w.tracks === undefined ? t("ui.trimWaiting") : `${t("ui.fitPlanTracks", { count: w.tracks })} · ${lossText({ dropped: w.dropped ?? 0 })}`}</span>
        </span>
      {/each}
    </div>
  {/if}

  {#if good}
    <div class="total" class:old={busy || !fresh} role="status" aria-label={t("ui.fitPlanSum")}>
      <div class="row">
        <strong class="big">{t("ui.fitPlanFromTo", { from: good.before.tracks, to: good.tracks })}</strong>
        {#if good.dropped > 0}<span class="lost">{t("ui.mergeTargetDrop", { count: good.dropped })}</span>{:else}<span>{t("ui.mergeTargetNoDrop")}</span>{/if}
        {#if good.trimmed > 0}<span>{t("ui.fitPlanShorter", { count: good.trimmed })}</span>{/if}
        <span>{t("ui.fitPlanVolumes", { count: good.books })}</span>
        <span>{t("ui.fitPlanPeople", { count: good.people })}</span>
      </div>
      {#if good.voices}
        {@const v = good.voices}
        {#if voices}
          <span>{t("ui.fitPlanVoiceSum", { cut: v.cut, removed: v.removed, left: v.open.length })}{#if v.revived > 0}{" · "}{t("ui.fitPlanVoiceRevived", { n: v.revived })}{/if}</span>
          {#if v.melodyLost.length > 0}
            <details class="small">
              <summary class="msg-warn">{t("ui.fitPlanMelodyLost", { n: v.melodyLost.length })}</summary>
              <p class="muted">{t("ui.fitPlanMelodyLostHelp")}</p>
              <ul class="drops">
                {#each v.melodyLost.slice(0, more.melody ?? PAGE) as p (p.key)}
                  <li><button class="small" onclick={() => onseek(p.at)}>{place(p.at)}</button> <span>{instrumentName(p.instrument)} <span class="muted">{p.notes.map((n) => `${trackName(n.trackId)} ${pitchLabel(n.pitch)}`).join(", ")}</span></span></li>
                {/each}
              </ul>
              {#if v.melodyLost.length > (more.melody ?? PAGE)}<button class="small" onclick={() => (more = { ...more, melody: (more.melody ?? PAGE) + PAGE })}>{t("ui.fitPlanMore", { count: Math.min(PAGE, v.melodyLost.length - (more.melody ?? PAGE)) })}</button>{/if}
            </details>
          {/if}
        {:else if v.open.length > 0}
          <span class="muted small">{t("ui.fitPlanVoiceLeft", { n: v.open.length })}</span>
        {/if}
      {/if}
      {#if good.tracks < target}<span class="muted small">{t("ui.fitPlanSpare", { count: target - good.tracks })}</span>{/if}
      {#each others as o (o.target)}
        <span class="muted small">{o.dropped === undefined ? `${t("ui.fitPlanTracks", { count: o.target })} · ${t("ui.trimWaiting")}` : o.dropped > 0 ? t("ui.fitPlanOther", { target: o.target, dropped: o.dropped }) : t("ui.fitPlanOtherNone", { target: o.target })}</span>
      {/each}
      {#if digging}
        <span class="row small">
          <span class="muted">{digging.kind === "plan" ? t("ui.fitPlanDig", { count: digging.count }) : t("ui.fitPlanDigList", { count: digging.count })}</span>
          <button class="small" onclick={pauseDig}>{t("ui.fitPlanDigStop")}</button>
        </span>
      {:else if paused && undug && !busy && !tabling}
        <span class="row small">
          <span class="muted">{t("ui.fitPlanDigPaused")}</span>
          <button class="small" onclick={resumeDig}>{t("ui.fitPlanDigMore")}</button>
        </span>
      {/if}
      {#if dugFrom !== undefined && !busy}<span class="small">{good.dropped < dugFrom ? t("ui.fitPlanDug", { from: dugFrom, to: good.dropped }) : t("ui.fitPlanDugNone")}</span>{/if}
      {#if blockedRows.length > 0}<span class="msg-warn small">{t("ui.fitPlanLeft", { list: blockedRows.map(rowName).join(", ") })}</span>{/if}
    </div>
    {#if good.heavy.length > 0}<p class="small msg-warn">{t("ui.fitPlanHeavy", { list: [...new Set(good.heavy.map((h) => h.bar))].slice(0, 12).join(", "), count: new Set(good.heavy.map((h) => h.bar)).size })}</p>{/if}
    <PlanFaults faults={good.faults} />
  {/if}
  {#if saving}
    <p class="row small" role="status" aria-label={t("ui.fitPlanKeyNote")}>
      {t("ui.fitPlanKeySaving", { n: signedCount(saving.semitones), count: saving.saved.toLocaleString() })}
      <button class="small" onclick={() => compare.open({ case: { ...choice, semitones: saving!.semitones } })}>{t("ui.instrumentKey")}…</button>
    </p>
  {/if}
  </FitPart>
  {/if}

  {#if good}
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
    <FitPart kind="detail">
    <ul class="rows" class:old={busy || !fresh} aria-label={t("ui.fitPlanRows")}>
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
                <select value={x.to} disabled={!x.can} title={x.can ? undefined : t("ui.fitPlanSwapNo")} aria-label={`${scoreName(x.playerId)} ${t("ui.instrument")}`} onchange={(e) => (choice = swapCase(x.key, e.currentTarget.value))}>
                  {#each x.can ? fitInstruments(profile) : [x.from] as id (id)}<option value={id}>{instrumentText(x, id)}</option>{/each}
                </select>
              </label>
              {#if x.can && !slots.get(x.key)?.pitchless}<button class="small" aria-label={`${scoreName(x.playerId)} ${t("ui.instrumentKey")}`} onclick={() => openCompare(x.key)}>{t("ui.instrumentKey")}…</button>{/if}
            {/each}
          </div>
          <div class="cell what">
            {#each swaps as x (x.key)}<span>{row.players.length > 1 ? `${scoreName(x.playerId)}: ` : ""}{t("ui.fitPlanSwap", { from: instrumentName(x.from), to: instrumentName(x.to) })}{x.octave !== 0 ? ` (${t("ui.instrumentKeyOctaveN", { n: signedCount(x.octave) })})` : ""}</span>{/each}
            {#if row.steps.length === 0 && swaps.length === 0}<span class="muted">{t("ui.fitPlanNone")}</span>{/if}
            {#each row.steps as step, i (i)}<span>{DIGITS[i]} {stepText(step, row)}</span>{/each}
            {#if row.missed}<span class="msg-warn small">{t("ui.fitPlanMissed")}</span>{/if}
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
                  <optgroup label={t("ui.fitPlanTogetherGroup")}>
                    {#each choices(row, "together") as c (c.tracks)}<option value={choiceKey(c.tracks, "together")} disabled={c.state === "no"}>{choiceText(c)}</option>{/each}
                  </optgroup>
                  <optgroup label={t("ui.fitPlanApartGroup", { count: row.players.length })}>
                    {#each choices(row, "apart") as c (c.tracks)}<option value={choiceKey(c.tracks, "apart")} disabled={c.state === "no"}>{choiceText(c)}</option>{/each}
                  </optgroup>
                {:else}
                  {#each choices(row) as c (c.tracks)}<option value={choiceKey(c.tracks)} disabled={c.state === "no"}>{choiceText(c)}</option>{/each}
                {/if}
              </select>
              {#if row.range.together !== undefined}<span class="muted small">{t("ui.fitPlanTogetherHelp")}</span>{/if}
            {/if}
            <label class="small" title={t("ui.fitPlanKeepHelp")}><input type="checkbox" checked={fix.keep ?? false} onchange={(e) => setFix(row.key, { keep: e.currentTarget.checked })} /> {t("ui.fitPlanKeep")}</label>
            {#if row.duo.can || row.duo.on}
              <label class="small"><input type="checkbox" checked={fix.duo ?? row.duo.on} onchange={(e) => setFix(row.key, { duo: e.currentTarget.checked })} /> {t("ui.duoPlay")}</label>
            {/if}
          </div>
          {#if swaps.length > 0}
            <div class="wide small" role="status">
              {#if row.percussion}{t("ui.fitPlanSwapPitchless", { name: instrumentName(row.instrument) })}{:else if out === undefined}<span class="muted">{t("ui.instrumentKeyUnknown", { name: instrumentName(row.instrument) })}</span>{:else if out > 0}<span class="warn">{t("ui.fitPlanSwapFolded", { name: instrumentName(row.instrument), count: out })}</span>{:else}<span class="muted">{t("ui.fitPlanSwapInRange", { name: instrumentName(row.instrument) })}</span>{/if}
            </div>
          {/if}
          {#each scores.filter((x) => gainful(x).length > 0) as x (x.key)}
            <div class="wide row small" role="group" aria-label={`${scoreName(x.playerId)} ${t("ui.fitPlanGain")}`}>
              {#if scores.length > 1}<span>{scoreName(x.playerId)}</span>{/if}
              {#if gains?.key === x.key}
                {#each gains.list as g (g.id)}
                  <span role="status">{instrumentName(g.id)}: {#if g.result === undefined}<span class="muted">{t("ui.trimWaiting")}</span>{:else if g.result === "none"}{t("ui.fitPlanGainNone")}{:else}{t("ui.fitPlanTracks", { count: g.result.tracks })} · {lossText(g.result)}{/if}</span>
                {/each}
                <span class="muted">{t("ui.fitPlanGainNow", { tracks: good.tracks, loss: lossText(good) })}</span>
              {:else}
                <button class="small" disabled={busy} onclick={() => void countGains(x)}>{t("ui.fitPlanGain")}</button>
                <span class="muted">{t("ui.fitPlanGainHelp", { names: gainful(x).map(instrumentName).join(", ") })}</span>
              {/if}
            </div>
          {/each}
          {#if row.blocked}
            <div class="wide msg-warn" role="status">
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
          {#if row.before.tracks > 1}
            {@const known = (table[row.key] ?? []).filter((c) => c.state === "ok")}
            <details class="wide small">
              <summary>{t("ui.fitPlanOptions")}</summary>
              <ul class="options">
                {#each known as c (choiceKey(c.tracks, c.way))}
                  <li>
                    {t("ui.fitPlanTracks", { count: c.tracks })}{#if c.way}{" "}({c.way === "together" ? t("ui.fitPlanTogether") : t("ui.fitPlanSplit", { split: c.split?.join(" + ") ?? "" })}){/if} · {lossText(c)}{#if c.trimmed > 0}{" · "}{t("ui.fitPlanShorter", { count: c.trimmed })}{/if}
                  </li>
                {/each}
                {#if (tabling || busy) && known.length < (table[row.key]?.length ?? 1)}<li class="muted">{t("ui.trimWaiting")}</li>{/if}
              </ul>
              <button class="small" onclick={() => detail(row)}>{t("ui.fitPlanDetail")}</button>
            </details>
          {/if}
        </li>
      {/each}
    </ul>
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
    </FitPart>
  {/if}

  {#snippet note()}
    {#if busy}
      <progress max="100" value={percent} aria-label={t("ui.fitPlan")}></progress>
      <span>{t(progress?.stage === "fit" ? "ui.fitPlanBusyFit" : "ui.fitPlanBusy", { percent })}</span>
      <button class="small" onclick={stop}>{t("ui.mergeTargetStop")}</button>
    {:else if ended}
      <span class:msg-error={ended === "failed"}>{t(ended === "failed" ? "ui.fitPlanFailed" : "ui.fitPlanStopped")}</span>
      <button class="small" onclick={() => again++}>{t("ui.fitPlanAgain")}</button>
    {:else if good && !changed}
      <span class="muted">{t("ui.fitPlanSame")}</span>
    {:else if good}
      <span>{t("ui.fitPlanFromTo", { from: good.before.tracks, to: good.tracks })}</span>
      <span class:lost={good.dropped > 0}>{lossText(good)}</span>
    {/if}
  {/snippet}
  {#snippet action()}
    <button class="primary" disabled={!good || busy || !fresh || !changed || !!good.faults} onclick={apply}>{good && good.dropped > 0 ? t("ui.trimApply", { count: good.dropped }) : t("ui.apply")}</button>
  {/snippet}
</FitPane>
</section>

<style>
  .plan {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  p,
  ul {
    margin: 0;
  }
  ul {
    padding: 0;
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
  .choose select,
  .who select {
    max-width: 100%;
  }
  .who label {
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
    font-variant-numeric: tabular-nums;
  }
  .big {
    font-size: var(--size-title);
  }
  .voice {
    display: grid;
    gap: 4px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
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
