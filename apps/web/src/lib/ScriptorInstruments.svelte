<script lang="ts">
  import { i18n, t } from "./i18n.svelte";
  import { excludedIds, pickText, type Catalog } from "./scriptorOptions";

  /** 곡에 나오는 악기를 묶음별 칩으로 고르기 (목록과 이름은 Basic Scriptor가 준 것) */
  interface Props {
    /** undefined = 불러오는 중, null = 불러오지 못함 */
    catalog: Catalog | null | undefined;
    picked: readonly string[];
    max: number;
    disabled: boolean;
    label: string;
    onchange: (picked: readonly string[]) => void;
    onretry: () => void;
  }

  let { catalog, picked, max, disabled, label, onchange, onretry }: Props = $props();
  const uid = $props.id();

  const excluded = $derived(catalog ? excludedIds(catalog, picked) : new Set<string>());
  const full = $derived(picked.length >= max);
  const order = $derived(catalog?.groups.flatMap((g) => g.items.map((i) => i.id)) ?? []);
  // 고른 차례가 아니라 목록 차례로 보낸다
  const sorted = (ids: readonly string[]) => order.filter((id) => ids.includes(id));

  function toggle(id: string) {
    onchange(picked.includes(id) ? picked.filter((x) => x !== id) : sorted([...picked, id]));
  }
</script>

<div class="picker" role="group" aria-label={label}>
  {#if catalog === undefined}
    <p class="muted">{t("ui.scriptorInstrumentsLoading")}</p>
  {:else if catalog === null}
    <p class="warn">{t("ui.scriptorInstrumentsFailed")} <button class="small" {disabled} onclick={onretry}>{t("ui.scriptorRetry")}</button></p>
  {:else}
    {#if catalog.presets.length > 0}
      <div class="line">
        <span class="group muted" id={`${uid}-presets`}>{t("ui.scriptorPresets")}</span>
        <div class="chips" role="group" aria-labelledby={`${uid}-presets`}>
          {#each catalog.presets.filter((p) => p.items.length <= max) as p (p.id)}
            <button class="small" {disabled} onclick={() => onchange(sorted(p.items))}>{pickText(i18n.locale, p.label)}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#each catalog.groups as g (g.id)}
      <div class="line">
        <span class="group muted" id={`${uid}-${g.id}`}>{pickText(i18n.locale, g.label)}</span>
        <div class="chips" role="group" aria-labelledby={`${uid}-${g.id}`}>
          {#each g.items as item (item.id)}
            {@const on = picked.includes(item.id)}
            <button
              class="small chip"
              class:on
              aria-pressed={on}
              disabled={disabled || (!on && (excluded.has(item.id) || full))}
              title={!on && excluded.has(item.id) ? t("ui.scriptorExcluded") : undefined}
              onclick={() => toggle(item.id)}>{pickText(i18n.locale, item.label)}</button
            >
          {/each}
        </div>
      </div>
    {/each}
    <p class="muted">{t("ui.scriptorPicked", { count: picked.length, max })}</p>
  {/if}
</div>

<style>
  .picker {
    margin-top: 6px;
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-top: 4px;
  }
  .group {
    flex: none;
    width: 5em;
    font-size: var(--size-label);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chip.on {
    background: var(--bg-active);
    color: var(--text-primary);
    font-weight: 600;
  }
  p {
    margin: 6px 0 0;
    font-size: var(--size-label);
  }
  .warn {
    color: var(--warn);
  }
</style>
