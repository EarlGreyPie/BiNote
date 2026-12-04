<script lang="ts" module>
  import type { TempoEdgeFailure, TempoStretchChange } from "@mmlce/mml";
  import type { PreviewRow } from "./output";

  export type StretchKind = "fermata" | "breath";

  /** 미리보기: 실제로 적을 곡으로 계산한 결과 (적용과 같은 fermataResult·breathResult) */
  export interface FermataPreview {
    readonly changes: readonly TempoStretchChange[];
    readonly restore: number | undefined;
    readonly added: number;
    readonly ratio: number;
    readonly clamped: boolean;
    /** 숨표 조각 길이 표시 (l16 등) */
    readonly slice?: string | undefined;
    readonly failed: readonly { readonly score: number; readonly reasons: readonly TempoEdgeFailure[] }[];
    readonly rows: readonly PreviewRow[];
    /** 그 구간에서 다른 트랙도 울리고 있다 (같이 느려진다) */
    readonly others: boolean;
    /** 곡이 바뀌는지 */
    readonly changed: boolean;
  }
</script>

<script lang="ts">
  import { t } from "./i18n.svelte";

  /**
   * 늘임표·숨표 창 (곡 → 템포 ▸, 실험실): 고른 음(없으면 커서가 걸린 음) 구간의 템포만 낮춘다. 음 길이·뒤 마디는 그대로다.
   * 늘임표 = 구간을 몇 배 길게, 숨표 = 구간 끝 짧은 조각만 느리게 해 다음 음을 몇 초 늦게. 미리보기와 적용이 같은 계산을 쓴다
   */
  interface Props {
    /** 대상 구간 표시 (마디:박 ~ 마디:박) */
    range: string;
    /** 대상이 고른 음인지 커서가 걸린 음인지 */
    source: "notes" | "cursor";
    tempoRange: { readonly min: number; readonly max: number };
    /** 트랙 글자 수 한도 */
    limit: number;
    preview: (kind: StretchKind, value: number) => FermataPreview | undefined;
    onapply: (kind: StretchKind, value: number) => void;
    onclose: () => void;
  }

  let { range, source, tempoRange, limit, preview, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const RATIOS = [1.25, 1.5, 2] as const;
  const DELAYS = [0.15, 0.25, 0.4] as const;
  let kind = $state<StretchKind>("fermata");
  let ratio = $state(1.5);
  let delay = $state(0.25);
  $effect(() => {
    dialog.showModal();
  });

  const value = $derived(kind === "fermata" ? ratio : delay);
  const valueOk = $derived(kind === "fermata" ? Number.isFinite(ratio) && ratio >= 1.1 && ratio <= 4 : Number.isFinite(delay) && delay >= 0.01 && delay <= 2);
  const view = $derived(valueOk ? preview(kind, value) : undefined);
  const over = $derived(view?.rows.some((r) => r.after > r.limit) ?? false);
  const failedText = $derived.by(() => {
    if (!view || view.failed.length === 0) return "";
    const reasons = [...new Set(view.failed.flatMap((f) => f.reasons))].map((r) => t(r === "n-note" ? "ui.tempoEdgeNNote" : "ui.tempoEdgeLength"));
    return t("ui.tempoRampFailedAhead", { scores: view.failed.map((f) => f.score + 1).join(", "), reasons: reasons.join(", ") });
  });
  /** 바뀌는 템포 (길면 앞뒤만) */
  const changeList = $derived.by(() => {
    const list = (view?.changes ?? []).map((c) => `t${c.from} → t${c.to}`);
    return list.length > 6 ? [...list.slice(0, 3), "…", ...list.slice(-2)].join(", ") : list.join(", ");
  });
  const seconds = (s: number) => (Math.round(s * 100) / 100).toString();

  function apply() {
    if (!view || !view.changed) return;
    onapply(kind, value);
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
  <h2>{t("ui.fermata")}</h2>
  <p class="muted">{t(source === "notes" ? "ui.fermataTargetNotes" : "ui.fermataTargetCursor", { range })}</p>
  <div class="seg">
    <button class:on={kind === "fermata"} onclick={() => (kind = "fermata")}>{t("ui.fermataKind")}</button>
    <button class:on={kind === "breath"} onclick={() => (kind = "breath")}>{t("ui.breathKind")}</button>
  </div>
  {#if kind === "fermata"}
    <div class="row">
      <span class="name">{t("ui.fermataRatio")}</span>
      <div class="seg">
        {#each RATIOS as r (r)}
          <button class:on={ratio === r} onclick={() => (ratio = r)}>{r}×</button>
        {/each}
      </div>
      <label><input class="num" type="number" step="0.05" min="1.1" max="4" bind:value={ratio} {onkeydown} />×</label>
    </div>
    <p class="muted">{t("ui.fermataKindHelp")}</p>
  {:else}
    <div class="row">
      <span class="name">{t("ui.breathDelay")}</span>
      <div class="seg">
        {#each DELAYS as d (d)}
          <button class:on={delay === d} onclick={() => (delay = d)}>{t("ui.breathSecondsValue", { seconds: d })}</button>
        {/each}
      </div>
      <label><input class="num" type="number" step="0.05" min="0.01" max="2" bind:value={delay} {onkeydown} />{t("ui.breathSecondsUnit")}</label>
    </div>
    <p class="muted">{t("ui.breathKindHelp")}</p>
  {/if}
  {#if !valueOk}
    <p class="warn">{t(kind === "fermata" ? "ui.fermataRatioInvalid" : "ui.breathDelayInvalid")}</p>
  {:else if view}
    {#if !view.changed}
      <p class="warn">{t("ui.fermataNothing")}</p>
    {:else}
      <p>{changeList}{#if view.restore !== undefined}, {t("ui.fermataRestore", { bpm: view.restore })}{/if}</p>
      {#if view.restore === undefined}<p class="muted">{t("ui.fermataNoRestore")}</p>{/if}
      <p>
        {kind === "fermata"
          ? t("ui.fermataAdded", { seconds: seconds(view.added), ratio: (Math.round(view.ratio * 100) / 100).toString() })
          : t("ui.breathAdded", { seconds: seconds(view.added), slice: view.slice ?? "" })}
      </p>
      {#if view.clamped}
        <p class="warn">{t(kind === "fermata" ? "ui.fermataClamp" : "ui.breathClamp", { min: tempoRange.min })}</p>
      {/if}
      {#if view.others}<p class="muted">{t("ui.fermataOthers")}</p>{/if}
      {#if kind === "breath"}<p class="muted">{t("ui.breathSustain")}</p>{/if}
      {#if failedText}<p class="warn">{failedText}</p>{/if}
      {#if view.rows.length > 0}
        <p class="muted">{t("ui.tempoRampChars", { limit })}</p>
        <ul class="rows">
          {#each view.rows as r (r.trackId)}
            <li class:warn={r.after > r.limit}>{r.name}: {r.before} → {r.after}</li>
          {/each}
        </ul>
      {/if}
      {#if over}<p class="warn">{t("ui.fermataOver")}</p>{/if}
    {/if}
  {/if}
  <div class="actions">
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!view || !view.changed} onclick={apply}>{t("ui.eventApply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(440px, calc(100vw - 32px));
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
    min-width: 4em;
  }
  .num {
    width: 5em;
    font-size: 1.05rem;
    padding: 4px 6px;
    margin-right: 2px;
  }
  p {
    margin: 6px 0 0;
  }
  .rows {
    margin: 4px 0 0;
    padding-left: 18px;
    max-height: 8em;
    overflow: auto;
  }
  .warn {
    color: var(--warn);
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
