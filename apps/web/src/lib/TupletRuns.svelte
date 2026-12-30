<script lang="ts">
  import { add, barBeatAt, positionToSeconds, toFloat, type Song } from "@mmlce/core";
  import { OFFGRID_CLEAN, type TupletChoices, type TupletKind, type TupletPlan, type TupletRun } from "@mmlce/mml";
  import { tick } from "svelte";
  import { t } from "./i18n.svelte";

  /**
   * 되살릴 잇단음 묶음 고르기. 옮기기 창의 "길이"와 잇단음 되살리기 창이 함께 쓴다. 찾기와 세기는 planTuplets가 하고 여기는 보이기만 한다.
   * 종류마다 한 번에, 펼치면 묶음마다 선택한다
   */
  interface Props {
    song: Song;
    plan: TupletPlan;
    choose: TupletChoices;
    onchoose: (choose: TupletChoices) => void;
    trackLabel: (id: string) => string;
  }
  let { song, plan, choose, onchoose, trackLabel }: Props = $props();

  const KINDS: readonly TupletKind[] = ["fit", "rest", "tight", "stuck"];
  const rows = $derived(
    KINDS.map((kind) => ({ kind, runs: plan.runs.filter((r) => r.kind === kind) })).filter((r) => r.runs.length > 0),
  );
  const restored = $derived(plan.runs.filter((r) => r.restored).length);
  /** 되살리기로 했지만 뒤 쉼표가 모자라 두는 묶음 */
  const crowded = $derived(plan.runs.filter((r) => r.can && !r.restored && choose[r.id]).length);
  const stuck = $derived(plan.runs.filter((r) => r.kind === "stuck" && !r.restored).length);
  const shift = $derived.by(() => {
    if (!plan.maxShift) return undefined;
    const { by, at } = plan.maxShift;
    const ms = (positionToSeconds(song.tempo, add(at, by)) - positionToSeconds(song.tempo, at)) * 1000;
    return { ticks: Math.round(toFloat(by) * OFFGRID_CLEAN * 10) / 10, ms: Math.round(ms) };
  });

  /** 펼친 목록에 처음 보이는 수 */
  const SHOWN = 20;
  let all = $state<ReadonlySet<TupletKind>>(new Set());

  /** 고른 대로 되살리지 못하면(쉼표가 모자람) 확인란이 눌린 채 남지 않게 계획의 결과로 다시 맞춘다 */
  async function set(box: HTMLInputElement, runs: readonly TupletRun[], on: boolean) {
    onchoose({ ...choose, ...Object.fromEntries(runs.filter((r) => r.can).map((r) => [r.id, on])) });
    const ids = new Set(runs.map((r) => r.id));
    await tick();
    box.checked = plan.runs.some((r) => ids.has(r.id) && r.restored);
  }
  function describe(r: TupletRun): string {
    const at = barBeatAt(song.timeSig, r.start);
    const place = `${trackLabel(r.trackId)} · ${t("ui.checkPlace", { bar: at.bar, beat: at.beat })}`;
    const what = r.division > 0 ? t("ui.tupletRun", { division: r.division, count: r.noteIds.length }) : t("ui.tupletRunMixed", { count: r.noteIds.length });
    const push = !r.can ? t("ui.tupletNoRoom") : r.pushes > 0 ? t("ui.tupletPushes", { count: r.pushes }) : "";
    return [place, what, push, r.apart ? t("ui.tupletApart") : ""].filter(Boolean).join(" · ");
  }
</script>

{#each rows as { kind, runs } (kind)}
  {@const can = runs.filter((r) => r.can)}
  {@const on = runs.filter((r) => r.restored).length}
  <div class="kind" data-kind={kind}>
    <label>
      <input type="checkbox" checked={on > 0} indeterminate={on > 0 && on < can.length} disabled={can.length === 0} onchange={(e) => set(e.currentTarget, runs, on < can.length)} />
      <span>{t(`ui.tupletKind.${kind}`, { count: runs.length })}</span>
    </label>
    <p class="muted small">{t(`ui.tupletKindHelp.${kind}`)}</p>
    <details>
      <summary class="small">{t("ui.tupletEach")}</summary>
      <ul>
        {#each all.has(kind) ? runs : runs.slice(0, SHOWN) as r (r.id)}
          <li>
            <label><input type="checkbox" checked={r.restored} disabled={!r.can} onchange={(e) => set(e.currentTarget, [r], !r.restored)} /><span>{describe(r)}</span></label>
          </li>
        {/each}
      </ul>
      {#if runs.length > SHOWN && !all.has(kind)}
        <button class="small" onclick={() => (all = new Set([...all, kind]))}>{t("ui.checkMore", { count: runs.length - SHOWN })}</button>
      {/if}
    </details>
  </div>
{/each}
<p class="result" role="status">
  {t("ui.tupletResult", { runs: restored, moved: plan.moved })}
  {#if shift}{t("ui.tupletShift", { pushed: plan.pushed, ticks: shift.ticks, ms: shift.ms })}{/if}
</p>
{#if crowded > 0}<p class="msg-warn">{t("ui.tupletCrowded", { count: crowded })}</p>{/if}
{#if stuck > 0}<p class="msg-warn">{t("ui.tupletStuck", { count: stuck })}</p>{/if}

<style>
  .kind {
    padding: var(--space-4) 0;
    border-top: 1px solid var(--line-faint);
  }
  label {
    display: flex;
    align-items: baseline;
    gap: var(--space-4);
  }
  p {
    margin: var(--space-2) 0 0;
  }
  .small {
    font-size: var(--size-caption);
  }
  summary {
    cursor: pointer;
    margin-top: var(--space-2);
  }
  ul {
    list-style: none;
    margin: var(--space-2) 0 0;
    padding: 0 0 0 1.2em;
    max-height: 12em;
    overflow: auto;
    font-size: var(--size-label);
  }
  .result {
    font-variant-numeric: tabular-nums;
  }
</style>
