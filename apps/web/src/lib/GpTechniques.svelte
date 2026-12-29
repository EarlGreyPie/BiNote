<script lang="ts">
  import { GP_CONVERTS, type GpConvert, type GpTechniqueResult } from "@mmlce/midi";
  import type { MessageKey } from "@mmlce/i18n";
  import type { GpCounts } from "./gpImport";
  import { t } from "./i18n.svelte";

  /** 가져오기 창의 주법 표: 주법마다 개수와 옮기는 방법, 옮기지 못한 수 */
  interface Props {
    /** 가져오는 트랙에 적힌 주법 */
    counts: GpCounts;
    /** 옮기고 남은 주법 */
    left: GpCounts;
    result: GpTechniqueResult | undefined;
    /** 옮기지 않기로 고른 주법 */
    off: readonly GpConvert[];
    memos: boolean;
  }
  let { counts, left, result, off = $bindable(), memos = $bindable() }: Props = $props();

  const HOW: Record<GpConvert, MessageKey> = {
    bend: "ui.gpHowBend",
    slide: "ui.gpHowSlide",
    hammer: "ui.gpHowTie",
    harmonic: "ui.gpHowHarmonic",
    palmMute: "ui.gpHowGate",
    staccato: "ui.gpHowGate",
    ghost: "ui.gpHowGhost",
    grace: "ui.gpHowGrace",
    trill: "ui.gpHowTrill",
    tremolo: "ui.gpHowTremolo",
    accent: "ui.gpHowAccent",
  };
  const total = $derived(new Map(counts.kinds));
  const rest = $derived(new Map(left.kinds));
  const rows = $derived(GP_CONVERTS.filter((k) => total.has(k)));
  const never = $derived(counts.kinds.filter(([k]) => !(GP_CONVERTS as readonly string[]).includes(k)));
  const name = (kind: string) => t(`ui.gpMark.${kind}` as MessageKey);
  function choose(kind: GpConvert, on: boolean) {
    off = on ? off.filter((k) => k !== kind) : [...off, kind];
  }
</script>

<section data-testid="gp-techniques">
  <h3>{t("ui.gpTechniques")}</h3>
  <table>
    <thead>
      <tr><th>{t("ui.gpTechnique")}</th><th>{t("ui.gpTechniqueCount")}</th><th>{t("ui.gpTechniqueHow")}</th><th></th></tr>
    </thead>
    <tbody>
      {#each rows as kind (kind)}
        {@const missed = rest.get(kind) ?? 0}
        <tr>
          <td>{name(kind)}</td>
          <td>{total.get(kind)}</td>
          <td>
            <select aria-label={t("ui.gpTechniqueHowName", { name: name(kind) })} value={off.includes(kind) ? "off" : "on"} onchange={(e) => choose(kind, e.currentTarget.value === "on")}>
              <option value="on">{t(HOW[kind])}</option>
              <option value="off">{t("ui.gpHowOff")}</option>
            </select>
          </td>
          <td class="muted">
            {#if !off.includes(kind) && missed > 0}
              {t("ui.gpTechniqueMissed", { count: missed })}{#if kind === "bend" && result && result.narrowBends > 0}{" "}{t("ui.gpNarrowBends", { count: result.narrowBends })}{/if}
            {/if}
          </td>
        </tr>
      {/each}
      {#each never as [kind, count] (kind)}
        <tr><td>{name(kind)}</td><td>{count}</td><td class="muted">{t("ui.gpHowNever")}</td><td></td></tr>
      {/each}
    </tbody>
  </table>
  <p class="foot">
    {#if result && result.placed.size > 0}<span class="muted">{t("ui.gpTechniqueRecords")}</span>{/if}
    {#if result && result.zoneCrossings > 0}<span class="warn">{t("ui.gpZoneCrossings", { count: result.zoneCrossings })}</span>{/if}
    {#if result && result.sampleCut > 0}<span class="warn">{t("ui.slideSampleCut", { n: result.sampleCut })}</span>{/if}
    {#if left.total > 0}
      <label data-testid="gp-left"><input type="checkbox" bind:checked={memos} data-testid="gp-memos" /> {t("ui.gpMemos", { count: left.total })}</label>
    {/if}
  </p>
</section>

<style>
  h3 {
    margin: 12px 0 4px;
    font-size: var(--size-body);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--size-body);
  }
  th {
    text-align: left;
    font-weight: 600;
    padding: 4px 8px 4px 0;
    border-bottom: 1px solid var(--line);
  }
  td {
    padding: 3px 8px 3px 0;
    vertical-align: middle;
  }
  th {
    white-space: nowrap;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 14px;
    margin: 6px 0 0;
  }
  .warn {
    color: var(--danger);
  }
</style>
