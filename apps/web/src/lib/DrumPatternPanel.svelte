<script lang="ts">
  import { tick, untrack } from "svelte";
  import {
    activeDrumHits,
    clearDrumRow,
    cmp,
    div,
    add,
    DRUM_FIRST_LANES,
    DRUM_LEVELS,
    drumBeats,
    drumCellIn,
    drumCellLength,
    drumCellsFor,
    drumHitAt,
    drumPlace,
    drumRow,
    drumSteps,
    drumVolume,
    eq,
    fillDrumRow,
    levelDrumPattern,
    meterMap,
    setDrumCell,
    setDrumHit,
    songProfile,
    sub,
    toFloat,
    type DrumCell,
    type DrumLevel,
    type DrumPattern,
    type Rat,
    type Song,
  } from "@mmlce/core";
  import { drumBarsThatFit, drumBoard, drumChars, drumLoop, firstDrumTrack, planDrumPattern, type DrumChars, type DrumGroup, type DrumLoop, type DrumProblem, type GoodDrumPlan, type PhrasePlan } from "@mmlce/mml";
  import { barsToSongEnd, beatIndex, cellBefore, DRUM_FILLS, DRUM_KEY, drumBarsOf, drumCellStyle, drumPages, drumTick, readDrumPrefs, widestPart, type DrumPart } from "./drumPanel";
  import { t } from "./i18n.svelte";
  import { movedTooFar } from "./longPress";
  import { loadStored, saveStored } from "./persist";
  import { heardRange, phraseMarks } from "./phrasePanel";
  import PopMenu, { type PopItem } from "./PopMenu.svelte";
  import type { SpanMarks } from "./similarSpans";

  /**
   * 드럼 무늬 넣기 패널 (실험실 drumPattern). 보기 아래에 뜨고 폰에서는 화면 전체를 쓴다. 떠 있는 동안에도 곡을 고치고 커서와 트랙을 옮길 수 있고,
   * 그러면 넣을 곳과 표시와 글자 수가 따라 바뀐다. 줄이 무엇인지, 몇 개까지 켤 수 있는지, 어디에 넣는지는 모두 @mmlce/mml의 drumBoard와 planDrumPattern에서 읽는다
   */
  interface Props {
    song: Song;
    /** 폰: 화면 전체 */
    sheet: boolean;
    /** 폰: 아래 한 줄로 내려 보기를 보는 중 */
    folded: boolean;
    cursor: Rat;
    activeTrackId: string | undefined;
    locked: ReadonlySet<string>;
    trackName: (id: string) => string;
    /** 줄 이름 */
    laneName: (group: DrumGroup, id: string) => string;
    /** 듣는 중인 것 */
    listening: "loop" | "after" | undefined;
    /** 무늬 듣기가 지금 치는 자리 (무늬 처음이 0, 온음표 단위) */
    playAt: number | undefined;
    problemText: (problem: Exclude<Extract<PhrasePlan, { ok: false }>["problem"], "no-place" | "no-notes">) => string;
    onshow: (shown: { readonly marks: SpanMarks; readonly text: string } | undefined) => void;
    onsound: (trackId: string, pitch: number, vol: number) => void;
    onloop: (loop: DrumLoop) => void;
    /** 듣는 중에 무늬가 바뀌었다 */
    onfollow: (loop: DrumLoop) => void;
    onlisten: (song: Song, from: Rat, to: Rat) => void;
    onstop: () => void;
    oninsert: (make: (target: Song) => PhrasePlan | undefined) => Promise<boolean>;
    /** 이 트랙을 선택한다 */
    onpick: (trackId: string) => void;
    onclose: () => void;
  }
  let { song, sheet, folded = $bindable(), cursor, activeTrackId, locked, trackName, laneName, listening, playAt, problemText, onshow, onsound, onloop, onfollow, onlisten, onstop, oninsert, onpick, onclose }: Props = $props();

  const uid = $props.id();
  const first = loadStored(DRUM_KEY, readDrumPrefs);
  let pattern = $state.raw<DrumPattern>(first.pattern);
  let level = $state<DrumLevel>(first.level);
  let bars = $state(first.bars);
  let length = $state(first.length);
  let clear = $state(first.clear);
  $effect(() => saveStored(DRUM_KEY, JSON.stringify({ pattern, level, bars, length, clear })));

  const LEVEL_NAME = { soft: "ui.drumSoft", mid: "ui.drumMid", strong: "ui.drumStrong" } as const;
  const CELL_NAME = { "16": "ui.drumCell16", "8": "ui.drumCell8", "8t": "ui.drumCell8t" } as const;

  // ── 줄과 칸 ──
  const profile = $derived(songProfile(song));
  const groups = $derived(drumBoard(song, activeTrackId, locked));
  const meters = $derived(meterMap(song.timeSig));
  const place = $derived(drumPlace(meters, cursor, bars));
  const bar = $derived(sub(place.first.end, place.first.start));
  const beats = $derived(drumBeats(meters, place.first));
  const cells = $derived(drumCellsFor(bar));
  const usable = $derived(groups.some((g) => g.voices > 0));
  const lanes = $derived(groups.flatMap((group) => group.lanes.map((lane) => ({ ...lane, group }))));
  /** 같은 자리에 켤 수 있는 수. 줄마다 악보가 달라 막히지 않으면 undefined */
  const most = $derived(groups.find((g) => g.lanes.length > g.voices)?.voices);
  let expanded = $state(false);
  /** 줄이 적으면 모두 보인다. 접어도 켠 칸이 있는 줄은 보인다 */
  const foldable = $derived(lanes.some((l) => !DRUM_FIRST_LANES.has(l.id)) && lanes.some((l) => DRUM_FIRST_LANES.has(l.id)));
  const shownLanes = $derived(lanes.filter((l) => !foldable || expanded || DRUM_FIRST_LANES.has(l.id) || activeDrumHits(pattern, l.id, bar).length > 0));
  const hiddenCount = $derived(lanes.length - lanes.filter((l) => DRUM_FIRST_LANES.has(l.id) || activeDrumHits(pattern, l.id, bar).length > 0).length);

  // ── 쪽 ──
  let gridWidth = $state(0);
  const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
  const sixteenths = $derived(Math.max(8, Math.floor(gridWidth / (sheet || coarse ? 32 : 21))));
  const pages = $derived(drumPages(bar, beats, pattern.bars, sixteenths));
  const widest = $derived(widestPart(pages));
  let pageAt = $state(0);
  const page = $derived(Math.min(pageAt, pages.length - 1));
  const inPart = (p: DrumPart, b: number, at: Rat) => p.bar === b && cmp(at, p.from) >= 0 && cmp(at, p.to) < 0;
  const pageHas = $derived(pages.map((parts) => lanes.some((l) => activeDrumHits(pattern, l.id, bar).some((h) => parts.some((p) => inPart(p, h.bar, h.at))))));
  function pageName(parts: readonly DrumPart[]): string {
    const p = parts[0]!;
    if (p.of === 1) return t("ui.drumBar", { n: p.bar + 1 });
    if (p.of === 2) return t(p.index === 0 ? "ui.drumPageFront" : "ui.drumPageBack", { n: p.bar + 1 });
    return t("ui.drumPageN", { n: p.bar + 1, part: p.index + 1 });
  }

  const now = $derived(drumTick(playAt));
  const nowIn = $derived.by(() => {
    if (!now) return undefined;
    const n = div(now, bar);
    const b = Math.floor(n.n / n.d);
    return { bar: b, at: b === 0 ? now : sub(now, bar) };
  });
  const isNow = (b: number, at: Rat, cell: Rat) => !!nowIn && nowIn.bar === b && cmp(at, nowIn.at) <= 0 && cmp(nowIn.at, add(at, cell)) < 0;
  const placeText = (b: number, at: Rat) => {
    const k = beatIndex(beats, at);
    const inside = div(sub(at, beats[k]!), sub(beats[k + 1] ?? bar, beats[k]!));
    return t("ui.checkPlace", { bar: b + 1, beat: Math.round((k + 1 + toFloat(inside)) * 100) / 100 });
  };

  // ── 알림 (패널 안) ──
  let notice = $state.raw<{ readonly text: string; readonly back?: DrumPattern } | undefined>(undefined);
  /** 되돌릴 것이 있는 바꾸기 */
  function change(next: DrumPattern, text?: string) {
    notice = text ? { text, back: pattern } : undefined;
    pattern = next;
  }

  // ── 켜고 끄기 ──
  type Lane = (typeof lanes)[number];
  const roomOf = (lane: Lane) => ({ length: bar, lanes: lane.group.lanes.map((l) => l.id), voices: lane.group.voices });
  const levelAt = (lane: Lane, b: number, at: Rat) => activeDrumHits(pattern, lane.id, bar).find((h) => h.bar === b && eq(h.at, at))?.level;
  const sound = (lane: Lane, how: DrumLevel) => onsound(lane.group.tracks[0] ?? activeTrackId!, lane.pitch, drumVolume(how, profile));
  /** 칸을 how로 켜거나(볼륨 바꾸기도) undefined로 끈다. 한도에 걸리면 까닭을 알리고 false */
  function set(lane: Lane, b: 0 | 1, at: Rat, how: DrumLevel | undefined, silent = false): boolean {
    const next = setDrumHit(pattern, lane.id, b, at, how, roomOf(lane));
    if (!next) {
      notice = { text: t("ui.drumFull", { count: lane.group.voices }) };
      return false;
    }
    notice = undefined;
    pattern = next;
    if (how && !silent) sound(lane, how);
    return true;
  }

  /**
   * 누름 하나. 마우스는 누르는 순간 바뀌고, 손가락과 펜은 떼거나(톡) 옆 칸으로 옮길 때 바뀐다: 줄을 위아래로 넘기거나 길게 누르려던 손가락이 칸을 켜지 않게.
   * 끌면 지나간 칸이 처음 칸과 같은 동작을 한다 (한 줄 안에서만)
   */
  let press: { id: number; lane: Lane; bar: 0 | 1; at: Rat; how: DrumLevel | undefined; x: number; y: number; started: boolean; timer: ReturnType<typeof setTimeout> | undefined; from: HTMLElement } | undefined;
  function endPress() {
    clearTimeout(press?.timer);
    press = undefined;
  }
  $effect(() => endPress);
  function cellDown(e: PointerEvent, lane: Lane, b: 0 | 1, at: Rat) {
    if (press) {
      // 두 번째 손가락: 켜려던 것을 그만둔다
      if (press.id !== e.pointerId) endPress();
      return;
    }
    if (e.button !== 0 || (e.ctrlKey && e.pointerType === "mouse")) return;
    const from = e.currentTarget as HTMLElement;
    // 손가락은 누른 칸에 붙잡힌다. 옆 칸으로 끈 것을 알 수 있게 놓아준다
    if (from.hasPointerCapture(e.pointerId)) from.releasePointerCapture(e.pointerId);
    focus = { lane: lane.id, bar: b, at };
    const mouse = e.pointerType === "mouse";
    press = { id: e.pointerId, lane, bar: b, at, how: levelAt(lane, b, at) ? undefined : level, x: e.clientX, y: e.clientY, started: mouse, timer: undefined, from };
    if (mouse) set(lane, b, at, press.how);
    else
      press.timer = setTimeout(() => {
        if (!press || press.started) return;
        endPress();
        openCell(from, lane, b, at);
      }, 500);
  }
  function pointerMove(e: PointerEvent) {
    if (!press || press.id !== e.pointerId) return;
    if (!press.started && movedTooFar({ clientX: press.x, clientY: press.y }, e)) clearTimeout(press.timer);
    const el = document.elementFromPoint(e.clientX, press.y)?.closest<HTMLElement>("[data-cell]");
    if (!el || el.dataset.lane !== press.lane.id) return;
    const { lane, how } = press;
    const cell = drumCellIn(drumRow(pattern, lane.id), bar);
    if (!cell) return;
    const spots = pages[page]!.flatMap((p) => drumSteps(bar, cell).filter((s) => inPart(p, p.bar, s)).map((s) => ({ bar: p.bar, at: s })));
    const key = el.dataset.cell;
    const to = spots.findIndex((s) => cellKey(s.bar, s.at) === key);
    const was = spots.findIndex((s) => s.bar === press!.bar && eq(s.at, press!.at));
    if (to < 0 || was < 0 || to === was) return;
    clearTimeout(press.timer);
    if (!press.started) {
      press.started = true;
      set(lane, press.bar, press.at, how, true);
    }
    const step = to > was ? 1 : -1;
    for (let k = was + step; k !== to + step; k += step) if ((levelAt(lane, spots[k]!.bar, spots[k]!.at) === undefined) === (how !== undefined)) set(lane, spots[k]!.bar, spots[k]!.at, how, k !== to);
    press.bar = spots[to]!.bar;
    press.at = spots[to]!.at;
  }
  function pointerUp(e: PointerEvent) {
    if (!press || press.id !== e.pointerId) return;
    const { started, lane, bar: b, at, how, x, y } = press;
    endPress();
    if (!started && !movedTooFar({ clientX: x, clientY: y }, e)) set(lane, b, at, how);
  }
  function pointerCancel(e: PointerEvent) {
    if (press?.id === e.pointerId) endPress();
  }

  // ── 키보드: 칸 하나만 Tab으로 들어가고 화살표로 옮긴다 ──
  let focus = $state.raw<{ readonly lane: string; readonly bar: 0 | 1; readonly at: Rat } | undefined>(undefined);
  let grid = $state<HTMLElement>();
  const cellKey = (b: number, at: Rat) => `${b}:${at.n}/${at.d}`;
  /** Tab으로 들어갈 칸: 마지막에 있던 칸, 보이지 않으면 첫 칸 */
  const tabKey = $derived.by(() => {
    const parts = pages[page]!;
    const lane = shownLanes.find((l) => l.id === focus?.lane) ?? shownLanes[0];
    const cell = lane && drumCellIn(drumRow(pattern, lane.id), bar);
    if (!lane || !cell) return undefined;
    const steps = drumSteps(bar, cell);
    const at = focus && parts.some((p) => inPart(p, focus!.bar, focus!.at)) && steps.some((s) => eq(s, focus!.at)) ? cellKey(focus.bar, focus.at) : undefined;
    const p = parts[0]!;
    return `${lane.id} ${at ?? cellKey(p.bar, steps.find((s) => cmp(s, p.from) >= 0) ?? p.from)}`;
  });
  async function goTo(lane: Lane, b: 0 | 1, at: Rat) {
    focus = { lane: lane.id, bar: b, at };
    const k = pages.findIndex((parts) => parts.some((p) => inPart(p, b, at)));
    if (k >= 0) pageAt = k;
    await tick();
    grid?.querySelector<HTMLElement>(`[data-lane="${lane.id}"][data-cell="${cellKey(b, at)}"]`)?.focus();
  }
  function cellKeydown(e: KeyboardEvent, lane: Lane, b: 0 | 1, at: Rat, cell: DrumCell) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const steps = drumSteps(bar, cell);
    const k = steps.findIndex((s) => eq(s, at));
    const beside = (d: 1 | -1) => {
      const n = k + d;
      if (steps[n]) void goTo(lane, b, steps[n]);
      else if (d > 0 && b + 1 < pattern.bars) void goTo(lane, 1, steps[0]!);
      else if (d < 0 && b > 0) void goTo(lane, 0, steps.at(-1)!);
    };
    const row = (d: 1 | -1) => {
      const to = shownLanes[shownLanes.findIndex((l) => l.id === lane.id) + d];
      const c = to && drumCellIn(drumRow(pattern, to.id), bar);
      const spot = c && cellBefore(drumSteps(bar, c), at);
      if (to && spot) void goTo(to, b, spot);
    };
    const digit = ["1", "2", "3"].indexOf(e.key);
    if (e.key === "ArrowRight") beside(1);
    else if (e.key === "ArrowLeft") beside(-1);
    else if (e.key === "ArrowDown") row(1);
    else if (e.key === "ArrowUp") row(-1);
    else if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) set(lane, b, at, levelAt(lane, b, at) ? undefined : level);
    } else if (digit >= 0) set(lane, b, at, DRUM_LEVELS[digit]!);
    else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) openCell(e.currentTarget as HTMLElement, lane, b, at);
    else return;
    // 앱 단축키(재생, 커서 옮기기, 음 길이)로 새지 않게
    e.preventDefault();
    e.stopPropagation();
  }

  // ── 칸 메뉴와 줄 메뉴 ──
  let menu = $state.raw<{ readonly label: string; readonly items: readonly PopItem[]; readonly anchor: DOMRect; readonly from: HTMLElement } | undefined>(undefined);
  function openCell(from: HTMLElement, lane: Lane, b: 0 | 1, at: Rat) {
    const is = levelAt(lane, b, at);
    menu = {
      label: `${laneName(lane.group, lane.id)}, ${placeText(b, at)}`,
      from,
      anchor: from.getBoundingClientRect(),
      items: [
        ...DRUM_LEVELS.map((l) => ({ label: t("ui.drumLevelV", { name: t(LEVEL_NAME[l]), v: drumVolume(l, profile) }), checked: is === l, run: () => void set(lane, b, at, l) })),
        "-",
        { label: t("ui.drumOff"), disabled: !is, run: () => void set(lane, b, at, undefined) },
      ],
    };
  }
  function fill(lane: Lane, every: number | readonly Rat[]) {
    const done = fillDrumRow(pattern, lane.id, every, level, roomOf(lane));
    change(done.pattern, done.skipped > 0 ? t("ui.drumSkipped", { count: done.skipped, max: lane.group.voices }) : undefined);
    sound(lane, level);
  }
  function openRow(from: HTMLElement, lane: Lane) {
    const cell = drumCellIn(drumRow(pattern, lane.id), bar);
    menu = {
      label: laneName(lane.group, lane.id),
      from,
      anchor: from.getBoundingClientRect(),
      items: [
        ...DRUM_FILLS.map((n) => ({ label: t("ui.drumFill", { n }), run: () => fill(lane, n) })),
        { label: t("ui.drumFillBeat"), run: () => fill(lane, beats) },
        "-",
        { heading: t("ui.drumCellLength") },
        ...cells.map((c) => ({
          label: t(CELL_NAME[c]),
          checked: c === cell,
          run: () => {
            const done = setDrumCell(pattern, lane.id, c, bar);
            change(done.pattern, done.dropped > 0 ? t("ui.drumDropped", { count: done.dropped }) : undefined);
          },
        })),
        "-",
        { label: t("ui.drumHear"), run: () => sound(lane, level) },
        { label: t("ui.drumClearRow"), disabled: activeDrumHits(pattern, lane.id, bar).length === 0, run: () => change(clearDrumRow(pattern, lane.id), t("ui.drumRowCleared")) },
      ],
    };
  }
  function closeMenu(refocus: boolean) {
    const from = menu?.from;
    menu = undefined;
    if (refocus && from?.isConnected) from.focus({ preventScroll: true });
  }
  function clearAll() {
    // 지금 보이는 줄만: 다른 악기(드럼, 큰북·심벌즈)로 만들어 둔 무늬는 남긴다
    change({ ...pattern, rows: Object.fromEntries(Object.entries(pattern.rows).filter(([id]) => !lanes.some((l) => l.id === id))) }, t("ui.drumCleared"));
  }

  // ── 넣기 계산: 곡과 무늬가 바뀌면 잠깐 뒤에 다시 센다 (큰 곡에서 칸을 잇달아 켤 때 걸리지 않게) ──
  const optionsOf = (n = bars, p = pattern) => ({ at: cursor, trackId: activeTrackId, pattern: p, bars: n, length, clear, locked });
  interface Counted {
    readonly song: Song;
    readonly pattern: DrumPattern;
    readonly done: GoodDrumPlan | undefined;
    readonly problem: DrumProblem | undefined;
    readonly chars: readonly DrumChars[];
  }
  let counted = $state.raw<Counted | undefined>(undefined);
  $effect(() => {
    const [target, options] = [song, optionsOf()];
    const timer = setTimeout(() => {
      const done = planDrumPattern(target, options);
      counted = { song: target, pattern: options.pattern, done: done.ok ? done : undefined, problem: done.ok ? undefined : done.problem, chars: done.ok ? drumChars(target, done) : [] };
    }, 90);
    return () => clearTimeout(timer);
  });
  const good = $derived(counted?.done);
  const over = $derived(Math.max(0, ...(counted?.chars ?? []).map((c) => c.after - c.limit)));
  /** 한도에 가장 가까운(또는 가장 많이 넘은) 트랙 */
  const fullest = $derived((counted?.chars ?? []).reduce<DrumChars | undefined>((top, c) => (!top || c.after / c.limit > top.after / top.limit ? c : top), undefined));
  const laneTrack = $derived(new Map([...(good?.parts ?? [])].flatMap(([id, parts]) => parts.map((p) => [p, id] as const)).reverse()));
  const nameOf = (id: string) => (song.tracks.some((x) => x.id === id) ? trackName(id) : t("ui.phraseNewTrack"));
  const partsText = (id: string) => (good?.parts.get(id) ?? []).map((p) => lanes.find((l) => l.id === p)).flatMap((l) => (l ? [laneName(l.group, l.id)] : [])).join(", ");

  /** 한도를 넘을 때만: 볼륨을 하나로 했을 때의 글자 수와 들어가는 마디 수. 곡이 크면 오래 걸려 화면을 멈추지 않게 나눠 잰다 */
  let advice = $state.raw<{ readonly of: Counted; readonly flat: number | undefined; readonly bars: number | undefined } | undefined>(undefined);
  $effect(() => {
    const of = counted;
    if (!of?.done || over === 0) return;
    const options = untrack(() => optionsOf());
    let on = true;
    const pause = () => new Promise<boolean>((done) => setTimeout(() => done(on), 0));
    void (async () => {
      if (!(await pause())) return;
      const mixed = new Set(lanes.flatMap((l) => activeDrumHits(of.pattern, l.id, bar).map((h) => h.level))).size > 1;
      let flat: number | undefined;
      if (mixed) {
        const done = planDrumPattern(of.song, { ...options, pattern: levelDrumPattern(of.pattern) });
        if (done.ok) flat = Math.max(0, ...drumChars(of.song, done).map((c) => c.after - c.limit));
      }
      if (!(await pause())) return;
      advice = { of, flat, bars: undefined };
      const fit = await drumBarsThatFit(of.song, options, of.done!.place.bars - 1, pause);
      if (on && fit !== undefined) advice = { of, flat, bars: fit };
    })();
    return () => (on = false);
  });
  const advised = $derived(over > 0 && advice?.of === counted ? advice : undefined);

  const stripText = $derived(good ? t("ui.drumStrip", { from: good.place.first.number, to: good.place.first.number + good.place.bars - 1 }) : "");
  $effect(() => {
    const next = good ? { marks: phraseMarks(song, good.plan, activeTrackId), text: stripText } : undefined;
    untrack(() => onshow(next));
  });
  $effect(() => () => onshow(undefined));

  const toEnd = $derived(barsToSongEnd(song, place));
  const problem = $derived.by(() => {
    if (groups.length === 0) return t("ui.drumNotHere");
    if (!usable) return t("ui.drumNoTrack");
    if (cells.length === 0) return t("ui.drumMeter");
    return undefined;
  });
  /** 다른 악기의 트랙을 선택했을 때 바로 옮겨 갈 트랙 (좁은 화면은 패널이 트랙 목록을 가린다) */
  const goodTrack = $derived(groups.length === 0 ? firstDrumTrack(song, locked) : undefined);
  const planProblem = $derived.by(() => {
    const p = counted?.problem;
    if (!p || problem) return undefined;
    if (p === "empty") return t("ui.drumEmpty");
    if (p === "crowded") return t("ui.drumCrowded", { count: most ?? 1 });
    if (p === "not-drum" || p === "no-track" || p === "meter" || p === "no-place" || p === "no-notes") return undefined;
    return `${t("ui.phraseRefused")} ${problemText(p)}`;
  });
  const lockedNames = $derived(groups.flatMap((g) => g.locked).map(trackName).join(", "));
  const otherNames = $derived(groups.flatMap((g) => g.other).map(trackName).join(", "));

  // ── 듣기 ──
  function hearLoop() {
    if (listening === "loop") return onstop();
    const loop = drumLoop(song, optionsOf());
    if (loop) onloop(loop);
  }
  $effect(() => {
    // 칸, 음 길이, 커서의 템포가 바뀌면 듣는 소리를 갈아 끼운다
    const loop = listening === "loop" ? drumLoop(song, { at: cursor, trackId: activeTrackId, pattern, length, locked }) : undefined;
    untrack(() => {
      if (loop) onfollow(loop);
      else if (listening === "loop") onstop();
    });
  });
  function hearAfter() {
    if (listening === "after") return onstop();
    const done = planDrumPattern(song, optionsOf());
    if (done.ok) onlisten(done.plan.song, done.place.from, heardRange(done.plan)[1]);
  }

  // ── 넣기 ──
  let working = $state(false);
  async function insert() {
    if (!good || working) return;
    working = true;
    onstop();
    const options = optionsOf();
    try {
      // 입력창에 남은 글을 곡에 넣은 뒤의 곡으로 다시 센다
      const done = await oninsert((target) => {
        const made = planDrumPattern(target, options);
        return made.ok ? made.plan : undefined;
      });
      if (done && sheet) folded = true;
    } finally {
      working = false;
    }
  }

  // ── 폰: 두 화면과 쪽 밀기 ──
  let where = $state(false);
  let swipe: { id: number; x: number; y: number } | undefined;
  function swipeUp(e: PointerEvent) {
    const from = swipe;
    swipe = undefined;
    if (!from || from.id !== e.pointerId || pages.length < 2) return;
    const dx = e.clientX - from.x;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.clientY - from.y) * 1.5) return;
    pageAt = Math.min(pages.length - 1, Math.max(0, page + (dx < 0 ? 1 : -1)));
  }
