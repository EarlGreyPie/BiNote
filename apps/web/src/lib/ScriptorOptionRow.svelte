<script lang="ts">
  import { i18n, t } from "./i18n.svelte";
  import { optionHelp, optionLabel, optionValueLabel } from "./scriptorText";
  import ScriptorInstruments from "./ScriptorInstruments.svelte";
  import {
    canPickInstruments,
    effectiveValue,
    INSTRUMENT,
    missing,
    pickText,
    rowBlocked,
    setOption,
    setPick,
    setSolo,
    type Catalog,
    type OptionContext,
    type OptionRow,
    type OptionScalar,
    type OptionState,
    type OptionValue,
  } from "./scriptorOptions";

  /** Basic Scriptor 설정 목록의 한 줄. 종류(choice·bool·number·id_list)만 보고 그리므로 새 설정이 와도 그대로 쓴다 */
  interface Props {
    row: OptionRow;
    ctx: OptionContext;
    catalog: Catalog | null | undefined;
    disabled: boolean;
    onchange: (state: OptionState) => void;
    onretry: () => void;
  }

  let { row, ctx, catalog, disabled, onchange, onretry }: Props = $props();

  const value = $derived(effectiveValue(ctx, row.id));
  const blocked = $derived(rowBlocked(ctx, row));
  const off = $derived(disabled || blocked !== undefined);
  const label = $derived(optionLabel(row));
  const help = $derived(optionHelp(row));
  const pickable = $derived(row.id === INSTRUMENT && canPickInstruments(ctx));
  const inputId = $derived(`scriptor-${row.id}`);
  /** 고를 수 없는 까닭 한 줄: 줄 전체가 막혔으면 그 까닭, 아니면 막힌 값들의 까닭 */
  const why = $derived.by(() => {
    if (blocked === "locked") return t(row.id === "piano_engine" ? "ui.scriptorPianoLocked" : "ui.scriptorLocked");
    const needs = blocked === "missing" ? row.needs : row.choices.find((c) => missing(c.needs, ctx.features))?.needs;
    const reason = missing(needs, ctx.features);
    if (!reason) return "";
    const detail = pickText(i18n.locale, reason);
    const name = blocked === "missing" ? label : row.choices.filter((c) => missing(c.needs, ctx.features)).map((c) => optionValueLabel(row, c)).join(", ");
    return detail ? t("ui.withReason", { message: t("ui.scriptorNotReady", { name }), reason: detail }) : t("ui.scriptorNotReady", { name });
  });

  function choose(next: OptionScalar) {
    onchange(row.id === INSTRUMENT ? setSolo(ctx.state, next) : setOption(ctx.state, row.id, next));
  }

  function typed(input: HTMLInputElement) {
    let next: OptionValue | undefined = undefined;
    if (input.value.trim() !== "" && Number.isFinite(input.valueAsNumber)) next = Math.min(row.max ?? Infinity, Math.max(row.min ?? -Infinity, input.valueAsNumber));
    onchange(setOption(ctx.state, row.id, next));
    // 한도에 맞춰 고친 값이나 비웠을 때의 기본값을 칸에도 보인다
    input.value = String(next ?? row.initial ?? "");
  }
</script>

<div class="option" data-option={row.id}>
  <div class="row">
    {#if row.type === "choice" && (row.id === INSTRUMENT || row.choices.length <= 4)}
      <span class="name" id={inputId}>{label}</span>
      <div class="seg" role="group" aria-labelledby={inputId}>
        {#each row.choices as c (c.value)}
          {@const on = !(pickable && ctx.state.pick) && value === c.value}
          <button aria-pressed={on} class:on disabled={off || missing(c.needs, ctx.features) !== undefined} onclick={() => choose(c.value)}>{optionValueLabel(row, c)}</button>
        {/each}
        {#if pickable}
          <button aria-pressed={ctx.state.pick} class:on={ctx.state.pick} disabled={off} onclick={() => onchange(setPick(ctx.state))}>{t("ui.scriptorPick")}</button>
        {/if}
      </div>
    {:else if row.type === "choice"}
      <label class="name" for={inputId}>{label}</label>
      <select id={inputId} disabled={off} value={String(row.choices.findIndex((c) => c.value === value))} onchange={(e) => choose(row.choices[Number(e.currentTarget.value)]!.value)}>
        {#each row.choices as c, i (c.value)}<option value={String(i)} disabled={missing(c.needs, ctx.features) !== undefined}>{optionValueLabel(row, c)}</option>{/each}
      </select>
    {:else if row.type === "bool"}
      <label><input type="checkbox" checked={value === true} disabled={off} onchange={(e) => choose(e.currentTarget.checked)} /> {label}</label>
    {:else if row.type === "number"}
      <label class="name" for={inputId}>{label}</label>
      <input id={inputId} class="num" type="number" min={row.min} max={row.max} step={row.step ?? "any"} value={value ?? ""} disabled={off} onchange={(e) => typed(e.currentTarget)} />
      {pickText(i18n.locale, row.unit)}
    {:else}
      <span class="name">{label}</span>
    {/if}
  </div>
  {#if row.type === "id_list" && !blocked}
    <ScriptorInstruments {catalog} picked={Array.isArray(value) ? value : []} max={row.max ?? 1} disabled={off} {label} onchange={(ids) => onchange(setOption(ctx.state, row.id, ids.length > 0 ? ids : undefined))} {onretry} />
  {/if}
  {#if help}<p class="muted">{help}</p>{/if}
  {#if why}<p class="muted" data-testid={`scriptor-why-${row.id}`}>{why}</p>{/if}
</div>

<style>
  .option {
    margin-top: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .seg {
    flex-wrap: wrap;
  }
  .name {
    min-width: 5em;
  }
  .num {
    width: 6em;
  }
  p {
    margin: 4px 0 0;
    font-size: var(--size-label);
  }
</style>
