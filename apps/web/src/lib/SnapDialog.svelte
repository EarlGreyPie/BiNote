<script lang="ts">
  import { rat, type LengthLimit } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { loadStored, parseJson, saveStored } from "./persist";
  import { isGridDivision } from "./tuplet";
  import { SNAP_GRIDS, type SnapOptions, type SnapPlan, type SnapWhat, type SwingRatio } from "./snapGrid";

  interface Props {
    /** 고른 음 수 */
    picked: number;
    /** 맞춰 보면 어떻게 되는지 (곡은 바꾸지 않는다). unwritable: 게임에 쓸 수 없는 길이가 새로 생겨 넣을 수 없음 */
    check: (options: SnapOptions) => SnapPlan & { readonly unwritable: boolean };
    onapply: (options: SnapOptions) => void;
    onclose: () => void;
    /** 곡 프로필의 길이 한도: 칸 하나가 게임이 받는 한 토막인 격자만 보인다 (1/128은 PC 게임만) */
    limit: LengthLimit;
  }

  let { picked, check, onapply, onclose, limit }: Props = $props();
  const grids = $derived(SNAP_GRIDS.filter((g) => isGridDivision(g.d, limit)));

  const KEY = "mmlce.noteSnap";
  const STRENGTHS = [25, 50, 75, 100] as const;
  interface Saved {
    grid: number;
    what: SnapWhat;
    strength: (typeof STRENGTHS)[number];
    swing: "" | "8" | "16";
    ratio: SwingRatio;
  }
  const parse = (raw: unknown): Saved => {
    const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    return {
      grid: SNAP_GRIDS.some((g) => g.d === v.grid && isGridDivision(g.d, limit)) ? (v.grid as number) : 16,
      what: v.what === "start" || v.what === "end" ? v.what : "move",
      strength: STRENGTHS.includes(v.strength as never) ? (v.strength as Saved["strength"]) : 100,
      swing: v.swing === "8" || v.swing === "16" ? v.swing : "",
      ratio: v.ratio === "3:1" || v.ratio === "3:2" ? v.ratio : "2:1",
    };
  };

  let dialog: HTMLDialogElement;
  let form = $state<Saved>(loadStored(KEY, (raw) => parse(parseJson(raw))));
  const options = $derived<SnapOptions>({
    grid: rat(1, form.grid),
    what: form.what,
    strength: form.strength,
    ...(form.swing ? { swing: { unit: Number(form.swing) as 8 | 16, ratio: form.ratio } } : {}),
  });
  const plan = $derived(check(options));

  $effect(() => {
    dialog.showModal();
  });

  function apply() {
    if (plan.moved === 0 || plan.unwritable) return;
    saveStored(KEY, JSON.stringify(form));
    onapply(options);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.snapNotes")}</h2>
  <p class="muted">{t("ui.snapNotesHelp", { count: picked })}</p>
  <div class="grid">
    <span>{t("ui.snapGrid")}</span>
    <select bind:value={form.grid} disabled={!!form.swing}>
      {#each grids as g (g.d)}<option value={g.d}>{g.d % 3 === 0 ? t("ui.snapGridTriplet", { n: g.d }) : t("ui.midiGridNote", { n: g.d })}</option>{/each}
    </select>

    <span>{t("ui.snapWhat")}</span>
    <select bind:value={form.what}>
      <option value="move">{t("ui.snapWhatMove")}</option>
      <option value="start">{t("ui.snapWhatStart")}</option>
      <option value="end">{t("ui.snapWhatEnd")}</option>
    </select>

    <span>{t("ui.snapStrength")}</span>
    <span class="row">
      {#each STRENGTHS as s (s)}<label><input type="radio" name="snap-strength" value={s} bind:group={form.strength} /> {s}%</label>{/each}
    </span>

    <span>{t("ui.snapSwing")}</span>
    <span class="row">
      <select bind:value={form.swing}>
        <option value="">{t("ui.snapSwingOff")}</option>
        <option value="8">{t("ui.snapSwingUnit", { n: 8 })}</option>
        <option value="16">{t("ui.snapSwingUnit", { n: 16 })}</option>
      </select>
      <select bind:value={form.ratio} disabled={!form.swing} aria-label={t("ui.snapSwingRatio")}>
        <option value="2:1">{t("ui.snapSwing21")}</option>
        <option value="3:1">{t("ui.snapSwing31")}</option>
        <option value="3:2">{t("ui.snapSwing32")}</option>
      </select>
    </span>
  </div>
  {#if form.strength !== 100}<p class="muted">{t("ui.snapStrengthHelp")}</p>{/if}
  <p class="muted">{t("ui.snapPreview", { moved: plan.moved, ms: plan.maxShiftMs })}</p>
  {#if plan.pushed > 0}<p class="muted">{t("ui.snapPushed", { count: plan.pushed })}</p>{/if}
  {#if plan.cut + plan.removed + plan.collided > 0}<p class="warn">{t("ui.snapLoss", { cut: plan.cut + plan.collided, removed: plan.removed })}</p>{/if}
  {#if plan.unwritable}<p class="warn">{t("ui.snapUnwritable")}</p>{/if}
  <footer>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={plan.moved === 0 || plan.unwritable} onclick={apply}>{t("ui.apply")}</button>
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
</style>
