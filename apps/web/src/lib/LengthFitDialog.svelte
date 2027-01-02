<script lang="ts" module>
  import type { HeardMatch, LengthFit, Rat } from "@mmlce/core";
  import type { LengthFitChoice } from "./lengthFit";

  /** 창에서 정한 결과. App이 명령으로 넣는다 */
  export interface LengthFitApply {
    readonly fit: LengthFit;
    readonly choice: LengthFitChoice;
    /** 새로 받은 길이 (음에 보관한다). 보관된 길이로 맞췄으면 없음 */
    readonly keep: HeardMatch | undefined;
    readonly range: readonly [Rat, Rat];
    readonly tracks: readonly string[];
    readonly picked: readonly string[];
    /** 길이가 바뀔 소리 수 */
    readonly count: number;
  }
</script>

<script lang="ts">
  import {
    barAt,
    barBounds,
    barsOfRange,
    cmp,
    fitSounds,
    LENGTH_FIT,
    matchReceived,
    planLengthFit,
    rat,
    shortestLength,
    storedMatch,
    ZERO,
    type BarRange,
    type GameProfile,
    type ReceivedLengths,
    type Song,
  } from "@mmlce/core";
  import { analyzeMidi, isPianoPart, readSmf, receivedLengths, type TranscribeTiming } from "@mmlce/midi";
  import { measureTracks } from "@mmlce/mml";
  import { onDestroy } from "svelte";
  import BarTargetRow, { barTarget, type BarMode } from "./BarTargetRow.svelte";
  import { loadPort, pair, pairedToken, parsePort, probe, savePort, DEFAULT_BASIC_SCRIPTOR_PORT, ScriptorAborted, ScriptorAuthError, ScriptorBusy, ScriptorOffline, ScriptorRejected, type ScriptorHealth, type ScriptorNotice, type ScriptorQuestion as Question } from "./basicScriptor";
  import DialogFrame from "./DialogFrame.svelte";
  import { i18n, t } from "./i18n.svelte";
  import { barsText, fitRequest, heardSong, LENGTH_FIT_CHOICE, parseLengthFitChoice, pianoConfirmed, stripRows, withPlan, type FitInstrument, type FitListen, type LengthFitMade, type LengthFitStart } from "./lengthFit";
  import LengthFitStrip from "./LengthFitStrip.svelte";
  import { clockText, cutLoopWav, loopFileName, planLoopClip, SCRIPTOR_MAX_SECONDS, type LoopAudio, type LoopSpan } from "./loopTranscribe";
  import { loadStored, parseJson, saveStored } from "./persist";
  import { pickText } from "./scriptorOptions";
  import ScriptorQuestion from "./ScriptorQuestion.svelte";
  import { runScriptorJob, ScriptorJobFailed, type ScriptorRun } from "./scriptorRun";

  /**
   * 원곡에 길이 맞추기 창 (실험실 lengthFit, 1.2.0, 설계_원곡에_길이_맞추기.md 3장). 세 보기에서 같은 창이다.
   * 선택한 마디의 원곡을 Basic Scriptor로 다시 받아 적어 음 길이와 페달 구간만 가져오고, 손 뗀 자리까지와 페달 울림까지를 나란히 계산해
   * 표·그림·소리로 견준 뒤 적용한다. 음에 보관된 길이가 있으면 받아 적지 않고 쓴다 (휴대폰·아이패드도)
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    locked: ReadonlySet<string>;
    /** 처음 고를 마디와 트랙 */
    start: LengthFitStart;
    loop?: { readonly span: LoopSpan; readonly bars: BarRange; readonly range: string | undefined } | undefined;
    /** 다시 고치기: 만들 때 고른 것 */
    initial?: LengthFitMade | undefined;
    title?: string | undefined;
    onrestore?: (() => void) | undefined;
    /** 불러온 원곡의 이름과 푼 소리, 곡의 시간 틀 (원곡이 없으면 undefined) */
    reference?: { readonly name: string; readonly audio: () => LoopAudio | undefined } | undefined;
    timing: TranscribeTiming;
    /** Basic Scriptor를 쓸 수 있는지 (PC이고 연결 열쇠가 있음) */
    pc: boolean;
    /** 연결 열쇠가 있는지. 없으면 Basic Scriptor 이야기를 하지 않고 보관된 길이만 쓴다 */
    linked: boolean;
    /** 이 구간의 원곡 템포 차이: 가장 큰 곳(초)과, 넘는 곳이 있으면 그 첫 마디. 셀 수 없으면 undefined */
    drift: (range: readonly [Rat, Rat]) => { readonly most: number; readonly far?: number | undefined } | undefined;
    onfittempo: (bars: BarRange) => void;
    canWrite: (dur: Rat) => boolean;
    fadeEnd: (trackId: string, pitch: number, start: Rat) => Rat | undefined;
    /** 악보마다 앞의 트랙 (혼자 연주할 때 들리는 것)과 그 수. 그런 규칙이 없는 게임이면 undefined */
    front?: { readonly count: number; readonly tracks: ReadonlySet<string> } | undefined;
    autoVersion: boolean;
    listening: boolean;
    position: () => number | undefined;
    /** 들어 보기: 이 곡을 range의 at부터 끝까지. reference면 원곡만 */
    onlisten: (song: Song, range: readonly [Rat, Rat], at: Rat, reference: boolean) => void;
    onstop: () => void;
    onapply: (result: LengthFitApply) => void;
    onclose: () => void;
  }
  let { song, profile, locked, start, loop, initial, title, onrestore, reference, timing, pc, linked, drift, onfittempo, canWrite, fadeEnd, front, autoVersion, listening, position, onlisten, onstop, onapply, onclose }: Props = $props();

  const KEY = "mmlce.lengthFit";
  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });
  // svelte-ignore state_referenced_locally
  let choice = $state.raw<LengthFitChoice>(initial ?? loadStored(KEY, (raw) => (raw ? parseLengthFitChoice(parseJson(raw)) : LENGTH_FIT_CHOICE)));
  function set(change: Partial<LengthFitChoice>) {
    choice = { ...choice, ...change };
    if (!initial) saveStored(KEY, JSON.stringify(choice));
  }

  // ---- 1. 범위 ----
  // svelte-ignore state_referenced_locally
  let barMode = $state<BarMode>(start.bars ? "typed" : loop && !initial ? (loop.range ? "loop" : "loopBars") : "all");
  // svelte-ignore state_referenced_locally
  let barText = $state(start.bars ? barsText(start.bars) : "");
  // svelte-ignore state_referenced_locally
  let chosen = $state.raw<ReadonlySet<string>>(new Set(start.tracks.filter((id) => !locked.has(id))));
  const songEnd = $derived(song.tracks.flatMap((tr) => tr.notes).reduce<Rat>((m, n) => (cmp(n.start, m) > 0 ? n.start : m), ZERO));
  const target = $derived(barTarget(barMode, barText));
  /** 고른 구간 [from, to). 적은 마디를 읽을 수 없으면 undefined */
  const span = $derived.by((): LoopSpan | undefined => {
    if (!target) return undefined;
    if (target.kind === "loop") return loop?.span;
    const lastBar = barAt(song.timeSig, songEnd);
    if (target.kind === "all") return { from: ZERO, to: barBounds(song.timeSig, lastBar)[1] };
    const bars = target.kind === "loopBars" ? loop?.bars : target.bars.length === 1 ? target.bars[0] : undefined;
    if (!bars) return undefined;
    const last = Math.min(bars[1], lastBar);
    return last < bars[0] ? undefined : { from: barBounds(song.timeSig, bars[0])[0], to: barBounds(song.timeSig, last)[1] };
  });
  const range = $derived(span && ([span.from, span.to] as const));
  const audio = $derived(reference?.audio());
  const clip = $derived(span && audio ? planLoopClip(span, timing, audio.duration, LENGTH_FIT.padAfter) : undefined);
  const rangeProblem = $derived.by(() => {
    if (target?.kind === "bars" && target.bars.length > 1) return t("ui.transcribeOneRange");
    return "";
  });
  const sounds = $derived(range ? fitSounds(song, range, chosen, locked) : []);
  const names = $derived(new Map(song.tracks.map((tr, i) => [tr.id, `${i + 1} ${tr.name}`])));

  /** 원곡과 벌어진 양. 처음 셀 때 1초쯤 걸리므로 창을 그린 뒤에, 구간을 적는 동안은 멈춘 뒤에 센다 */
  let gap = $state.raw<{ readonly most: number; readonly far?: number | undefined } | undefined>(undefined);
  let measuring = $state(false);
  $effect(() => {
    const at = range;
    gap = undefined;
    measuring = !!at && !!audio;
    if (!at || !audio) return;
    const timer = setTimeout(() => {
      gap = drift(at);
      measuring = false;
    }, 250);
    return () => clearTimeout(timer);
  });

  // ---- 2. 원곡에서 길이 받기 ----
  let port = $state(loadPort());
  let portText = $state(String(loadPort()));
  let health = $state.raw<ScriptorHealth | undefined>(undefined);
  let checking = $state(false);
  let checked = $state(false);
  let paired = $state(false);
  let code = $state("");
  let pairError = $state("");
  async function check() {
    port = parsePort(portText);
    portText = String(port);
    savePort(port);
    checking = true;
    health = await probe(port);
    checking = false;
    checked = true;
    paired = !!pairedToken(port);
  }
  $effect(() => {
    // 원곡이 있는 PC에서만 찾는다
    if (pc && reference && !checked && !checking) void check();
  });
  async function doPair() {
    pairError = "";
    try {
      await pair(port, code);
      paired = true;
      code = "";
    } catch (e) {
      pairError = t(e instanceof ScriptorAuthError ? "ui.transcribePairWrong" : e instanceof ScriptorBusy ? "ui.transcribePairBusy" : "ui.transcribeOffline");
    }
  }
  /** 피아노 엔진을 쓸 수 없는 PC인가 (알리지 않는 옛 서버면 받은 결과로 가린다) */
  const canSeparate = $derived(health?.features.separation?.canRun !== false);
  const noEngine = $derived(health?.features.piano_transkun?.canRun === false ? pickText(i18n.locale, health.features.piano_transkun.reason) || "-" : "");

  interface Got {
    readonly lengths: ReceivedLengths;
    readonly notes: number;
    readonly pedals: number;
    readonly engine: string;
    /** 피아노 엔진이 쓰인 것이 확인됨: 알려 온 엔진 이름이나 페달(페달을 내는 엔진은 하나뿐이다) */
    readonly confirmed: boolean;
    readonly notices: readonly ScriptorNotice[];
    /** 받을 때의 구간·악기. 바뀌면 다시 받아야 한다 */
    readonly key: string;
  }
  const askKey = $derived(span ? `${span.from.n}/${span.from.d}-${span.to.n}/${span.to.d}:${choice.instrument}` : "");
  let kept = $state.raw<Got | undefined>(undefined);
  const got = $derived(kept?.key === askKey ? kept : undefined);
  let run = $state.raw<ScriptorRun | undefined>(undefined);
  let progress = $state(0);
  let stage = $state("");
  let error = $state("");
  let question = $state.raw<Question | undefined>(undefined);
  let answering = $state(false);
  const running = $derived(run !== undefined);
  const tooLong = $derived(!!clip && clip.end - clip.start > SCRIPTOR_MAX_SECONDS);
  const engine = $derived(health?.engines.find((e) => e.ready && e.id === "muscriptor") ?? health?.engines.find((e) => e.ready));
  const canGet = $derived(!!clip && !tooLong && !!audio && !!health && !health.noticePending && paired && !!engine && !running && !measuring && gap?.far === undefined && sounds.length > 0);

  async function receive() {
    if (!canGet || !clip || !audio || !engine) return;
    onstop();
    error = "";
    progress = 0;
    stage = t("ui.transcribeSending");
    const key = askKey;
    const cut = clip;
    const ends = cut.end < audio.duration - 0.01;
    const file = new File([cutLoopWav(audio, cut)], loopFileName(reference!.name, cut), { type: "audio/wav" });
    const instrument = choice.instrument;
    const extra = fitRequest(instrument, { piano: !noEngine, separate: canSeparate });
    const own = runScriptorJob(port, file, { engine: engine.id, velocity: "none", extra }, {
      progress: (share, text) => {
        progress = share;
        stage = pickText(i18n.locale, text) || t("ui.transcribeScriptorStage");
      },
      question: (q) => (question = q),
    });
    run = own;
    try {
      const result = await own.result;
      if (run !== own) return;
      const offset = timing.offsetSeconds;
      let analysis;
      try {
        analysis = analyzeMidi(readSmf(result.midi));
      } catch {
        error = t("ui.lengthFitReadFailed");
        return;
      }
      const lengths = receivedLengths(analysis, cut.start - offset, ends ? cut.end - offset : undefined);
      if (lengths.sounds.length === 0) {
        error = t("ui.lengthFitNoPiano");
        return;
      }
      const inside = (from: number, to: number) => to > cut.a - offset && from < cut.b - offset;
      kept = {
        lengths,
        // 첫 박을 조금 먼저 친 음까지 센다
        notes: lengths.sounds.filter((s) => inside(s.start + LENGTH_FIT.edge, s.start + LENGTH_FIT.edge)).length,
        pedals: lengths.pedals.filter((p) => inside(p.down, p.up)).length,
        engine: result.notesFrom,
        confirmed: pianoConfirmed(
          instrument,
          result.notesFrom,
          analysis.parts.some((p) => isPianoPart(p) && (p.pedals?.length ?? 0) > 0),
          result.notices.map((n) => n.code),
          !!extra["piano_engine"],
        ),
        notices: result.notices,
        key,
      };
    } catch (e) {
      if (run !== own || e instanceof ScriptorAborted) return;
      if (e instanceof ScriptorAuthError) paired = false;
      error =
        e instanceof ScriptorAuthError
          ? t("ui.transcribePairAgain")
          : e instanceof ScriptorOffline
            ? t("ui.transcribeOffline")
            : t("ui.transcribeScriptorFailed", { message: e instanceof ScriptorRejected || e instanceof ScriptorJobFailed ? pickText(i18n.locale, e.text) : e instanceof Error ? e.message : "" });
    } finally {
      if (run === own) {
        run = undefined;
        question = undefined;
      }
    }
  }
  function stopRun() {
    run?.stop();
    run = undefined;
    question = undefined;
  }
  onDestroy(stopRun);
  async function answer(accept: boolean) {
    if (!question || !run || answering) return;
    answering = true;
    try {
      const said = await run.answer(question, accept);
      error = said === "changed" ? t("ui.scriptorAskChanged") : "";
    } catch (e) {
      if (!(e instanceof ScriptorAborted)) error = e instanceof ScriptorRejected ? pickText(i18n.locale, e.text) : t("ui.scriptorAnswerFailed");
    } finally {
      answering = false;
    }
  }

  // ---- 3. 길이, 4. 결과 ----
  const stored = $derived(storedMatch(sounds));
  const match = $derived(got ? matchReceived(song, sounds, got.lengths) : stored.matched > 0 ? stored : undefined);
  const share = $derived(match && match.eligible > 0 ? match.matched / match.eligible : 0);
  /** 받은 음과 짝이 적으면 엉뚱한 곳을 받은 것이다. 보관된 길이는 제 음의 것이라 보지 않는다 */
  const few = $derived(!!got && !!match && match.eligible > 0 && share < LENGTH_FIT.minMatched);
  const pedalOff = $derived(!!got && !got.confirmed);
  const pedal = $derived(choice.pedal && !pedalOff);
  /** 페달을 믿을 수 없으면 길이만 쓴다 (보관할 때도 페달이 없는 것으로 적지 않게 보관하지 않는다) */
  const used = $derived(match && pedalOff ? { ...match, spans: [], found: new Map([...match.found].map(([id, h]) => [id, h.cut === "pedal" ? { hand: h.hand } : { hand: h.hand, ...(h.cut ? { cut: h.cut } : {}) }])) } : match);
  const shortest = $derived(shortestLength(profile.length));
  const plan = $derived.by(() => {
    if (!used) return undefined;
    const options = { canWrite, shortest, locked, join: choice.join, fadeEnd };
    const moving = planLengthFit(song, sounds, used, { ...options, move: true });
    return { fit: choice.move || moving.pedal.moved === 0 ? moving : planLengthFit(song, sounds, used, { ...options, move: false }), moving: moving.pedal.moved };
  });
  const fit = $derived(plan?.fit);
  const now = $derived(fit && (pedal ? fit.pedal : fit.hand));
  const handSong = $derived(fit ? withPlan(song, fit.hand.changes) : song);
  const pedalSong = $derived(fit ? withPlan(song, fit.pedal.changes) : song);
  const noPedal = $derived(!!match && !pedalOff && range !== undefined && !match.spans.some((s) => cmp(s.down, range[1]) < 0 && cmp(s.up, range[0]) > 0));
  const noPedalPart = $derived(!noPedal && !!got?.notices.some((n) => n.code === "fast_notes_without_pedal"));
  const count = $derived(now ? now.longer + now.shorter : 0);
  const ok = $derived(!!now && count > 0 && !few && !running);

  /** 글자 수: 게임에 넣는 글(내보내기와 같은 글)로 잰 값 */
  const chars = $derived.by(() => {
    if (!fit) return [];
    const changed = new Set([...chosen, ...fit.hand.changes.map((c) => c.trackId), ...fit.pedal.changes.map((c) => c.trackId)]);
    const players = new Set(song.tracks.filter((tr) => changed.has(tr.id)).map((tr) => tr.playerId));
    const [a, b, c] = [song, handSong, pedalSong].map((s) => measureTracks(s, profile, players)) as [ReturnType<typeof measureTracks>, ReturnType<typeof measureTracks>, ReturnType<typeof measureTracks>];
    return song.tracks.flatMap((tr) => {
      const [was, hand, held] = [a.get(tr.id), b.get(tr.id), c.get(tr.id)];
      if (!was || !hand || !held || (!changed.has(tr.id) && hand.chars === was.chars && held.chars === was.chars)) return [];
      return [{ id: tr.id, name: names.get(tr.id)!, now: was.chars, hand: hand.chars, pedal: held.chars, limit: was.limit }];
    });
  });
  const limits = $derived(new Set(chars.map((c) => c.limit)));
  const over = $derived(chars.filter((c) => c[pedal ? "pedal" : "hand"] > c.limit && c.now <= c.limit).map((c) => c.name));
  const ROWS = $derived(
    fit
      ? ([
          ["ui.lengthFitLonger", "longer"],
          ["ui.lengthFitShorter", "shorter"],
          ["ui.lengthFitSame", "same"],
          ["ui.lengthFitUnmatched", "unmatched"],
          ["ui.lengthFitBig", "big"],
          ["ui.lengthFitClipped", "clipped"],
          ...(fit.hand.cut + fit.pedal.cut > 0 ? ([["ui.lengthFitCut", "cut"]] as const) : []),
          ["ui.lengthFitMoved", "moved"],
        ] as const)
      : [],
  );

  // ---- 5. 미리 보기와 들어 보기 ----
  const rows = $derived(fit && range ? stripRows(song, handSong, pedal ? pedalSong : handSong, range, chosen) : []);
  const spans = $derived(pedal && match ? match.spans : []);
  let frontOnly = $state(false);
  let heard = $state<FitListen>("now");
  function listen(kind: FitListen, at?: Rat) {
    if (!range) return;
    if (listening && heard === kind && !at) {
      onstop();
      return;
    }
    heard = kind;
    const own = kind === "pedal" ? pedalSong : kind === "hand" ? handSong : song;
    onlisten(heardSong(own, kind, frontOnly ? front?.tracks : undefined), range, at ?? range[0], kind === "reference");
  }
  /** 띠를 누르면 듣던 것을, 듣고 있지 않았으면 지금 고른 길이를 그 자리부터 */
  const seek = (at: number) => listen(listening ? heard : pedal ? "pedal" : "hand", rat(Math.round(at * 64), 64));
  const LISTEN = [
    ["now", "ui.lengthFitListenNow"],
    ["hand", "ui.lengthFitHand"],
    ["pedal", "ui.lengthFitPedal"],
    ["reference", "ui.lengthFitListenReference"],
  ] as const;

  function apply() {
    if (!ok || !fit || !range) return;
    const done = { ...choice, pedal };
    onapply({ fit, choice: done, keep: got && !pedalOff ? match : undefined, range, tracks: [...chosen], picked: sounds.flatMap((s) => s.notes.map((n) => n.id)), count });
    dialog.close();
  }
  const step = (n: number) => n.toLocaleString(i18n.locale);
