<script lang="ts">
  import { rat, type LengthLimit } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { loadStored, parseJson, saveStored } from "./persist";
  import { looseView } from "./looseView.svelte";
  import { isGridDivision } from "./tuplet";
  import { SNAP_GRIDS, type SnapOptions, type SnapPlan, type SnapWhat, type SwingRatio } from "./snapGrid";

  interface Props {
    /** 고른 음 수 */
    picked: number;
    /** 맞춰 보면 어떻게 되는지 (곡은 바꾸지 않는다). unwritable: 게임에 쓸 수 없는 길이가 새로 생겨 넣을 수 없음, outside: 생기지만 게임 밖 길이로 받아들임 (실험실) */
    check: (options: SnapOptions) => SnapPlan & { readonly unwritable: boolean; readonly outside: boolean };
    onapply: (options: SnapOptions) => void;
    onclose: () => void;
    /** 곡 프로필의 길이 한도 */
    limit: LengthLimit;
    /** 실험실이 켜져 있으면 박마다 고르기·기준·연주 시각으로 되돌리기를 보인다 (beatGrid) */
    labsOn?: boolean;
    /** 고른 음 가운데 연주 시각이 있는 음 수 */
    played?: number;
    /** 고를 수 있는 격자의 한도: 칸 하나가 이 안의 한 토막인 격자만 보인다. 게임 밖 길이를 허용하면(실험실) limit보다 잘다 */
    gridLimit?: LengthLimit;
  }

  let { picked, check, onapply, onclose, limit, gridLimit = limit, labsOn = false, played = 0 }: Props = $props();
  /** 격자 고르기의 "박마다 고르기" 값 */
  const BEAT = 0;
  const grids = $derived(SNAP_GRIDS.filter((g) => isGridDivision(g.d, gridLimit)));

  const KEY = "mmlce.noteSnap";
  const STRENGTHS = [25, 50, 75, 100] as const;
  interface Saved {
    /** 0 = 박마다 고르기 (실험실) */
    grid: number;
    what: SnapWhat;
    basis: "now" | "played";
    strength: (typeof STRENGTHS)[number];
    swing: "" | "8" | "16";
    ratio: SwingRatio;
    /** 스윙을 켜기 전의 "맞출 것". 스윙을 끄면 이 값으로 돌아간다 */
    before: SnapWhat;
  }
  const WHATS: readonly SnapWhat[] = ["move", "start", "end", "both"];
  const parse = (raw: unknown): Saved => {
    const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const swing = v.swing === "8" || v.swing === "16" ? v.swing : "";
    const what = WHATS.find((w) => w === v.what) ?? "move";
    // 통째로 옮기기 + 스윙은 음이 겹쳐 사라진다: 저장된 설정이 그러면 시작과 끝 따로로 연다
    const heal = swing !== "" && what === "move";
    return {
      grid: SNAP_GRIDS.some((g) => g.d === v.grid && isGridDivision(g.d, gridLimit)) || (labsOn && v.grid === BEAT) ? (v.grid as number) : 16,
      what: heal ? "both" : what,
      basis: labsOn && played > 0 && v.basis === "played" ? "played" : "now",
      strength: STRENGTHS.includes(v.strength as never) ? (v.strength as Saved["strength"]) : 100,
      swing,
      ratio: v.ratio === "3:1" || v.ratio === "3:2" ? v.ratio : "2:1",
      before: WHATS.find((w) => w === v.before) ?? (swing ? "move" : what),
    };
  };

  let dialog: HTMLDialogElement;
  let form = $state<Saved>(loadStored(KEY, (raw) => parse(parseJson(raw))));
  const beat = $derived(labsOn && form.grid === BEAT);
  /** 스윙을 켜면 시작과 끝을 따로 맞추고, 끄면 켜기 전 값으로 돌아간다. 켠 채 다른 값을 고르는 것은 막지 않는다 */
  function setSwing(swing: Saved["swing"]) {
    if (swing && !form.swing) form = { ...form, swing, before: form.what, what: "both" };
    else if (!swing && form.swing) form = { ...form, swing, what: form.before };
    else form = { ...form, swing };
  }
  /** 쌍 이름. 2:1이면 되는 길이를 붙인다: 8분 쌍 (6-12) */
  const unitName = (n: 8 | 16) => (form.ratio === "2:1" ? t("ui.snapSwingUnitAs", { n, long: (n * 3) / 4, short: (n * 3) / 2 }) : t("ui.snapSwingUnit", { n }));
  /** 스윙 펴기 (기본 끔, 창을 열 때마다 끔) */
  let straighten = $state(false);
  const options = $derived<SnapOptions>({
    grid: rat(1, beat ? 16 : form.grid),
    what: form.what,
    strength: beat ? 100 : form.strength,
    ...(form.swing && !beat ? { swing: { unit: Number(form.swing) as 8 | 16, ratio: form.ratio } } : {}),
    ...(beat ? { beat: true } : {}),
    ...(labsOn && straighten && !(form.swing && !beat) ? { straighten: true } : {}),
    ...(labsOn && played > 0 && form.basis === "played" ? { basis: "played" as const } : {}),
  });
  const plan = $derived(check(options));
  /** 연주 시각으로 되돌리기 미리 보기 (연주 시각이 있는 음을 골랐을 때만) */
  const restorePlan = $derived(labsOn && played > 0 ? check({ ...options, restore: limit }) : undefined);

  $effect(() => {
    dialog.showModal();
  });

  function apply() {
    if (plan.moved === 0 || plan.unwritable) return;
    saveStored(KEY, JSON.stringify(form));
    onapply(options);
    dialog.close();
  }

  function restore() {
    if (!restorePlan || restorePlan.moved === 0 || restorePlan.unwritable) return;
    saveStored(KEY, JSON.stringify(form));
    onapply({ ...options, restore: limit });
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.snapNotes")}</h2>
  <p class="muted">{t("ui.snapNotesHelp", { count: picked })}</p>
  <div class="grid">
    <span>{t("ui.snapGrid")}</span>
    <select bind:value={form.grid} disabled={!!form.swing && !beat} data-testid="snap-grid">
      {#each grids as g (g.d)}<option value={g.d}>{g.d % 3 === 0 ? t("ui.snapGridTriplet", { n: g.d }) : t("ui.midiGridNote", { n: g.d })}{looseView.outside(g.d) ? ` · ${t("ui.looseOutside")}` : ""}</option>{/each}
      {#if labsOn}<option value={BEAT} title={t("ui.midiGridBeatHelp")}>{t("ui.midiGridBeat")}</option>{/if}
    </select>

    <span>{t("ui.snapWhat")}</span>
    <select bind:value={form.what} data-testid="snap-what">
      <option value="move">{t("ui.snapWhatMove")}</option>
      <option value="start">{t("ui.snapWhatStart")}</option>
      <option value="end">{t("ui.snapWhatEnd")}</option>
      <option value="both">{t("ui.snapWhatBoth")}</option>
    </select>

    {#if labsOn}
      <span>{t("ui.snapBasis")}</span>
      <span class="row" title={t("ui.snapBasisHelp")}>
        <label><input type="radio" name="snap-basis" value="now" bind:group={form.basis} /> {t("ui.snapBasisNow")}</label>
        <label><input type="radio" name="snap-basis" value="played" bind:group={form.basis} disabled={played === 0} data-testid="snap-basis-played" /> {t("ui.snapBasisPlayed", { count: played })}</label>
      </span>
    {/if}

    <span>{t("ui.snapStrength")}</span>
    <span class="row">
      {#each STRENGTHS as s (s)}<label><input type="radio" name="snap-strength" value={s} bind:group={form.strength} disabled={beat} /> {s}%</label>{/each}
    </span>

    <span>{t("ui.snapSwing")}</span>
    <span class="row">
      <select bind:value={() => form.swing, setSwing} disabled={beat} aria-label={t("ui.snapSwing")} data-testid="snap-swing">
        <option value="">{t("ui.snapSwingOff")}</option>
        <option value="8">{unitName(8)}</option>
        <option value="16">{unitName(16)}</option>
      </select>
      <select bind:value={form.ratio} disabled={!form.swing} aria-label={t("ui.snapSwingRatio")} data-testid="snap-swing-ratio">
        <option value="2:1">{t("ui.snapSwing21")}</option>
        <option value="3:1">{t("ui.snapSwing31")}</option>
        <option value="3:2">{t("ui.snapSwing32")}</option>
      </select>
    </span>
  </div>
  {#if labsOn}
    <label class="straighten" title={t("ui.snapStraightenHelp")}>
      <input type="checkbox" bind:checked={straighten} disabled={!!form.swing && !beat} data-testid="snap-straighten" />
      {t("ui.snapStraighten")}
    </label>
    {#if straighten}<p class="muted">{t("ui.snapStraightenNote")}</p>{/if}
  {/if}
  {#if form.strength !== 100}<p class="muted">{t("ui.snapStrengthHelp")}</p>{/if}
  <p class="muted">{t("ui.snapPreview", { moved: plan.moved, ms: plan.maxShiftMs })}</p>
  {#if plan.kept > 0}<p class="muted" data-testid="snap-kept">{t("ui.snapKept", { count: plan.kept })}</p>{/if}
  {#if plan.pushed > 0}<p class="muted">{t("ui.snapPushed", { count: plan.pushed })}</p>{/if}
  {#if plan.cut + plan.removed + plan.collided > 0}<p class="msg-warn">{t("ui.snapLoss", { cut: plan.cut + plan.collided, removed: plan.removed })}</p>{/if}
  {#if plan.unwritable}<p class="msg-warn">{t("ui.snapUnwritable")}</p>{/if}
  {#if plan.outside}<p class="muted">{t("ui.snapOutside")}</p>{/if}
  {#if restorePlan}
    <section class="restore">
      <p class="muted">{t("ui.snapRestoreHelp")}</p>
      <p class="muted" data-testid="snap-restore-preview">{t("ui.snapPreview", { moved: restorePlan.moved, ms: restorePlan.maxShiftMs })}</p>
      {#if restorePlan.unwritable}<p class="msg-warn">{t("ui.snapUnwritable")}</p>{/if}
      {#if restorePlan.outside}<p class="muted">{t("ui.snapOutside")}</p>{/if}
      <button data-testid="snap-restore" disabled={restorePlan.moved === 0 || restorePlan.unwritable} onclick={restore}>{t("ui.snapRestore")}</button>
    </section>
  {/if}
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
  .straighten {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .restore {
    border-top: 1px solid var(--border, #8884);
    margin-top: 0.6rem;
    padding-top: 0.4rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
  }
</style>
