<script lang="ts">
  import { barBeatAt, type Rat, type Song } from "@mmlce/core";
  import type { VoicePlace, VoiceShift, VoiceShiftPlan, VoiceShiftUnit } from "@mmlce/mml";
  import type { MessageKey } from "@mmlce/i18n";
  import { t } from "./i18n.svelte";
  import PlanFaults from "./PlanFaults.svelte";

  /**
   * 연주 누락음 고치기 창의 “주선율 먼저 시작” (틱밀기, voice-shift.ts). 처음에는 꺼져 있고, 켜면 무엇이 얼마나 밀리는지와 셈으로 달라지는 것만 보인다.
   * 얼마나 먼저 시작해야 하는지는 실측 전이라 효과가 있다고 적지 않는다
   */
  interface Props {
    song: Song;
    on: boolean;
    unit: VoiceShiftUnit;
    /** 마디를 정했으면 트랙 전체는 밀 수 없다 */
    ranged: boolean;
    noMelody: boolean;
    /** 지금 고른 것으로 센 계획 (세는 중이면 없음) */
    plan: VoiceShiftPlan | undefined;
    /** 표시만(0단계)일 때 여기서 바로 민다. 다른 단계에서는 고치기 버튼이 함께 민다 */
    onapply?: (() => void) | undefined;
    ongo: (place: VoicePlace) => void;
    onlisten: (target: Song, place: VoicePlace) => void;
  }
  let { song, on = $bindable(), unit = $bindable(), ranged, noMelody, plan, onapply, ongo, onlisten }: Props = $props();

  const UNITS = ["phrase", "track"] as const;
  const SKIPS = ["rest", "limit", "useless", "blocked"] as const;
  const SHOWN = 20;
  let showAll = $state(false);
  const names = $derived(new Map(song.tracks.map((tr) => [tr.id, tr.name])));
  const notes = $derived(plan?.shifts.reduce((n, s) => n + s.noteIds.length, 0) ?? 0);
  const skipped = $derived(plan ? SKIPS.filter((k) => plan.skipped[k] > 0).map((k) => t(`ui.voiceShiftSkip_${k}` as MessageKey, { n: plan.skipped[k] })) : []);
  const barOf = (at: Rat) => barBeatAt(song.timeSig, at).bar;
  const rowText = (s: VoiceShift) => t("ui.voiceShiftRow", { from: barOf(s.from), to: barOf(s.last), names: s.trackIds.map((id) => names.get(id) ?? "").join(", "), ms: s.ms });
</script>

<details>
  <summary>{t("ui.voiceShift")} <span class="pending" title={t("ui.voiceShiftPending")}>{t("ui.pendingTag")}</span></summary>
  <p class="muted">{t("ui.voiceShiftHelp")}</p>
  <label><input type="checkbox" bind:checked={on} disabled={noMelody} /> {t("ui.voiceShiftOn")}</label>
  {#if on && !noMelody}
    <div class="row">
      <span id="voice-shift-unit">{t("ui.voiceShiftUnit")}</span>
      <span class="seg" role="group" aria-labelledby="voice-shift-unit">
        {#each UNITS as k (k)}
          <button class:on={unit === k} aria-pressed={unit === k} disabled={k === "track" && ranged} onclick={() => (unit = k)}>{t(`ui.voiceShiftUnit_${k}` as MessageKey)}</button>
        {/each}
      </span>
    </div>
    <p class="muted">{t(`ui.voiceShiftUnit_${unit}Help` as MessageKey)}</p>
    <div aria-live="polite">
      {#if !plan}
        <p class="muted">{t("ui.voiceFixCounting")}</p>
      {:else}
        <PlanFaults faults={plan.faults} />
        {#if plan.shifts.length > 0}
          <p><strong>{t("ui.voiceShiftCount", { n: notes })}</strong></p>
          <p>{t("ui.voiceShiftRisk", { from: plan.risk.before.melody, to: plan.risk.after.melody, sFrom: plan.risk.before.support, sTo: plan.risk.after.support })}</p>
          <p>{t("ui.voiceShiftChars", { before: plan.chars.before.toLocaleString(), after: plan.chars.after.toLocaleString() })}</p>
          {#if plan.apart > 0}<p class="muted">{t("ui.voiceShiftApart", { n: plan.apart })}</p>{/if}
        {:else}
          <p>{t("ui.voiceShiftNone")}</p>
        {/if}
        {#if skipped.length > 0}<p class="muted">{t("ui.voiceShiftSkipped", { list: skipped.join(" · ") })}</p>{/if}
        <ul>
          {#each showAll ? plan.shifts : plan.shifts.slice(0, SHOWN) as s (s.noteIds[0])}
            {@const place = s.places[0]!}
            <li>
              <span class="line">{rowText(s)}</span>
              <button class="small" onclick={() => ongo(place)}>{t("ui.offgridGo")}</button>
              <span class="listen" role="group" aria-label={t("ui.voiceFixListen")} title={t("ui.voiceFixListenHelp")}>
                {t("ui.voiceFixListen")}
                <button class="small" onclick={() => onlisten(plan.before, place)}>{t("ui.voiceShiftBefore")}</button>
                <button class="small" onclick={() => onlisten(plan.after, place)}>{t("ui.voiceShiftAfter")}</button>
              </span>
            </li>
          {/each}
        </ul>
        {#if plan.shifts.length > SHOWN && !showAll}<button class="small" onclick={() => (showAll = true)}>{t("ui.checkMore", { count: plan.shifts.length - SHOWN })}</button>{/if}
        {#if onapply}<button disabled={plan.shifts.length === 0 || !!plan.faults} onclick={onapply}>{t("ui.voiceShiftApply", { n: notes })}</button>{/if}
      {/if}
    </div>
  {/if}
</details>

<style>
  details {
    margin: 4px 0;
  }
  summary {
    cursor: pointer;
  }
  p {
    margin: 4px 0;
    font-size: var(--size-label);
  }
  .pending {
    margin-left: 6px;
    padding: 0 5px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    font-size: var(--size-label);
    color: var(--muted);
    cursor: help;
  }
  label,
  .row,
  .listen,
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin: 4px 0;
  }
  .listen {
    margin: 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 4px 0;
    border-top: 1px solid var(--line);
  }
  .line {
    flex-basis: 100%;
  }
</style>
