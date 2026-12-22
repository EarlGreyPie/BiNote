<script lang="ts">
  import type { Note } from "@mmlce/core";
  import { pitchLabel, type BarView, type MergeListenMode } from "./chordTools";
  import { t } from "./i18n.svelte";

  /**
   * 병합 칸 마디 그림 (1.1 mergeListen, 보기 전용). 지금 듣는 마디를 작은 피아노롤로 그린다:
   * 묶음 트랙 음은 트랙 색, 빠지는 음은 빨간 테와 빗금, 끝이 줄어드는 음은 사라지는 끝부분만 빗금, 다른 트랙으로 옮겨 가는 음은 받는 트랙 색 테.
   * 듣는 소리에 따라 들리지 않는 음을 흐리게 하고(병합 후: 빠지는 음, 빠지는 음만·강조: 나머지), 듣는 동안 재생선을 그린다.
   * 빠지는 음을 누르면 목록의 그 줄을 알린다 (onpick). 곡은 바꾸지 않는다
   */
  interface Props {
    view: BarView;
    /** 마디 이름 ("13마디") */
    title: string;
    mode: MergeListenMode | undefined;
    /** 재생선 자리 (0~1). 듣지 않으면 없음 */
    head?: number | undefined;
    color: (trackId: string) => string;
    onpick?: (note: Note) => void;
  }
  let { view, title, mode, head, color, onpick }: Props = $props();

  const H = 120;
  const rows = $derived(Math.max(1, view.high - view.low + 1));
  const rowH = $derived(H / rows);
  const y = (pitch: number) => (view.high - pitch) * rowH;
  const dim = (kind: "own" | "dropped" | "moved") => (mode === "after" ? kind === "dropped" : mode === "dropped" || mode === "focus" ? kind !== "dropped" : false);
</script>

<div class="bar-view" role="group" aria-label={t("ui.mergeBarView", { bar: title })}>
  <span class="caption">{t("ui.mergeBarView", { bar: title })}</span>
  <div class="names" aria-hidden="true">
    {#each view.labels as p (p)}
      <span style:top={`${((y(p) + rowH / 2) / H) * 100}%`}>{pitchLabel(p)}</span>
    {/each}
  </div>
  <svg viewBox="0 0 1000 {H}" preserveAspectRatio="none" role="img" aria-label={title}>
    <defs>
      <pattern id="merge-bar-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" class="hatch" />
      </pattern>
    </defs>
    <rect x="0" y="0" width="1000" height={H} class="bg" />
    {#each view.lines as l, i (i)}
      <line x1={l.x * 1000} x2={l.x * 1000} y1="0" y2={H} class:measure={l.measure} class="grid" vector-effect="non-scaling-stroke" />
    {/each}
    {#each view.notes as n, i (i)}
      {@const w = Math.max(4, (n.x1 - n.x0) * 1000 - 2)}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <g opacity={dim(n.kind) ? 0.22 : 1} class:pick={n.kind === "dropped" && !!onpick} onclick={() => n.kind === "dropped" && onpick?.(n.note)}>
        <rect x={n.x0 * 1000 + 1} y={y(n.pitch) + 0.5} width={w} height={Math.max(2, rowH - 1)} fill={color(n.trackId)} opacity={n.note.vol > 0 ? 0.9 : 0.35} stroke={color(n.trackId)} stroke-width="1" vector-effect="non-scaling-stroke" class="note" />
        {#if n.cut !== undefined && n.cut < n.x1}
          <rect x={n.cut * 1000 + 1} y={y(n.pitch) + 0.5} width={Math.max(3, (n.x1 - n.cut) * 1000 - 2)} height={Math.max(2, rowH - 1)} fill="url(#merge-bar-hatch)" class="cut" />
        {/if}
        {#if n.kind === "dropped"}
          <rect x={n.x0 * 1000 + 1} y={y(n.pitch) + 0.5} width={w} height={Math.max(2, rowH - 1)} fill="url(#merge-bar-hatch)" />
          <rect x={n.x0 * 1000 + 1} y={y(n.pitch) + 0.5} width={w} height={Math.max(2, rowH - 1)} class="gone" vector-effect="non-scaling-stroke" />
        {:else if n.kind === "moved" && n.to}
          <rect x={n.x0 * 1000 + 1} y={y(n.pitch) + 0.5} width={w} height={Math.max(2, rowH - 1)} fill="none" stroke={color(n.to)} stroke-width="2" stroke-dasharray="4 2" vector-effect="non-scaling-stroke" />
        {/if}
      </g>
    {/each}
    {#if head !== undefined}
      <line x1={head * 1000} x2={head * 1000} y1="0" y2={H} class="head" vector-effect="non-scaling-stroke" />
    {/if}
  </svg>
</div>

<style>
  .bar-view {
    display: grid;
    grid-template-columns: 3.2em 1fr;
    grid-template-rows: auto 120px;
    margin: 4px 0;
  }
  .caption {
    grid-column: 1 / -1;
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .note {
    filter: saturate(1.4);
  }
  .names {
    position: relative;
    font-size: var(--size-caption);
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .names span {
    position: absolute;
    right: 4px;
    transform: translateY(-50%);
    white-space: nowrap;
  }
  svg {
    width: 100%;
    height: 120px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
  }
  .bg {
    fill: var(--panel);
  }
  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }
  .grid.measure {
    stroke: var(--muted);
  }
  .hatch {
    stroke: var(--danger);
    stroke-width: 2;
  }
  .gone {
    fill: none;
    stroke: var(--danger);
    stroke-width: 2;
  }
  .pick {
    cursor: pointer;
  }
  .head {
    stroke: var(--accent);
    stroke-width: 2;
  }
</style>
