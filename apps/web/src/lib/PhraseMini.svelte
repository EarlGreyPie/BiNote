<script lang="ts">
  import { meterGrid, toFloat, type Song } from "@mmlce/core";
  import { phraseShape } from "@mmlce/mml";

  /** 악구의 작은 미리 보기: 트랙마다 제 색의 막대, 마디선 */
  let { song }: { song: Song } = $props();

  const W = 400;
  const H = 44;
  const drawn = $derived.by(() => {
    const { bars, meter } = phraseShape(song);
    const span = bars * toFloat(meterGrid({ beats: meter[0], unit: meter[1] }).measure);
    const notes = song.tracks.flatMap((t) => t.notes.map((n) => ({ n, color: t.color })));
    const pitches = notes.map((x) => x.n.pitch);
    const low = Math.min(...pitches);
    const step = (H - 8) / Math.max(12, Math.max(...pitches) - low + 1);
    return {
      bars: Array.from({ length: Math.max(0, bars - 1) }, (_, k) => ((k + 1) / bars) * W),
      notes: notes.map(({ n, color }) => ({ x: (toFloat(n.start) / span) * W, w: Math.max(2.5, (toFloat(n.dur) / span) * W - 1), y: H - 4 - (n.pitch - low + 1) * step, h: Math.max(3, step - 0.5), color })),
    };
  });
</script>

<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
  {#each drawn.bars as x (x)}<line x1={x} x2={x} y1="0" y2={H} />{/each}
  {#each drawn.notes as b, k (k)}<rect x={b.x} y={b.y} width={b.w} height={b.h} style:fill={b.color || "var(--accent)"} />{/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 44px;
    background: var(--bg);
    border-radius: var(--radius-check);
  }
  line {
    stroke: var(--line);
  }
</style>
