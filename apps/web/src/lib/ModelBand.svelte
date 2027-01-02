<script lang="ts">
  import { compareToModel, staffBars, sub, toFloat, type ModelCompare, type ModelNoteState, type Note, type Rat, type Song, STANDARD_TUNING, type TabTuning, songProfile } from "@mmlce/core";
  import { printMml } from "@mmlce/mml";
  import { untrack } from "svelte";
  import { drumRow } from "./drumStaff.svelte";
  import { staffStyle } from "./staffStyle.svelte";
  import { t } from "./i18n.svelte";
  import { drawGutter, drawStaff, loadVexFlow, type StaffDrawn, type VexFlowModule } from "./staffDraw";
  import { barIndexAt, barWidths, linePlace, STAFF_GUTTER, staffGeom, timeToX } from "./staffLayout";
  import { staffRows } from "./staffRows";
  import { tabEventsOf } from "./tabMarks";
  import { scoreTuningOf, tuningStrings } from "./tunings";
  import { BAND_STAFF_SCALE, bandBarCount, bandRows, bandWindow, playWindow, tabColumnAt, tabColumns, type BandForm, type TabSlotIn } from "./modelBand";
  import GuideFrame from "./guide/GuideFrame.svelte";

  /**
   * 본보기 악보 띠 (설계_튜토리얼_예제곡 4.4): 예제의 완성본(본보기)을 롤 아래 한 줄에 오선보·타브·MML로 보이고,
   * 마디마다 지금 곡과 견줘 맞음·빔·다름을 붙인다. 띠는 글쇠 초점을 갖지 않는다 (단추를 눌러도 초점은 롤·편집기에)
   */
  interface Props {
    /** 본보기 (예제의 곡 버전 "완성본") */
    model: Song;
    /** 지금 곡 */
    mine: Song;
    /** 따라 하기 걸음이 다루는 마디 [첫, 끝]. 없으면 커서가 있는 마디를 따라간다 */
    stepBars?: readonly [number, number] | undefined;
    /** 편집 커서 자리, 온음표 단위 */
    cursorAt: number | undefined;
    /** 재생 자리 (재생 중일 때만), 온음표 단위: 띠가 따라 넘기고 재생선을 긋는다 */
    playAt?: number | undefined;
    /** 앱 폭 (보일 마디 수) */
    width: number;
    /** 롤 칸이 낮은 화면 (폰): 머리 한 줄로 접힌 채 시작 (펼치면 롤 칸 안에서 넘겨 본다) */
    short?: boolean;
    /** 타브로 볼 수 있는 예제 (기타 예제) */
    tabOk: boolean;
    colors: ReadonlyMap<string, string>;
    volume: { readonly min: number; readonly max: number };
    soundingOctave?: Readonly<Record<string, number>>;
    /** 테마가 바뀌면 다시 그린다 */
    themeKey: string;
    /** 따라 하기 걸음은 끝났다 (설정을 다르게 골라 본보기와 다를 수 있다) */
    stepDone?: boolean;
    /**
     * 접힌 채면 펼치기 단추(▴)를 짚어 준다: 따라 하기 걸음이 마디를 다루고 짚어 주기가 켜져 있을 때.
     * 폰은 접힌 채 시작해 띠가 눈에 잘 안 띄므로, 한 번 펼쳐 보면 그 뒤로는 짚지 않는다 (일부러 접은 것으로 본다)
     */
    pointUnfold?: boolean;
    onlisten: (which: "model" | "mine", from: Rat, to: Rat) => void;
    /** 본보기 음을 누르면 그 높이를 짧게 들려 준다 */
    onpreview?: (pitch: number) => void;
    onclose: () => void;
  }
  let { model, mine, stepBars, cursorAt, playAt, width, short = false, tabOk, colors, volume, soundingOctave = {}, themeKey, stepDone = false, pointUnfold = false, onlisten, onpreview, onclose }: Props = $props();

  let form = $state<BandForm>(untrack(() => (tabOk ? "tab" : "staff")));
  let folded = $state(untrack(() => short));
  /** 띠를 펼쳐 본 적이 있다 (펼친 채 시작했거나 손으로 펼침): 그러면 펼치기 단추를 다시 짚지 않는다 */
  let opened = $state(untrack(() => !short));
  $effect(() => {
    if (!folded) opened = true;
  });
  const pointing = $derived(pointUnfold && folded && !opened);
  /** 손으로 ◀ ▶를 누르면 따라가기를 멈추고 그 마디부터 보인다 */
  let manual = $state<number | undefined>(undefined);
  // 걸음이 바뀌면 다시 따라간다
  $effect(() => {
    void stepBars?.[0];
    void stepBars?.[1];
    manual = undefined;
  });

  const bars = $derived(staffBars(model));
  const count = $derived(bandBarCount(width));
  const cursorIndex = $derived(cursorAt === undefined ? undefined : barIndexAt(bars, cursorAt));
  /** 멈춰 있을 때 보일 마디 (걸음 마디·커서·손으로 넘긴 마디) */
  const still = $derived(bandWindow(bars.map((b) => b.number), count, stepBars, cursorIndex, manual));
  const playIndex = $derived(playAt === undefined ? undefined : barIndexAt(bars, playAt));
  /** 재생 중이면 재생 자리를 따라 넘긴다 (걸음 마디 밖으로 나가도). 멈추면 still로 돌아간다 */
  const win = $derived(playIndex === undefined ? still : playWindow(bars.length, count, still[0], playIndex));
  const playBar = $derived(playIndex === undefined ? undefined : bars[playIndex]?.number);
  const first = $derived(bars[win[0]]!);
  const last = $derived(bars[win[1]]!);
  const shown = $derived(compareToModel(model, mine, [first.number, last.number]));
  /** 걸음 마디 전체 견주기 (모두 맞으면 알린다) */
  const whole = $derived<ModelCompare | undefined>(stepBars ? compareToModel(model, mine, stepBars) : undefined);
  const wholeOk = $derived(!!whole && [...whole.bars.values()].every((s) => s === "ok"));
  const extraCount = $derived(shown.extra.length);

  function page(dir: -1 | 1) {
    const at = Math.max(0, Math.min(bars.length - 1, win[0] + dir * count));
    manual = at;
  }
  function listen(which: "model" | "mine") {
    // 걸음이 있으면 걸음 마디 전체, 없으면 보이는 마디
    const from = stepBars ? bars.find((b) => b.number === stepBars[0])?.start ?? first.start : first.start;
    const to = stepBars ? bars.find((b) => b.number === stepBars[1])?.end ?? last.end : last.end;
    onlisten(which, from, to);
  }
  /** 단추가 초점을 가져가지 않게 (초점은 롤·편집기에 남는다) */
  const keep = (e: MouseEvent | PointerEvent) => e.preventDefault();

  // ---- 그리기 색 ----
  let host = $state<HTMLElement>();
  function css(name: string, fallback: string): string {
    return (host && getComputedStyle(host).getPropertyValue(name).trim()) || fallback;
  }
  const STATE_VAR: Record<Exclude<ModelNoteState, "ok">, readonly [string, string]> = {
    missing: ["--danger", "#d33"],
    pitch: ["--ev-marker", "#a47c12"],
    length: ["--ev-tempo", "#2a7bd1"],
    mark: ["--ev-memo", "#8a4fd1"],
  };
  const stateColor = (s: ModelNoteState | undefined) => (s === undefined || s === "ok" ? undefined : css(...STATE_VAR[s]));

  // ---- 오선보 ----
  let vf = $state.raw<VexFlowModule>();
  $effect(() => {
    if (form === "staff" && !vf) void loadVexFlow().then((m) => (vf = m));
  });
  const trackIds = $derived(model.tracks.map((tr) => tr.id));
  const S = BAND_STAFF_SCALE;
  const allRows = $derived(staffRows(model, trackIds, bars, colors, volume, soundingOctave, [], undefined, undefined, drumRow(), staffStyle()));
  /** 보이는 마디에 음이 있는 단만 (빈 단 숨기기) */
  const rows = $derived(bandRows(allRows, win[0], win[1]));
  /** 단 높이는 보이는 마디의 음역으로만 센다 (곡 전체의 가장 높은·낮은 음 때문에 띠가 높아지지 않게) */
  const geom = $derived(staffGeom(rows.map((r) => ({ ...r, voices: r.voices.map((v) => ({ ...v, measures: v.measures.slice(win[0], win[1] + 1) })) })), false));
  const place = $derived(linePlace(barWidths(bars, rows.map((r) => r.voices), 0.85)));
  let gutterEl = $state<HTMLDivElement>();
  let bodyEl = $state<HTMLDivElement>();
  let scrollEl = $state<HTMLDivElement>();
  let drawn = $state.raw<StaffDrawn>();
  /** VexFlow 그림을 S배로 줄인다 (viewBox로 줄여서 그림 칸 좌표는 그대로, 화면 좌표만 S배) */
  function shrink(el: HTMLElement) {
    const svg = el.querySelector("svg");
    if (!svg) return;
    const w = Number(svg.getAttribute("width"));
    const h = Number(svg.getAttribute("height"));
    if (!(w > 0 && h > 0)) return;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", String(w * S));
    svg.setAttribute("height", String(h * S));
  }
  const pitchOf = $derived(new Map(model.tracks.flatMap((tr) => tr.notes.map((n) => [n.id, n.pitch] as const))));
  $effect(() => {
    void themeKey;
    const m = vf;
    const g = gutterEl;
    const b = bodyEl;
    if (!m || !g || !b || form !== "staff" || folded) return;
    const range: readonly [number, number] = [win[0], win[1]];
    const states = shown.notes;
    void [rows, geom, place];
    untrack(() => {
      const ink = { text: css("--staff-ink", css("--text", "#1f2430")), muted: css("--muted", "#6b7280"), approx: css("--ev-marker", "#a47c12"), line: css("--staff-line", css("--muted", "#6b7280")), bg: css("--panel", "#ffffff") };
      g.replaceChildren();
      drawGutter(m, g, rows, STAFF_GUTTER, ink, undefined, geom);
      shrink(g);
      drawn = drawStaff(m, b, bars, place, rows, range, ink, { geom, noteColor: (id) => stateColor(states.get(id)) });
      shrink(b);
    });
  });
  function staffClick(e: MouseEvent) {
    if (!drawn || !bodyEl || !onpreview) return;
    const r = bodyEl.getBoundingClientRect();
    // 맞음 상자는 그림 칸 좌표 (보이는 첫 마디가 0이 아니라 그 마디의 place.left)
    const x = (e.clientX - r.left) / S + (place.left[win[0]] ?? 0);
    const y = (e.clientY - r.top) / S;
    const hit = drawn.hits.find((h) => x >= h.x0 - 2 && x <= h.x1 + 2 && y >= h.y0 - 2 && y <= h.y1 + 2);
    const pitch = hit ? pitchOf.get(hit.noteId) : undefined;
    if (pitch !== undefined) onpreview(pitch);
  }

  /** 오선보 재생선 x (화면 px, 그림 칸 기준) */
  const staffPlayX = $derived(playAt === undefined || !drawn || form !== "staff" ? undefined : (timeToX(bars, place, drawn.anchors, playAt) - (place.left[win[0]] ?? 0)) * S);

  // ---- 타브 (글자 타브: 박에 비례한 칸, 연주자마다 같은 칸이라 마디 줄이 위아래로 맞는다) ----
  interface TabCell {
    readonly text: string;
    readonly state?: ModelNoteState | undefined;
    readonly pitch?: number;
  }
  function tuningOf(playerId: string): TabTuning {
    const tab = model.players.find((p) => p.id === playerId)?.tab;
    const st = scoreTuningOf(tab);
    return st ? { ...STANDARD_TUNING, strings: tuningStrings(st), capo: st.capo } : STANDARD_TUNING;
  }
  function fretText(note: Note, fret: number): string {
    const kind = note.lab?.kind;
    return kind === "ghost" ? `(${fret})` : kind === "harmonic" ? `<${fret}>` : String(fret);
  }
  /** 보이는 마디 (곡 시간, 온음표) */
  const winBars = $derived(bars.slice(win[0], win[1] + 1).map((b) => ({ start: toFloat(b.start), end: toFloat(b.end) })));
  const tabLayout = $derived.by(() => {
    if (form !== "tab") return undefined;
    const from = winBars[0]?.start ?? 0;
    const to = winBars[winBars.length - 1]?.end ?? 0;
    const players = model.players.flatMap((p) => {
      const tracks = model.tracks.filter((tr) => tr.playerId === p.id && !tr.mute);
      if (tracks.length === 0) return [];
      const tuning = tuningOf(p.id);
      const events = tabEventsOf(tracks, tuning).filter((e) => toFloat(e.start) >= from - 1e-9 && toFloat(e.start) < to - 1e-9);
      const slots = events.map((e) => {
        const cells = new Map<number, TabCell>();
        for (const x of e.notes) if (x.at) cells.set(x.at.string, { text: fretText(x.note, x.at.fret), state: shown.notes.get(x.note.id), pitch: x.note.pitch });
        return { at: toFloat(e.start), cells };
      });
      return [{ id: p.id, name: p.name, strings: tuning.strings.length, slots }];
    });
    const all: TabSlotIn[] = players.flatMap((p) => p.slots.map((x) => ({ at: x.at, cells: new Map([...x.cells].map(([k, c]) => [k, c.text])) })));
    const cols = tabColumns(winBars, all);
    const lines = players.map((p) => {
      const out: TabCell[][] = [];
      for (let k = 1; k <= p.strings; k++) {
        const chars = Array.from({ length: cols.total }, () => "-");
        for (const b of cols.bars) chars[b.left - 1] = "|";
        chars[cols.total - 1] = "|";
        const at = new Map<number, TabCell>();
        for (const x of p.slots) {
          const c = x.cells.get(k);
          const col = [...cols.slot].find(([t]) => Math.abs(t - x.at) < 1e-9)?.[1];
          if (c && col !== undefined) at.set(col, c);
        }
        const line: TabCell[] = [];
        let run = "";
        for (let i = 0; i < cols.total; i++) {
          const c = at.get(i);
          if (c) {
            if (run) line.push({ text: run });
            run = "";
            line.push(c);
            i += c.text.length - 1;
          } else run += chars[i];
        }
        if (run) line.push({ text: run });
        out.push(line);
      }
      return { id: p.id, name: p.name, lines: out };
    });
    return { cols, players: lines };
  });
  const tabs = $derived(tabLayout?.players ?? []);
  /** 타브 재생선 글자 자리 */
  const tabPlayCol = $derived(playAt === undefined || !tabLayout ? undefined : tabColumnAt(winBars, tabLayout.cols, playAt));

  // 재생선이 띠 밖으로 나가면 띠 안에서 가로로 넘긴다
  $effect(() => {
    void staffPlayX;
    void tabPlayCol;
    const box = scrollEl;
    if (!box || playAt === undefined) return;
    untrack(() => {
      const line = box.querySelector<HTMLElement>(".play-line");
      if (!line) return;
      const x = line.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
      const lead = form === "staff" ? STAFF_GUTTER * S : 0;
      if (x < box.scrollLeft + lead || x > box.scrollLeft + box.clientWidth - 24) box.scrollLeft = Math.max(0, x - lead - 40);
    });
  });

  // ---- MML (보이는 마디의 트랙마다 글) ----
  const mmls = $derived.by(() => {
    if (form !== "mml") return [];
    const profile = songProfile(model);
    const from = toFloat(first.start);
    const to = toFloat(last.end);
    return model.tracks
      .map((tr) => {
        const notes = tr.notes.filter((n) => toFloat(n.start) >= from - 1e-9 && toFloat(n.start) < to - 1e-9).map((n) => ({ ...n, start: sub(n.start, first.start) }));
        return { id: tr.id, name: tr.name, text: notes.length === 0 ? "" : printMml(notes, { profile }).text };
      })
      .filter((x) => x.text !== "");
  });

  const barLabel = (a: number, b: number) => (a === b ? t("band.bar", { n: a }) : t("band.bars", { from: a, to: b }));
  const STATE_TEXT = { ok: "band.ok", empty: "band.empty", diff: "band.diff" } as const;
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="model-band" class:folded bind:this={host} aria-label={t("band.title")} data-guide="band" onmousedown={keep}>
  <div class="head">
    <strong>{t("band.title")}</strong>
    <span class="range">{barLabel(first.number, last.number)}</span>
    <span class="chips">
      {#each [...shown.bars] as [n, s] (n)}
        <span class="chip {s}" class:now={n === playBar} title={t(STATE_TEXT[s])}>{n}{s === "ok" ? " ✓" : s === "empty" ? " ·" : " !"}</span>
      {/each}
    </span>
    {#if whole && wholeOk}
      <span class="note msg-done msg-plain">{t("band.allOk")}</span>
    {:else if stepDone}
      <span class="note">{t("band.notWrong")}</span>
    {/if}
    {#if !folded}
      <span class="legend">
        <span class="key missing">{t("band.missing")}</span>
        <span class="key pitch">{t("band.pitch")}</span>
        <span class="key length">{t("band.length")}</span>
        <span class="key mark">{t("band.mark")}</span>
        {#if extraCount > 0}<span class="muted">{t("band.extra", { n: extraCount })}</span>{/if}
      </span>
    {/if}
    <span class="grow"></span>
    {#if !folded}
      <span class="forms" role="group">
        <button tabindex="-1" class:on={form === "staff"} onclick={() => (form = "staff")}>{t("band.staff")}</button>
        {#if tabOk}<button tabindex="-1" class:on={form === "tab"} onclick={() => (form = "tab")}>{t("band.tab")}</button>{/if}
        <button tabindex="-1" class:on={form === "mml"} onclick={() => (form = "mml")}>MML</button>
      </span>
      <button tabindex="-1" class="icon" title={t("band.prev")} aria-label={t("band.prev")} disabled={win[0] === 0} onclick={() => page(-1)}>◀</button>
      <button tabindex="-1" class="icon" title={t("band.next")} aria-label={t("band.next")} disabled={win[1] >= bars.length - 1} onclick={() => page(1)}>▶</button>
      {#if manual !== undefined}<button tabindex="-1" onclick={() => (manual = undefined)}>{t("band.follow")}</button>{/if}
      <button tabindex="-1" data-guide="band.listenModel" onclick={() => listen("model")}>{t("band.listenModel")}</button>
      <button tabindex="-1" onclick={() => listen("mine")}>{t("band.listenMine")}</button>
    {/if}
    <button tabindex="-1" class="icon" data-guide="band.unfold" title={folded ? t("band.unfold") : t("band.fold")} aria-label={folded ? t("band.unfold") : t("band.fold")} aria-expanded={!folded} onclick={() => (folded = !folded)}>{folded ? "▴" : "▾"}</button>
    <button tabindex="-1" class="icon" title={t("band.close")} aria-label={t("band.close")} onclick={onclose}>×</button>
  </div>
  {#if pointing}<GuideFrame target="band.unfold" />{/if}
  {#if !folded}
    <div class="body" bind:this={scrollEl} style:height={form === "staff" ? `${Math.ceil(geom.height * S) + 6}px` : undefined}>
      {#if form === "staff"}
        <div class="staff">
          <div class="gutter" bind:this={gutterEl} style:width="{STAFF_GUTTER * S}px"></div>
          <div class="paint-wrap">
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="paint" bind:this={bodyEl} onclick={staffClick}></div>
            {#if staffPlayX !== undefined}<div class="play-line" style:left="{staffPlayX}px"></div>{/if}
          </div>
        </div>
      {:else if form === "tab"}
        <div class="tab-text">
          {#if tabPlayCol !== undefined}<div class="play-line" style:left="calc(8px + {tabPlayCol + 0.5}ch)"></div>{/if}
          {#each tabs as p (p.id)}
            <div class="player">
              {#if tabs.length > 1}<div class="name">{p.name}</div>{/if}
              {#each p.lines as line, k (k)}
                <div class="tl">{#each line as c, j (j)}{#if c.pitch !== undefined}<!-- svelte-ignore a11y_click_events_have_key_events --><!-- svelte-ignore a11y_no_static_element_interactions --><span class="fret {c.state ?? ''}" onclick={() => onpreview?.(c.pitch!)}>{c.text}</span>{:else}<span>{c.text}</span>{/if}{/each}</div>
              {/each}
            </div>
          {/each}
        </div>
      {:else}
        <div class="mml-text">
          {#each mmls as x (x.id)}
            <div class="row"><span class="name">{x.name}</span><code>{x.text}</code></div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .model-band {
    flex: none;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line-base, var(--line));
    background: var(--bg-panel, var(--panel));
    /* 롤 칸을 너무 줄이지 않게 (넘치면 띠 안에서 넘겨 본다) */
    max-height: 40%;
    min-height: 0;
    overflow: hidden;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 8px;
    flex-wrap: wrap;
    font-size: var(--size-label);
  }
  .head button {
    min-height: 0;
    padding: 1px 8px;
  }
  .head .icon {
    padding: 1px 6px;
  }
  .grow {
    flex: 1;
  }
  .range {
    color: var(--muted);
  }
  .chips {
    display: inline-flex;
    gap: 3px;
  }
  .chip {
    padding: 0 5px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--line-base, var(--line));
    font-variant-numeric: tabular-nums;
  }
  .chip.ok {
    color: var(--state-live);
  }
  .chip.empty {
    color: var(--muted);
  }
  .chip.diff {
    color: var(--danger);
  }
  .note {
    color: var(--muted);
  }
  .note.ok {
    color: var(--state-live);
  }
  .forms {
    display: inline-flex;
  }
  .forms button.on {
    background: var(--bg-active, var(--accent));
    font-weight: 600;
  }
  .body {
    overflow: auto;
    /* 띠가 좁아져도 오선 한 단은 보이게 (나머지는 띠 안에서 넘겨 본다) */
    min-height: min(110px, 100%);
    flex: 0 1 auto;
  }
  .staff {
    display: flex;
    align-items: flex-start;
  }
  .gutter {
    flex: none;
    position: sticky;
    left: 0;
    background: var(--bg-panel, var(--panel));
    z-index: 1;
  }
  .paint {
    flex: none;
    cursor: pointer;
  }
  .tab-text {
    position: relative;
    width: max-content;
    font-family: ui-monospace, monospace;
    padding: 4px 8px;
    line-height: 1.25;
    white-space: pre;
  }
  .player + .player {
    margin-top: 6px;
  }
  .name {
    color: var(--muted);
    font-family: var(--font-body, sans-serif);
    font-size: var(--size-caption);
  }
  .fret {
    cursor: pointer;
    font-weight: 600;
  }
  .fret.missing,
  .key.missing {
    color: var(--danger);
  }
  .fret.pitch,
  .key.pitch {
    color: var(--ev-marker);
  }
  .fret.length,
  .key.length {
    color: var(--ev-tempo);
  }
  .fret.mark,
  .key.mark {
    color: var(--ev-memo);
  }
  .mml-text {
    padding: 4px 8px;
  }
  .mml-text .row {
    display: flex;
    gap: 8px;
    align-items: baseline;
  }
  .mml-text code {
    white-space: pre-wrap;
    word-break: break-all;
    user-select: text;
    -webkit-user-select: text;
  }
  .legend {
    display: inline-flex;
    gap: 8px;
    font-size: var(--size-caption);
  }
  .chip.now {
    border-color: var(--accent-focus);
    box-shadow: inset 0 0 0 1px var(--accent-focus);
  }
  .paint-wrap {
    position: relative;
    flex: none;
  }
  .play-line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    border-left: 2px solid var(--accent);
    pointer-events: none;
    z-index: 1;
  }
  .key::before {
    content: "■ ";
  }
  .muted {
    color: var(--muted);
  }
</style>