</script>

<svelte:window onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={pointerCancel} />

{#snippet levelBar(l: DrumLevel | undefined)}<i class="fill {l ?? ''}"></i>{/snippet}

{#snippet clearButton()}<button disabled={!lanes.some((l) => drumRow(pattern, l.id).hits.length > 0)} onclick={clearAll}>{t("ui.drumClear")}</button>{/snippet}

{#snippet head()}
  <span class="field">
    {#if !sheet}<span class="muted">{t("ui.drumLength")}</span>{/if}
    <span class="seg" role="group" aria-label={t("ui.drumLength")}>
      {#each [1, 2] as const as n (n)}
        <button class:on={pattern.bars === n} aria-pressed={pattern.bars === n} onclick={() => change({ ...pattern, bars: n })}>{t("ui.drumBars", { n })}</button>
      {/each}
    </span>
  </span>
  <span class="field">
    {#if !sheet}<span class="muted">{t("ui.drumLevel")}</span>{/if}
    <span class="seg" role="group" aria-label={t("ui.drumLevel")}>
      {#each DRUM_LEVELS as l (l)}
        {@const text = t("ui.drumLevelV", { name: t(LEVEL_NAME[l]), v: drumVolume(l, profile) })}
        <button class="level" class:on={level === l} aria-pressed={level === l} aria-label={text} onclick={() => (level = l)}>
          <span class="chip">{@render levelBar(l)}</span>{sheet ? t(LEVEL_NAME[l]) : text}
        </button>
      {/each}
    </span>
  </span>
  <button onclick={hearLoop}>{listening === "loop" ? `■ ${t("ui.stop")}` : `▶ ${t(sheet ? "ui.spansListen" : "ui.drumListen")}`}</button>
  {#if !sheet}{@render clearButton()}{/if}
{/snippet}

{#snippet gridView()}
  {#if pages.length > 1}
    <div class="pages" role="group" aria-label={t("ui.drumPages")}>
      {#each pages as parts, k (k)}
        <button class:on={page === k} aria-pressed={page === k} onclick={() => (pageAt = k)}>{pageName(parts)}<i class:has={pageHas[k]}></i></button>
      {/each}
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="grid" bind:this={grid}>
    <div class="line ruler" onpointerdown={(e) => (swipe = { id: e.pointerId, x: e.clientX, y: e.clientY })} onpointerup={swipeUp} onpointercancel={() => (swipe = undefined)}>
      <span class="name"></span>
      <div class="cells" bind:clientWidth={gridWidth}>
        {#each pages[page]! as p (p.bar)}
          <div class="part">
            {#each p.beats as b (`${b.n}/${b.d}`)}
              {@const k = beats.findIndex((x) => eq(x, b))}
              <span class="beat" class:bar={k === 0} style={drumCellStyle(p, b, sub(beats[k + 1] ?? bar, b), widest)}>{k === 0 ? t("ui.drumBar", { n: p.bar + 1 }) : k + 1}</span>
            {/each}
          </div>
        {/each}
      </div>
    </div>
    {#each shownLanes as lane (lane.id)}
      {@const row = drumRow(pattern, lane.id)}
      {@const cell = drumCellIn(row, bar)}
      {@const name = laneName(lane.group, lane.id)}
      {@const to = laneTrack.get(lane.id)}
      <div class="line">
        <button class="name" aria-haspopup="menu" aria-label={t("ui.drumRowMenu", { part: name })} onclick={(e) => openRow(e.currentTarget, lane)}>
          <span class="part-name">{name}</span>
          {#if !sheet && to}<small>{nameOf(to)}</small>{/if}
          {#if cell && (!sheet || cell !== "16")}<span class="cell-name">{t(CELL_NAME[cell])}{sheet ? "" : " ▾"}</span>{/if}
        </button>
        <div class="cells">
          {#if cell}
            {@const long = drumCellLength(cell)}
            {#each pages[page]! as p (p.bar)}
              <div class="part">
                {#each drumSteps(bar, cell).filter((s) => inPart(p, p.bar, s)) as at (`${at.n}/${at.d}`)}
                  {@const hit = drumHitAt(row, p.bar, at)?.level}
                  <button
                    class="cell"
                    class:lit={!!hit}
                    class:odd={beatIndex(beats, at) % 2 === 1}
                    class:now={isNow(p.bar, at, long)}
                    style={drumCellStyle(p, at, long, widest)}
                    data-lane={lane.id}
                    data-cell={cellKey(p.bar, at)}
                    tabindex={tabKey === `${lane.id} ${cellKey(p.bar, at)}` ? 0 : -1}
                    aria-pressed={!!hit}
                    aria-label={`${name}, ${placeText(p.bar, at)}${hit ? `, ${t(LEVEL_NAME[hit])}` : ""}`}
                    onpointerdown={(e) => cellDown(e, lane, p.bar, at)}
                    onclick={(e) => {
                      // 화면 읽기 프로그램의 누르기 (누름 없이 click만 온다)
                      if (e.detail === 0 && !(e as unknown as PointerEvent).pointerType) set(lane, p.bar, at, hit ? undefined : level);
                    }}
                    oncontextmenu={(e) => {
                      e.preventDefault();
                      endPress();
                      openCell(e.currentTarget, lane, p.bar, at);
                    }}
                    onfocus={() => (focus = { lane: lane.id, bar: p.bar, at })}
                    onkeydown={(e) => cellKeydown(e, lane, p.bar, at, cell)}
                  >{#if hit}{@render levelBar(hit)}{/if}</button>
                {/each}
              </div>
            {/each}
          {/if}
        </div>
      </div>
    {/each}
  </div>
{/snippet}

<!-- 알림 줄: 칸이 스크롤되어도 늘 보이게 본문 밖에 둔다 -->
{#snippet gridUnder()}
  <div class="under">
    {#if foldable}<button class="link" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>{expanded ? `▾ ${t("ui.drumLess")}` : `▸ ${t("ui.drumMore", { count: hiddenCount })}`}</button>{/if}
    {#if sheet}{@render clearButton()}{/if}
    <p class="notice" role="status">
      {#if notice}<span class="msg-warn">{notice.text}</span>{#if notice.back}<button class="small" onclick={() => {
        pattern = notice!.back!;
        notice = undefined;
      }}>{t("ui.phraseRestore")}</button>{/if}
      {:else}<span class="muted">{t(sheet ? "ui.drumHintShort" : "ui.drumHint")}{most === undefined ? "" : ` ${t("ui.drumHintMost", { count: most })}`}</span>{/if}
    </p>
  </div>
{/snippet}

{#snippet whereView()}
  <div class="opt">
    <span class="muted">{t("ui.drumStart")}</span>
    <span><b>{t("ui.drumBar", { n: place.first.number })}</b> <span class="muted">({t("ui.drumStartHelp")})</span></span>
  </div>
  <div class="opt" role="group" aria-label={t("ui.drumRepeat")}>
    <span class="muted">{t("ui.drumRepeat")}</span>
    <span class="row">
      <input type="number" min="1" inputmode="numeric" aria-label={t("ui.drumRepeatBars")} value={bars} onchange={(e) => {
        bars = drumBarsOf(e.currentTarget.value) ?? bars;
        e.currentTarget.value = String(bars);
      }} />
      <span>{t("ui.drumBarsUnit")}</span>
      {#each [4, 8, 16] as n (n)}<button class="small" class:on={bars === n} aria-pressed={bars === n} aria-label={t("ui.drumBars", { n })} onclick={() => (bars = n)}>{n}</button>{/each}
      <button class="small" disabled={toEnd === undefined} onclick={() => (bars = toEnd ?? bars)}>{t("ui.drumToEnd")}</button>
    </span>
  </div>
  <label class="opt">
    <span class="muted">{t("ui.drumNoteLength")}</span>
    <select bind:value={length}>
      <option value="next">{t("ui.drumNext")}</option>
      <option value="cell">{t("ui.drumOneCell")}</option>
    </select>
  </label>
  <div class="old" role="radiogroup" aria-label={t("ui.drumOld")}>
    <strong>{t("ui.drumOld")}</strong>
    <label><input type="radio" name="{uid}-clear" checked={clear === "all"} onchange={() => (clear = "all")} /> {t("ui.drumOldAll")}</label>
    <label><input type="radio" name="{uid}-clear" checked={clear === "used"} onchange={() => (clear = "used")} /> {t("ui.drumOldUsed")}</label>
  </div>
  <div class="chars" aria-live="polite">
    <strong>{t("ui.drumChars")} <span class="muted">{t("ui.drumCharsHow")}</span></strong>
    {#each counted?.chars ?? [] as c (c.id)}
      {@const full = Math.max(c.limit, c.after, c.before)}
      <div class="count">
        <span>{nameOf(c.id)}{partsText(c.id) ? ` · ${partsText(c.id)}` : ""}</span>
        <span class="tally" class:problem={c.after > c.limit}>{c.before.toLocaleString()} → {c.after.toLocaleString()} / {c.limit.toLocaleString()}</span>
        <span class="meter" class:problem={c.after > c.limit}><i style:width="{(Math.min(c.before, c.after) / full) * 100}%"></i><i class="more" style:width="{(Math.max(0, c.after - c.before) / full) * 100}%"></i></span>
      </div>
    {/each}
    {#if good}<p class="muted">{t("ui.drumCount", { incoming: good.plan.stats.incoming, removed: good.plan.stats.removed })}{sheet ? ` ${t("ui.drumFoldHelp")}` : ""}</p>{/if}
    {#if planProblem}<p class="muted">{planProblem}</p>{/if}
    {#if place.afterPickup}<p>{t("ui.drumPickup")}</p>{/if}
    {#if place.stop}<p class="msg-warn">{t("ui.drumStopped", { bar: place.stop.number, count: place.bars })}</p>{/if}
    {#if good?.divided}<p>{t("ui.drumDivided")}</p>{/if}
    {#if lockedNames}<p>{t("ui.drumLocked", { names: lockedNames })}</p>{/if}
    {#if otherNames}<p>{t("ui.drumOther", { names: otherNames })}</p>{/if}
  </div>
{/snippet}

{#snippet foot()}
  {#if sheet && notice?.back}<p class="sum" role="status">{notice.text} <button class="small" onclick={() => {
    pattern = notice!.back!;
    notice = undefined;
  }}>{t("ui.phraseRestore")}</button></p>{/if}
  {#if over > 0}
    <div class="excess">
      <p class="msg-warn">{t("ui.drumOver", { count: over.toLocaleString() })}</p>
      {#if advised?.flat !== undefined}<p>{advised.flat > 0 ? t("ui.drumFlatOver", { count: advised.flat.toLocaleString() }) : t("ui.drumFlatFits")}</p>{/if}
      <span class="row">
        {#if advised?.flat !== undefined}<button class="small" onclick={() => change(levelDrumPattern(pattern), t("ui.drumLeveled"))}>{t("ui.drumFlat")}</button>{/if}
        {#if advised?.bars}<button class="small" onclick={() => (bars = advised!.bars!)}>{t("ui.drumFewer", { n: advised.bars })}</button>{/if}
      </span>
    </div>
  {/if}
  <!-- 글자 수와 없어질 음은 본문을 내리지 않아도 넣기 전에 보이게 한다. 트랙이 여럿이면 한도에 가장 가까운 트랙을 보인다 -->
  {#if good && fullest}
    <p class="sum" data-testid="drum-sum">
      <span class="tally" class:problem={fullest.after > fullest.limit} title={nameOf(fullest.id)}>{t("ui.drumChars")} {fullest.before.toLocaleString()} → {fullest.after.toLocaleString()} / {fullest.limit.toLocaleString()}</span>
      <span>{t("ui.drumRemoved", { count: good.plan.stats.removed })}</span>
    </p>
  {/if}
  <button disabled={!good} onclick={hearAfter}>{listening === "after" ? `■ ${t("ui.stop")}` : `▶ ${t("ui.drumWithSong")}`}</button>
  <button class="primary" disabled={!good || working} onclick={() => void insert()}>{t(over > 0 ? "ui.drumInsertAnyway" : "ui.phraseInsert")}</button>
{/snippet}

<aside class="drum-panel" class:sheet class:folded={sheet && folded} aria-label={t("ui.labDrumPattern")}>
  {#if sheet && folded}
    <strong class="grow">{t("ui.labDrumPattern")}</strong>
    <button onclick={() => (folded = false)}>{t("ui.drumUnfold")}</button>
    <button class="icon" aria-label={t("ui.close")} onclick={onclose}>✕</button>
  {:else}
    <header>
      {#if sheet && where}<button onclick={() => (where = false)}>‹ {t("ui.drumBack")}</button>{/if}
      <strong>{t(sheet && where ? "ui.phraseWhere" : "ui.labDrumPattern")}</strong>
      <small class="lab">{t("ui.labBadge")}</small>
      <span class="grow head">{#if !sheet && !problem}{@render head()}{/if}</span>
      {#if sheet && !problem}<button onclick={() => (folded = true)}>{t("ui.drumFold")}</button>{/if}
      <button class="icon" aria-label={t("ui.close")} onclick={onclose}>✕</button>
    </header>
    {#if problem}
      <p class="empty">{problem}</p>
      {#if goodTrack}<p class="empty"><button onclick={() => onpick(goodTrack)}>{t("ui.drumPick", { name: trackName(goodTrack) })}</button></p>{/if}
      {#if lockedNames}<p class="empty">{t("ui.drumLocked", { names: lockedNames })}</p>{/if}
    {:else if sheet}
      {#if where}
        <div class="body where">{@render whereView()}</div>
        <footer>{@render foot()}</footer>
      {:else}
        <div class="tools">{@render head()}</div>
        <div class="body">{@render gridView()}</div>
        {@render gridUnder()}
        <footer><span class="grow"></span><button class="primary" onclick={() => (where = true)}>{t("ui.drumToWhere")} ›</button></footer>
      {/if}
    {:else}
      <div class="two">
        <div class="pattern">
          <div class="body">{@render gridView()}</div>
          {@render gridUnder()}
        </div>
        <section aria-label={t("ui.phraseWhere")}>
          <div class="body where"><strong>{t("ui.phraseWhere")}</strong>{@render whereView()}</div>
          <footer>{@render foot()}</footer>
        </section>
      </div>
    {/if}
  {/if}
</aside>
{#if menu}{#key menu}<PopMenu label={menu.label} items={menu.items} anchor={menu.anchor} onclose={closeMenu} />{/key}{/if}

<style>
  .drum-panel {
    --drum: #e8853a;
    --drum-soft: #f3b487;
    --drum-strong: #c85a0c;
    --row-h: 30px;
    --name-w: 13.5rem;
    container-type: inline-size;
    position: absolute;
    inset: auto 8px 6px;
    height: var(--drum-h);
    display: flex;
    flex-direction: column;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    font-size: var(--size-body);
    word-break: keep-all;
    /* 상태줄 위 알림(30)보다 위, 위 띠의 메뉴(49)보다 아래 (악구 보관함과 같다) */
    z-index: 31;
  }
  .sheet {
    --row-h: 44px;
    --name-w: 5.4rem;
    position: fixed;
    inset: 0;
    height: auto;
    border: 0;
    border-radius: 0;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    z-index: 50;
  }
  .sheet.folded {
    position: absolute;
    inset: auto 0 0;
    height: var(--drum-h);
    padding: 0 12px;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    border-top: 1px solid var(--line);
    z-index: 31;
  }
  header,
  footer,
  .tools {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    padding: 8px 12px;
  }
  header {
    flex-wrap: nowrap;
  }
  header > strong,
  header > button {
    flex: none;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px 10px;
  }
  @container (max-width: 56rem) {
    .head .field > .muted {
      display: none;
    }
  }
  header > strong {
    font-size: var(--size-title);
  }
  .tools {
    padding-top: 0;
    gap: 8px;
  }
  .old input {
    margin: 0;
  }
  footer {
    justify-content: space-between;
    border-top: 1px solid var(--line);
  }
  .sheet footer > button {
    min-height: 44px;
    flex: 1;
  }
  .two {
    flex: 1 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) min(21rem, 38%);
    border-top: 1px solid var(--line);
  }
  section {
    min-height: 0;
    display: flex;
    flex-direction: column;
    border-left: 1px solid var(--line);
  }
  .pattern {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .body {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    /* 줄을 펼쳐 스크롤 막대가 생겨도 칸 폭이 바뀌지 않게 */
    scrollbar-gutter: stable;
    padding: 8px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  /* 스크롤 막대 자리를 늘 비워 두므로 오른쪽 여백은 그만큼 줄여, 칸이 쓰는 폭을 지킨다 */
  .pattern .body {
    padding-right: 0;
  }
  .where {
    gap: 7px;
  }
  .sheet .where {
    gap: 12px;
  }
  .body > :global(*) {
    flex: none;
  }
  p {
    margin: 0;
  }
  .empty {
    margin: 0;
    padding: 14px 12px 0;
  }
  .grow {
    flex: 1;
  }
  .lab {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
  .small,
  .muted,
  .chars p {
    font-size: var(--size-label);
  }
  .field,
  .row {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .level {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .chip {
    position: relative;
    width: 18px;
    height: 16px;
    border: 1px solid var(--drum-strong);
    border-radius: var(--radius-check);
    background: var(--panel);
  }
  /* 볼륨은 막대 높이와 색 진하기로 함께 보인다 */
  .fill {
    position: absolute;
    inset: auto 2px 2px;
    border-radius: var(--progress-radius);
    pointer-events: none;
  }
  .fill.soft {
    height: 30%;
    background: var(--drum-soft);
  }
  .fill.mid {
    height: 60%;
    background: var(--drum);
  }
  .fill.strong {
    height: calc(100% - 4px);
    background: var(--drum-strong);
  }
  .pages {
    display: flex;
    gap: 6px;
  }
  .pages button {
    flex: 1;
    max-width: 12rem;
    padding: 4px 6px 6px;
    font-size: var(--size-label);
  }
  .pages i {
    display: block;
    height: 3px;
    margin-top: 3px;
    border-radius: var(--progress-radius);
  }
  .pages i.has {
    background: var(--drum);
  }
  .grid {
    display: flex;
    flex-direction: column;
    gap: 4px;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .line {
    display: grid;
    grid-template-columns: var(--name-w) minmax(0, 1fr);
    gap: 8px;
    align-items: stretch;
    height: var(--row-h);
  }
  .ruler {
    height: 20px;
    touch-action: pan-y;
  }
  .sheet .ruler {
    height: 28px;
  }
  .cells {
    display: flex;
    gap: 16px;
    min-width: 0;
  }
  .part {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
  }
  .beat {
    position: absolute;
    bottom: 0;
    font-size: var(--size-label);
    color: var(--muted);
    white-space: nowrap;
  }
  .beat.bar {
    color: var(--text);
    font-weight: 600;
  }
  button.name {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: auto;
    padding: 0 8px;
    text-align: left;
    background: var(--panel);
  }
  .sheet button.name {
    padding: 0 6px;
    flex-wrap: wrap;
    gap: 0 4px;
    align-content: center;
    font-size: var(--size-label);
    line-height: 1.2;
    white-space: normal;
  }
  .part-name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name small {
    flex: none;
    max-width: 5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 0 5px;
    border-radius: var(--radius-check);
    background: var(--bg-active);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
  .cell-name {
    margin-left: auto;
    color: var(--muted);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
  .sheet .cell-name {
    margin-left: 0;
  }
  .cell {
    position: absolute;
    top: 0;
    bottom: 0;
    height: auto;
    min-width: 0;
    min-height: 0;
    padding: 0;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-check);
    background: var(--bg);
    /* 위아래로는 줄을 넘기고, 옆으로 끌면 칠한다 */
    touch-action: pan-y;
  }
  .cell.odd {
    background: var(--bg-active);
  }
  .cell.lit {
    background: var(--panel);
    border-color: var(--drum-strong);
  }
  .cell.now {
    box-shadow: 0 0 0 2px var(--accent);
  }
  .cell:focus-visible {
    outline: 2px solid var(--accent-focus);
    outline-offset: 1px;
    z-index: 1;
  }
  .under {
    flex: none;
    padding: 2px 12px;
    border-top: 1px solid var(--line);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }
  .link {
    border: 0;
    padding: 4px 2px;
    background: none;
    color: var(--accent-text);
  }
  .notice {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--ctl-h);
  }
  .opt {
    display: grid;
    grid-template-columns: 4.5em minmax(0, 1fr);
    align-items: center;
    gap: 8px;
  }
  .opt input {
    width: 4.5em;
  }
  .old,
  .chars {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .old label {
    min-height: 0;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .sheet .old label {
    min-height: 36px;
  }
  .count {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 8px;
  }
  .tally {
    font-variant-numeric: tabular-nums;
  }
  .tally.problem {
    color: var(--danger);
  }
  .meter {
    grid-column: 1 / -1;
    display: flex;
    height: 6px;
    border-radius: var(--progress-radius);
    overflow: hidden;
    background: var(--bg-active);
  }
  .meter i {
    background: color-mix(in srgb, var(--accent) 60%, var(--panel));
  }
  .meter i.more {
    background: var(--state-live);
  }
  .meter.problem i.more {
    background: var(--danger);
  }
  .sum {
    flex: 1 1 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 2px 12px;
    font-size: var(--size-label);
  }
  .excess {
    flex: 1 1 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border-radius: var(--radius-control);
    background: var(--state-stale-soft);
  }
</style>
