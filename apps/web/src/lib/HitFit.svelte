<script lang="ts">
  import { HIT_LENGTHS, type HitLength, type HitLengthSizes, type TrimHits } from "@mmlce/mml";
  import { t } from "./i18n.svelte";

  /** 타악기 트랙 맞추기: 음 길이 늘이기와 함께 빼는 음 묶음 (곡 전체 계획의 타악기 줄, 글자 수 조정하기) */
  interface Props {
    longer: HitLength;
    onlonger: (longer: HitLength) => void;
    /** 넘친 트랙마다 음 길이를 늘였을 때 글자 수 */
    lengths: readonly HitLengthSizes[];
    hits: readonly TrimHits[];
    onkeep: (key: string, keep: boolean) => void;
    name: (trackId: string) => string;
  }
  let { longer, onlonger, lengths, hits, onkeep, name }: Props = $props();

  const LABEL = { none: "ui.fitPlanLongerNone", "16": "ui.fitPlanLonger16", "8": "ui.fitPlanLonger8", "4": "ui.fitPlanLonger4" } as const satisfies Record<HitLength, string>;
  /** 넘친 트랙이 모두 한도에 들어가는 가장 짧은 길이. 스스로 켜지 않고 제안만 한다 */
  const enough = $derived(lengths.length > 0 ? HIT_LENGTHS.find((l) => lengths.every((x) => x.chars[l] <= x.limit)) : undefined);
  const suggest = $derived(enough && enough !== "none" && HIT_LENGTHS.indexOf(longer) < HIT_LENGTHS.indexOf(enough) ? enough : undefined);
  const PAGE = 6;
  let all = $state(false);
  const many = $derived(new Set(hits.map((h) => h.trackId)).size > 1);

  function place(h: TrimHits): string {
    const { n, d } = h.part;
    if (n === 0) return t("ui.hitOnBeat", { beat: h.beat });
    if (n * 2 === d) return t("ui.hitHalf", { beat: h.beat });
    return t("ui.hitPart", { beat: h.beat, n, d });
  }
  const tags = (h: TrimHits) => [h.accent && t("ui.hitAccent"), h.fill && t("ui.hitFill"), h.doubled && t("ui.hitDoubled")].filter((x) => x !== false).join(", ");
</script>

<div class="hit-fit">
  <label class="row">
    {t("ui.fitPlanLonger")}
    <select value={longer} onchange={(e) => onlonger(e.currentTarget.value as HitLength)}>
      {#each HIT_LENGTHS as l (l)}<option value={l}>{t(LABEL[l])}</option>{/each}
    </select>
  </label>
  <p class="muted small">{t("ui.fitPlanLongerHelp")}</p>
  {#if suggest}
    <p class="small hint">
      {t("ui.fitPlanLongerHint", { level: t(LABEL[suggest]), chars: Math.max(...lengths.map((x) => x.chars[suggest])) })}
      <button class="small" onclick={() => onlonger(suggest)}>{t("ui.fitPlanLongerUse")}</button>
    </p>
  {/if}
  {#if hits.length > 0}
    <div class="small"><strong>{t("ui.hitGroups")}</strong> <span class="muted">{t("ui.hitGroupsHelp")}</span></div>
    <ul>
      {#each all ? hits : hits.slice(0, PAGE) as h (`${h.trackId}|${h.key}`)}
        <li>
          <label class="small">
            <input type="checkbox" checked={!h.kept} onchange={(e) => onkeep(h.key, !e.currentTarget.checked)} />
            {#if many}{name(h.trackId)} ·{/if}
            {place(h)}{#if tags(h)}{" "}({tags(h)}){/if}
            <span class="muted">{h.kept ? t("ui.hitKept", { count: h.notes }) : t("ui.hitCount", { count: h.dropped, chars: h.saved })}</span>
          </label>
        </li>
      {/each}
    </ul>
    {#if !all && hits.length > PAGE}<button class="small" onclick={() => (all = true)}>{t("ui.hitMore", { count: hits.length - PAGE })}</button>{/if}
  {/if}
</div>

<style>
  .hit-fit {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  p,
  ul {
    margin: 0;
    padding: 0;
  }
  ul {
    list-style: none;
  }
  .small {
    font-size: var(--size-label);
  }
</style>
