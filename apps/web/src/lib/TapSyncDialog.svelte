<script lang="ts">
  import { tick } from "svelte";
  import { t } from "./i18n.svelte";
  import { clampSync, flashOn, TAP_COUNT, TAP_INTERVAL, TAP_STEP_MS, tapAudioTime, tapLookahead, tapClickTimes, tapResult, type Tap, type TapEngine, type TapResult } from "./tapCalibration";

  /**
   * 실험실 눌러서 싱크 맞추기 (설정 → 재생 → 화면 싱크 보정 옆). 화면 싱크 보정 숫자를 대신 채워 주는 도우미다.
   * 1) 듣고 누르기: 딸깍 12번에 맞춰 누른다. 화면에는 움직이는 표시를 두지 않는다(눈으로 맞추면 재려는 값이 섞임). 누른 수만 보인다.
   * 2) 보고 확인: 새 값으로 딸깍과 깜박이는 점을 되풀이하고 ±10ms로 다듬는다. [적용]을 눌러야 저장하고, 취소·닫기는 원래 값 그대로다.
   * 재는 동안 오디오가 새로 만들어지면(아이패드 절전) 그 판은 버린다. 셈은 tapCalibration.ts
   */
  interface Props {
    engine: TapEngine;
    /** 지금 화면 싱크 보정 값(ms) */
    current: number;
    /** 시작 전: 곡 재생·녹음을 멈춘다 */
    onbegin: () => void;
    onapply: (ms: number) => void;
    onclose: () => void;
  }

  let { engine, current, onbegin, onapply, onclose }: Props = $props();

  type Phase = "intro" | "starting" | "tapping" | "failed" | "check";
  let dialog: HTMLDialogElement;
  let phase = $state<Phase>("intro");
  /** 실패·그만둔 까닭 문구 */
  let failure = $state("");
  let result = $state<Extract<TapResult, { ok: true }> | undefined>(undefined);
  /** 보고 확인 단계에서 다듬는 값(ms) */
  let candidate = $state(0);
  let taps = $state<Tap[]>([]);
  let flash = $state(false);
  let pad = $state<HTMLButtonElement | undefined>(undefined);

  let clicks: number[] = [];
  let generation = -1;
  let frame = 0;
  /** 이번 판 번호 (그만두거나 다시 시작하면 는다: 앞 판의 기다림이 뒤 판을 건드리지 않게) */
  let run = 0;

  $effect(() => {
    dialog.showModal();
    const hide = () => {
      if (document.visibilityState === "hidden" && (phase === "tapping" || phase === "starting")) abort(t("ui.syncTapLost"));
    };
    document.addEventListener("visibilitychange", hide);
    // 초점이 창 밖(문서 몸통)으로 빠져도 누름을 받는다
    window.addEventListener("keydown", onkeydown, true);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("keydown", onkeydown, true);
      halt();
    };
  });

  /** 예약한 딸깍과 화면 갱신을 멈춘다 */
  function halt() {
    run++;
    cancelAnimationFrame(frame);
    engine.clearClicks();
    flash = false;
  }

  function abort(why: string) {
    halt();
    failure = why;
    phase = "failed";
  }

  async function start() {
    halt();
    const mine = run;
    onbegin();
    phase = "starting";
    taps = [];
    result = undefined;
    const gen = await engine.tapStart();
    if (mine !== run) return;
    const clock = engine.tapClock();
    if (gen === undefined || !clock || clock.generation !== gen) return abort(t("ui.syncTapNoAudio"));
    generation = gen;
    clicks = tapClickTimes(clock.audio + 0.8);
    for (const at of clicks) engine.tapClick(at, false);
    phase = "tapping";
    // 눌렀던 시작·다시 단추가 사라지므로 큰 단추로 초점을 옮긴다 (스페이스·엔터가 이 창에 오게)
    void tick().then(() => pad?.focus());
    // 마지막 딸깍 뒤 1.5초까지 기다린다 (블루투스처럼 많이 늦어도 마지막 누름이 들어오게)
    const end = clicks[clicks.length - 1]! + 1.5;
    const step = () => {
      if (mine !== run) return;
      const c = engine.tapClock();
      if (!c || c.generation !== generation) return abort(t("ui.syncTapLost"));
      if (c.audio - c.auto >= end) return finish();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function finish() {
    halt();
    const r = tapResult(clicks, taps);
    if (!r.ok) {
      failure = t(r.reason === "few" ? "ui.syncTapFew" : "ui.syncTapUneven");
      phase = "failed";
      return;
    }
    result = r;
    candidate = r.offsetMs;
    check();
  }

  /** 보고 확인: 딸깍을 TAP_INTERVAL마다 이어 예약하고, 재생선과 같은 셈으로 점을 깜박인다 */
  function check() {
    halt();
    const mine = run;
    phase = "check";
    const first = engine.tapClock();
    if (!first) return abort(t("ui.syncTapLost"));
    generation = first.generation;
    clicks = [];
    let next = first.audio + 0.3;
    const step = () => {
      if (mine !== run) return;
      const c = engine.tapClock();
      if (!c || c.generation !== generation) return abort(t("ui.syncTapLost"));
      const lag = c.auto + candidate / 1000;
      // 점이 딸깍보다 먼저 켜져야 하는 만큼(보정이 −로 클 때) 더 앞까지 미리 예약한다
      while (next < c.audio + tapLookahead(lag)) {
        engine.tapClick(next, false);
        clicks.push(next);
        next += TAP_INTERVAL;
      }
      if (clicks.length > 12) clicks = clicks.slice(-12);
      flash = flashOn(clicks, c.audio, lag);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  /** 누름 하나 (스페이스·엔터 또는 큰 단추). 누른 이벤트 시각을 오디오 시각으로 바꿔 모은다 */
  function press(eventMs: number) {
    if (phase !== "tapping") return;
    const c = engine.tapClock();
    if (!c || c.generation !== generation) return;
    taps = [...taps, { at: tapAudioTime(eventMs, c.audio, c.ms), auto: c.auto }];
  }

  function onkeydown(e: KeyboardEvent) {
    if (phase !== "tapping") return;
    if (e.key !== " " && e.key !== "Enter") return;
    // 창이 열려 있는 동안 스페이스가 재생·단추 누름으로 가지 않게
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) press(e.timeStamp);
  }

  function nudge(step: number) {
    candidate = clampSync(candidate + step);
  }

  function apply() {
    if (phase !== "check") return;
    onapply(candidate);
    dialog.close();
  }

  const signed = (ms: number) => (ms > 0 ? `+${ms}` : String(ms));
</script>

<dialog bind:this={dialog} {onclose} class="tap-sync">
  <h2>{t("ui.syncTapTitle")}</h2>
  <p class="muted">{t("ui.syncTapNow", { value: signed(current) })}</p>
  {#if phase === "intro"}
    <p>{t("ui.syncTapIntro", { count: TAP_COUNT })}</p>
  {:else if phase === "starting" || phase === "tapping"}
    <p>{t("ui.syncTapListen")}</p>
    <button
      bind:this={pad}
      class="pad"
      onpointerdown={(e) => {
        e.preventDefault();
        press(e.timeStamp);
      }}
      disabled={phase !== "tapping"}>{t("ui.syncTapPress")}</button
    >
    <p class="muted count">{t("ui.syncTapLeft", { count: Math.max(0, TAP_COUNT - taps.length) })}</p>
  {:else if phase === "failed"}
    <p class="error">{failure}</p>
  {:else if phase === "check" && result}
    <p><strong>{t("ui.syncTapResult", { value: signed(result.offsetMs), spread: result.spreadMs })}</strong></p>
    <p class="muted">{t("ui.syncTapCheck")}</p>
    <div class="check">
      <span class="dot" class:on={flash} aria-hidden="true"></span>
      <button onclick={() => nudge(-TAP_STEP_MS)}>−{TAP_STEP_MS}</button>
      <output class="value">{signed(candidate)} ms</output>
      <button onclick={() => nudge(TAP_STEP_MS)}>+{TAP_STEP_MS}</button>
    </div>
  {/if}
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    {#if phase === "intro"}
      <button class="primary" onclick={start}>{t("ui.syncTapStart")}</button>
    {:else if phase === "failed" || phase === "check"}
      <button onclick={start}>{t("ui.syncTapRetry")}</button>
    {/if}
    {#if phase === "check" || phase === "failed"}
      <button class="primary" disabled={phase !== "check"} onclick={apply}>{t("ui.syncTapApply")}</button>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(400px, calc(100vw - 32px));
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px 16px;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.4);
  }
  h2 {
    margin: 0 0 4px;
    font-size: 1.05rem;
  }
  .pad {
    display: block;
    width: 100%;
    min-height: 96px;
    font-size: 1.1rem;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .count {
    text-align: center;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: center;
    margin: 12px 0;
  }
  .dot {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--line);
    margin-right: 12px;
  }
  .dot.on {
    background: var(--accent);
  }
  .value {
    min-width: 5.5em;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .error {
    color: var(--danger);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }
</style>
