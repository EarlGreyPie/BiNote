<script lang="ts" module>
  /** 마디선 고치기 한 번: 밀기(steps = 박 수, ±1 또는 ±½) 또는 합치기 */
  export type BarLineOp =
    | { readonly kind: "shift"; readonly a: number; readonly b: number; readonly steps: 1 | -1 | 0.5 | -0.5; readonly rebalance: boolean }
    | { readonly kind: "merge"; readonly a: number; readonly b: number };

  /** 미리 보기: 고칠 수 없으면 까닭 글, 아니면 바뀌는 마디 박자표 글 */
  export interface BarLinePreview {
    readonly refused?: string;
    readonly text?: string;
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { parseBarList, type BarRange } from "@mmlce/core";
  import BarTargetRow, { initialBarMode, type BarMode } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";

  /**
   * 마디선 고치기 (실험실 beatGrid, 설계 "마디별 템포 받기와 격자 맞추기" 8장). 박자표만 바꾼다: 음·템포·출력은 그대로.
   * 세 보기 모두 같은 창 (실험실 메뉴·명령 찾기, 피아노롤은 마디 번호 줄 메뉴에서도)
   */
  interface Props {
    /** 반복 구간이 걸친 마디 (없으면 undefined) */
    loopBars?: BarRange | undefined;
    /** 마디 번호 줄 메뉴에서 열었으면 그 마디 */
    initialBar?: number | undefined;
    /** 곡 첫 마디(1)와 끝 마디 */
    lastBar: number;
    check: (op: BarLineOp) => BarLinePreview;
    onapply: (op: BarLineOp) => void;
    onclose: () => void;
  }

  let { loopBars, initialBar, lastBar, check, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let kind = $state<"shift" | "merge">("shift");
  let steps = $state<1 | -1 | 0.5 | -0.5>(1);
  let rebalance = $state(true);
  // 창을 열 때 한 번만 정한다 (마디 번호 줄 메뉴에서 열었으면 그 마디부터 두 마디)
  let barMode = $state<BarMode>(untrack(() => (initialBar !== undefined ? "typed" : initialBarMode(loopBars, undefined))));
  let barText = $state(untrack(() => (initialBar !== undefined ? `${initialBar}-${Math.min(lastBar, initialBar + 1)}` : "")));

  /** 고른 마디 [첫, 끝]: 모든 마디 · 반복 구간 마디 · 적은 마디(여럿이면 첫 마디부터 끝 마디까지) */
  const range = $derived.by((): BarRange | undefined => {
    if (barMode === "all") return [1, lastBar];
    if (barMode === "loopBars") return loopBars;
    const list = parseBarList(barText);
    if (!list || list.length === 0) return undefined;
    const a = Math.min(...list.map((r) => r[0]));
    const b = Math.max(...list.map((r) => (Number.isFinite(r[1]) ? r[1] : lastBar)));
    return [a, Math.min(b, lastBar)];
  });
  const op = $derived<BarLineOp | undefined>(
    range ? (kind === "shift" ? { kind, a: range[0], b: range[1], steps, rebalance } : { kind, a: range[0], b: range[1] }) : undefined,
  );
  const preview = $derived(op ? check(op) : undefined);

  $effect(() => {
    dialog.showModal();
  });

  function apply() {
    if (!op || !preview || preview.refused) return;
    onapply(op);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose} data-testid="bar-line-dialog">
  <h2>{t("ui.barLines")}</h2>
  <p class="muted">{t("ui.barLinesHelp")}</p>
  <BarTargetRow name="bar-lines-bars" {loopBars} bind:mode={barMode} bind:text={barText} />
  <div class="grid">
    <label><input type="radio" name="bar-lines-kind" value="shift" bind:group={kind} /> {t("ui.barLinesShift")}</label>
    <span class="row">
      <select bind:value={steps} disabled={kind !== "shift"} aria-label={t("ui.barLinesShiftBy")} data-testid="bar-lines-steps">
        <option value={1}>{t("ui.barLinesLater", { n: "1" })}</option>
        <option value={0.5}>{t("ui.barLinesLater", { n: "½" })}</option>
        <option value={-1}>{t("ui.barLinesEarlier", { n: "1" })}</option>
        <option value={-0.5}>{t("ui.barLinesEarlier", { n: "½" })}</option>
      </select>
      <label title={t("ui.barLinesRebalanceHelp")}><input type="checkbox" bind:checked={rebalance} disabled={kind !== "shift"} /> {t("ui.barLinesRebalance")}</label>
    </span>
    <label><input type="radio" name="bar-lines-kind" value="merge" bind:group={kind} data-testid="bar-lines-merge" /> {t("ui.barLinesMerge")}</label>
    <span class="muted">{t("ui.barLinesMergeHelp")}</span>
  </div>
  {#if preview?.refused}<p class="warn">{preview.refused}</p>{:else if preview?.text}<p class="muted" data-testid="bar-lines-preview">{preview.text}</p>{/if}
  <footer>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!preview || !!preview.refused} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</dialog>

<style>
  .grid {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.4rem 0.8rem;
    align-items: center;
    margin: 0.6rem 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
  }
  .warn {
    color: var(--warn, #c48a00);
  }
</style>
