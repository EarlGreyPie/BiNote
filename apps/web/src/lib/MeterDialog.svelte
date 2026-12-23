<script lang="ts" module>
  /** 못갖춘마디 길이: unit분음표 beats개 */
  export interface PickupChoice {
    readonly beats: number;
    readonly unit: number;
  }
</script>

<script lang="ts">
  import { METER_UNITS, rat, cmp, meterGrid } from "@mmlce/core";
  import { t } from "./i18n.svelte";

  /**
   * 박자 바꾸기 작은 창. 커서가 있으면 커서가 든 마디부터, 없으면 곡 처음부터 바뀐다.
   * showPickup이면 "못갖춘마디로 시작" 칸이 생긴다 (곡 처음의 짧은 0번 마디, 본 박자는 곡 처음 박자)
   */
  interface Props {
    beats: number;
    unit: number;
    /** 곡 처음 본 박자 (못갖춘마디가 한 마디보다 짧은지 볼 때 쓴다) */
    mainBeats?: number;
    mainUnit?: number;
    /** 지금 못갖춘마디 (없으면 undefined) */
    pickup?: PickupChoice | undefined;
    showPickup?: boolean;
    /** 이 창이 바꾸는 박자가 곡 처음 본 박자인지 (그러면 못갖춘마디 길이를 창에 적은 박자로 견준다) */
    atStart?: boolean;
    /** 바뀌기 시작하는 마디 번호 (창 머리에 "N마디부터"로 보인다) */
    fromBar?: number | undefined;
    onapply: (beats: number, unit: number, pickup: PickupChoice | undefined) => void;
    onclose: () => void;
  }

  let { beats: initialBeats, unit: initialUnit, mainBeats = initialBeats, mainUnit = initialUnit, pickup: initialPickup, showPickup = false, atStart = false, fromBar, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let beats = $state(initialBeats);
  // svelte-ignore state_referenced_locally
  let unit = $state(initialUnit);
  // svelte-ignore state_referenced_locally
  let pickupOn = $state(initialPickup !== undefined);
  // svelte-ignore state_referenced_locally
  let pickupBeats = $state(initialPickup?.beats ?? 1);
  // svelte-ignore state_referenced_locally
  let pickupUnit = $state(initialPickup?.unit ?? initialUnit);
  $effect(() => {
    dialog.showModal();
  });

  /** 정수 1-32인지 (숫자 칸을 비우거나 소수를 적는 동안에는 아니다) */
  const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 32;
  /**
   * 못갖춘마디가 본 박자 한 마디보다 짧은지. 창이 곡 처음 본 박자를 바꾸면 창에 적은 박자로 본다.
   * 숫자 칸이 덜 찼으면 셈하지 않고 틀린 것으로 본다 (meterGrid에 NaN을 넘기지 않는다)
   */
  const pickupValid = $derived.by(() => {
    if (!pickupOn) return true;
    const main = atStart ? { beats, unit } : { beats: mainBeats, unit: mainUnit };
    if (!count(pickupBeats) || !whole(main.beats)) return false;
    return cmp(rat(pickupBeats, pickupUnit), meterGrid(main).measure) < 0;
  });
  const meterValid = $derived(whole(beats));
  /**
   * 못갖춘마디 개수: 1 이상 정수. 베이직 스크립터 MIDI로 생긴 못갖춘마디는 59/64처럼 32를 넘고 분모도 METER_UNITS 밖일 수 있어
   * 개수 위한도는 넉넉히, 분모는 지금 못갖춘마디 분모를 목록에 더한다 (고치지 않고 [바꾸기]를 눌러도 그대로 남게)
   */
  const count = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 1024;
  // svelte-ignore state_referenced_locally
  const pickupUnits = [...new Set([...METER_UNITS, ...(initialPickup ? [initialPickup.unit] : [])])].sort((a, b) => a - b);

  function apply() {
    if (!pickupValid || !meterValid) return;
    onapply(beats, unit, pickupOn ? { beats: pickupBeats, unit: pickupUnit } : undefined);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.meterChange")}</h2>
  {#if fromBar !== undefined}<p class="from" data-testid="meter-from">{t("ui.meterFromBar", { bar: fromBar })}</p>{/if}
  <p class="muted">{t("ui.meterHelp")}</p>
  <div class="row">
    <input class="num" type="number" min="1" max="32" bind:value={beats} />
    /
    <select bind:value={unit}>
      {#each METER_UNITS as u (u)}<option value={u}>{u}</option>{/each}
    </select>
  </div>
  {#if showPickup}
    <fieldset class="pickup" data-guide="meter.pickup">
      <label class="check"><input type="checkbox" bind:checked={pickupOn} /> {t("ui.pickupStart")}</label>
      {#if pickupOn}
        <div class="row">
          <span>{t("ui.pickupLength")}</span>
          <input class="num" type="number" min="1" max="1024" bind:value={pickupBeats} aria-label={t("ui.pickupLength")} />
          ×
          <select bind:value={pickupUnit} aria-label={t("ui.pickupLength")}>
            {#each pickupUnits as u (u)}<option value={u}>{t("ui.pickupNotes", { unit: u })}</option>{/each}
          </select>
        </div>
        {#if !pickupValid && count(pickupBeats) && whole(atStart ? beats : mainBeats)}<p class="warn">{t("ui.pickupTooLong")}</p>{/if}
      {/if}
      <p class="muted">{t("ui.pickupHelp")}</p>
    </fieldset>
  {/if}
  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" onclick={apply} disabled={!pickupValid || !meterValid}>{t("ui.meterApply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(360px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 4px;
  }
  .from {
    margin: 0 0 4px;
    font-weight: 600;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .pickup {
    margin: 12px 0 0;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pickup p {
    margin: 0;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .warn {
    color: var(--warn, var(--state-stale));
  }
</style>
