<script lang="ts">
  import { toFloat, type PedalSpan, type Rat, type Song } from "@mmlce/core";
  import { onDestroy } from "svelte";
  import { t } from "./i18n.svelte";
  import { barSegments } from "./loudnessCompare";
  import type { StripRow } from "./lengthFit";

  /**
   * 원곡에 길이 맞추기 창의 미리 보기 띠: 선택한 마디의 음을 트랙마다 한 줄로 그려 적용하기 전에 바뀔 길이를 보인다.
   * 세 보기 어디서 열어도 같은 그림이다. 긴 곡도 가볍게 보이는 곳만 그린다. 누르면 그 자리부터 들려준다
   */
  interface Props {
    song: Pick<Song, "timeSig">;
    range: readonly [Rat, Rat];
    rows: readonly StripRow[];
    /** 원곡에서 받은 페달 구간 (페달 울림까지일 때만) */
    spans: readonly PedalSpan[];
    names: ReadonlyMap<string, string>;
    /** 지금 들리는 자리 (온음표). 듣고 있지 않으면 undefined */
    position: () => number | undefined;
    listening: boolean;
    onseek: (at: number) => void;
  }
  let { song, range, rows, spans, names, position, listening, onseek }: Props = $props();

  const HEAD = 18;
  const ROW = 17;
  const BAR = 11;
  const FOOT = 14;

  const from = $derived(toFloat(range[0]));
  const to = $derived(toFloat(range[1]));
  let view = $state(600);
  /** 온음표 하나의 너비(px). 짧은 구간은 띠를 채우도록 넓힌다 */
  const scale = $derived(Math.max(160, Math.min(400, (view - 2) / Math.max(to - from, 1e-6))));
  const width = $derived(Math.max(1, (to - from) * scale));
  const height = $derived(HEAD + rows.length * ROW + (spans.length > 0 ? FOOT : 4));
  const x = (at: number) => (Math.min(to, Math.max(from, at)) - from) * scale;
  const measures = $derived(barSegments(song.timeSig, range[1]).filter((b) => toFloat(b.end) > from && toFloat(b.start) < to));

  let box: HTMLDivElement;
  let left = $state(0);
  /** 보이는 곳 (양옆으로 화면 하나만큼 더) */
  const shown = $derived([from + (left - view) / scale, from + (left + 2 * view) / scale] as const);
  const inView = (a: number, b: number) => b >= shown[0] && a <= shown[1];

  // 처음에는 첫 번째로 바뀌는 음이 보이는 자리에서 연다. 길이를 바꿔 골라도 보던 자리는 그대로 둔다
  let opened: string | undefined;
  $effect(() => {
    const key = `${from}-${to}`;
    if (opened === key || rows.length === 0) return;
    const first = rows.flatMap((r) => r.bars.filter((b) => b.kind !== "same").map((b) => b.from)).reduce((m, v) => Math.min(m, v), Infinity);
    opened = key;
    box.scrollLeft = Number.isFinite(first) ? Math.max(0, x(first) - 24) : 0;
  });

  // 재생 막대: 화면을 그릴 때마다 자리를 묻고, 보이는 곳을 벗어나면 띠를 넘긴다
  let head = $state<number | undefined>(undefined);
  let frame = 0;
  $effect(() => {
    cancelAnimationFrame(frame);
    if (!listening) {
      head = undefined;
      return;
    }
    const step = () => {
      const at = position();
      head = at !== undefined && at >= from && at <= to ? x(at) : undefined;
      if (head !== undefined && (head < box.scrollLeft || head > box.scrollLeft + box.clientWidth - 12)) box.scrollLeft = Math.max(0, head - 24);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  });
  onDestroy(() => cancelAnimationFrame(frame));

  function press(e: MouseEvent) {
    const at = from + (e.clientX - box.getBoundingClientRect().left + box.scrollLeft - box.clientLeft) / scale;
    onseek(Math.min(to, Math.max(from, at)));
  }
</script>

<!-- 키보드로는 바로 위의 들어 보기 버튼이 같은 일을 한다. 띠는 화살표 키로 넘겨 보게 초점만 받는다 -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div class="strip" bind:this={box} bind:clientWidth={view} tabindex="0" role="group" aria-label={t("ui.lengthFitStrip")} title={t("ui.lengthFitStrip")} data-testid="length-fit-strip" onscroll={() => (left = box.scrollLeft)} onclick={press}>
  <svg {width} {height} aria-hidden="true">
    {#each measures as m (m.bar)}
      {@const at = toFloat(m.start)}
      {#if inView(at, at + 1)}
        <line class="bar-line" x1={x(at)} x2={x(at)} y1="0" y2={height} />
        <text class="bar-no" x={x(at) + 4} y="12">{m.bar}</text>
      {/if}
    {/each}
    {#each rows as row, i (row.trackId)}
      {@const y = HEAD + i * ROW}
      <g data-track={names.get(row.trackId) ?? row.trackId}>
        {#each row.bars as b (`${b.id}-${b.kind}`)}
          {#if inView(b.from, b.to)}
            <rect class={b.kind} data-kind={b.kind} x={x(b.from) + 0.5} y={b.kind === "gone" ? y + 0.5 : y} width={Math.max(1, x(b.to) - x(b.from) - 1)} height={b.kind === "gone" ? BAR - 1 : BAR} rx="2" />
          {/if}
        {/each}
      </g>
    {/each}
    {#each spans as s, i (i)}
      {@const [a, b] = [toFloat(s.down), toFloat(s.up)]}
      {#if inView(a, b) && b > from && a < to}
        <path class="span" data-kind="span" d={`M${x(a) + 1} ${height - 12}v6H${x(b) - 1}v-6`} />
      {/if}
    {/each}
    {#if head !== undefined}<line class="head" x1={head} x2={head} y1="0" y2={height} />{/if}
  </svg>
</div>

<style>
  .strip {
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--bg);
    cursor: pointer;
  }
  svg {
    display: block;
  }
  .bar-line {
    stroke: var(--line);
  }
  .bar-no {
    fill: var(--muted);
    font-size: var(--size-caption);
  }
  .same {
    fill: var(--accent);
    opacity: 0.4;
  }
  .hand {
    fill: var(--accent);
  }
  .gone {
    fill: none;
    stroke: var(--muted);
    stroke-dasharray: 3 2;
  }
  .pedal {
    fill: var(--state-stale);
  }
  .span {
    fill: none;
    stroke: var(--state-stale);
    stroke-width: 1.5;
  }
  .head {
    stroke: var(--danger);
    stroke-width: 1.5;
  }
</style>
