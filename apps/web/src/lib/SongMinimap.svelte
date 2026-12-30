<script lang="ts">
  import { screenRatio } from "./screenRatio.svelte";
  import { structureMarkers, toFloat, type Rat, type Song } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { clampStart, dragStart, frameBox, minimapBar, minimapEnd, minimapSketch, pitchSpan, timeAt, xAt } from "./songMinimap";
  import type { ViewPlace } from "./viewCarry";

  /**
   * 곡 전체 미니맵 (설계_곡전체_미니맵.md). 보기 바로 위의 얇은 띠에 곡 전체를 작은 피아노롤로 그리고
   * 지금 보이는 구간을 틀로 보인다. 보기 전용: 곡·실행 취소·.mme에 닿지 않는다. 세 보기가 같은 띠를 쓴다.
   * 음은 캔버스 한 장에 바뀔 때만 그리고, 틀·자리·재생선은 그 위 요소를 옮기기만 한다 (재생 프레임마다 다시 그리지 않게)
   */
  interface Props {
    song: Song;
    /** 곡 끝 (분수) */
    songEnd: Rat;
    colors: ReadonlyMap<string, string>;
    /** 그릴 트랙 (레이어). 없으면 모두 */
    trackIds?: readonly string[] | undefined;
    activeTrackId?: string | undefined;
    /** 보기에 보이는 구간. 보기가 아직 알리지 않았으면 틀 없이 음만 그린다 */
    place?: ViewPlace | undefined;
    playhead?: number | undefined;
    cursor?: number | undefined;
    loop?: readonly [number, number] | undefined;
    /** 재생 중: 한 번 누르면 그 자리부터 이어 재생한다 */
    playing: boolean;
    thin: boolean;
    /** 누른 시간을 화면 가운데가 아니라 처음에 둔다 (오선보: 그 시간이 든 줄이 맨 위) */
    toStart: boolean;
    /** 보기의 시작 시간을 옮긴다 */
    onshow: (start: number) => void;
    onseek: (time: number) => void;
    /** 두 번 누름: 자리를 그 마디 처음으로 */
    onplace: (at: Rat) => void;
    /** 휠: 보기를 delta px만큼 앞뒤로 (width는 띠 폭) */
    onwheelmove: (delta: number, width: number) => void;
  }

  let { song, songEnd, colors, trackIds, activeTrackId, place, playhead, cursor, loop, playing, thin, toStart, onshow, onseek, onplace, onwheelmove }: Props = $props();

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(0);
  let height = $state(0);

  /** 누르고 있는 동안의 상태. 끄는 동안 띠의 범위(end)는 누를 때 값으로 둔다 (끌면서 눈금이 바뀌지 않게) */
  let press = $state.raw<{ id: number; x: number; start: number; end: number; live: boolean; seek: boolean; again: boolean; time: number } | undefined>(undefined);
  const end = $derived(press?.end ?? minimapEnd(songEnd, song.timeSig, place));
  const at = (time: number) => xAt(time, width, end);

  const pitches = $derived(pitchSpan(song.tracks));
  const markers = $derived.by(() => {
    const list = structureMarkers(song.markers)
      .map((m) => ({ id: m.id, label: m.label, cut: m.cut === true, x: at(toFloat(m.at)) }))
      .sort((a, b) => a.x - b.x);
    return list.map((m, i) => ({ ...m, room: Math.max(0, (list[i + 1]?.x ?? width) - m.x) }));
  });
  const frame = $derived(place && width > 0 ? frameBox(place, width, end) : undefined);

  $effect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    observer.observe(host);
    host.addEventListener("wheel", onwheel, { passive: false });
    return () => {
      observer.disconnect();
      host.removeEventListener("wheel", onwheel);
    };
  });

  // 음 그림: 곡·폭·범위·고른 트랙·색이 바뀔 때만, 한 프레임에 한 번
  $effect(() => {
    const [tracks, total, span, w, h, active, palette, shown, small] = [song.tracks, end, pitches, width, height, activeTrackId, colors, trackIds && new Set(trackIds), thin];
    const dpr = screenRatio.value;
    const id = requestAnimationFrame(() => {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const g = canvas.getContext("2d");
      if (!g || !span || canvas.width === 0) return;
      const px = (v: number) => Math.round(v * dpr);
      // 넓은 띠는 위에 마커 이름 자리를 둔다
      const top = px(small ? 5 : 13);
      const box = { width: canvas.width, top, height: canvas.height - top - px(3), thick: px(small ? 1.5 : 2) };
      const visible = tracks.filter((tr) => !shown || shown.has(tr.id));
      for (const tr of [...visible.filter((x) => x.id !== active), ...visible.filter((x) => x.id === active)]) {
        g.globalAlpha = tr.id === active ? 1 : 0.45;
        g.fillStyle = palette.get(tr.id) ?? "#888";
        for (const p of minimapSketch(tr, span, total, box)) g.fillRect(p.x, p.y, p.width, box.thick);
      }
    });
    return () => cancelAnimationFrame(id);
  });

  /** 이보다 적게 움직이면 끌기가 아니라 누르기 */
  const SLOP = 4;
  /** 두 번 누르기: 앞 누르기를 뗀 뒤 이 시간(ms) 안에 이만큼(px) 가까이 */
  const DOUBLE_MS = 350;
  const DOUBLE_PX = 16;
  /** 폰의 옆 끝 뒤로 가기 손동작과 겹치지 않게 얇은 띠의 손가락은 띠 끝에서 이만큼 안쪽부터 받는다 */
  const EDGE = 8;
  let lastTap: { when: number; x: number; time: number } | undefined;

  const localX = (e: PointerEvent) => e.clientX - host.getBoundingClientRect().left;

  function onpointerdown(e: PointerEvent) {
    if (press || e.button !== 0 || !place) return;
    const x = localX(e);
    if (thin && e.pointerType === "touch" && (x < EDGE || x > width - EDGE)) return;
    host.setPointerCapture(e.pointerId);
    // 두 번째 누르기는 보기를 옮기지 않고, 처음 누른 시간의 마디를 쓴다 (첫 누르기로 띠의 범위가 바뀌었을 수 있다)
    const again = !!lastTap && e.timeStamp - lastTap.when < DOUBLE_MS && Math.abs(x - lastTap.x) < DOUBLE_PX;
    const time = again ? lastTap!.time : timeAt(x, width, end);
    const inFrame = !!frame && x >= frame.x && x <= frame.x + frame.width;
    let start = place.start;
    if (!again && !playing && !inFrame) onshow((start = target(time, place.span)));
    press = { id: e.pointerId, x, start, end, live: false, seek: playing, again, time };
  }

  /** 누른 시간을 보일 시작 시간 */
  function target(time: number, span: number): number {
    return clampStart(toStart ? time : time - span / 2, span, end);
  }

  function onpointermove(e: PointerEvent) {
    const x = localX(e);
    if (e.pointerType === "mouse") hover = x;
    if (!press || press.id !== e.pointerId || !place) return;
    const dx = x - press.x;
    if (!press.live && Math.abs(dx) < SLOP) return;
    if (!press.live) press = { ...press, live: true };
    onshow(dragStart(press.start, dx, width, place.span, press.end));
  }

  function onpointerup(e: PointerEvent) {
    const p = press;
    if (!p || p.id !== e.pointerId) return;
    press = undefined;
    if (e.type === "pointercancel" || p.live) {
      lastTap = undefined;
      return;
    }
    if (p.again) {
      lastTap = undefined;
      onplace(minimapBar(song.timeSig, p.time).start);
      return;
    }
    lastTap = { when: e.timeStamp, x: p.x, time: p.time };
    if (p.seek) onseek(p.time);
    // 틀 안을 눌렀으면 이때 옮긴다 (누르는 순간 옮기면 틀을 끌 수 없다). 틀 밖은 이미 옮겼고 같은 자리다
    else if (place) onshow(target(p.time, place.span));
  }

  function onwheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? width : 1;
    onwheelmove((e.deltaY + e.deltaX) * unit, width);
  }

  let hover = $state<number | undefined>(undefined);
  const hoverBar = $derived(hover === undefined || width === 0 ? undefined : minimapBar(song.timeSig, timeAt(hover, width, end)).bar);