</script>

{#snippet section(no: number, name: string)}
  <h3><span class="no">{no}</span> {name}</h3>
{/snippet}

<dialog bind:this={dialog} {onclose} aria-labelledby="length-fit-title">
<DialogFrame>
{#snippet head()}
  <h2 id="length-fit-title">{title ?? t("ui.lengthFit")} <span class="lab">{t("ui.labBadge")}</span></h2>
{/snippet}
  <p class="muted">{t("ui.lengthFitIntro")}</p>

  {@render section(1, t("ui.lengthFitRange"))}
  <BarTargetRow name="length-fit-bars" loopBars={loop?.bars} loopRange={loop?.range} bind:mode={barMode} bind:text={barText} disabled={running} />
  {#if rangeProblem}<p class="msg-warn">{rangeProblem}</p>{/if}
  {#if clip}<p class="muted small">{t("ui.transcribeRangeTime", { from: clockText(Math.max(0, clip.a)), to: clockText(Math.min(audio?.duration ?? clip.b, clip.b)), seconds: (Math.min(audio?.duration ?? clip.b, clip.b) - Math.max(0, clip.a)).toFixed(1) })}</p>{/if}
  <div class="row" role="group" aria-label={t("ui.lengthFitTracks")}>
    <span>{t("ui.lengthFitTracks")}</span>
    {#each song.tracks as tr (tr.id)}
      <label class:muted={locked.has(tr.id)}>
        <input
          type="checkbox"
          checked={chosen.has(tr.id)}
          disabled={locked.has(tr.id) || running}
          onchange={(e) => {
            const next = new Set(chosen);
            if (e.currentTarget.checked) next.add(tr.id);
            else next.delete(tr.id);
            chosen = next;
          }}
        />
        {locked.has(tr.id) ? t("ui.lengthFitLocked", { name: names.get(tr.id)! }) : names.get(tr.id)}
      </label>
    {/each}
  </div>
  {#if pc && reference}
    <div class="row">
      <span id="length-fit-instrument">{t("ui.lengthFitInstrument")}</span>
      <div class="seg" role="group" aria-labelledby="length-fit-instrument">
        {#each [["solo", "ui.lengthFitSolo"], ["ensemble", "ui.lengthFitEnsemble"]] as const as [id, label] (id)}
          <button class:on={choice.instrument === id} aria-pressed={choice.instrument === id} disabled={running} onclick={() => set({ instrument: id as FitInstrument })}>{t(label)}</button>
        {/each}
      </div>
    </div>
  {/if}
  {#if measuring}
    <p class="muted">{t("ui.timeScaleWorking")}</p>
  {:else if gap?.far !== undefined}
    <div class="box bad" data-testid="length-fit-tempo">
      <p>{t("ui.lengthFitTempoFar", { bar: gap.far, seconds: gap.most.toFixed(2) })}</p>
      <button
        onclick={() => {
          const bars: BarRange = [gap!.far!, range ? barsOfRange(song.timeSig, range[0], range[1])[1] : gap!.far!];
          dialog.close();
          onfittempo(bars);
        }}>{t("ui.tempoFit")}…</button
      >
    </div>
  {:else if gap}
    <p class="box" data-testid="length-fit-tempo">{t("ui.lengthFitTempoOk", { seconds: gap.most.toFixed(2) })}</p>
  {/if}

  {@render section(2, t(linked ? "ui.lengthFitGet" : "ui.lengthFitKept"))}
  <div data-testid="length-fit-source">
    {#if got}
      <div class="row">
        <span>{t("ui.lengthFitGot", { notes: step(got.notes), pedals: step(got.pedals) })}</span>
        {#if got.confirmed}<span class="muted small">{t("ui.lengthFitEngine", { name: "Transkun" })}</span>{/if}
        {#if !running}<button class="small" disabled={!canGet} onclick={receive}>{t("ui.lengthFitAgain")}</button>{/if}
      </div>
      {#each got.notices.filter((n) => n.level !== "info") as n (n.text.ko + n.text.en)}<p class="muted small">{pickText(i18n.locale, n.text)}</p>{/each}
    {:else if stored.matched > 0}
      <p>{t("ui.lengthFitStored", { total: step(stored.eligible), count: step(stored.matched) })}</p>
      {#if linked && !pc}<p class="muted small">{t("ui.lengthFitStoredPc")}</p>{/if}
    {:else if !pc}
      {#if range}<p class="msg-warn">{t("ui.lengthFitNoStored")}</p>{/if}
      {#if linked}<p class="muted">{t("ui.lengthFitNeedPc")}</p>{/if}
    {/if}
    {#if pc && !reference}
      <p class="muted">{t("ui.lengthFitNeedReference")}</p>
    {:else if pc && !got}
      {#if span && audio && !clip}<p class="msg-warn">{t("ui.transcribeNoAudioHere")}</p>{/if}
      {#if tooLong}<p class="msg-warn">{t("ui.transcribeRangeTooLong", { minutes: SCRIPTOR_MAX_SECONDS / 60 })}</p>{/if}
      {#if checking}
        <p class="muted">{t("ui.transcribeChecking")}</p>
      {:else if !health}
        <p class:msg-warn={stored.matched === 0} class:muted={stored.matched > 0}>{t("ui.lengthFitNeedPc")}</p>
      {/if}
      {#if health?.noticePending}<p class="msg-warn">{t("ui.scriptorNoticePending")}</p>{/if}
      {#if health && !engine}<p class="msg-warn">{t("ui.transcribeNoEngine")}</p>{/if}
      {#if health && !paired}
        <p class="muted">{t("ui.transcribePairHelp")}</p>
        <div class="row">
          <input class="code" inputmode="numeric" autocomplete="off" aria-label={t("ui.transcribePairCode")} bind:value={code} placeholder="000000" onkeydown={(e) => e.key === "Enter" && !e.isComposing && doPair()} />
          <button onclick={doPair} disabled={code.trim() === ""}>{t("ui.transcribePair")}</button>
        </div>
        {#if pairError}<p class="msg-warn">{pairError}</p>{/if}
      {/if}
      {#if health && paired && noEngine}
        <p class="msg-warn">{t("ui.lengthFitNoEngine")}{noEngine === "-" ? "" : ` (${noEngine})`}</p>
      {/if}
      <div class="row">
        {#if !running}
          <button class:primary={stored.matched === 0} disabled={!canGet} onclick={receive}>{t(stored.matched > 0 ? "ui.lengthFitAgain" : "ui.transcribeStart")}</button>
        {/if}
        {#if !paired}
          <label>{t("ui.transcribePort")} <input class="num" type="number" min="1024" max="65535" placeholder={String(DEFAULT_BASIC_SCRIPTOR_PORT)} bind:value={portText} /></label>
          <button onclick={check} disabled={checking}>{t("ui.transcribeCheck")}</button>
        {/if}
      </div>
      <p class="muted small">{t("ui.transcribeRightsScriptor")}</p>
    {/if}
    {#if running}
      <div class="progress"><div style:width={`${Math.round(progress * 100)}%`}></div></div>
      <div class="row">
        <span class="muted">{stage} {Math.round(progress * 100)}%</span>
        <button class="small" onclick={stopRun}>{t("ui.transcribeStop")}</button>
      </div>
      {#if question}
        {#key question}<ScriptorQuestion {question} required={choice.instrument === "ensemble"} sending={answering} onanswer={answer} />{/key}
      {:else if choice.instrument === "ensemble" && health?.separatorPending}
        <p class="muted small">{t("ui.scriptorMayAsk")}</p>
      {/if}
    {/if}
    {#if error}<p class="msg-warn" role="alert">{error}</p>{/if}
    {#if pedalOff}<p class="msg-warn">{t(noEngine ? "ui.lengthFitNoEngine" : "ui.lengthFitNotConfirmed")}</p>{/if}
    {#if few}<p class="msg-error" role="alert">{t("ui.lengthFitFew", { percent: Math.round(share * 100) })}</p>{/if}
    {#if match && (noPedal || noPedalPart)}<p class="muted" data-testid="length-fit-no-pedal">{t("ui.lengthFitNoPedal")}</p>{/if}
  </div>

  {#if fit && range}
    {@render section(3, t("ui.lengthFitLength"))}
    <div class="row">
      <label><input type="radio" name="length-fit-length" checked={!pedal} onchange={() => set({ pedal: false })} /> {t("ui.lengthFitHand")}</label>
      <label><input type="radio" name="length-fit-length" checked={pedal} disabled={pedalOff} onchange={() => set({ pedal: true })} /> {t("ui.lengthFitPedal")}</label>
    </div>
    {#if pedal}
      <div class="row">
        <label><input type="checkbox" checked={choice.move} onchange={(e) => set({ move: e.currentTarget.checked })} /> {t("ui.lengthFitMove")}</label>
        {#if plan!.moving > 0}<span class="muted small">{front ? t("ui.lengthFitMoveCount", { count: plan!.moving, front: front.count }) : t("ui.lengthFitMoveOnly", { count: plan!.moving })}</span>{/if}
      </div>
    {/if}
    <div class="row">
      <label><input type="checkbox" checked={choice.join} onchange={(e) => set({ join: e.currentTarget.checked })} /> {t("ui.lengthFitJoin", { length: profile.length.max })}</label>
    </div>

    {@render section(4, t("ui.lengthFitResult"))}
    <div class="tables">
      <table data-testid="length-fit-notes">
        <thead>
          <tr><th>{t("ui.lengthFitNotes")}</th><th class:on={!pedal}>{t("ui.lengthFitHand")}</th><th class:on={pedal}>{t("ui.lengthFitPedal")}</th></tr>
        </thead>
        <tbody>
          {#each ROWS as [label, key] (key)}
            <tr data-row={key}><td>{t(label)}</td><td class:on={!pedal}>{key === "moved" ? "" : step(fit.hand[key])}</td><td class:on={pedal}>{pedalOff ? "-" : step(fit.pedal[key])}</td></tr>
          {/each}
        </tbody>
      </table>
      <table data-testid="length-fit-chars">
        <thead>
          <tr><th>{limits.size === 1 ? t("ui.lengthFitChars", { limit: step([...limits][0]!) }) : t("ui.lengthFitCharsPlain")}</th><th>{t("ui.lengthFitNow")}</th><th class:on={!pedal}>{t("ui.lengthFitHand")}</th><th class:on={pedal}>{t("ui.lengthFitPedal")}</th></tr>
        </thead>
        <tbody>
          {#each chars as c (c.id)}
            <tr>
              <td>{c.name}{limits.size > 1 ? ` (${step(c.limit)})` : ""}</td>
              <td class="muted">{step(c.now)}</td>
              <td class:on={!pedal} class:over={c.hand > c.limit}>{step(c.hand)}</td>
              <td class:on={pedal} class:over={!pedalOff && c.pedal > c.limit}>{pedalOff ? "-" : step(c.pedal)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if over.length > 0}<p class="msg-error">{t("ui.lengthFitOver", { tracks: over.join(", ") })}</p>{/if}
    {#if count === 0}<p class="muted">{t("ui.lengthFitNone")}</p>{/if}

    {@render section(5, t("ui.lengthFitPreview"))}
    <div class="row">
      <div class="seg" role="group" aria-label={t("ui.lengthFitPreview")}>
        {#each LISTEN as [kind, label] (kind)}
          {@const on = listening && heard === kind}
          <button class:on aria-pressed={on} disabled={(kind === "reference" && !audio) || (kind === "pedal" && pedalOff)} onclick={() => listen(kind)}><span aria-hidden="true">{on ? "■" : "▶"}</span> {t(label)}</button>
        {/each}
      </div>
      {#if front}<label><input type="checkbox" bind:checked={frontOnly} onchange={() => listening && listen(heard, range[0])} /> {t("ui.lengthFitFront", { front: front.count })}</label>{/if}
    </div>
    <LengthFitStrip {song} {range} {rows} {spans} {names} {position} {listening} onseek={seek} />
    <p class="key small muted">
      <span><i class="same"></i>{t("ui.lengthFitKeySame")}</span>
      <span><i class="hand"></i>{t("ui.lengthFitKeyHand")}</span>
      <span><i class="gone"></i>{t("ui.lengthFitKeyGone")}</span>
      {#if pedal}
        <span><i class="pedal"></i>{t("ui.lengthFitKeyPedal")}</span>
        <span><i class="span"></i>{t("ui.lengthFitKeySpan")}</span>
      {/if}
    </p>
  {/if}

{#snippet note()}
    <span class="muted small">{t(autoVersion ? "ui.lengthFitUndoHelp" : "ui.lengthFitUndoOnly")}</span>
{/snippet}
{#snippet foot()}
    {#if onrestore}
      <button
        title={t("ui.madeRestoreHelp")}
        onclick={() => {
          onrestore?.();
          dialog.close();
        }}>{t("ui.madeRestoreButton")}</button
      >
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    <button class="primary" disabled={!ok} onclick={apply}>{t("ui.apply")}</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(720px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  h3 {
    margin: 18px 0 6px;
    font-size: var(--size-body);
  }
  .no {
    margin-right: 4px;
    color: var(--muted);
    font-weight: 400;
  }
  .lab {
    margin-left: 6px;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-label);
    vertical-align: middle;
  }
  p {
    margin: 6px 0;
  }
  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    margin: 8px 0;
  }
  .row label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
  }
  .box {
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--panel);
  }
  .bad {
    border-color: var(--danger);
  }
  .num {
    width: 6em;
  }
  .code {
    width: 8em;
    font-size: var(--size-title);
    letter-spacing: 0.1em;
  }
  .progress {
    height: 6px;
    margin-top: 10px;
    overflow: hidden;
    border-radius: var(--radius-check);
    background: var(--line);
  }
  .progress div {
    height: 100%;
    background: var(--accent);
  }
  .tables {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
    align-items: start;
    gap: 12px 16px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--size-body);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 3px 8px;
    border-bottom: 1px solid var(--line);
    text-align: right;
  }
  th {
    font-weight: 500;
    color: var(--muted);
  }
  th:first-child,
  td:first-child {
    padding-left: 0;
    text-align: left;
  }
  .on:is(th, td) {
    background: var(--accent-soft);
  }
  th.on {
    color: var(--accent-text);
  }
  .over {
    color: var(--danger);
    font-weight: 600;
  }
  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
  }
  .key span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .key i {
    display: inline-block;
    width: 14px;
    height: 9px;
  }
  .key .same {
    background: var(--accent);
    opacity: 0.4;
  }
  .key .hand {
    background: var(--accent);
  }
  .key .gone {
    border: 1px dashed var(--muted);
  }
  .key .pedal {
    background: var(--state-stale);
  }
  .key .span {
    border: solid var(--state-stale);
    border-width: 0 1.5px 1.5px;
    border-radius: 0;
  }
  .small {
    font-size: var(--size-label);
  }
  .muted {
    color: var(--muted);
  }
</style>
