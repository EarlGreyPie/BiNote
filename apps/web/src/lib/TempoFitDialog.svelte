<script lang="ts" module>
  import type { FitUnit, FitView } from "./tempoFit";
  import type { PreviewRow } from "./output";

  /** 창에 보일 결과. none이 있으면 넣을 것이 없는 까닭 */
  export interface TempoFitPreview {
    readonly none?: string;
    readonly view?: FitView;
    readonly tempos: { readonly before: number; readonly after: number };
    /** 음 시작이 가장 많이 움직인 양 (초) */
    readonly most: number;
    readonly rows: readonly PreviewRow[];
    /** 범위 첫 자리가 이미 벌어져 있는 양 (초). 알릴 만할 때만 */
    readonly start?: number;
    /** 시작 자리(원곡 어긋남)부터 맞춰야 하는 곡이면 그 안내 글 */
    readonly offset?: string;
  }
</script>

<script lang="ts">
  import type { BarRange, Rat } from "@mmlce/core";
  import BarTargetRow, { barTarget, type BarMode, type TempoTarget } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";
  import { loadStored, saveStored } from "./persist";
  import { FIT_UNITS } from "./tempoFit";
  import { tempoGapText } from "./tempoGap";

  /**
   * 원곡에 템포 맞추기 창 (실험실 → 템포 ▸). 세 보기에서 같은 창이다.
   * 처음 고른 마디는 반복 구간, 없으면 원곡과 벌어지기 시작하는 마디부터 끝까지. 미리 보기에서 본 결과를 그대로 넣는다
   */
  interface Props {
    /** 처음 고를 마디 (원곡 대조 셈여림 창에서 열 때). 반복 구간보다 먼저다 */
    bars?: BarRange | undefined;
    loopBars?: BarRange | undefined;
    loopRange?: string | undefined;
    limit: number;
    tempoRange: { readonly min: number; readonly max: number };
    /** 원곡과 벌어지기 시작하는 마디부터 끝까지. 벌어진 곳이 없으면 undefined */
    firstBars: () => BarRange | undefined;
    preview: (target: TempoTarget, unit: FitUnit, snap: boolean) => TempoFitPreview | undefined;
    onapply: (preview: TempoFitPreview, target: TempoTarget) => void;
    /** 그 마디로 가기 (창은 열어 둔다) */
    onjump: (at: Rat) => void;
    onclose: () => void;
  }

  let { bars, loopBars, loopRange, limit, tempoRange, firstBars, preview, onapply, onjump, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const UNIT_KEY = "mmlce.tempoFit.unit";
  const UNIT_LABEL = { bar: "ui.tempoFitUnitBar", half: "ui.tempoFitUnitHalf", beat: "ui.tempoFitUnitBeat" } as const;
  let unit = $state<FitUnit>(loadStored(UNIT_KEY, (raw) => FIT_UNITS.find((u) => u === raw) ?? "half"));
  // 켜면 템포가 크게 늘어나므로 기억하지 않고 늘 끈 채로 연다
  let snap = $state(false);
  // svelte-ignore state_referenced_locally
  let barMode = $state<BarMode>(bars ? "typed" : loopRange ? "loop" : loopBars ? "loopBars" : "typed");
  // svelte-ignore state_referenced_locally
  let barText = $state(bars ? `${bars[0]}-${bars[1]}` : "");
  // svelte-ignore state_referenced_locally
  let looked = $state(!!bars || !!loopRange || !!loopBars);
  const target = $derived(looked ? barTarget(barMode, barText) : undefined);
  let result = $state.raw<TempoFitPreview | undefined>(undefined);
  const over = $derived(result?.rows.some((r) => r.after > r.limit) ?? false);

  /** 화면을 한 번 그린 뒤에 센다 (긴 곡은 1초쯤 걸린다: "계산 중"이 먼저 보이게) */
  function afterPaint(run: () => void, wait = 0): () => void {
    let frame = 0;
    const timer = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(run);
      });
    }, wait);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }

  $effect(() => {
    dialog.showModal();
  });
  $effect(() => {
    if (looked) return;
    return afterPaint(() => {
      const bars = firstBars();
      if (bars) barText = `${bars[0]}-${bars[1]}`;
      else barMode = "all";
      looked = true;
    });
  });
  $effect(() => {
    const [at, u, s] = [target, unit, snap];
    result = undefined;
    if (!at) return;
    return afterPaint(() => (result = preview(at, u, s)), at.kind === "bars" ? 250 : 0);
  });

  const MOST = 4;
  const temposText = (bpms: readonly number[]) => bpms.slice(0, MOST).map((b) => `t${b}`).join(" ") + (bpms.length > MOST ? ` … (${bpms.length})` : "");

  function pickUnit(u: FitUnit) {
    unit = u;
    saveStored(UNIT_KEY, u);
  }
  function apply() {
    if (!result?.view || result.none || !target) return;
    onapply(result, target);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.tempoFit")}</h2>
  <p class="muted">{t("ui.tempoFitHelp")}</p>
  <BarTargetRow name="tempo-fit-bars" {loopBars} {loopRange} bind:mode={barMode} bind:text={barText} disabled={!looked} />
  <div class="row">
    <span class="name">{t("ui.tempoFitUnit")}</span>
    <div class="seg">
      {#each FIT_UNITS as u (u)}
        <button class:on={unit === u} aria-pressed={unit === u} onclick={() => pickUnit(u)}>{t(UNIT_LABEL[u])}</button>
      {/each}
    </div>
  </div>
  <label class="snap"><input type="checkbox" bind:checked={snap} /> {t("ui.tempoFitSnap")}</label>
  {#if snap}<p class="muted small">{t("ui.tempoFitSnapHelp")}</p>{/if}
  <section class="result" aria-live="polite">
    {#if result?.offset}<p class="msg-warn">{result.offset}</p>{/if}
    {#if result?.start !== undefined}<p class="msg-warn">{t("ui.tempoFitStart", { gap: tempoGapText(result.start, t) })}</p>{/if}
    {#if result?.none}
      <p class="muted">{result.none}</p>
    {:else if result?.view}
      {@const view = result.view}
      <p>
        {t("ui.tempoFitSummary", { before: result.tempos.before, after: result.tempos.after, seconds: result.most.toFixed(2), plain: view.score.before.toFixed(2), aligned: view.score.after.toFixed(2) })}
      </p>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>{t("ui.loudnessColBar")}</th>
              <th title={t("ui.loudnessDriftHelp")}>{t("ui.tempoFitColNow")}</th>
              <th>{t("ui.tempoFitColAfter")}</th>
              <th>{t("ui.tempoFitColTempo")}</th>
            </tr>
          </thead>
          <tbody>
            {#each view.bars as b (b.start.n / b.start.d)}
              <tr class:same={!b.changed}>
                <td><button class="link" onclick={() => onjump(b.start)}>{b.bar}</button></td>
                <td>{tempoGapText(b.before, t)}</td>
                <td>{tempoGapText(b.after, t)}</td>
                <td>
                  {b.changed ? temposText(b.tempos) : t("ui.tempoFitSame")}
                  {#if b.missed}<span class="mark state-name" title={t("ui.tempoFitMissedHelp", { min: tempoRange.min, max: tempoRange.max })}>{t("ui.tempoFitMissed")}</span>{/if}
                  {#if b.rough}<span class="mark state-name" title={t("ui.tempoFitRoughHelp")}>{t("ui.tempoFitRough")}</span>{/if}
                  {#if b.lengths}<span class="mark" title={t("ui.tempoFitLengthsHelp")}>{t("ui.tempoFitLengths")}</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if view.bars.some((b) => b.missed)}<p class="muted small">{t("ui.tempoFitMissed")}: {t("ui.tempoFitMissedHelp", { min: tempoRange.min, max: tempoRange.max })}</p>{/if}
      {#if view.bars.some((b) => b.rough)}<p class="muted small">{t("ui.tempoFitRough")}: {t("ui.tempoFitRoughHelp")}</p>{/if}
      {#if view.bars.some((b) => b.lengths)}<p class="muted small">{t("ui.tempoFitLengths")}: {t("ui.tempoFitLengthsHelp")}</p>{/if}
      <p class="muted small">{t("ui.tempoFitCheck")}</p>
      {#if result.rows.length > 0}
        <details class="small muted" open={over}>
          <summary>{t("ui.tempoRampChars", { limit })}</summary>
          <ul class="rows">
            {#each result.rows as r (r.trackId)}
              <li class:warn={r.after > r.limit}>{r.name}: {r.before} → {r.after}</li>
            {/each}
          </ul>
        </details>
      {/if}
      {#if over}<p class="msg-warn">{t("ui.tempoSnapOver")}</p>{/if}
    {:else if target || !looked}
      <p class="muted">{t("ui.timeScaleWorking")}</p>
    {/if}
  </section>
  <div class="actions">
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!result?.view || !!result.none} onclick={apply}>{t("ui.eventApply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(500px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  p {
    margin: 6px 0 0;
  }
  h2 + p {
    margin-bottom: 10px;
  }
  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    margin: 8px 0;
  }
  .name {
    min-width: 4em;
  }
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
  }
  .snap {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .result {
    min-height: 12em;
    margin-top: 8px;
  }
  .table {
    max-height: 240px;
    margin-top: 8px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: var(--size-body);
  }
  th,
  td {
    padding: 2px 8px;
    text-align: left;
    border-bottom: 1px solid var(--line);
  }
  th {
    position: sticky;
    top: 0;
    background: var(--panel);
  }
  tr.same td {
    color: var(--muted);
  }
  .mark {
    margin-left: 6px;
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--accent-text);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  .rows {
    margin: 4px 0 0;
    padding-left: 18px;
  }
  .small {
    font-size: var(--size-label);
  }
  .warn {
    color: var(--danger);
  }
  .spacer {
    flex: 1;
  }
</style>
