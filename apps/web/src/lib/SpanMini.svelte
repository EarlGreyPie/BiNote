<script lang="ts">
  import { cmp, meterMap, toFloat, type Song } from "@mmlce/core";
  import type { SpanSource } from "@mmlce/mml";
  import type { SpanRow } from "./similarSpans";

  /** 비슷한 구간 목록 한 줄의 작은 피아노롤. 표시의 모양은 세 보기와 같다 (들어올 음 점선, 없어질 음 빨강, 길이 선) */
  interface Props {
    song: Song;
    source: SpanSource;
    row: SpanRow;
  }
  let { song, source, row }: Props = $props();

  const W = 400;
  const H = 48;
  const drawn = $derived.by(() => {
    const from = toFloat(row.at);
    const span = toFloat(row.end) - from;
    const notes = song.tracks.filter((t) => source.trackIds.includes(t.id)).flatMap((t) => t.notes.filter((n) => cmp(n.start, row.at) >= 0 && cmp(n.start, row.end) < 0));
    const removed = new Set(row.diff.tracks.flatMap((t) => t.removed.map((n) => n.id)));
    const incoming = row.diff.tracks.flatMap((t) => t.incoming);
    const lengths = row.diff.tracks.flatMap((t) => t.lengths).filter((l) => cmp(l.note.start, row.at) >= 0);
    const pitches = [...notes, ...incoming].map((n) => n.pitch);
    const low = Math.min(...pitches, 127);
    const high = Math.max(...pitches, 0);
    const step = (H - 8) / Math.max(12, high - low + 1);
    const box = (n: { start: Parameters<typeof toFloat>[0]; dur: Parameters<typeof toFloat>[0]; pitch: number }) => {
      const x = ((toFloat(n.start) - from) / span) * W;
      return { x, w: Math.max(2.5, Math.min(W - x, (toFloat(n.dur) / span) * W - 1)), y: 4 + (high - n.pitch) * step, h: Math.max(3, step - 0.5) };
    };
    return {
      bars: meterMap(song.timeSig).bars(row.at, row.end).slice(1).map((b) => ((toFloat(b.start) - from) / span) * W),
      plain: notes.filter((n) => !removed.has(n.id)).map(box),
      gone: notes.filter((n) => removed.has(n.id)).map(box),
      coming: incoming.map(box),
      lengths: lengths.map((l) => box({ ...l.note, dur: l.dur })),
    };
  });
</script>

<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
  {#each drawn.bars as x (x)}<line class="bar" x1={x} x2={x} y1="0" y2={H} />{/each}
  {#each drawn.plain as b, k (k)}<rect class="plain" x={b.x} y={b.y} width={b.w} height={b.h} />{/each}
  {#each drawn.gone as b, k (k)}<rect class="gone" x={b.x} y={b.y} width={b.w} height={b.h} />{/each}
  {#each drawn.coming as b, k (k)}<rect class="coming" x={b.x} y={b.y} width={b.w} height={b.h} />{/each}
  {#each drawn.lengths as b, k (k)}<line class="length" x1={b.x} x2={b.x + b.w} y1={b.y + b.h + 2} y2={b.y + b.h + 2} />{/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 48px;
    background: var(--bg);
    border-radius: var(--radius-check);
  }
  .bar {
    stroke: var(--line);
  }
  .plain {
    fill: var(--accent);
    opacity: 0.65;
  }
  .gone {
    fill: color-mix(in srgb, var(--danger) 30%, transparent);
    stroke: var(--danger);
    vector-effect: non-scaling-stroke;
  }
  .coming {
    fill: color-mix(in srgb, var(--state-live) 20%, transparent);
    stroke: var(--state-live);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
    vector-effect: non-scaling-stroke;
  }
  .length {
    stroke: var(--state-stale);
    stroke-width: 2;
  }
</style>
