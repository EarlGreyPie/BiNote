<script lang="ts">
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";

  /**
   * 입력 볼륨 칸. 고른 음이 있으면 그 음들의 v를 보여 준다 (섞여 있으면 "v7-v9"처럼 범위).
   * 고른 음일 때 목록에서 고르면 모두 그 값으로, −/+는 음마다 ±1 (차이를 지킨다, onstep. 없으면 한 값으로).
   * 고른 음이 없으면 새로 넣을 음의 v (이어받기면 앞 음 v를 따른다)
   */
  interface Props {
    /** 새 음 볼륨. undefined = 이어받기 */
    value: number | undefined;
    min: number;
    max: number;
    /** 고른 음들의 v. 서로 다르면 [가장 작은 값, 가장 큰 값] (옛 호출은 null = 섞임). 고른 음이 없으면 undefined */
    selected?: number | readonly [number, number] | null | undefined;
    onselected?: (vol: number) => void;
    /** 고른 음의 −/+ : 음마다 by만큼 (차이를 지킨다) */
    onstep?: ((by: number) => void) | undefined;
    /** 크게 (터치용) */
    large?: boolean;
    /** −/+ 버튼을 보일지 (좁은 도구 줄은 ⋯ 메뉴로 넘긴다) */
    steps?: boolean;
  }

  let { value = $bindable(), min, max, selected, onselected, onstep, large = false, steps = true }: Props = $props();

  const editingSelection = $derived(selected !== undefined);
  /** 보이는 한 값. 고른 음 v가 섞여 있으면 null */
  const shown = $derived.by(() => {
    if (!editingSelection) return value;
    if (selected === null || selected === undefined || typeof selected === "number") return selected;
    return selected[0] === selected[1] ? selected[0] : null;
  });
  const mixedLabel = $derived(Array.isArray(selected) && selected[0] !== selected[1] ? `v${selected[0]}-v${selected[1]}` : t("ui.volumeMixed"));

  function set(next: number | undefined) {
    if (editingSelection) {
      if (next !== undefined) onselected?.(Math.min(max, Math.max(min, next)));
    } else value = next === undefined ? undefined : Math.min(max, Math.max(min, next));
  }

  function step(by: number) {
    if (editingSelection && onstep) {
      onstep(by);
      return;
    }
    const base = shown ?? Math.round((min + max) / 2);
    set(base + by);
  }
</script>

<span class="vol" class:large title={editingSelection ? t("ui.volumeSelectedHelp") : t("ui.volumeInputHelp")}>
  <span class="muted">{editingSelection ? t("ui.volumeSelected") : t("ui.volumeInput")}</span>
  {#if steps}<button class="small" onclick={() => step(-1)} aria-label="v −" title={editingSelection && onstep ? t("ui.volumeStepHelp") : undefined}><Icon name="minus" size={12} /></button>{/if}
  <select
    value={shown === undefined ? "" : shown === null ? "mixed" : String(shown)}
    onchange={(e) => {
      const v = e.currentTarget.value;
      if (v === "") set(undefined);
      else if (v !== "mixed") set(Number(v));
    }}
  >
    {#if !editingSelection}<option value="">{t("ui.volumeInherit")}</option>{/if}
    {#if shown === null}<option value="mixed">{mixedLabel}</option>{/if}
    {#each Array.from({ length: max - min + 1 }, (_, i) => min + i) as v (v)}<option value={String(v)}>v{v}</option>{/each}
  </select>
  {#if steps}<button class="small" onclick={() => step(1)} aria-label="v +" title={editingSelection && onstep ? t("ui.volumeStepHelp") : undefined}><Icon name="plus" size={12} /></button>{/if}
</span>

<style>
  .vol {
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }
  .large button {
    min-width: 40px;
    min-height: 40px;
  }
  .large select {
    min-height: 40px;
  }
</style>
