<script lang="ts" module>
  import type { TempoEvent as TempoEventType } from "@mmlce/core";
  import type { TempoEdgeFailure, TempoRampSpanInfo } from "@mmlce/mml";
  import type { PreviewRow } from "./output";

  /** 미리보기: 실제로 적을 곡으로 계산한 결과 (적용과 같은 rampTemposInSpansResult) */
  export interface TempoRampPreview {
    readonly steps: readonly TempoEventType[];
    readonly replaced: number;
    readonly rows: readonly PreviewRow[];
    /** 구간마다 처음 → 끝 (label = 마디:박 - 마디:박) */
    readonly spans: readonly (TempoRampSpanInfo & { readonly label: string })[];
    /** 계단 템포를 넣지 못할 악보 (적용 전에 알린다) */
    readonly failed: readonly { readonly score: number; readonly reasons: readonly TempoEdgeFailure[] }[];
    /** 첫 구간 처음 자리 템포 (처음 값 기본) */
    readonly here: number;
    /** 첫 구간 끝 자리 원래 템포 (돌아갈 값) */
    readonly back: number;
    /** 바꾼 뒤 곡 템포 지도 (그래프) */
    readonly after: readonly TempoEventType[];
  }

</script>

<script lang="ts">
  import { rat, toFloat, type BarRange } from "@mmlce/core";
  import type { TempoCurve, TempoRamp } from "@mmlce/mml";
  import BarTargetRow, { initialRampMode, rampTarget, type BarMode, type RampTarget } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";

  /**
   * 점점 느리게·빠르게 창 (곡 → 템포): 고른 마디(박까지)에 간격마다 t를 계단처럼 적는다. 범위 하나가 한 번이고,
   * 붙은 범위는 합쳐 한 번, 앞에서부터 넣고 실행 취소는 한 번이다.
   * 미리보기는 실제로 적을 곡으로 계산한다 (구간마다 처음 → 끝, 계단 그래프, 넣지 못할 악보, 트랙별 글자 수)
   */
  interface Props {
    /** 반복 구간이 걸친 마디 [첫, 끝]. 반복 구간이 없으면 undefined */
    loopBars?: BarRange | undefined;
    /** 반복 구간이 마디선에 맞지 않으면 그 구간 표시 */
    loopRange?: string | undefined;
    /** 고른 음 구간 표시 (음을 골랐을 때) */
    notesRange?: string | undefined;
    /** 커서가 있는 마디 (마디 적기에 미리 적어 둔다) */
    cursorBar: number;
    tempoRange: { readonly min: number; readonly max: number };
    /** 트랙 글자 수 한도 */
    limit: number;
    /** 이 게임에서 &로 나눈 음이 이어 나는지 실측 전이면 그 설명 (음을 쪼개지 않기를 끌 때 알린다) */
    splitPending?: string | undefined;
    /** 고른 자리를 읽을 수 없으면 "invalid"(없는 박), 곡 끝 뒤 마디뿐이면 "none" */
    preview: (ramp: TempoRamp, target: RampTarget) => TempoRampPreview | "invalid" | "none";
    onapply: (ramp: TempoRamp, target: RampTarget) => void;
    onclose: () => void;
  }

  let { loopBars, loopRange, notesRange, cursorBar, tempoRange, limit, splitPending, preview, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  /** 계단 간격 (n분음표마다) */
  const STEPS = [1, 2, 4, 8, 16] as const;
  const CURVES: { id: TempoCurve; label: "ui.tempoRampLinear" | "ui.tempoRampIn" | "ui.tempoRampOut" }[] = [
    { id: "linear", label: "ui.tempoRampLinear" },
    { id: "in", label: "ui.tempoRampIn" },
    { id: "out", label: "ui.tempoRampOut" },
  ];
  const clamp = (bpm: number) => Math.min(tempoRange.max, Math.max(tempoRange.min, Math.round(bpm)));
  // svelte-ignore state_referenced_locally
  let barMode = $state<BarMode>(initialRampMode(loopBars, loopRange, notesRange));
  // svelte-ignore state_referenced_locally
  let barText = $state(`${cursorBar}`);
  const target = $derived(rampTarget(barMode, barText));

  let startFrom = $state<"here" | "value">("here");
  let start = $state(120);
  /** 끝 값 방식. 고르지 않았으면 구간이 하나면 값, 여럿이면 % */
  let endMode = $state<"percent" | "value" | undefined>(undefined);
  let endPercent = $state(75);
  let end = $state(90);
  let step = $state<number>(4);
  let curve = $state<TempoCurve>("linear");
  let restore = $state(true);
  let noSplit = $state(true);
  $effect(() => {
    dialog.showModal();
  });

  /** 처음 연 자리의 템포로 처음·끝 값을 채운다 (한 번만) */
  let seeded = false;
  const percentOk = $derived(Number.isFinite(endPercent) && endPercent > 0 && endPercent <= 1000);
  const valuesOk = $derived(
    (startFrom === "here" || (Number.isInteger(start) && start >= 1)) && (endModeOn() === "percent" ? percentOk : Number.isInteger(end) && end >= 1),
  );
  /** 구간 수를 모르는 동안은 처음 연 자리 기준 */
  let spanCount = $state(1);
  function endModeOn(): "percent" | "value" {
    return endMode ?? (spanCount > 1 ? "percent" : "value");
  }
  const ramp = $derived<TempoRamp>({
    startBpm: startFrom === "value" ? start : 0,
    endBpm: end,
    step: rat(1, step),
    curve,
    restore,
    startFrom,
    endPercent: endModeOn() === "percent" ? endPercent : undefined,
    noSplit,
  });
  const result = $derived(target && valuesOk ? preview(ramp, target) : undefined);
  const view = $derived(typeof result === "object" ? result : undefined);
  $effect(() => {
    if (!view) return;
    spanCount = view.spans.length;
    if (!seeded) {
      seeded = true;
      start = view.here;
      end = clamp(view.here * 0.75);
    }
  });
  const writing = $derived(view?.spans.filter((s) => !s.skipped) ?? []);
  const skipped = $derived(view?.spans.filter((s) => s.skipped) ?? []);
  const clampedSpans = $derived(view?.spans.flatMap((s, k) => (s.clamped ? [k + 1] : [])) ?? []);
  const lonely = $derived(writing.some((s) => s.grid === 1));
  /** 음을 쪼개지 않기로 마지막 계단을 건너뛰어 끝 값까지 가지 않는 구간 */
  const short = $derived(noSplit && writing.some((s) => s.written.at(-1)?.bpm !== s.endBpm));
  const crowded = $derived(noSplit && (view?.spans ?? []).some((s) => s.grid > 1 && s.kept <= 1 && s.skipped !== "empty" && s.skipped !== "same"));
  const over = $derived(view?.rows.some((r) => r.after > r.limit) ?? false);
  /** 점점 느리게(끝이 처음보다 작음)인지 빠르게인지: 첫 구간으로 본다 */
  const direction = $derived(writing[0] ? Math.sign(writing[0].endBpm - writing[0].startBpm) : 0);

  /** 점점 느리게 = 처음의 75%, 점점 빠르게 = 처음의 125% (값은 직접 고칠 수 있다) */
  function preset(slower: boolean) {
    if (endModeOn() === "percent") endPercent = slower ? 75 : 125;
    else end = clamp((startFrom === "here" ? (view?.here ?? start) : start) * (slower ? 0.75 : 1.25));
  }

  /** 구간에 실제로 적는 계단 (길면 앞뒤만) */
  const listOf = (s: TempoRampSpanInfo) => {
    const bpms = s.written.map((e) => `t${e.bpm}`);
    return bpms.length > 8 ? [...bpms.slice(0, 4), "…", ...bpms.slice(-3)].join(" ") : bpms.join(" ");
  };
  const failedText = $derived.by(() => {
    if (!view || view.failed.length === 0) return "";
    const reasons = [...new Set(view.failed.flatMap((f) => f.reasons))].map((r) => t(r === "n-note" ? "ui.tempoEdgeNNote" : "ui.tempoEdgeLength"));
    return t("ui.tempoRampFailedAhead", { scores: view.failed.map((f) => f.score + 1).join(", "), reasons: reasons.join(", ") });
  });

  /** 계단 그래프: 고른 구간 앞뒤로 조금 더 보여 준다. 칸은 곡 자리(온음표), 높이는 템포 */
  const W = 360;
  const H = 72;
  const graph = $derived.by(() => {
    if (!view || writing.length === 0) return undefined;
    const x0 = toFloat(view.spans[0]!.from);
    const x1 = toFloat(view.spans.at(-1)!.to);
    const pad = Math.max((x1 - x0) * 0.08, 1 / 8);
    const lo = x0 - pad;
    const hi = x1 + pad;
    const bpmAt = (x: number) => view.after.filter((e) => toFloat(e.at) <= x + 1e-9).at(-1)?.bpm ?? 120;
    const points: [number, number][] = [[lo, bpmAt(lo)]];
    for (const e of view.after) {
      const x = toFloat(e.at);
      if (x > lo && x < hi) points.push([x, e.bpm]);
    }
    const bpms = points.map((p) => p[1]);
    const min = Math.min(...bpms);
    const max = Math.max(...bpms);
    const span = Math.max(max - min, 1);
    const X = (x: number) => ((x - lo) / (hi - lo)) * W;
    const Y = (b: number) => 6 + (1 - (b - min) / span) * (H - 12);
    let d = `M0 ${Y(points[0]![1])}`;
    for (const [x, b] of points.slice(1)) d += ` H${X(x).toFixed(1)} V${Y(b).toFixed(1)}`;
    d += ` H${W}`;
    const boxes = view.spans.map((s) => ({ x: X(toFloat(s.from)), w: X(toFloat(s.to)) - X(toFloat(s.from)), skipped: !!s.skipped }));
    return { d, boxes, min, max };
  });

  function apply() {
    if (!target || !view || view.steps.length === 0) return;
    onapply(ramp, target);
    dialog.close();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      apply();
    }
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.tempoRamp")}</h2>
  <BarTargetRow name="tempo-ramp-bars" ramp {loopBars} {loopRange} {notesRange} bind:mode={barMode} bind:text={barText} />
  <div class="seg">
    <button class:on={direction < 0} onclick={() => preset(true)}>{t("ui.tempoRampRit")}</button>
    <button class:on={direction > 0} onclick={() => preset(false)}>{t("ui.tempoRampAccel")}</button>
  </div>
  <div class="row">
    <span class="name">{t("ui.tempoRampStart")}</span>
    <label><input type="radio" name="tempo-ramp-start" value="here" bind:group={startFrom} /> {t("ui.tempoRampStartHere")}{#if view && startFrom === "here"} (t{view.here}){/if}</label>
    <label>
      <input type="radio" name="tempo-ramp-start" value="value" bind:group={startFrom} />
      t<input class="num" type="number" step="1" min={tempoRange.min} max={tempoRange.max} bind:value={start} disabled={startFrom !== "value"} {onkeydown} />
    </label>
  </div>
  <div class="row">
    <span class="name">{t("ui.tempoRampEnd")}</span>
    <label>
      <input type="radio" name="tempo-ramp-end" value="percent" checked={endModeOn() === "percent"} onchange={() => (endMode = "percent")} />
      <input class="num" type="number" step="1" min="1" max="1000" bind:value={endPercent} disabled={endModeOn() !== "percent"} {onkeydown} />{t("ui.tempoRampEndPercent")}
    </label>
    <label>
      <input type="radio" name="tempo-ramp-end" value="value" checked={endModeOn() === "value"} onchange={() => (endMode = "value")} />
      t<input class="num" type="number" step="1" min={tempoRange.min} max={tempoRange.max} bind:value={end} disabled={endModeOn() !== "value"} {onkeydown} />
    </label>
  </div>
  <div class="row">
    <span class="name">{t("ui.tempoRampStep")}</span>
    <div class="seg">
      {#each STEPS as n (n)}
        <button class:on={step === n} onclick={() => (step = n)}>l{n}</button>
      {/each}
    </div>
  </div>
  <div class="row">
    <span class="name">{t("ui.tempoRampCurve")}</span>
    <div class="seg">
      {#each CURVES as c (c.id)}
        <button class:on={curve === c.id} onclick={() => (curve = c.id)}>{t(c.label)}</button>
      {/each}
    </div>
  </div>
  <label class="check"><input type="checkbox" bind:checked={restore} /> {view && view.spans.length === 1 ? t("ui.tempoRampRestore", { bpm: view.back }) : t("ui.tempoRampRestoreMany")}</label>
  <label class="check" title={t("ui.tempoRampNoSplitHelp")}><input type="checkbox" bind:checked={noSplit} /> {t("ui.tempoRampNoSplit")}</label>
  {#if !noSplit && splitPending}<p class="warn">{t("ui.tempoRampSplitPending")}</p>{/if}
  {#if barMode === "typed" && barText.trim() !== "" && result === "invalid"}
    <p class="warn">{t("ui.tempoRampBarsNoBeat")}</p>
  {:else if result === "none"}
    <p class="warn">{t("ui.tempoChangeNoBars")}</p>
  {/if}
  {#if view}
    {#if graph}
      <svg class="graph" viewBox="0 0 {W} {H}" role="img" aria-label={t("ui.tempoRampGraph")}>
        {#each graph.boxes as b, k (k)}
          <rect x={b.x} y="0" width={Math.max(b.w, 1)} height={H} class:skip={b.skipped} />
        {/each}
        <path d={graph.d} />
        <text x="2" y="10">t{graph.max}</text>
        <text x="2" y={H - 2}>t{graph.min}</text>
      </svg>
    {/if}
    {#if view.steps.length === 0}
      <p class="warn">{t(view.spans.every((s) => s.skipped === "empty") ? "ui.tempoRampNone" : "ui.tempoRampNothing")}</p>
    {/if}
    {#if view.spans.length > 0}
      <ul class="rows">
        {#each view.spans as s, k (k)}
          <li class:muted-item={s.skipped}>
            {view.spans.length > 1 ? `${k + 1}. ` : ""}{s.label}:
            {#if s.skipped === "same"}{t("ui.tempoRampSkipSame")}{:else if s.skipped === "empty"}{t("ui.tempoRampSkipEmpty")}{:else if s.skipped === "noSpot"}{t("ui.tempoRampSkipNoSpot")}{:else if s.skipped === "unchanged"}{t("ui.tempoRampSkipUnchanged")}{:else}t{s.startBpm} → t{s.endBpm}, {t("ui.tempoRampStepCount", { n: s.steps })}: {listOf(s)}{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if skipped.length > 0 && writing.length > 0}<p class="muted">{t("ui.tempoRampSkipped", { n: skipped.length })}</p>{/if}
    {#if lonely}<p class="warn">{t("ui.tempoRampLonely")}</p>{/if}
    {#if crowded}<p class="warn">{t("ui.tempoRampCrowded")}</p>{:else if short}<p class="muted">{t("ui.tempoRampShort")}</p>{/if}
    {#if view.replaced > 0}<p class:warn={view.replaced >= 5} class:muted={view.replaced < 5}>{t("ui.tempoRampReplaced", { n: view.replaced })}</p>{/if}
    {#if failedText}<p class="warn">{failedText}</p>{/if}
    {#if view.rows.length > 0}
      <p class="muted">{t("ui.tempoRampChars", { limit })}</p>
      <ul class="rows">
        {#each view.rows as r (r.trackId)}
          <li class:warn={r.after > r.limit}>{r.name}: {r.before} → {r.after}</li>
        {/each}
      </ul>
    {/if}
    {#if over}<p class="warn">{t("ui.tempoRampOver")}</p>{/if}
    {#if clampedSpans.length > 0}
      <p class="warn">
        {t("ui.tempoRampClamp", { min: tempoRange.min, max: tempoRange.max })}{#if view.spans.length > 1}
          {" "}({t("ui.tempoRampClampSpans", { spans: clampedSpans.join(", ") })}){/if}
      </p>
    {/if}
  {/if}
  <div class="actions">
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!view || view.steps.length === 0} onclick={apply}>{t("ui.eventApply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(460px, calc(100vw - 32px));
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
    margin: 0 0 8px;
    font-size: 1.05rem;
  }
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
  }
  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
  .name {
    min-width: 3em;
  }
  /* 세 자리 템포와 위아래 화살표가 다 보이게 넉넉히 */
  .num {
    width: 5em;
    font-size: 1.05rem;
    padding: 4px 6px;
    margin-left: 2px;
  }
  .check {
    display: block;
    margin-top: 10px;
  }
  .graph {
    display: block;
    width: 100%;
    height: auto;
    margin-top: 10px;
    border: 1px solid var(--line);
    border-radius: 4px;
  }
  .graph rect {
    fill: var(--accent, #4a8cff);
    opacity: 0.12;
  }
  .graph rect.skip {
    opacity: 0.04;
  }
  .graph path {
    fill: none;
    stroke: var(--accent, #4a8cff);
    stroke-width: 2;
  }
  .graph text {
    font-size: 9px;
    fill: var(--muted, #888);
  }
  .rows {
    margin: 4px 0 0;
    padding-left: 18px;
    max-height: 8em;
    overflow: auto;
  }
  .muted-item {
    opacity: 0.6;
  }
  .warn {
    color: var(--warn, #c48a00);
    margin: 6px 0 0;
  }
  .muted {
    margin: 6px 0 0;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
  }
  .spacer {
    flex: 1;
  }
</style>