</script>

<!-- 글쇠로는 앞·뒤 마디, 앞·뒤 마커, 마디로 가기가 같은 일을 하므로 Tab 순서에 넣지 않는다. 눌러도 보기의 초점을 뺏지 않는다 -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="minimap"
  class:thin
  bind:this={host}
  aria-hidden="true"
  onmousedown={(e) => e.preventDefault()}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  onpointercancel={onpointerup}
  onpointerleave={() => (hover = undefined)}
>
  <canvas bind:this={canvas}></canvas>
  {#each markers as m (m.id)}
    <span class="mark" class:cut={m.cut} style:left="{m.x}px" style:max-width="{m.room}px">{thin ? "" : m.label}</span>
  {/each}
  {#if loop}<span class="loop" style:left="{at(loop[0])}px" style:width="{at(loop[1]) - at(loop[0])}px"></span>{/if}
  {#if frame}<span class="frame" style:transform="translateX({frame.x}px)" style:width="{frame.width}px"></span>{/if}
  {#if cursor !== undefined}<span class="cursor" style:transform="translateX({at(cursor)}px)"></span>{/if}
  {#if playhead !== undefined}<span class="playhead" style:transform="translateX({at(playhead)}px)"></span>{/if}
  {#if hover !== undefined && hoverBar !== undefined}
    <span class="hover" class:left={hover > width / 2} style:left="{hover}px">{t("ui.minimapBar", { bar: hoverBar })}</span>
  {/if}
</div>

<style>
  .minimap {
    position: relative;
    flex: none;
    height: 2.75rem;
    margin-bottom: 2px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: color-mix(in srgb, var(--panel) 94%, var(--text));
    cursor: pointer;
    touch-action: none;
  }
  .minimap.thin {
    height: 1.75rem;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  span {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    box-sizing: border-box;
    pointer-events: none;
  }
  .mark {
    overflow: hidden;
    padding-left: 3px;
    border-left: 1px solid var(--ev-marker);
    color: var(--text);
    font-size: var(--size-label);
    line-height: 0.8125rem;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .mark.cut {
    border-left: 3px solid var(--ev-marker);
  }
  .loop {
    bottom: auto;
    height: 4px;
    background: var(--accent);
    opacity: 0.8;
  }
  .frame {
    border: 2px solid var(--accent);
    border-radius: var(--radius-check);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .cursor {
    width: 1px;
    background: var(--text);
  }
  .playhead {
    width: 2px;
    background: var(--danger);
  }
  .hover {
    top: auto;
    bottom: 1px;
    margin-left: 8px;
    padding: 0 4px;
    border-radius: var(--radius-check);
    background: var(--panel);
    color: var(--text);
    font-size: var(--size-label);
    white-space: nowrap;
  }
  .hover.left {
    margin-left: -8px;
    transform: translateX(-100%);
  }
</style>
