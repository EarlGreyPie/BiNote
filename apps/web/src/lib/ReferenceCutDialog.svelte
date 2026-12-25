<script lang="ts">
  import { ask } from "./ask.svelte";
  import { t } from "./i18n.svelte";
  import { clock } from "./time";
  import { computePeaks, peakRange, type Peaks } from "./waveform";
  import { MAX_CUT_GAIN, MAX_CUT_ROWS, MAX_CUT_SOURCES, MIN_CUT_GAIN, PC_CUT_LIMITS, type ReferenceCutLimits } from "./referenceCutLimits";
  import {
    addGap,
    bakeProblem,
    canAddRow,
    clipMix,
    clipsOf,
    createWav,
    duplicateRow,
    encodeCutList,
    finishWav,
    frameLayout,
    matchesSource,
    laneFx,
    laneOf,
    moveRow,
    needsNormalize,
    normalizeFloat,
    normalizeWav,
    outputChannels,
    pieceStartAt,
    pieceLength,
    planLength,
    removeRow,
    removeSource,
    seamBefore,
    seamPlan,
    setClipGain,
    setLaneFx,
    setNormalize,
    setPieceLane,
    usedLanes,
    windowPlan,
    setClipEnd,
    setClipStart,
    setGapLength,
    sourceOf,
    sourceProblem,
    writeClip,
    writeClipFloat,
    type BakeProblem,
    type CutClip,
    type CutLane,
    type CutPlan,
    type CutSource,
    type SourceProblem,
  } from "./referenceCut";
  import { probeSeconds, sourceFromFile, type CutSession } from "./referenceCutSession.svelte";
  import { mediaAccept } from "./fileAccept";

  /**
   * 실험실 원곡 다듬기 창: 원본 파일 여러 개에서 쓸 구간과 순서를 골라 .wav 하나로 구워 원곡으로 쓴다.
   * 위에서부터 원본 파일, 조각 목록, 고른 조각 크게 보기. 푼 원본은 한 번에 하나만 들고(지금 원곡은 엔진 것을 같이 쓴다),
   * 창을 닫으면 버린다. 목록·파일·파형 요약은 CutSession에 남아 같은 세션에서 다시 열면 그대로다.
   * 곡(음표·템포·트랙)은 전혀 건드리지 않는다. 굽기·조각 목록 칸 셈은 referenceCut.ts
   */
  export interface CutEngine {
    decodeFile(file: Blob): Promise<AudioBuffer>;
    outputRate(): Promise<number>;
    makeBuffer(channels: readonly Float32Array[], rate: number): AudioBuffer | undefined;
    playAudition(buffer: AudioBuffer, from: number, to: number, onend?: () => void): Promise<boolean>;
    stopAudition(): void;
    auditionAt(): number | undefined;
    referenceBuffer(): AudioBuffer | undefined;
  }

  interface Props {
    engine: CutEngine;
    session: CutSession;
    limits: ReferenceCutLimits;
    /** 지금 원곡의 마디선 (원곡 초, 마디 번호). 지금 원곡에서 온 원본에만 그린다 */
    bars: readonly { readonly bar: number; readonly at: number }[];
    /** 테마가 바뀌면 달라지는 값 (파형 캔버스를 새 색으로 다시 그린다) */
    themeKey: string;
    /** 지금 원곡 파일 (다시 연 목록에서 [지금 소리를 한 조각으로]) */
    current: { readonly file: File; readonly duration: number; readonly peaks: Peaks | undefined } | undefined;
    /** 창을 연 채 놓은 음원·영상 (바뀔 때마다 원본에 더한다) */
    incoming: readonly File[];
    /** 구운 파일을 원곡으로 쓴다. 성공하면 true */
    onbaked: (file: File, plan: CutPlan) => Promise<boolean>;
    /** 구운 .wav 저장. 저장했으면 true */
    onsave: (file: File) => Promise<boolean>;
    /** 지금 곡(소리 내는 트랙)을 .wav로 구워 돌려준다 (1.1.0-beta.6). 못 구우면 그 까닭 글 */
    onbakesong?: (() => Promise<File | string>) | undefined;
    onclose: () => void;
  }

  let { engine, session, limits, bars, themeKey, current, incoming, onbaked, onsave, onbakesong, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let fileInput: HTMLInputElement;
  let relinkInput: HTMLInputElement;
  /** 다시 고르는 원본 id */
  let relinkId: string | undefined;
  /** 알림 줄 (거절 까닭 등) */
  let notes = $state<string[]>([]);
  /** 푸는 중인 파일 이름 */
  let decoding = $state<string | undefined>(undefined);
  /** 굽기 진행 (0~1), 굽지 않으면 undefined */
  let baking = $state<number | undefined>(undefined);
  let bakeToken = 0;
  /** 구운 소리를 원곡으로 갈아 끼우는 중 (이때부터는 취소할 수 없다) */
  let committing = $state(false);
  /** 다 구운 뒤 */
  let done = $state<{ file: File; length: number; video: boolean } | undefined>(undefined);
  let saved = $state(false);
  let saving = $state(false);
  /** 듣는 중인 것: 원본 id(크게 보기·조각 듣기), 이음매, 겹친 자리 */
  let listening = $state.raw<{ source: string } | { seam: number } | { window: string } | undefined>(undefined);
  /** 지금 곡을 굽는 중 */
  let songBaking = $state(false);
  /** 듣는 자리 (원본 초) */
  let playhead = $state<number | undefined>(undefined);

  /** 푼 원본 하나 (지금 원곡은 엔진 것을 쓰므로 여기 두지 않는다) */
  let cache: { id: string; buffer: AudioBuffer } | undefined;

  const plan = $derived(session.plan);
  const total = $derived(planLength(plan));
  const resolved = (id: string) => session.files.has(id) || (id === session.refSource && !!engine.referenceBuffer());
  const problem = $derived(bakeProblem(plan, limits, resolved));
  const selectedIndex = $derived(plan.pieces.findIndex((p) => p.id === session.selected));
  const selectedClip = $derived.by(() => {
    const p = plan.pieces[selectedIndex];
    return p?.kind === "clip" ? p : undefined;
  });
  const selectedSource = $derived(selectedClip ? sourceOf(plan, selectedClip.source) : undefined);

  /** 창이 닫히면 false. 닫힌 뒤 끝난 길이 읽기·풀기는 세션(다시 열면 이어 쓰는 목록)을 건드리지 않는다 */
  let alive = true;
  /** 창이 열려 있는지. 닫은 뒤 닫힘 이벤트가 올 때까지 몇 밀리초 동안은 alive가 아직 true라 창 상태도 함께 본다 */
  const isOpen = () => alive && dialog.open;

  $effect(() => {
    dialog.showModal();
    return () => {
      alive = false;
      queued = [];
      listenToken++;
      engine.stopAudition();
      cancelAnimationFrame(frame);
      bakeToken++;
      cache = undefined;
    };
  });

  // 창을 연 채 놓은 파일. 창이 열린 동안 incoming은 뒤에 붙기만 한다 (한 번에 여러 번 놓아도 빠지지 않게): 앞에서 받은 수 다음 것만 더한다
  let seenIncoming = 0;
  $effect(() => {
    const list = incoming;
    if (list.length <= seenIncoming) return;
    const fresh = list.slice(seenIncoming);
    seenIncoming = list.length;
    void addFiles(fresh);
  });

  const minutes = (s: number) => Math.round(s / 60);
  const mb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))}MB`;
  /** 0.01초까지 (분:초.백분) */
  function fine(seconds: number): string {
    const cs = Math.round(seconds * 100);
    const m = Math.floor(cs / 6000);
    const s = Math.floor((cs % 6000) / 100);
    return `${m}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
  }

  function sourceNote(name: string, why: SourceProblem): string {
    if (why === "count") return t("ui.cutTooMany", { max: MAX_CUT_SOURCES });
    const pcMore = !limits.pc ? " " + t("ui.cutPcMore", { minutes: minutes(PC_CUT_LIMITS.sourceSeconds) }) : "";
    if (why === "bytes") return t("ui.cutTooBig", { name, limit: mb(limits.sourceBytes) }) + pcMore;
    return t("ui.cutTooLongSource", { name, minutes: minutes(limits.sourceSeconds) }) + pcMore;
  }

  function whyText(p: BakeProblem): string {
    switch (p) {
      case "empty":
        return t("ui.cutWhyEmpty");
      case "gapsOnly":
        return t("ui.cutWhyGapsOnly");
      case "tooLong":
        return t("ui.cutWhyTooLong", { minutes: minutes(limits.resultSeconds) }) + (!limits.pc ? " " + t("ui.cutPcMore", { minutes: minutes(PC_CUT_LIMITS.resultSeconds) }) : "");
      case "rows":
        return t("ui.cutWhyRows", { max: MAX_CUT_ROWS });
      case "sources":
        return t("ui.cutTooMany", { max: MAX_CUT_SOURCES });
      case "missing":
        return t("ui.cutWhyMissing");
    }
  }

  /** 풀고 길이 한도를 다시 본다 (메타데이터로 길이를 알 수 없던 파일). 넘으면 undefined */
  async function decodeChecked(file: File): Promise<AudioBuffer | undefined> {
    decoding = file.name;
    try {
      const buffer = await engine.decodeFile(file);
      if (buffer.duration > limits.sourceSeconds + 0.5) {
        notes = [...notes, sourceNote(file.name, "seconds")];
        return undefined;
      }
      return buffer;
    } catch {
      notes = [...notes, t("ui.cutOpenFailed", { name: file.name })];
      return undefined;
    } finally {
      decoding = undefined;
    }
  }

  const channelsOf = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));

  /** 원본 파일을 더한다: 수·크기 → 메타데이터 길이 → 풀기 → 풀린 길이 차례로 본다. 풀 수 없는 파일만 빠진다 */
  /** 원본을 더하거나 다시 고르는 중 (길이 읽기·풀기 내내). 이 동안에는 굽지 않는다 */
  let importing = $state(false);

  /** 더하는 중에 놓거나 고른 파일 (앞 것을 마치면 이어서 더한다) */
  let queued: File[] = [];

  async function addFiles(files: readonly File[], fresh = true) {
    if (!isOpen() || done || locked()) return;
    if (importing) {
      queued.push(...files);
      return;
    }
    importing = true;
    try {
      await addFilesNow(files, fresh);
    } finally {
      importing = false;
    }
    await drainQueued();
  }

  /** 더하기·다시 고르기를 마친 뒤 그 사이에 들어온 파일을 더한다 */
  async function drainQueued() {
    const next = queued;
    queued = [];
    // 앞에서 남긴 알림(빠진 파일)은 지우지 않는다
    if (next.length > 0) await addFiles(next, false);
  }

  async function addFilesNow(files: readonly File[], fresh = true) {
    if (fresh) notes = [];
    for (const file of files) {
      const seconds = await probeSeconds(file);
      if (!isOpen()) return;
      const why = sourceProblem(limits, { bytes: file.size, seconds }, plan.sources.length);
      if (why) {
        notes = [...notes, sourceNote(file.name, why)];
        if (why === "count") break;
        continue;
      }
      if (!canAddRow(session.plan)) {
        notes = [...notes, t("ui.cutWhyRows", { max: MAX_CUT_ROWS })];
        break;
      }
      // 같은 파일이면 풀지 않고 조각만 더한다
      const same = session.plan.sources.find((s) => s.name === file.name && s.size === file.size && s.lastModified === file.lastModified);
      if (same) {
        session.add(same, file, undefined);
        continue;
      }
      // 앞에 풀어 둔 원본을 먼저 버린다 (한 번에 하나만)
      cache = undefined;
      const buffer = await decodeChecked(file);
      if (!isOpen()) return;
      if (!buffer) continue;
      const source = sourceFromFile(file, buffer.duration, buffer.numberOfChannels);
      const peaks = computePeaks(channelsOf(buffer), buffer.sampleRate, 100);
      session.add(source, file, peaks);
      cache = { id: source.id, buffer };
      focusSelected();
    }
  }

  function onpick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = "";
    void addFiles(files);
  }

  function relink(id: string) {
    if (locked()) return;
    relinkId = id;
    relinkInput.click();
  }

  async function onrelink(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    const want = relinkId ? sourceOf(session.plan, relinkId) : undefined;
    if (!file || !want || locked() || importing) return;
    importing = true;
    try {
      await relinkNow(file, want);
    } finally {
      importing = false;
    }
    await drainQueued();
  }

  async function relinkNow(file: File, want: CutSource) {
    notes = [];
    if (file.size > limits.sourceBytes) {
      notes = [sourceNote(file.name, "bytes")];
      return;
    }
    cache = undefined;
    const buffer = await decodeChecked(file);
    if (!isOpen() || !buffer) return;
    if (!matchesSource(want, { name: file.name, duration: buffer.duration })) {
      notes = [t("ui.cutRelinkWrong", { name: file.name, want: `${want.name} ${clock(want.duration)}` })];
      return;
    }
    const source: CutSource = { ...sourceFromFile(file, want.duration, buffer.numberOfChannels), id: want.id };
    session.resolve(source, file, computePeaks(channelsOf(buffer), buffer.sampleRate, 100));
    cache = { id: want.id, buffer };
  }

  function useCurrent() {
    if (locked() || !current || !canAddRow(session.plan) || session.plan.sources.length >= MAX_CUT_SOURCES) return;
    session.addReference(current.file, current.duration, engine.referenceBuffer()?.numberOfChannels, current.peaks);
    focusSelected();
  }

  async function dropSource(s: CutSource) {
    if (locked()) return;
    const count = clipsOf(session.plan, s.id);
    if (count > 0 && !(await ask({ title: t("ui.askCutRemove", { name: s.name }), body: t("ui.askCutRemoveBody", { count }), action: t("ui.askCutRemoveAction"), danger: true }))) return;
    // 묻는 동안 굽기가 시작되었으면 그대로 둔다
    if (locked()) return;
    stopListening();
    session.plan = removeSource(session.plan, s.id);
    session.forget(s.id);
    if (cache?.id === s.id) cache = undefined;
    if (!session.plan.pieces.some((p) => p.id === session.selected)) session.selected = session.plan.pieces[0]?.id;
  }

  function addClipOf(id: string) {
    const s = sourceOf(session.plan, id);
    const file = session.files.get(id) ?? (id === session.refSource ? current?.file : undefined);
    if (locked() || !s || !file || !canAddRow(session.plan)) return;
    session.add(s, file, undefined);
    focusSelected();
  }

  /** 굽는 동안에는 목록을 바꾸지 않는다 (구운 소리와 그 안에 적는 목록이 같아야 한다) */
  const locked = () => baking !== undefined || done !== undefined;

  function edit(next: CutPlan) {
    if (locked()) return;
    session.plan = next;
  }

  /**
   * 원본의 푼 소리. 지금 원곡이면 엔진 것을 쓰고, 아니면 앞에 푼 것을 버리고 푼다.
   * rate를 주면 그 샘플레이트로 맞춰 준다 (출력 장치가 바뀌어 오디오가 다른 샘플레이트로 다시 켜졌으면
   * 지금 원곡과 앞에 푼 것은 옛 샘플레이트다. 샘플을 그대로 옮겨 적으면 높이·길이·자르는 자리가 어긋난다)
   */
  async function bufferOf(id: string, rate?: number): Promise<AudioBuffer | undefined> {
    let buffer: AudioBuffer | undefined;
    const ref = id === session.refSource ? engine.referenceBuffer() : undefined;
    if (ref) buffer = ref;
    else if (cache?.id === id) buffer = cache.buffer;
    else {
      const file = session.files.get(id);
      if (!file) return undefined;
      cache = undefined;
      buffer = await decodeChecked(file);
      if (buffer) cache = { id, buffer };
    }
    if (!buffer || rate === undefined || buffer.sampleRate === rate) return buffer;
    const fitted = await atRate(buffer, rate);
    if (!ref && cache?.id === id) cache = { id, buffer: fitted };
    return fitted;
  }

  /** 소리를 다른 샘플레이트로 다시 뽑는다 */
  function atRate(buffer: AudioBuffer, rate: number): Promise<AudioBuffer> {
    const off = new OfflineAudioContext(buffer.numberOfChannels, Math.max(1, Math.round(buffer.duration * rate)), rate);
    const node = off.createBufferSource();
    node.buffer = buffer;
    node.connect(off.destination);
    node.start();
    return off.startRendering();
  }

  // ---- 듣기 ----

  let frame = 0;
  /** 듣기 차례 번호: 멈추거나 새로 듣거나 창을 닫으면 는다 (풀기를 기다리던 앞 듣기가 늦게 소리 나지 않게) */
  let listenToken = 0;
  function follow() {
    cancelAnimationFrame(frame);
    const step = () => {
      const at = engine.auditionAt();
      playhead = at;
      if (at === undefined) return;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function stopListening() {
    listenToken++;
    engine.stopAudition();
    listening = undefined;
    playhead = undefined;
  }

  async function listen(source: string, from: number, to: number) {
    stopListening();
    const token = listenToken;
    const buffer = await bufferOf(source);
    if (!buffer || token !== listenToken) return;
    const mine = { source };
    listening = mine;
    const ok = await engine.playAudition(buffer, from, to, () => {
      if (listening === mine) {
        listening = undefined;
        playhead = undefined;
      }
    });
    if (!ok) {
      // 그사이 멈췄거나 다른 듣기를 시작했으면 그쪽 상태를 지우지 않는다
      if (listening === mine) listening = undefined;
      return;
    }
    follow();
  }

  function listenClip(c: CutClip) {
    session.selected = c.id;
    void listen(c.source, c.start, c.end);
  }

  /** 이음매 듣기: 앞 줄 끝 2초 + 뒤 줄 처음 2초를 페이드까지 넣어 작은 소리로 만들어 튼다. 원본은 하나씩 푼다 */
  async function listenSeam(row: number) {
    stopListening();
    const token = listenToken;
    const small = seamPlan(session.plan, row);
    if (!small) return;
    const rate = await engine.outputRate();
    if (token !== listenToken) return;
    const layout = frameLayout(small, rate);
    const out = Array.from({ length: outputChannels(small) }, () => new Float32Array(layout.total));
    for (const f of layout.pieces) {
      if (f.piece.kind !== "clip") continue;
      const buffer = await bufferOf(f.piece.source, rate);
      if (!buffer || token !== listenToken) return;
      writeClipFloat(out, f, channelsOf(buffer), rate, clipMix(small, f.piece, 1));
    }
    const buffer = engine.makeBuffer(out, rate);
    if (!buffer) return;
    const mine = { seam: row };
    listening = mine;
    await engine.playAudition(buffer, 0, buffer.duration, () => {
      if (listening === mine) listening = undefined;
    });
  }

  /** 겹친 자리 들어 보기: 이 조각이 놓인 자리부터 4초를 모든 줄을 섞어 (줄 음량·손질·크기 맞추기까지) 튼다 */
  async function listenWindow(id: string, span = 4) {
    stopListening();
    const token = listenToken;
    const at = pieceStartAt(session.plan, id);
    if (at === undefined) return;
    const small = windowPlan(session.plan, at, at + span);
    const rate = await engine.outputRate();
    if (token !== listenToken) return;
    const layout = frameLayout(small, rate);
    const lanes = usedLanes(small).length;
    const out = Array.from({ length: outputChannels(small) }, () => new Float32Array(layout.total));
    // 원본을 하나씩 풀어 그 원본의 조각을 모두 더한다
    for (const id of new Set(small.pieces.flatMap((p) => (p.kind === "clip" ? [p.source] : [])))) {
      const buffer = await bufferOf(id, rate);
      if (!buffer || token !== listenToken) return;
      for (const f of layout.pieces) if (f.piece.kind === "clip" && f.piece.source === id) writeClipFloat(out, f, channelsOf(buffer), rate, { ...clipMix(small, f.piece, lanes), add: true });
    }
    if (needsNormalize(small)) normalizeFloat(out);
    const buffer = engine.makeBuffer(out, rate);
    if (!buffer) return;
    const mine = { window: id };
    listening = mine;
    await engine.playAudition(buffer, 0, buffer.duration, () => {
      if (listening === mine) listening = undefined;
    });
  }

  /** 지금 곡을 구워 원본으로 더한다. 조각이 이미 있으면 겹치는 줄 2에 놓는다 */
  async function bakeSong() {
    if (!onbakesong || songBaking || locked() || importing) return;
    songBaking = true;
    notes = [];
    try {
      const had = session.plan.pieces.some((p) => p.kind === "clip");
      const before = new Set(session.plan.pieces.map((p) => p.id));
      const file = await onbakesong();
      if (!isOpen()) return;
      if (typeof file === "string") {
        notes = [file];
        return;
      }
      await addFiles([file], false);
      const added = session.plan.pieces.find((p) => !before.has(p.id));
      if (added && had && laneOf(added) === 1) edit(setPieceLane(session.plan, added.id, 2));
    } finally {
      songBaking = false;
    }
  }

  const lanesUsed = $derived(usedLanes(plan));

  const listeningSource = $derived(listening && "source" in listening ? listening.source : undefined);
  const canMark = $derived(!!selectedClip && listeningSource === selectedClip.source && playhead !== undefined);

  function markStart() {
    const at = engine.auditionAt();
    if (selectedClip && at !== undefined) edit(setClipStart(session.plan, selectedClip.id, at));
  }
  function markEnd() {
    const at = engine.auditionAt();
    if (selectedClip && at !== undefined) edit(setClipEnd(session.plan, selectedClip.id, at));
  }

  // ---- 크게 보기 ----

  let canvas = $state<HTMLCanvasElement | undefined>(undefined);
  let width = $state(600);
  const HEIGHT = 120;
  /** 크게 보는 원본 구간 (초) */
  let view = $state<{ from: number; to: number }>({ from: 0, to: 1 });
  /** 키보드로 옮길 손잡이 */
  let handle = $state<"start" | "end">("start");

  /** 고른 조각이 바뀌면 그 조각이 보이게 맞춘다 */
  let viewed: string | undefined;
  $effect(() => {
    const c = selectedClip;
    if (!c || c.id === viewed) return;
    viewed = c.id;
    fitView(c);
  });

  function fitView(c: CutClip) {
    const dur = sourceOf(session.plan, c.source)?.duration ?? c.end;
    const pad = (c.end - c.start) * 0.1 + 1;
    view = { from: Math.max(0, c.start - pad), to: Math.min(dur, c.end + pad) };
  }

  function focusSelected() {
    viewed = undefined;
  }

  const span = $derived(Math.max(0.01, view.to - view.from));
  const xOf = (sec: number) => ((sec - view.from) / span) * width;
  const secOf = (x: number) => view.from + (x / width) * span;
  /** 지금 원곡에서 온 원본이면 마디선 */
  const viewBars = $derived(selectedClip && selectedClip.source === session.refSource ? bars.filter((b) => b.at >= view.from && b.at <= view.to) : []);

  function zoom(by: number, at = (view.from + view.to) / 2) {
    const dur = selectedSource?.duration ?? view.to;
    const next = Math.min(dur, Math.max(0.05, span * by));
    const ratio = (at - view.from) / span;
    let from = at - ratio * next;
    from = Math.max(0, Math.min(dur - next, from));
    view = { from, to: from + next };
  }

  function pan(seconds: number) {
    const dur = selectedSource?.duration ?? view.to;
    const from = Math.max(0, Math.min(dur - span, view.from + seconds));
    view = { from, to: from + span };
  }

  $effect(() => {
    const c = canvas;
    if (!c) return;
    void themeKey;
    draw(c, selectedClip, session.peaks, view, viewBars, playhead, width, handle);
  });

  function css(name: string): string {
    // 창이 아직 붙기 전(첫 그리기)에도 문서의 색을 쓴다
    return getComputedStyle(dialog ?? document.documentElement).getPropertyValue(name).trim() || "#888";
  }

  function draw(c: HTMLCanvasElement, clip: CutClip | undefined, peaksMap: ReadonlyMap<string, Peaks>, v: { from: number; to: number }, marks: typeof viewBars, head: number | undefined, w: number, which: "start" | "end") {
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr);
    c.height = Math.round(HEIGHT * dpr);
    const g = c.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, HEIGHT);
    if (!clip) return;
    const x = (s: number) => ((s - v.from) / (v.to - v.from)) * w;
    // 쓰는 구간
    g.fillStyle = css("--accent");
    g.globalAlpha = 0.12;
    g.fillRect(x(clip.start), 0, x(clip.end) - x(clip.start), HEIGHT);
    g.globalAlpha = 1;
    // 마디선
    g.fillStyle = css("--muted");
    g.font = "10px sans-serif";
    let lastLabel = -Infinity;
    for (const b of marks) {
      const px = Math.round(x(b.at)) + 0.5;
      g.globalAlpha = 0.35;
      g.fillRect(px, 0, 1, HEIGHT);
      g.globalAlpha = 0.8;
      if (px - lastLabel > 28) {
        g.fillText(String(b.bar), px + 2, 10);
        lastLabel = px;
      }
    }
    g.globalAlpha = 1;
    // 파형
    const peaks = peaksMap.get(clip.source);
    if (peaks) {
      const mid = HEIGHT / 2;
      const half = (HEIGHT / 2 - 4) / Math.max(1e-3, peaks.peak);
      g.fillStyle = css("--text");
      for (let px = 0; px < w; px++) {
        const r = peakRange(peaks, v.from + (px / w) * (v.to - v.from), v.from + ((px + 1) / w) * (v.to - v.from));
        if (!r) continue;
        const inside = v.from + (px / w) * (v.to - v.from);
        g.globalAlpha = inside >= clip.start && inside <= clip.end ? 0.8 : 0.3;
        g.fillRect(px, mid - r[1] * half, 1, Math.max(1, (r[1] - r[0]) * half));
      }
      g.globalAlpha = 1;
    }
    // 손잡이
    for (const [at, name] of [
      [clip.start, "start"],
      [clip.end, "end"],
    ] as const) {
      const px = Math.round(x(at));
      g.fillStyle = css("--accent");
      g.fillRect(px - (name === which ? 1.5 : 1), 0, name === which ? 3 : 2, HEIGHT);
      g.fillRect(name === "start" ? px : px - 8, HEIGHT - 14, 8, 14);
    }
    // 듣는 자리
    if (head !== undefined) {
      g.fillStyle = css("--danger");
      g.fillRect(Math.round(x(head)), 0, 1, HEIGHT);
    }
  }

  /** 끄는 중인 것 */
  let drag: { kind: "start" } | { kind: "end" } | { kind: "maybe"; x0: number; from0: number; moved: boolean } | undefined;
  const pointers = new Map<number, number>();
  let pinch: { gap0: number; span0: number; mid: number } | undefined;

  function localX(e: PointerEvent | WheelEvent): number {
    const r = canvas!.getBoundingClientRect();
    return e.clientX - r.left;
  }

  /** 마디선 가까이(8px)면 붙인다 */
  function snap(sec: number): number {
    let best = sec;
    let bestPx = 8;
    for (const b of viewBars) {
      const d = Math.abs(xOf(b.at) - xOf(sec));
      if (d <= bestPx) {
        bestPx = d;
        best = b.at;
      }
    }
    return best;
  }

  function ondown(e: PointerEvent) {
    const c = selectedClip;
    if (!c || !canvas) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, localX(e));
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { gap0: Math.max(10, Math.abs(a! - b!)), span0: span, mid: secOf((a! + b!) / 2) };
      drag = undefined;
      return;
    }
    const x = localX(e);
    if (Math.abs(x - xOf(c.start)) <= 8) drag = { kind: "start" };
    else if (Math.abs(x - xOf(c.end)) <= 8) drag = { kind: "end" };
    else drag = { kind: "maybe", x0: x, from0: view.from, moved: false };
    if (drag.kind !== "maybe") handle = drag.kind;
  }

  function onmove(e: PointerEvent) {
    const c = selectedClip;
    if (!c || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, localX(e));
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const gap = Math.max(10, Math.abs(a! - b!));
      zoom((pinch.span0 * (pinch.gap0 / gap)) / span, pinch.mid);
      return;
    }
    const d = drag;
    if (!d) return;
    const x = localX(e);
    if (d.kind === "start") edit(setClipStart(session.plan, c.id, snap(secOf(x))));
    else if (d.kind === "end") edit(setClipEnd(session.plan, c.id, snap(secOf(x))));
    else if (d.moved || Math.abs(x - d.x0) > 4) {
      d.moved = true;
      const dur = selectedSource?.duration ?? view.to;
      const from = Math.max(0, Math.min(dur - span, d.from0 - ((x - d.x0) / width) * span));
      view = { from, to: from + span };
    }
  }

  function onup(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = undefined;
    const d = drag;
    drag = undefined;
    const c = selectedClip;
    // 누르기만 했으면 그 자리부터 원본 끝까지 듣는다
    if (c && d?.kind === "maybe" && !d.moved && e.type === "pointerup") {
      const dur = selectedSource?.duration ?? c.end;
      void listen(c.source, Math.max(0, secOf(localX(e))), dur);
    }
  }

  function onwheel(e: WheelEvent) {
    if (!selectedClip) return;
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) pan((e.deltaX / width) * span);
    else if (e.shiftKey) pan((e.deltaY / width) * span);
    else zoom(Math.exp(e.deltaY * 0.002), secOf(localX(e)));
  }

  function onkey(e: KeyboardEvent) {
    const c = selectedClip;
    if (!c || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const step = (e.shiftKey ? 0.1 : 0.01) * (e.key === "ArrowLeft" ? -1 : 1);
    edit(handle === "start" ? setClipStart(session.plan, c.id, c.start + step) : setClipEnd(session.plan, c.id, c.end + step));
  }

  // ---- 굽기 ----

  const usedVideo = (p: CutPlan) => p.sources.some((s) => s.video && clipsOf(p, s.id) > 0);

  async function bake() {
    if (problem || baking !== undefined || importing) return;
    stopListening();
    notes = [];
    const token = ++bakeToken;
    const target = session.plan;
    baking = 0;
    try {
      const rate = await engine.outputRate();
      const layout = frameLayout(target, rate);
      const channels = outputChannels(target);
      const lanes = usedLanes(target).length;
      let wav: ReturnType<typeof createWav> | undefined = createWav(layout.total, channels, rate, encodeCutList(target));
      // 쓰는 원본을 처음 쓰는 차례로, 이미 풀어 둔 것(지금 원곡·앞에 푼 것)을 먼저
      const order = [...new Set(target.pieces.flatMap((p) => (p.kind === "clip" ? [p.source] : [])))];
      order.sort((a, b) => Number(b === cache?.id || b === session.refSource) - Number(a === cache?.id || a === session.refSource));
      for (const [k, id] of order.entries()) {
        const buffer = await bufferOf(id, rate);
        if (token !== bakeToken) return;
        if (!buffer) throw new Error(`missing ${id}`);
        const src = channelsOf(buffer);
        for (const f of layout.pieces) if (f.piece.kind === "clip" && f.piece.source === id) writeClip(wav.data, channels, f, src, rate, clipMix(target, f.piece, lanes));
        // 다 적은 원본은 버린다 (다음 원본을 풀기 전에)
        if (cache?.id === id) cache = undefined;
        baking = (k + 1) / order.length;
        await new Promise((r) => setTimeout(r, 0));
        if (token !== bakeToken) return;
      }
      // 겹친 줄은 줄 수만큼 낮춰 더했으므로 크기를 되돌린다 (크기 맞추기를 고른 경우도)
      if (needsNormalize(target)) normalizeWav(wav.data);
      finishWav(wav);
      const file = new File([wav.buffer], `${(session.name.trim() || "reference").replace(/[\\/:*?"<>|]/g, "_")}.wav`, { type: "audio/wav" });
      wav = undefined;
      cache = undefined;
      if (token !== bakeToken) return;
      // 갈아 끼우기는 끝까지 간다 (취소하면 원곡만 바뀌고 저장할 wav가 사라지므로 취소 단추를 막는다)
      committing = true;
      const ok = await onbaked(file, target).finally(() => (committing = false));
      if (!ok) {
        notes = [t("ui.cutFailed")];
        return;
      }
      // 구운 목록 그대로를 지금 원곡의 목록으로 남긴다
      session.baked(file.name, target);
      done = { file, length: layout.total / rate, video: usedVideo(target) };
      saved = false;
    } catch (e) {
      if (token === bakeToken) notes = [e instanceof RangeError ? t("ui.cutNoMemory") : t("ui.cutFailed")];
      console.error(e);
    } finally {
      if (token === bakeToken) baking = undefined;
    }
  }

  function cancelBake() {
    if (committing) return;
    bakeToken++;
    baking = undefined;
    cache = undefined;
  }

  async function save() {
    if (!done || saving) return;
    saving = true;
    try {
      if (await onsave(done.file)) saved = true;
    } finally {
      saving = false;
    }
  }

  /** 닫기 전: 굽는 중이면 막고, 구웠는데 저장하지 않았으면 한 번 묻는다 */
  let asking = false;
  async function close() {
    if (baking !== undefined || asking) return;
    if (done && !saved) {
      asking = true;
      const leave = await ask({ title: t("ui.askCutUnsaved"), body: t("ui.askCutUnsavedBody"), action: t("ui.askCutUnsavedAction"), danger: true });
      asking = false;
      if (!leave) return;
    }
    dialog.close();
  }
  /** Esc: 물어볼 것이 있을 수 있으므로 바로 닫지 않는다 */
  function oncancel(e: Event) {
    e.preventDefault();
    void close();
  }
</script>

<dialog bind:this={dialog} class="reference-cut" {onclose} {oncancel}>
  <header>
    <h2>{t("ui.cutTitle")}</h2>
    <button class="small" onclick={close}>{t("ui.close")}</button>
  </header>

  {#if done}
    <section class="done">
      <p><strong>{t("ui.cutDone", { length: clock(done.length), size: mb(done.file.size) })}</strong></p>
      {#if done.video}<p class="muted">{t("ui.cutVideoNotice")}</p>{/if}
      <div class="actions">
        <button class="primary" disabled={saving} onclick={save}>{saved ? t("ui.cutSavedWav") : t("ui.cutSaveWav")}</button>
        <button onclick={close}>{t("ui.close")}</button>
      </div>
    </section>
  {:else}
    <section class="sources">
      <span class="label">{t("ui.cutSources")}</span>
      {#each plan.sources as s (s.id)}
        <span class="chip" class:missing={!resolved(s.id)} title={s.name}>
          {s.name} <span class="muted">{clock(s.duration)}</span>
          {#if !resolved(s.id)}
            <button class="small" disabled={importing} onclick={() => relink(s.id)}>{t("ui.cutRelink")}</button>
          {/if}
          <button class="small x" aria-label={t("ui.cutDelete")} onclick={() => dropSource(s)}>×</button>
        </span>
      {/each}
      <button class="small" disabled={plan.sources.length >= MAX_CUT_SOURCES || importing || baking !== undefined} onclick={() => fileInput.click()}>{t("ui.cutAddFile")}</button>
      {#if current && session.refSource === undefined && session.basePlan}
        <button class="small" title={t("ui.cutUseCurrentHelp")} disabled={plan.sources.length >= MAX_CUT_SOURCES || !canAddRow(plan)} onclick={useCurrent}>{t("ui.cutUseCurrent")}</button>
      {/if}
      {#if onbakesong}
        <button class="small" title={t("ui.cutBakeSongHelp")} disabled={songBaking || plan.sources.length >= MAX_CUT_SOURCES || importing || baking !== undefined || !canAddRow(plan)} onclick={() => void bakeSong()}>
          {songBaking ? t("ui.cutBakeSongBusy") : t("ui.cutBakeSong")}
        </button>
      {/if}
      {#if decoding}<span class="muted">{t("ui.cutDecoding", { name: decoding })}</span>{/if}
    </section>

    <section class="rows" class:busy={baking !== undefined} inert={baking !== undefined}>
      {#if plan.pieces.length === 0}
        <p class="muted">{t("ui.cutEmpty")}</p>
      {/if}
      {#each plan.pieces as p, i (p.id)}
        {@const src = p.kind === "clip" ? sourceOf(plan, p.source) : undefined}
        {#if i > 0 && seamBefore(plan, i) !== undefined}
          <div class="seam">
            <button class="small link" disabled={baking !== undefined} onclick={() => void listenSeam(i)}>↳ {t("ui.cutSeam")} ▶</button>
          </div>
        {/if}
        <div class="row" class:selected={p.id === session.selected} role="group" aria-label={`${i + 1}`}>
          <span class="num">{i + 1}</span>
          <select class="lane" aria-label={t("ui.cutLane")} title={t("ui.cutLaneHelp")} value={laneOf(p)} onchange={(e) => edit(setPieceLane(session.plan, p.id, Number(e.currentTarget.value) as CutLane))}>
            {#each [1, 2, 3] as l (l)}<option value={l}>{t("ui.cutLaneN", { n: l })}</option>{/each}
          </select>
          {#if p.kind === "clip"}
            <button class="name link" title={src?.name} onclick={() => (session.selected = p.id)}>{src?.name ?? "?"}</button>
            <canvas
              class="mini"
              width="160"
              height="24"
              {@attach (c: HTMLCanvasElement) => {
                void themeKey;
                const peaks = session.peaks.get(p.source);
                const g = c.getContext("2d");
                if (!g || !src) return;
                g.clearRect(0, 0, 160, 24);
                g.fillStyle = css("--accent");
                g.globalAlpha = 0.2;
                g.fillRect((p.start / src.duration) * 160, 0, ((p.end - p.start) / src.duration) * 160, 24);
                g.globalAlpha = 0.7;
                g.fillStyle = css("--text");
                if (peaks)
                  for (let px = 0; px < 160; px++) {
                    const r = peakRange(peaks, (px / 160) * src.duration, ((px + 1) / 160) * src.duration);
                    if (r) g.fillRect(px, 12 - (r[1] / Math.max(1e-3, peaks.peak)) * 11, 1, Math.max(1, ((r[1] - r[0]) / Math.max(1e-3, peaks.peak)) * 11));
                  }
                g.globalAlpha = 1;
              }}
              onclick={() => (session.selected = p.id)}
            ></canvas>
            <span class="time">{fine(p.start)} - {fine(p.end)}</span>
            <span class="time muted">{fine(pieceLength(p))}</span>
            <label class="gain" title={t("ui.cutGainHelp")}>
              <input type="number" min={MIN_CUT_GAIN} max={MAX_CUT_GAIN} step="0.5" value={p.gain ?? 0} aria-label={t("ui.cutGain")} onchange={(e) => edit(setClipGain(session.plan, p.id, Number(e.currentTarget.value)))} />
              dB
            </label>
            {#if laneOf(p) !== 1 || lanesUsed.length > 1}
              <button class="small" title={t("ui.cutListenHereHelp")} disabled={!resolved(p.source)} onclick={() => (listening && "window" in listening && listening.window === p.id ? stopListening() : void listenWindow(p.id))}>
                {listening && "window" in listening && listening.window === p.id ? "■" : "▶"} {t("ui.cutListenHere")}
              </button>
            {/if}
            {#if !resolved(p.source)}
              <button class="small" disabled={importing} onclick={() => relink(p.source)}>{t("ui.cutRelink")}</button>
            {:else}
              <button class="small" aria-label={t("ui.cutPlay")} onclick={() => (listeningSource === p.source && session.selected === p.id ? stopListening() : listenClip(p))}>{listeningSource === p.source && session.selected === p.id ? "■" : "▶"}</button>
            {/if}
          {:else}
            <span class="name">{t("ui.cutGap")}</span>
            <label class="gap">
              <input type="number" min="0.1" max="60" step="0.1" value={p.length} onchange={(e) => edit(setGapLength(session.plan, p.id, Number(e.currentTarget.value)))} />
              {t("ui.cutSecondsUnit")}
            </label>
          {/if}
          <span class="tools">
            <button class="small" aria-label={t("ui.cutUp")} disabled={i === 0} onclick={() => edit(moveRow(session.plan, i, -1))}>▲</button>
            <button class="small" aria-label={t("ui.cutDown")} disabled={i === plan.pieces.length - 1} onclick={() => edit(moveRow(session.plan, i, 1))}>▼</button>
            {#if p.kind === "clip"}
              <button class="small" disabled={!canAddRow(plan)} onclick={() => edit(duplicateRow(session.plan, i))}>{t("ui.cutDuplicate")}</button>
            {/if}
            <button class="small" onclick={() => edit(removeRow(session.plan, i))}>{t("ui.cutDelete")}</button>
          </span>
        </div>
      {/each}
      <div class="add">
        {#if plan.sources.length > 0}
          <select
            disabled={!canAddRow(plan)}
            onchange={(e) => {
              addClipOf(e.currentTarget.value);
              e.currentTarget.value = "";
            }}
          >
            <option value="">{t("ui.cutAddClip")}</option>
            {#each plan.sources.filter((s) => resolved(s.id)) as s (s.id)}
              <option value={s.id}>{s.name}</option>
            {/each}
          </select>
        {/if}
        <button class="small" disabled={!canAddRow(plan)} onclick={() => edit(addGap(session.plan, 1, selectedIndex >= 0 ? selectedIndex + 1 : session.plan.pieces.length))}>{t("ui.cutAddGap")}</button>
      </div>
    </section>

    {#if plan.pieces.length > 0}
      <section class="lanes" aria-label={t("ui.cutLanesTitle")}>
        <strong>{t("ui.cutLanesTitle")}</strong>
        {#each lanesUsed as l (l)}
          {@const fx = laneFx(plan, l)}
          <div class="lane-row">
            <span>{t("ui.cutLaneN", { n: l })}</span>
            <label>
              <input type="number" min={MIN_CUT_GAIN} max={MAX_CUT_GAIN} step="0.5" value={fx.gain ?? 0} aria-label={t("ui.cutLaneGain", { n: l })} onchange={(e) => edit(setLaneFx(session.plan, l, { gain: Number(e.currentTarget.value) }))} />
              dB
            </label>
            <label title={t("ui.cutLowCutHelp")}><input type="checkbox" checked={fx.lowCut === true} onchange={(e) => edit(setLaneFx(session.plan, l, { lowCut: e.currentTarget.checked }))} /> {t("ui.cutLowCut")}</label>
            <label title={t("ui.cutHighCutHelp")}><input type="checkbox" checked={fx.highCut === true} onchange={(e) => edit(setLaneFx(session.plan, l, { highCut: e.currentTarget.checked }))} /> {t("ui.cutHighCut")}</label>
            <label title={t("ui.cutCenterCutHelp")}><input type="checkbox" checked={fx.centerCut === true} onchange={(e) => edit(setLaneFx(session.plan, l, { centerCut: e.currentTarget.checked }))} /> {t("ui.cutCenterCut")}</label>
          </div>
        {/each}
        <label title={t("ui.cutNormalizeHelp")}>
          <input type="checkbox" checked={needsNormalize(plan)} disabled={lanesUsed.length > 1} onchange={(e) => edit(setNormalize(session.plan, e.currentTarget.checked))} />
          {t("ui.cutNormalize")}
        </label>
        {#if lanesUsed.length > 1}<p class="muted small">{t("ui.cutLanesNote")}</p>{/if}
      </section>
    {/if}

    {#if selectedClip && selectedSource}
      <section class="zoom">
        <div class="zoom-head">
          <strong>{t("ui.cutZoomTitle")}</strong>
          <span class="muted">{selectedSource.name}</span>
          <button class="small" aria-label={t("ui.cutZoomOut")} onclick={() => zoom(2)}>−</button>
          <button class="small" aria-label={t("ui.cutZoomIn")} onclick={() => zoom(0.5)}>+</button>
          {#if selectedClip.source !== session.refSource}<span class="muted">{t("ui.cutNoBars")}</span>{/if}
        </div>
        <div class="wave" bind:clientWidth={width}>
          <canvas
            bind:this={canvas}
            style:width="{width}px"
            style:height="{HEIGHT}px"
            tabindex="0"
            title={t("ui.cutZoomHelp")}
            onpointerdown={ondown}
            onpointermove={onmove}
            onpointerup={onup}
            onpointercancel={onup}
            onwheel={onwheel}
            onkeydown={onkey}
          ></canvas>
        </div>
        <div class="zoom-tools">
          <button class="small" disabled={!resolved(selectedClip.source)} onclick={() => (listeningSource === selectedClip!.source ? stopListening() : listenClip(selectedClip!))}>{listeningSource === selectedClip.source ? "■" : "▶"} {t("ui.cutPlay")}</button>
          <button class="small" disabled={!canMark} onclick={markStart}>{t("ui.cutSetStart")}</button>
          <button class="small" disabled={!canMark} onclick={markEnd}>{t("ui.cutSetEnd")}</button>
          <label>
            {t("ui.cutStart")}
            <input type="number" step="0.01" min="0" value={Math.round(selectedClip.start * 100) / 100} onfocus={() => (handle = "start")} onchange={(e) => edit(setClipStart(session.plan, selectedClip!.id, Number(e.currentTarget.value)))} />
          </label>
          <label>
            {t("ui.cutEnd")}
            <input type="number" step="0.01" min="0" value={Math.round(selectedClip.end * 100) / 100} onfocus={() => (handle = "end")} onchange={(e) => edit(setClipEnd(session.plan, selectedClip!.id, Number(e.currentTarget.value)))} />
          </label>
          <button class="small" disabled={!resolved(selectedClip.source)} onclick={() => void listen(selectedClip!.source, Math.max(selectedClip!.start, selectedClip!.end - 3), selectedClip!.end)}>{t("ui.cutTail")}</button>
        </div>
      </section>
    {/if}

    {#each notes as n, k (k)}<p class="note">{n}</p>{/each}

    <footer class="actions">
      <span class:over={total > limits.resultSeconds}>{t("ui.cutResult", { length: clock(total), limit: clock(limits.resultSeconds) })}</span>
      <label>
        {t("ui.cutName")}
        <input type="text" bind:value={session.name} disabled={baking !== undefined} />
      </label>
      {#if baking !== undefined}
        <span>{t("ui.cutBaking", { percent: Math.round(baking * 100) })}</span>
        <button class="small" disabled={committing} onclick={cancelBake}>{t("ui.cancel")}</button>
      {:else}
        <button class="primary" disabled={!!problem || importing} onclick={bake}>{t("ui.cutBake")}</button>
      {/if}
    </footer>
    {#if problem && plan.pieces.length > 0}<p class="muted why">{whyText(problem)}</p>{/if}
    <p class="muted small-note">{t("ui.cutListNotice")}</p>
  {/if}

  <input type="file" multiple accept={mediaAccept("audio/*,video/*")} hidden bind:this={fileInput} onchange={onpick} />
  <input type="file" accept={mediaAccept("audio/*,video/*")} hidden bind:this={relinkInput} onchange={onrelink} />
</dialog>

<style>
  dialog {
    width: min(960px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
  }
  header,
  footer,
  .sources,
  .zoom-head,
  .zoom-tools,
  .add,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  header {
    justify-content: space-between;
  }
  h2 {
    margin: 0;
  }
  section {
    border-top: 1px solid var(--line);
    padding: 8px 0;
  }
  .label {
    font-weight: 600;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 2px 6px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chip.missing {
    border-style: dashed;
  }
  .rows {
    max-height: 40vh;
    overflow: auto;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 2px 4px;
    border-radius: var(--radius-check);
  }
  .row.selected {
    background: var(--accent-soft);
  }
  .num {
    width: 1.6em;
    text-align: right;
    color: var(--muted);
  }
  .name {
    max-width: 12em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .link {
    background: none;
    border: none;
    color: inherit;
    padding: 0;
    cursor: pointer;
    text-align: left;
  }
  .mini {
    width: 160px;
    height: 24px;
    cursor: pointer;
  }
  .time {
    font-variant-numeric: tabular-nums;
  }
  .gain input,
  .lane-row input[type="number"] {
    width: 4.5em;
  }
  select.lane {
    width: auto;
  }
  .lanes {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .lane-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .lanes p {
    margin: 0;
  }
  .tools {
    margin-left: auto;
    display: inline-flex;
    gap: 4px;
  }
  .seam {
    padding-left: 2.2em;
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .gap input {
    width: 5em;
  }
  .wave {
    width: 100%;
    touch-action: none;
  }
  .wave canvas {
    display: block;
    cursor: crosshair;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
  }
  .zoom-tools input {
    width: 6em;
  }
  footer {
    border-top: 1px solid var(--line);
    padding-top: 8px;
  }
  footer .primary {
    margin-left: auto;
  }
  .over {
    color: var(--danger);
  }
  .note {
    color: var(--danger);
    margin: 4px 0;
  }
  .why,
  .small-note {
    margin: 4px 0;
    font-size: var(--size-label);
  }
  .done {
    border-top: none;
  }
  .busy {
    opacity: 0.6;
  }
</style>
