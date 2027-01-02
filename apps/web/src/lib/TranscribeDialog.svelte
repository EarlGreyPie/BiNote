<script lang="ts">
  import type { BarRange } from "@mmlce/core";
  import { analysisToTimedKeys, analysisToTimedParts, analyzeMidi, readSmf, timedPartsToAnalysis, transcribeTimingFor, type MidiAnalysis, type TimedKey, type TimedNote, type TimedPart, type TranscribeTiming } from "@mmlce/midi";
  import { onDestroy } from "svelte";
  import { i18n, t } from "./i18n.svelte";
  import {
    answerQuestion,
    cancelJob,
    DEFAULT_BASIC_SCRIPTOR_PORT,
    fetchCatalog,
    fetchOptionRows,
    jobResult,
    jobStatus,
    loadPort,
    pair,
    pairedToken,
    parsePort,
    probe,
    savePort,
    ScriptorAborted,
    ScriptorAuthError,
    ScriptorBusy,
    ScriptorOffline,
    ScriptorRejected,
    startJob,
    type ScriptorHealth,
    type ScriptorNotice,
    type ScriptorQuestion as Question,
  } from "./basicScriptor";
  import {
    canPickInstruments,
    changedAdvanced,
    collectOptions,
    effectiveValue,
    INSTRUMENTS,
    needsInstrument,
    pickText,
    resetAdvanced,
    rowsFor,
    SEPARATE,
    setOption,
    type Catalog,
    type OptionContext,
    type OptionRow,
    type OptionValue,
  } from "./scriptorOptions";
  import { optionLabel, optionValueLabel } from "./scriptorText";
  import { audioKey, forgetInstruments, transcribePrefs } from "./transcribePrefs";
  import ScriptorOptionRow from "./ScriptorOptionRow.svelte";
  import ScriptorQuestion from "./ScriptorQuestion.svelte";
  import { pitchJob } from "./jobs";
  import { errorLog } from "./diagnostics";
  import { decodeForPitch, DEFAULT_PITCH_OPTIONS, PITCH_MAX_SECONDS, PitchTooLong, pitchModelUrl, type PitchOptions } from "./pitchTranscribe";
  import BarTargetRow, { barTarget, initialBarMode, type BarMode } from "./BarTargetRow.svelte";
  import { barsToSpan, clockText, cutLoopWav, keepLoopNotes, loopFileName, loopTiming, planLoopClip, SCRIPTOR_MAX_SECONDS, type LoopAudio, type LoopClip, type LoopSpan } from "./loopTranscribe";

  /**
   * 음원에서 받아 적기 (실험실): 음원을 음 목록(MIDI)으로 받아 적어 MIDI 불러오기 창으로 넘긴다.
   * - Basic Scriptor (PC만): 따로 켜 둔 Basic Scriptor 로컬 서버에 음원을 보낸다 (MuScriptor·basic-pitch, 세기 다시 추정 sfproxy)
   * - 브라우저 안 (모든 기기): basic-pitch 모델을 이 브라우저에서 돌린다. 음원은 기기 밖으로 나가지 않는다
   * 지금 곡에 템포가 있으면(탭 템포로 원곡에 맞춘 것) 그 템포로 놓아 마디선이 원곡과 맞게 할 수 있다.
   * 불러온 원곡은 한 구간만 받아 적을 수도 있다(1.1.5): 푼 소리에서 그 구간을 떼어 두 엔진에 똑같이 보내고, 결과를 지금 곡의 같은 자리에 넣는다
   */
  /** 받아 적은 구간과, 구간 앞에서부터 울려서 뺀 음 수 */
  type LoopInsert = LoopSpan & { readonly ringing: number };
  interface Props {
    /** 불러온 원곡(배경 소리). 있으면 기본 음원 */
    reference: File | undefined;
    /** 지금 곡의 템포·박자와 원곡 어긋남. 곡이 없으면 undefined */
    timing: TranscribeTiming | undefined;
    /** Basic Scriptor를 고를 수 있는지 (PC 환경이고 열쇠가 있을(scriptorOn) 때). 아니면 Basic Scriptor 문구도 보이지 않는다 */
    pc: boolean;
    /** 원곡의 푼 소리. 구간만 받아 적을 때 여기서 뗀다 */
    referenceAudio?: () => LoopAudio | undefined;
    /** 지금 반복 구간: 자리, 걸친 마디, 마디선에 맞지 않으면 그 구간 표시 */
    loop?: { readonly span: LoopSpan; readonly bars: BarRange; readonly range: string | undefined } | undefined;
    /** 반복 구간을 고른 채 연다 (메뉴 "반복 구간만 받아 적기") */
    loopOnly?: boolean;
    /** 받아 적은 결과. insert: 한 구간만 받아 적었으면 그 구간. fromReference: 원곡을 받아 적었는지, retimed: 곡 템포에 놓았는지, notices: Basic Scriptor가 남긴 알림 */
    onresult: (analysis: MidiAnalysis, name: string, info: { fromReference: boolean; retimed: boolean; notices: readonly ScriptorNotice[]; insert?: LoopInsert | undefined }) => void;
    onclose: () => void;
  }

  let { reference, timing, pc, referenceAudio, loop, loopOnly = false, onresult, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  // svelte-ignore state_referenced_locally
  let picked = $state.raw<File | undefined>(undefined);
  const audio = $derived(picked ?? reference);
  const fromReference = $derived(!picked && !!reference);
  // svelte-ignore state_referenced_locally
  let engine = $state<"scriptor" | "browser">(pc ? "scriptor" : "browser");
  // svelte-ignore state_referenced_locally
  let useSongTempo = $state(!!timing && !!reference);
  const retime = $derived(useSongTempo && !!timing);

  // 받아 적을 곳. 구간은 불러온 원곡을 지금 곡 자리에 맞춰 둔 때만 고를 수 있다 (다른 음원은 곡과 시간 관계가 없다)
  // svelte-ignore state_referenced_locally
  let barMode = $state<BarMode>(loopOnly ? initialBarMode(loop?.bars, loop?.range) : "all");
  let barText = $state("");
  const audioBuffer = $derived(fromReference ? referenceAudio?.() : undefined);
  const canRange = $derived(!!timing && !!audioBuffer);
  const ranged = $derived(canRange && barMode !== "all");
  /** 고른 구간 (고르지 않았거나 못 읽으면 undefined) */
  const span = $derived.by((): LoopSpan | undefined => {
    const target = ranged ? barTarget(barMode, barText) : undefined;
    if (!target || !timing || !audioBuffer) return undefined;
    if (target.kind === "loop") return loop?.span;
    const bars = target.kind === "loopBars" ? loop?.bars : target.kind === "bars" && target.bars.length === 1 ? target.bars[0] : undefined;
    return bars && barsToSpan(bars, timing, audioBuffer.duration);
  });
  const clip = $derived(span && timing && audioBuffer ? planLoopClip(span, timing, audioBuffer.duration) : undefined);
  const maxSeconds = $derived(engine === "browser" ? PITCH_MAX_SECONDS : SCRIPTOR_MAX_SECONDS);
  /** 이 구간으로 시작할 수 없는 까닭 */
  const rangeProblem = $derived.by(() => {
    if (!ranged) return "";
    if (!span) {
      const typed = barMode === "typed" ? barTarget(barMode, barText) : undefined;
      return typed?.kind === "bars" ? t(typed.bars.length > 1 ? "ui.transcribeOneRange" : "ui.transcribeNoAudioHere") : "";
    }
    if (!clip) return t("ui.transcribeNoAudioHere");
    return clip.end - clip.start > maxSeconds ? t("ui.transcribeRangeTooLong", { minutes: maxSeconds / 60 }) : "";
  });

  // Basic Scriptor
  let port = $state(loadPort());
  let portText = $state(String(loadPort()));
  let health = $state.raw<ScriptorHealth | undefined>(undefined);
  let checking = $state(false);
  let checked = $state(false);
  let paired = $state(false);
  let code = $state("");
  let pairError = $state("");
  // 고른 것은 이번 실행 동안 기억한다. 악기만은 곡마다 달라서 음원이 바뀌면 자동으로 되돌린다
  let scriptorEngine = $state(transcribePrefs.engine);
  let velocity = $state(transcribePrefs.velocity);
  // svelte-ignore state_referenced_locally
  let options = $state.raw(audioKey(audio) === transcribePrefs.audio ? transcribePrefs.options : forgetInstruments(transcribePrefs.options));
  // svelte-ignore state_referenced_locally
  let optionsAudio = audioKey(audio);
  $effect(() => {
    const key = audioKey(audio);
    if (key === optionsAudio) return;
    optionsAudio = key;
    options = forgetInstruments(options);
  });
  $effect(() => {
    Object.assign(transcribePrefs, { engine: scriptorEngine, velocity, options, audio: audioKey(audio) });
  });

  /** 서버가 준 설정 목록. 없으면 바이노트 안의 표로 그린다 */
  let serverRows = $state.raw<readonly OptionRow[] | undefined>(undefined);
  /** id_list 줄이 고를 것들 (source마다). undefined = 불러오는 중, null = 불러오지 못함 */
  let catalogs = $state.raw<Readonly<Record<string, Catalog | null | undefined>>>({});
  const ctx = $derived<OptionContext>({ rows: rowsFor(serverRows, health?.features ?? {}), state: options, features: health?.features ?? {}, engine: scriptorEngine, velocity });
  // 악기 목록 줄은 악기 줄에서 "직접 선택"을 눌렀을 때만 펼친다
  const visibleRows = $derived(ctx.rows.filter((r) => r.id !== INSTRUMENTS || (options.pick && canPickInstruments(ctx))));
  const basicRows = $derived(visibleRows.filter((r) => r.level === "basic"));
  const advancedRows = $derived(visibleRows.filter((r) => r.level === "advanced"));
  const changed = $derived(changedAdvanced(ctx).map((row) => `${optionLabel(row)} ${valueText(row, effectiveValue(ctx, row.id))}`));
  /** 악기 분리가 걸린 값 (없는 서버면 undefined) */
  const separate = $derived(effectiveValue(ctx, SEPARATE));

  function valueText(row: OptionRow, value: OptionValue | undefined): string {
    if (row.type === "bool") return t(value ? "ui.scriptorOn" : "ui.scriptorOff");
    const choice = row.choices.find((c) => c.value === value);
    if (choice) return optionValueLabel(row, choice);
    return Array.isArray(value) ? String(value.length) : `${String(value ?? "")} ${pickText(i18n.locale, row.unit)}`.trim();
  }

  async function loadCatalog(source: string) {
    const at = port;
    catalogs = { ...catalogs, [source]: undefined };
    const got = (await fetchCatalog(at, source)) ?? null;
    if (at === port) catalogs = { ...catalogs, [source]: got };
  }
  // 펼친 id_list 줄이 쓰는 목록만 한 번 불러온다
  $effect(() => {
    if (!health || !paired) return;
    for (const row of visibleRows) if (row.source && !Object.hasOwn(catalogs, row.source)) void loadCatalog(row.source);
  });

  async function check() {
    const next = parsePort(portText);
    port = next;
    portText = String(next);
    savePort(next);
    checking = true;
    const found = await probe(next);
    serverRows = found ? await fetchOptionRows(next, found) : undefined;
    health = found;
    catalogs = {};
    checking = false;
    checked = true;
    paired = !!pairedToken(next);
    const ready = health?.engines.find((e) => e.ready);
    if (health && !health.engines.some((e) => e.id === scriptorEngine && e.ready)) scriptorEngine = ready?.id ?? "";
    if (health && velocity !== "none" && !health.velocity.includes(velocity)) velocity = "none";
  }

  $effect(() => {
    if (pc && engine === "scriptor" && !checked && !checking) void check();
  });

  function engineKey(e: KeyboardEvent) {
    if (running || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    engine = engine === "scriptor" ? "browser" : "scriptor";
    const group = e.currentTarget as HTMLElement;
    queueMicrotask(() => group.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
  }

  async function doPair() {
    pairError = "";
    try {
      await pair(port, code);
      paired = true;
      code = "";
    } catch (e) {
      pairError = e instanceof ScriptorAuthError ? t("ui.transcribePairWrong") : e instanceof ScriptorBusy ? t("ui.transcribePairBusy") : t("ui.transcribeOffline");
    }
  }

  // 브라우저 안
  const SENSITIVITY = [
    { id: "few", label: "ui.transcribeFew", onset: 0.6, frame: 0.35 },
    { id: "normal", label: "ui.transcribeNormal", onset: 0.5, frame: 0.3 },
    { id: "many", label: "ui.transcribeMany", onset: 0.35, frame: 0.25 },
  ] as const;
  const MIN_MS = [30, 58, 100] as const;
  let sensitivity = $state<(typeof SENSITIVITY)[number]["id"]>("normal");
  let minMs = $state<number>(DEFAULT_PITCH_OPTIONS.minMs);

  // 진행
  let running = $state(false);
  let progress = $state(0);
  let stage = $state("");
  let error = $state("");
  /** 그래픽 메모리가 모자라 실패함: 악기 분리를 끄는 버튼을 보인다 */
  let offerSeparateOff = $state(false);
  /** 작업이 멈춰 묻는 것과, 이 작업에 실어 보낸 악기 분리 값 */
  let question = $state.raw<Question | undefined>(undefined);
  let sentSeparate = $state.raw<OptionValue | undefined>(undefined);
  let answering = $state(false);
  let answerError = $state("");
  /** 답을 보낼 때마다 늘어난다: 그 전에 물어 둔 상태의 물음은 버린다 */
  let answers = $state(0);
  let jobId: string | undefined;
  let poll: ReturnType<typeof setTimeout> | undefined;
  /** 받아 적기 차례 번호. 멈추거나 새로 시작하면 늘어나, 늦게 온 앞 차례의 답은 버린다 */
  let generation = 0;
  /** 이번 차례의 요청들 (멈추면 보내기·받기를 끊는다) */
  let abort: AbortController | undefined;
  /** 음원을 푸는 중 (풀기는 멈출 수 없어서, 끝날 때까지 새로 시작하지 않는다) */
  let decoding = $state(false);
  const job = pitchJob();

  function stop() {
    generation++;
    abort?.abort();
    abort = undefined;
    if (poll) clearTimeout(poll);
    poll = undefined;
    if (jobId) void cancelJob(port, jobId);
    jobId = undefined;
    job.cancel();
    running = false;
    question = undefined;
  }

  async function answer(accept: boolean) {
    const asked = question;
    const id = jobId;
    if (!asked || !id || answering) return;
    const run = generation;
    answering = true;
    answerError = "";
    try {
      const got = await answerQuestion(port, id, asked, accept, fetch, abort?.signal);
      if (run !== generation) return;
      answers++;
      question = undefined;
      if (got === "changed") answerError = t("ui.scriptorAskChanged");
    } catch (e) {
      if (run !== generation || e instanceof ScriptorAborted) return;
      // 토큰이 거절됐으면 곧 상태 묻기도 거절되어 거기서 멈춘다. 그 밖에는 물음을 그대로 두어 다시 누를 수 있게 한다
      answerError = e instanceof ScriptorRejected ? pickText(i18n.locale, e.text) : t("ui.scriptorAnswerFailed");
    } finally {
      answering = false;
    }
  }
  onDestroy(() => {
    stop();
    job.dispose();
  });

  let fileInput: HTMLInputElement;
  function pick(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file) picked = file;
  }

  const baseName = $derived((audio?.name ?? "audio").replace(/\.[^.]+$/, ""));

  /** 시작할 때 정해지는 것: 원곡인지, 음을 놓을 시간 틀, 한 구간만이면 보낸 곳 */
  interface Run {
    readonly fromRef: boolean;
    readonly when: TranscribeTiming | undefined;
    readonly clip: LoopClip | undefined;
  }

  /** 구간만 받아 적었으면 구간 밖(여유) 음을 버리고, 시간 틀이 있으면 곡 자리에 놓는다. 구간은 음만 넣으므로 받은 조표도 버린다 */
  function placed(parts: readonly TimedPart[], r: Run, keys: readonly TimedKey[] = []): { analysis: MidiAnalysis; ringing: number } {
    const kept = r.clip ? keepLoopNotes(parts, r.clip) : { parts, ringing: 0 };
    return { analysis: timedPartsToAnalysis(kept.parts, r.when, r.clip ? [] : keys), ringing: kept.ringing };
  }

  function finish(build: () => { analysis: MidiAnalysis; ringing: number }, r: Run, scriptor: boolean, notices: readonly ScriptorNotice[] = []) {
    running = false;
    question = undefined;
    let analysis: MidiAnalysis;
    let ringing: number;
    try {
      ({ analysis, ringing } = build());
    } catch {
      error = t("ui.transcribeResultFailed");
      return;
    }
    if (analysis.parts.every((p) => p.notes.length === 0)) {
      error = t(r.clip ? "ui.transcribeEmptyRange" : scriptor ? "ui.transcribeEmptyScriptor" : "ui.transcribeEmpty");
      return;
    }
    onresult(analysis, `${baseName}.mid`, {
      fromReference: r.fromRef,
      retimed: !!r.when,
      notices,
      ...(r.clip ? { insert: { from: r.clip.from, to: r.clip.to, ringing } } : {}),
    });
    dialog.close();
  }

  const canStart = $derived(!!audio && (!ranged || (!!clip && rangeProblem === "")) && !running && !decoding && (engine === "browser" || (!!health && !checking && paired && !!scriptorEngine && !health.noticePending && !needsInstrument(ctx))));

  async function start() {
    if (!audio || !canStart) return;
    error = "";
    answerError = "";
    offerSeparateOff = false;
    question = undefined;
    answers = 0;
    progress = 0;
    running = true;
    const run = ++generation;
    abort = new AbortController();
    const signal = abort.signal;
    // 시작할 때의 설정으로 끝까지 간다 (도중에 바꿔도 이번 결과에는 쓰지 않는다)
    const cut = ranged && timing && audioBuffer && clip ? { clip, when: loopTiming(timing, clip), audio: audioBuffer } : undefined;
    const r: Run = { fromRef: fromReference, when: cut ? cut.when : transcribeTimingFor(timing, retime, fromReference), clip: cut?.clip };
    const file = cut ? new File([cutLoopWav(cut.audio, cut.clip)], loopFileName(audio.name, cut.clip), { type: "audio/wav" }) : audio;
    if (engine === "browser") await runBrowser(file, run, r);
    else await runScriptor(file, run, r, signal);
  }

  async function runBrowser(file: File, run: number, r: Run) {
    stage = t("ui.transcribeDecoding");
    let samples: Float32Array;
    decoding = true;
    try {
      samples = await decodeForPitch(file);
    } catch (e) {
      if (run !== generation) return;
      running = false;
      error = e instanceof PitchTooLong ? t(pc ? "ui.transcribeTooLongScriptor" : "ui.transcribeTooLong", { minutes: e.maxMinutes }) : t("ui.transcribeDecodeFailed", { name: file.name });
      return;
    } finally {
      decoding = false;
    }
    if (run !== generation) return;
    stage = t("ui.transcribeBrowserStage");
    const s = SENSITIVITY.find((x) => x.id === sensitivity) ?? SENSITIVITY[1];
    const options: PitchOptions = { ...DEFAULT_PITCH_OPTIONS, onset: s.onset, frame: s.frame, minMs };
    const notes = await job.run({ samples, modelUrl: pitchModelUrl(), options }, (p) => {
      if (run === generation) progress = p;
    });
    if (run !== generation) return;
    if (!notes) {
      running = false;
      // 까닭을 알면 함께 보이고 진단 정보(최근 오류)에 남긴다
      const reason = job.lastError;
      if (reason) errorLog.note("transcribe", reason);
      error = reason ? t("ui.withReason", { message: t("ui.transcribeBrowserFailed"), reason }) : t("ui.transcribeBrowserFailed");
      return;
    }
    finish(() => placed([{ name: "basic-pitch", channel: 0, program: 0, notes: notes as readonly TimedNote[] }], r), r, false);
  }

  /** 상태 묻기가 닿지 않을 때 다시 물어보는 횟수와 간격 */
  const STATUS_RETRIES = 3;
  const STATUS_RETRY_MS = 2000;
  const canTurnSeparateOff = $derived(separate !== "off" && ctx.rows.some((r) => r.id === SEPARATE && r.choices.some((c) => c.value === "off")));

  async function runScriptor(file: File, run: number, r: Run, signal: AbortSignal) {
    stage = t("ui.transcribeSending");
    const at = port;
    sentSeparate = separate;
    try {
      const id = await startJob(at, file, file.name, { engine: scriptorEngine, velocity, extra: collectOptions(ctx) }, fetch, signal);
      if (run !== generation) {
        // 보내는 동안 멈췄으면 서버에서 시작된 일도 멈춘다
        void cancelJob(at, id);
        return;
      }
      jobId = id;
    } catch (e) {
      if (run !== generation || e instanceof ScriptorAborted) return;
      running = false;
      if (e instanceof ScriptorAuthError) paired = false;
      error = e instanceof ScriptorAuthError ? t("ui.transcribePairAgain") : t("ui.transcribeScriptorFailed", { message: e instanceof ScriptorRejected ? pickText(i18n.locale, e.text) : e instanceof Error ? e.message : "" });
      return;
    }
    const id = jobId;
    /** 잇달아 닿지 않은 횟수. 한 번 닿지 않았다고 몇 분 걸린 작업을 지우지 않는다 */
    let misses = 0;
    const tick = async () => {
      if (run !== generation) return;
      const asked = answers;
      try {
        const s = await jobStatus(at, id, fetch, signal);
        if (run !== generation) return;
        progress = s.progress;
        stage = pickText(i18n.locale, s.stage) || t("ui.transcribeScriptorStage");
        // 같은 물음이면 그대로 둔다: 새로 넣으면 표시한 동의가 풀린다
        if (asked === answers && (s.question?.kind !== question?.kind || s.question?.version !== question?.version)) {
          question = s.question;
          if (s.question === undefined) answerError = "";
        }
        if (s.state === "done") {
          const bytes = await jobResult(at, id, fetch, signal);
          if (run !== generation) return;
          jobId = undefined;
          finish(
            () => {
              const raw = analyzeMidi(readSmf(bytes));
              return r.when ? placed(analysisToTimedParts(raw), r, analysisToTimedKeys(raw)) : { analysis: raw, ringing: 0 };
            },
            r,
            true,
            s.notices,
          );
          return;
        }
        if (s.state === "failed" || s.state === "cancelled") {
          jobId = undefined;
          running = false;
          question = undefined;
          error = t("ui.transcribeScriptorFailed", { message: pickText(i18n.locale, s.message) });
          offerSeparateOff = s.errorCode === "vram_short" && canTurnSeparateOff;
          return;
        }
        misses = 0;
      } catch (e) {
        if (run !== generation || e instanceof ScriptorAborted) return;
        if (e instanceof ScriptorOffline && ++misses <= STATUS_RETRIES) {
          poll = setTimeout(tick, STATUS_RETRY_MS);
          return;
        }
        running = false;
        question = undefined;
        // 묻기가 실패해도 서버에서는 계속 돌 수 있다: 일 번호를 잊기 전에 멈추라고 보낸다
        void cancelJob(at, id);
        jobId = undefined;
        if (e instanceof ScriptorAuthError) paired = false;
        error = e instanceof ScriptorAuthError ? t("ui.transcribePairAgain") : t("ui.transcribeOffline");
        return;
      }
      poll = setTimeout(tick, 700);
    };
    poll = setTimeout(tick, 300);
  }
</script>

{#snippet optionRow(row: OptionRow)}
  <ScriptorOptionRow {row} {ctx} catalog={row.source ? catalogs[row.source] : undefined} disabled={running} onchange={(next) => (options = next)} onretry={() => row.source && void loadCatalog(row.source)} />
{/snippet}

<dialog bind:this={dialog} {onclose} aria-labelledby="transcribe-title">
  <h2 id="transcribe-title">{t("ui.labTranscribe")}</h2>
  <div class="row">
    <span class="name">{t("ui.transcribeAudio")}</span>
    <span class="file">{audio ? audio.name : t("ui.transcribeNoAudio")}{#if fromReference}<span class="muted"> ({t("ui.transcribeReference")})</span>{/if}</span>
    <button disabled={running} onclick={() => fileInput.click()}>{t("ui.transcribePick")}</button>
    {#if picked && reference}<button disabled={running} onclick={() => (picked = undefined)}>{t("ui.transcribeUseReference")}</button>{/if}
    <input bind:this={fileInput} type="file" accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a" onchange={pick} disabled={running} hidden />
  </div>

  {#if timing && reference}
    <div class="range" data-testid="transcribe-range">
      <BarTargetRow
        name="transcribe-bars"
        label={t("ui.transcribeRange")}
        allLabel={t("ui.scopeSong")}
        loopBars={loop?.bars}
        loopRange={loop?.range}
        bind:mode={() => (canRange ? barMode : "all"), (m) => (barMode = m)}
        bind:text={barText}
        disabled={running || !canRange}
      />
      {#if !canRange}<p class="muted small">{t("ui.transcribeRangeReferenceOnly")}</p>{/if}
      {#if rangeProblem}<p class="msg-error">{rangeProblem}</p>{/if}
      {#if ranged && clip}
        {@const from = Math.max(0, clip.a)}
        {@const to = Math.min(audioBuffer?.duration ?? clip.b, clip.b)}
        <p class="muted small" data-testid="transcribe-range-time">{t("ui.transcribeRangeTime", { from: clockText(from), to: clockText(to), seconds: (to - from).toFixed(1) })}</p>
        <p class="muted small">{t("ui.transcribeRangeHelp")}</p>
      {/if}
    </div>
  {/if}

  {#if pc}
    <!-- 라디오 묶음: 화살표 키로 다른 쪽을 고르고 그 단추로 초점을 옮긴다 -->
    <div class="seg" role="radiogroup" tabindex="-1" aria-label={t("ui.transcribeEngine")} onkeydown={engineKey}>
      <button role="radio" tabindex={engine === "scriptor" ? 0 : -1} aria-checked={engine === "scriptor"} class:on={engine === "scriptor"} disabled={running} onclick={() => (engine = "scriptor")}>Basic Scriptor (PC)</button>
      <button role="radio" tabindex={engine === "browser" ? 0 : -1} aria-checked={engine === "browser"} class:on={engine === "browser"} disabled={running} onclick={() => (engine = "browser")}>{t("ui.transcribeBrowser")}</button>
    </div>
  {/if}

  {#if engine === "scriptor" && pc}
    <div class="box">
      {#if checking}
        <p class="muted">{t("ui.transcribeChecking")}</p>
      {:else if !health}
        <p class="msg-warn">{t("ui.transcribeNotFound")}</p>
        <p class="muted">{t("ui.transcribeNotFoundHelp")}</p>
      {:else}
        <p class="ok">{t(paired ? "ui.transcribeFound" : "ui.transcribeFoundUnpaired", { version: health.version || "?" })}</p>
      {/if}
      <div class="row">
        <label>{t("ui.transcribePort")} <input class="num" type="number" min="1024" max="65535" placeholder={String(DEFAULT_BASIC_SCRIPTOR_PORT)} bind:value={portText} disabled={running} /></label>
        <button onclick={check} disabled={checking || running}>{t("ui.transcribeCheck")}</button>
      </div>
      {#if health?.noticePending}<p class="msg-warn">{t("ui.scriptorNoticePending")}</p>{/if}
      {#if health && !paired}
        <p class="muted">{t("ui.transcribePairHelp")}</p>
        <div class="row">
          <label class="name" for="transcribe-pair-code">{t("ui.transcribePairCode")}</label>
          <input id="transcribe-pair-code" class="code" inputmode="numeric" autocomplete="off" bind:value={code} placeholder="000000" onkeydown={(e) => e.key === "Enter" && !e.isComposing && doPair()} />
          <button class="primary" onclick={doPair} disabled={code.trim() === ""}>{t("ui.transcribePair")}</button>
        </div>
        {#if pairError}<p class="msg-error">{pairError}</p>{/if}
      {/if}
      {#if health && paired}
        <div class="row">
          <label class="name" for="transcribe-engine">{t("ui.transcribeEngine")}</label>
          <select id="transcribe-engine" bind:value={scriptorEngine} disabled={running}>
            {#each health.engines as e (e.id)}
              <option value={e.id} disabled={!e.ready}>{e.label}{e.ready ? "" : ` (${t("ui.transcribeNotReady")})`}</option>
            {/each}
          </select>
        </div>
        {#if !health.engines.some((e) => e.ready)}<p class="msg-warn">{t("ui.transcribeNoEngine")}</p>{/if}
        {#each basicRows as row (row.id)}{@render optionRow(row)}{/each}
        {#if needsInstrument(ctx)}<p class="msg-warn">{t("ui.scriptorPickOne")}</p>{/if}
        <div class="row">
          <label class="name" for="transcribe-velocity">{t("ui.transcribeVelocity")}</label>
          <select id="transcribe-velocity" bind:value={velocity} disabled={running}>
            <option value="none">{t("ui.transcribeVelocityNone")}</option>
            {#each health.velocity as v (v)}<option value={v}>{v}</option>{/each}
          </select>
        </div>
        {#if advancedRows.length > 0}
          <details>
            <summary>{t("ui.scriptorAdvanced")}{#if changed.length > 0}<span class="muted">: {changed.join(", ")}</span>{/if}</summary>
            {#each advancedRows as row (row.id)}{@render optionRow(row)}{/each}
            <div class="row"><button class="small" disabled={running || advancedRows.every((r) => options.values[r.id] === undefined)} onclick={() => (options = resetAdvanced(options, ctx.rows))}>{t("ui.scriptorReset")}</button></div>
          </details>
        {/if}
      {/if}
    </div>
  {:else}
    <div class="box">
      <p class="muted">{t("ui.transcribeBrowserHelp")}</p>
      <div class="row">
        <span class="name" id="transcribe-sensitivity">{t("ui.transcribeSensitivity")}</span>
        <div class="seg" role="group" aria-labelledby="transcribe-sensitivity">
          {#each SENSITIVITY as s (s.id)}
            <button aria-pressed={sensitivity === s.id} class:on={sensitivity === s.id} disabled={running} onclick={() => (sensitivity = s.id)}>{t(s.label)}</button>
          {/each}
        </div>
      </div>
      <div class="row">
        <span class="name" id="transcribe-min-length">{t("ui.transcribeMinLength")}</span>
        <div class="seg" role="group" aria-labelledby="transcribe-min-length">
          {#each MIN_MS as ms (ms)}
            <button aria-pressed={minMs === ms} class:on={minMs === ms} disabled={running} onclick={() => (minMs = ms)}>{ms} ms</button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <label class="check" title={t(pc ? "ui.transcribeSongTempoHelpScriptor" : "ui.transcribeSongTempoHelp")}>
    <input type="checkbox" bind:checked={() => ranged || useSongTempo, (on) => (useSongTempo = on)} disabled={!timing || running || ranged} />
    {t("ui.transcribeSongTempo")}
  </label>
  {#if !timing}<p class="muted small">{t("ui.transcribeNoSong")}</p>{:else if useSongTempo && !fromReference}<p class="muted small">{t("ui.transcribeNotReference")}</p>{/if}
  <p class="muted small">{t(pc ? "ui.transcribeRightsScriptor" : "ui.transcribeRights")}</p>

  {#if running}
    <div class="progress"><div class="bar" style:width={`${Math.round(progress * 100)}%`}></div></div>
    <p class="muted">{stage} {Math.round(progress * 100)}%</p>
    {#if question}
      {#key question}
        <ScriptorQuestion {question} required={sentSeparate === "on"} sending={answering} onanswer={answer} />
      {/key}
    {:else if engine === "scriptor" && health?.separatorPending && sentSeparate !== undefined && sentSeparate !== "off" && answers === 0}
      <p class="muted small">{t("ui.scriptorMayAsk")}</p>
    {/if}
    {#if answerError}<p class="msg-error">{answerError}</p>{/if}
  {/if}
  {#if error}<p class="msg-error">{error}</p>{/if}
  {#if offerSeparateOff}
    <div class="row">
      <span class="muted">{t("ui.scriptorVramHelp")}</span>
      <button
        onclick={() => {
          options = setOption(options, SEPARATE, "off");
          offerSeparateOff = false;
        }}>{t("ui.scriptorVramFix")}</button
      >
    </div>
  {/if}

  <div class="actions">
    <span class="spacer"></span>
    {#if running}
      <button onclick={stop}>{t("ui.transcribeStop")}</button>
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!canStart} onclick={start}>{t("ui.transcribeStart")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(480px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
    margin-top: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
  .range {
    margin-top: 10px;
  }
  .row .seg {
    margin-top: 0;
  }
  .name {
    min-width: 5em;
  }
  details {
    margin-top: 10px;
  }
  .file {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .box {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 4px 10px 10px;
    margin-top: 8px;
  }
  .num {
    width: 6em;
  }
  .code {
    width: 8em;
    font-size: var(--size-title);
    letter-spacing: 0.1em;
  }
  .check {
    display: block;
    margin-top: 10px;
  }
  .progress {
    height: 6px;
    border-radius: var(--radius-check);
    background: var(--line);
    margin-top: 10px;
    overflow: hidden;
  }
  .bar {
    height: 100%;
    background: var(--accent, #4a8);
  }
  .msg-error,
  .msg-warn {
    margin: 6px 0 0;
  }
  .ok {
    margin: 6px 0 0;
  }
  .muted {
    margin: 6px 0 0;
  }
  .small {
    font-size: var(--size-label);
  }
  .spacer {
    flex: 1;
  }
</style>
