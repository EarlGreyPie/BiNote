<script lang="ts">
  import { chordName, cmp, sectionMarkers, songChordNames, toFloat, type NamedChord, type Rat, type Song } from "@mmlce/core";
  import { adviseJoint, jointTable, type JointAdvice, type JointChoice, type OrderJoint } from "@mmlce/mml";
  import { flushSync, onDestroy, onMount } from "svelte";
  import { i18n, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { orderJob } from "./jobs";
  import {
    alignJoint,
    canMove,
    canRepeat,
    colorOf,
    divide,
    dropItem,
    everyBars,
    freshOrder,
    hasCuts,
    jointExcerpt,
    jointIds,
    jointItems,
    jointSpan,
    joined,
    moveBy,
    moveTo,
    nudge,
    orderPieces,
    parsePlaces,
    partName,
    partNotes,
    partRange,
    partSeconds,
    pinned,
    putBack,
    rangeText,
    removedParts,
    repeatItem,
    resetOrder,
    REST_SIZES,
    restOf,
    sameOrder,
    setRest,
    sourceParts,
    splitAt,
    takeChoice,
    type OrderItem,
    type OrderReply,
    type OrderState,
    type Part,
    type RestSize,
  } from "./sectionOrder";

  /**
   * 실험실 구간 순서 바꾸기: 구조 마커와 창에서 나눈 자리로 곡을 구간으로 나눠 옮기기·빼기·한 번 더 넣기로 새 순서를 만들고 새 곡으로 연다.
   * 지금 곡은 바꾸지 않는다. 셈은 @mmlce/mml(section-order.ts, section-joint.ts)과 sectionOrder.ts에 있고 여기서는 고르기와 보여 주기만 한다.
   * 곡 전체를 다뤄 피아노롤·타브·오선보에서 같은 창이다
   */
  export interface OrderListen {
    /** 무엇을 듣는 중인지 (버튼 표시용) */
    readonly key: string;
    readonly song: Song;
    /** 이 구간들만 차례로. 없으면 처음부터 끝까지 */
    readonly spans?: readonly (readonly [Rat, Rat])[] | undefined;
  }
  interface Props {
    song: Song;
    start: OrderState;
    /** 원곡이나 배경 영상이 열려 있는지 */
    hasReference: boolean;
    /** 듣는 중이면 그 key */
    listening: string | undefined;
    /** 듣는 곡에서의 재생 자리 (온음표 단위) */
    playAt: number | undefined;
    onlisten: (what: OrderListen) => void;
    onstop: () => void;
    onshow: (at: Rat) => void;
    /** 새 곡으로 연다. 열었으면 true */
    onopen: (made: { song: Song; seconds: { before: number; after: number }; count: number }) => Promise<boolean>;
    /** 닫을 때 마지막 순서 (다시 열면 이어 쓴다) */
    onkeep: (state: OrderState) => void;
    onclose: () => void;
  }
  let { song, start, hasReference, listening, playAt, onlisten, onstop, onshow, onopen, onkeep, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let width = $state(innerWidth);
  let height = $state(innerHeight);
  /** 폰: 아래에서 올라오는 창, 막대 대신 세로 목록 */
  const sheet = $derived(width < 600 || height < 480);
  // svelte-ignore state_referenced_locally
  let order = $state.raw(start);
  /** 창 안에서 되돌리기 (Ctrl+Z) */
  let past = $state.raw<readonly OrderState[]>([]);
  /** 선택한 것: 조각이나 연결 지점(뒤 조각의 번호) */
  let picked = $state.raw<{ readonly kind: "item" | "joint"; readonly uid: number } | undefined>(undefined);

  function set(next: OrderState | undefined, pick?: typeof picked) {
    if (!next || next === order) return;
    if (listening) onstop();
    past = [...past.slice(-99), order];
    order = next;
    if (pick) picked = pick;
    settle();
  }
  function back() {
    const last = past.at(-1);
    if (!last) return;
    if (listening) onstop();
    past = past.slice(0, -1);
    order = last;
    settle();
  }
  /**
   * 없어진 조각이나 이어진 연결 지점은 선택을 푼다. 누른 버튼이 사라졌거나 꺼졌으면 초점을 창에 둔다 (키보드와 Ctrl+Z가 이어지게).
   * 다음 화면을 기다리지 않고 바로 옮긴다. 기다리는 사이에 누른 키는 창 밖(body)으로 가서 듣지 않는다
   */
  function settle() {
    splitting = false;
    choice = undefined;
    more = false;
    if (picked && (picked.kind === "item" ? !order.items.some((x) => x.uid === picked!.uid) : !jointItems(order, picked.uid))) picked = undefined;
    flushSync();
    const at = document.activeElement;
    if (!closed && (!dialog.contains(at) || at?.matches(":disabled"))) dialog.focus({ preventScroll: true });
  }

  const parts = $derived(sourceParts(order));
  const out = $derived(removedParts(order));
  const same = $derived(sameOrder(order));
  const markers = $derived(freshOrder(song).items.length);
  const noMarkers = $derived(sectionMarkers(song.markers).length === 0);
  const item = $derived(picked?.kind === "item" ? order.items.find((x) => x.uid === picked!.uid) : undefined);
  const pair = $derived(picked?.kind === "joint" ? jointItems(order, picked.uid) : undefined);
  const pickupItem = $derived(order.items.find((x) => pinned(song, x)));

  // ── 이름과 숫자 ──
  function nameText(from: Rat): string {
    const n = partName(song, order, from);
    if ("label" in n) return n.label;
    if ("head" in n) return t("ui.sectionOrderHead");
    return t("ui.sectionOrderBar", { bar: n.beat === undefined ? n.bar : `${n.bar}:${n.beat}` });
  }
  const bars = (p: Part) => t("ui.sectionOrderBars", { range: rangeText(partRange(song, p)) });
  const num = (n: number) => n.toLocaleString(i18n.locale);
  function clock(seconds: number): string {
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  const length = (p: Part) => toFloat(p.to) - toFloat(p.from);
  const tint = (from: Rat) => `var(--track-${(colorOf(order, from) % 8) + 1})`;

  // ── 계산 (웹 워커). 계산하는 사이 바꾼 것은 끝난 뒤 마지막 것만 다시 계산한다 ──
  const job = orderJob();
  let reply = $state.raw<{ readonly order: OrderState; readonly value: OrderReply } | undefined>(undefined);
  let before = $state.raw<OrderReply["before"]>(undefined);
  let chords: readonly NamedChord[] | undefined;
  let busy = false;
  let closed = false;
  async function work() {
    if (busy) return;
    busy = true;
    while (!closed && reply?.order !== order) {
      const now = order;
      const value = await job.run({ song, pieces: orderPieces(song, now, (n) => ("label" in n ? n.label : "head" in n ? t("ui.sectionOrderHead") : t("ui.sectionOrderBar", { bar: n.beat === undefined ? n.bar : `${n.bar}:${n.beat}` }))), first: before === undefined });
      if (closed) break;
      if (value?.before) before = value.before;
      if (value?.chords) chords = value.chords;
      reply = { order: now, value: value ?? { plan: { ok: false, problem: "range" }, after: [] } };
    }
    busy = false;
  }
  $effect(() => {
    void order;
    void work();
  });
  onDestroy(() => {
    closed = true;
    job.dispose();
  });
  const fresh = $derived(reply?.order === order);
  /** 마지막으로 끝난 계산. 새 계산을 기다리는 동안 숫자는 흐리게 남긴다 */
  const plan = $derived(reply?.value.plan.ok ? reply.value.plan : undefined);
  const failed = $derived(fresh && order.items.length > 0 && !plan);
  const joints = $derived(fresh && plan ? plan.joints : []);
  const jointOf = (right: number): OrderJoint | undefined => {
    const k = order.items.findIndex((x) => x.uid === right);
    return joints.find((j) => j.right === k && j.left === k - 1);
  };

  function jointNotes(j: OrderJoint): string[] {
    const list = [
      ...(j.tempo ? [t("ui.sectionOrderTempo", { from: j.tempo[0], to: j.tempo[1] })] : []),
      ...(j.meter ? [t("ui.sectionOrderMeter", { from: j.meter[0], to: j.meter[1] })] : []),
      ...(j.key ? [t("ui.sectionOrderKey")] : []),
      ...(j.cut > 0 ? [t("ui.sectionOrderCut", { n: j.cut })] : []),
      ...(j.entering > 0 ? [t("ui.sectionOrderEntering", { n: j.entering })] : []),
      ...(j.ties > 0 ? [t("ui.sectionOrderTies", { n: j.ties })] : []),
      ...(j.short ? [t("ui.sectionOrderShort", { beats: j.short.beats })] : []),
    ];
    return j.cut + j.entering + j.ties === 0 ? [...list, t("ui.sectionOrderClean")] : list;
  }
  /** 살펴볼 것이 있는 연결 지점 */
  const rough = (j: OrderJoint | undefined) => !!j && j.cut + j.entering + j.ties > 0;
  const jointTitle = (l: number, r: number) =>
    `${l < 0 ? t("ui.sectionOrderSongStart") : nameText(order.items[l]!.from)} → ${r < 0 ? t("ui.sectionOrderSongEnd") : nameText(order.items[r]!.from)}`;
  const notices = $derived([
    ...(plan && fresh && plan.memosLeft > 0 ? [t("ui.sectionOrderMemos", { n: plan.memosLeft })] : []),
    ...(plan && fresh && plan.made > 0 ? [t("ui.sectionOrderMade", { n: plan.made })] : []),
    ...(plan && fresh && plan.shortEnds > 0 ? [t("ui.sectionOrderShortEnds", { n: plan.shortEnds })] : []),
    ...(pickupItem && order.items.length > 1 ? [t("ui.sectionOrderPickup", { name: nameText(pickupItem.from) })] : []),
    ...(hasReference ? [t("ui.sectionOrderReference")] : []),
  ]);

  // ── 글자 수 ──
  const tracks = $derived.by(() => {
    const after = new Map((plan ? reply!.value.after : (before ?? [])).map((x) => [x.id, x]));
    return (before ?? []).map((b) => {
      const a = after.get(b.id);
      return { id: b.id, name: song.tracks.find((tr) => tr.id === b.id)?.name || "-", before: b.chars, after: a?.chars ?? 0, limit: b.limit };
    });
  });
  const over = $derived({ before: tracks.filter((x) => x.before > x.limit).length, after: tracks.filter((x) => x.after > x.limit).length });
  const scale = $derived(Math.max(1, ...tracks.map((x) => Math.max(x.before, x.after, x.limit))));
  let allTracks = $state(false);
  const shownTracks = $derived(sheet && !allTracks && tracks.length > 4 ? [...tracks].sort((a, b) => b.after - a.after).slice(0, 4) : tracks);

  // ── 나누기 ──
  let splitting = $state(false);
  let splitText = $state("");
  let placesText = $state("");
  let every = $state(8);
  let splitBad = $state(false);
  let placesBad = $state(false);
  function splitItem() {
    if (!item) return;
    const places = parsePlaces(song, order.end, splitText);
    if (!places || !places.every((p) => cmp(p, item.from) > 0 && cmp(p, item.to) < 0)) {
      splitBad = true;
      return;
    }
    splitBad = false;
    splitText = "";
    set(splitAt(order, places, item.uid));
  }
  function dividePlaces() {
    const places = parsePlaces(song, order.end, placesText);
    placesBad = !places;
    if (places) set(divide(song, order, places));
  }

  // ── 자를 자리 추천 ──
  let choice = $state.raw<JointChoice | undefined>(undefined);
  let more = $state(false);
  let table: ReturnType<typeof jointTable> | undefined;
  const advice = $derived.by<JointAdvice | undefined>(() => {
    if (picked?.kind !== "joint") return undefined;
    const span = jointSpan(order, picked.uid);
    if (!span) return undefined;
    table ??= jointTable(song, chords ?? songChordNames(song));
    return adviseJoint(song, table, span);
  });
  const rows = $derived(advice ? [{ name: t("ui.sectionOrderAsIs"), choice: advice.asIs }, ...advice.tiers.flatMap((x) => (more ? x.choices : x.choices.slice(0, 1)).map((c) => ({ name: t(x.tier === "near" ? "ui.sectionOrderNear" : x.tier === "middle" ? "ui.sectionOrderMiddle" : "ui.sectionOrderFar"), choice: c })))] : []);
  const hasMore = $derived(!!advice?.tiers.some((x) => x.choices.length > 1));
  const chosen = $derived(choice ?? advice?.asIs);
  function placeText(c: JointChoice): string {
    const at = (r: Rat) => partRange(song, { from: r, to: order.end }).from;
    return t("ui.sectionOrderPlace", { left: at(c.left), right: at(c.right) });
  }
  function reasonText(c: JointChoice): string {
    const r = c.reason;
    const { left, right } = r.chords;
    const like = r.like ? t(r.like.rootOnly ? "ui.sectionOrderLikeRoot" : "ui.sectionOrderLike", { a: r.like.bars[0], b: r.like.bars[1] }) : t("ui.sectionOrderUnlike");
    return [
      ...(r.form ? [t("ui.sectionOrderForm")] : []),
      ...(r.before > 0 ? [t("ui.sectionOrderBefore", { n: r.before })] : []),
      ...(r.after > 0 ? [t("ui.sectionOrderAfter", { n: r.after })] : []),
      left && right ? `${t("ui.sectionOrderChords", { left: chordName(left.chord, left.flat), right: chordName(right.chord, right.flat) })} (${like})` : t("ui.sectionOrderNoChord"),
      r.cross > 0 ? t("ui.sectionOrderCross", { n: r.cross }) : t("ui.sectionOrderClean"),
    ].join(" · ");
  }
  const good = (c: JointChoice) => c.reason.form || (!!c.reason.like && !c.reason.like.rootOnly);
  function take() {
    if (picked?.kind !== "joint" || !choice) return;
    const next = takeChoice(order, picked.uid, choice);
    set(next.state, { kind: "joint", uid: next.right });
  }
  function rest(value: string) {
    if (picked?.kind === "joint") set(setRest(order, picked.uid, REST_SIZES.find((x) => x === value)));
  }
  const REST_LABEL = { beat: "ui.sectionOrderRestBeat", half: "ui.sectionOrderRestHalf", bar: "ui.sectionOrderRestBar" } as const satisfies Record<RestSize, string>;

  // ── 듣기 ──
  function hear(key: string, what: () => Omit<OrderListen, "key"> | undefined) {
    if (listening === key) return onstop();
    const target = what();
    if (target) onlisten({ key, ...target });
  }
  const hearAll = () => hear("all", () => (plan && fresh ? { song: plan.song } : undefined));
  const newJoints = $derived(jointIds(order));
  function spanOf(j: OrderJoint): readonly [Rat, Rat] | undefined {
    // 새 곡에서 연결 지점 앞뒤 2마디 (마디선은 새 곡의 것)
    if (!plan) return undefined;
    const from = plan.places[j.left]?.[1];
    if (!from) return undefined;
    return aroundPlaces(plan.song, from, j.at);
  }
  const hearJoints = () =>
    hear("joints", () => {
      const spans = joints.flatMap((j) => (j.left >= 0 && j.right >= 0 ? [spanOf(j)!] : []));
      return plan && fresh && spans.length > 0 ? { song: plan.song, spans } : undefined;
    });
  function hearChoice(c: JointChoice, key: string) {
    hear(key, () => {
      const made = picked?.kind === "joint" ? jointExcerpt(song, order, picked.uid, c) : undefined;
      return made ? { song: made } : undefined;
    });
  }
  /** 새 순서 줄에 그릴 재생 자리: 조각 번호와 그 안의 비율 */
  const head = $derived.by(() => {
    if (playAt === undefined || !plan || !fresh || (listening !== "all" && listening !== "joints")) return undefined;
    const k = plan.places.findIndex(([a, b]) => playAt >= toFloat(a) && playAt < toFloat(b));
    if (k < 0) return undefined;
    const [a, b] = plan.places[k]!;
    return { uid: order.items[k]!.uid, part: (playAt - toFloat(a)) / (toFloat(b) - toFloat(a)) };
  });

  // ── 끌기 ──
  let row: HTMLElement | undefined = $state();
  let drag = $state.raw<{ readonly uid: number; readonly x: number; readonly y: number; readonly moved: boolean; readonly to: number } | undefined>(undefined);
  /** 끌고 난 뒤 이어서 오는 click은 선택으로 치지 않는다 */
  let dragged = false;
  function dragStart(e: PointerEvent, x: OrderItem) {
    dragged = false;
    if (e.button !== 0 || pinned(song, x)) return;
    drag = { uid: x.uid, x: e.clientX, y: e.clientY, moved: false, to: order.items.indexOf(x) };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function dragMove(e: PointerEvent) {
    if (!drag || !row) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
    if (!moved) return;
    const others = [...row.querySelectorAll<HTMLElement>("[data-uid]")].filter((el) => Number(el.dataset.uid) !== drag!.uid);
    // 여러 줄로 접힌 막대: 같은 줄이면 가로로, 아니면 줄 순서로 견준다
    const to = others.filter((el) => {
      const r = el.getBoundingClientRect();
      if (sheet) return e.clientY > r.top + r.height / 2;
      return e.clientY > r.bottom || (e.clientY >= r.top && e.clientX > r.left + r.width / 2);
    }).length;
    drag = { ...drag, moved, to };
  }
  function dragEnd(commit: boolean) {
    const d = drag;
    drag = undefined;
    if (!d?.moved) return;
    dragged = true;
    if (!commit) return;
    set(moveTo(song, order, d.uid, d.to));
    focusItem(d.uid);
  }
  /** 끄는 동안 놓일 자리를 보여 줄 조각: 이 조각 앞(없으면 맨 뒤) */
  const dropBefore = $derived.by(() => {
    if (!drag?.moved) return undefined;
    const others = order.items.filter((x) => x.uid !== drag!.uid);
    return { uid: others[drag.to]?.uid };
  });

  function pick(kind: "item" | "joint", uid: number) {
    if (dragged) {
      dragged = false;
      return;
    }
    splitting = false;
    choice = undefined;
    more = false;
    if (listening?.startsWith("choice")) onstop();
    picked = picked?.kind === kind && picked.uid === uid ? undefined : { kind, uid };
  }
  function focusItem(uid: number) {
    picked = { kind: "item", uid };
    flushSync();
    row?.querySelector<HTMLElement>(`[data-uid="${uid}"] .face`)?.focus();
  }
  function keydown(e: KeyboardEvent) {
    if (e.isComposing) return;
    const typing = (e.target as HTMLElement).closest("input, select");
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === "KeyZ" && !typing) {
      e.preventDefault();
      e.stopPropagation();
      return back();
    }
    if (e.ctrlKey || e.metaKey || typing) return;
    const inRow = row?.contains(e.target as Node);
    const step = e.key === "ArrowLeft" || (sheet && e.key === "ArrowUp") ? -1 : e.key === "ArrowRight" || (sheet && e.key === "ArrowDown") ? 1 : 0;
    if (!step && !(inRow && item && (e.key === "Delete" || e.key === "Backspace"))) return;
    if (!inRow && !(e.target === dialog)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!step) {
      const k = order.items.indexOf(item!);
      set(dropItem(order, item!.uid));
      const next = order.items[Math.min(k, order.items.length - 1)];
      if (next) focusItem(next.uid);
      return;
    }
    if (e.altKey) {
      if (!item) return;
      const uid = item.uid;
      set(moveBy(song, order, uid, step as -1 | 1));
      return focusItem(uid);
    }
    const k = order.items.findIndex((x) => x.uid === picked?.uid);
    // 연결 지점에서는 앞 조각이나 뒤 조각으로
    const to = k < 0 ? 0 : picked?.kind === "joint" ? (step < 0 ? k - 1 : k) : Math.max(0, Math.min(order.items.length - 1, k + step));
    const next = order.items[to];
    if (next) focusItem(next.uid);
  }

  let opening = $state(false);
  async function open() {
    if (!plan || !fresh || same || opening) return;
    opening = true;
    if (await onopen({ song: plan.song, seconds: plan.seconds, count: order.items.length })) dialog.close();
    opening = false;
  }

  onMount(() => {
    dialog.showModal();
    dialog.focus({ preventScroll: true });
  });
</script>

<script lang="ts" module>
  import { barAt, barBounds, cmp as compare, firstBarNumber, measureStart } from "@mmlce/core";
  /** 새 곡에서 left 앞 2마디부터 right 뒤 2마디까지 */
  function aroundPlaces(song: Song, left: Rat, right: Rat): readonly [Rat, Rat] {
    const sig = song.timeSig;
    const last = barAt(sig, left) - (compare(measureStart(sig, left), left) === 0 ? 1 : 0);
    return [barBounds(sig, Math.max(firstBarNumber(sig), last - 1))[0], barBounds(sig, barAt(sig, right) + 1)[1]];
  }
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#snippet playIcon(on: boolean)}<Icon name={on ? "stop" : "play"} size={13} />{/snippet}

{#snippet itemTools(x: OrderItem)}
  <div class="tools card" role="group" aria-label={nameText(x.from)}>
    {#if !sheet}
      <strong>{nameText(x.from)}</strong>
    {/if}
    <span class="muted">{bars(x)} · {t("ui.sectionOrderPartInfo", { time: clock(partSeconds(song, x)), notes: num(partNotes(song, x)) })}</span>
    <span class="grow"></span>
    {#if !sheet}
      <button disabled={!canMove(song, order, x.uid, -1)} onclick={() => set(moveBy(song, order, x.uid, -1))}>← {t("ui.sectionOrderEarlier")}</button>
      <button disabled={!canMove(song, order, x.uid, 1)} onclick={() => set(moveBy(song, order, x.uid, 1))}>{t("ui.sectionOrderLater")} →</button>
    {/if}
    <button disabled={!canRepeat(song, order, x.uid)} title={!canRepeat(song, order, x.uid) && !pinned(song, x) ? t("ui.sectionOrderFull") : undefined} onclick={() => set(repeatItem(song, order, x.uid))}>{t("ui.sectionOrderAgain")}</button>
    <button onclick={() => set(dropItem(order, x.uid))}>{t("ui.sectionOrderDrop")}</button>
    <button aria-expanded={splitting} onclick={() => ((splitting = !splitting), (splitBad = false))}>{t("ui.sectionOrderSplit")}</button>
    <button title={t("ui.sectionOrderShowHelp")} onclick={() => (onshow(x.from), dialog.close())}>{t("ui.sectionOrderShow")}</button>
    {#if splitting}
      <form class="split" onsubmit={(e) => (e.preventDefault(), splitItem())}>
        <!-- svelte-ignore a11y_autofocus -->
        <label>{t("ui.sectionOrderPlaces")} <input type="text" autofocus bind:value={splitText} oninput={() => (splitBad = false)} placeholder="84, 84:3" aria-invalid={splitBad} /></label>
        <button type="submit">{t("ui.sectionOrderSplitDo")}</button>
        {#if splitBad}<span class="msg-error" role="alert">{t("ui.sectionOrderPlacesBad")}</span>{/if}
      </form>
    {/if}
  </div>
{/snippet}

{#snippet jointTools(uid: number, l: OrderItem, r: OrderItem)}
  {@const j = jointOf(uid)}
  <div class="card joint-tools" role="group" aria-label={t("ui.sectionOrderJoint", { left: nameText(l.from), right: nameText(r.from) })}>
    <div class="line head">
      <h3>{t("ui.sectionOrderAdvice")}</h3>
      <span class="muted">{nameText(l.from)} → {nameText(r.from)} · {t("ui.sectionOrderAdviceHelp")}</span>
      <span class="grow"></span>
      {#if hasMore}<button aria-pressed={more} onclick={() => (more = !more)}>{t("ui.sectionOrderAdviceMore")}</button>{/if}
    </div>
    <div role="radiogroup" aria-label={t("ui.sectionOrderAdvice")}>
      {#each rows as x, k (`${k}-${toFloat(x.choice.left)}-${toFloat(x.choice.right)}`)}
        {@const on = chosen === x.choice}
        <div class="advice" class:on>
          <label>
            <input type="radio" name="section-order-choice" checked={on} onchange={() => (choice = k === 0 ? undefined : x.choice)} />
            <span class="what">
              <span><strong>{x.name}{k === 0 ? "" : ` · ${placeText(x.choice)}`}</strong>
                <span class="muted">{x.choice.extraBars > 0 ? t("ui.sectionOrderExtra", { n: x.choice.extraBars, time: clock(x.choice.extraSeconds) }) : t("ui.sectionOrderExtraNone")}</span></span>
              <span class="why" class:good={good(x.choice)}>{reasonText(x.choice)}</span>
            </span>
          </label>
          <button class="hear" onclick={() => hearChoice(x.choice, `choice${k}`)}>{@render playIcon(listening === `choice${k}`)} {listening === `choice${k}` ? t("ui.sectionOrderStop") : t("ui.sectionOrderListenJoint")}</button>
        </div>
      {/each}
    </div>
    {#if rows.length === 1}<p class="line muted">{t("ui.sectionOrderAdviceNone")}</p>{/if}
    <div class="line">
      <label>{t("ui.sectionOrderRest")}
        <select value={restOf(l, r) ?? "none"} onchange={(e) => rest(e.currentTarget.value)}>
          <option value="none">{t("ui.sectionOrderRestNone")}</option>
          {#each REST_SIZES as size (size)}<option value={size}>{t(REST_LABEL[size])}</option>{/each}
        </select>
      </label>
      <span class="grow"></span>
      <button disabled={!choice} onclick={take}>{t("ui.sectionOrderTake")}</button>
    </div>
    <div class="line">
      {#each [["left", "ui.sectionOrderLeftEnd"], ["right", "ui.sectionOrderRightStart"]] as const as [side, label] (side)}
        {@const range = partRange(song, side === "left" ? l : r)}
        <span class="nudge" role="group" aria-label={t(label)}>
          <span class="muted">{t(label)} ({side === "left" ? range.to : range.from})</span>
          <button title={t("ui.sectionOrderBeatBack")} aria-label={`${t(label)}: ${t("ui.sectionOrderBeatBack")}`} disabled={!nudge(song, order, uid, side, -1)} onclick={() => set(nudge(song, order, uid, side, -1))}>← {t("ui.sectionOrderRestBeat")}</button>
          <button title={t("ui.sectionOrderBeatOn")} aria-label={`${t(label)}: ${t("ui.sectionOrderBeatOn")}`} disabled={!nudge(song, order, uid, side, 1)} onclick={() => set(nudge(song, order, uid, side, 1))}>{t("ui.sectionOrderRestBeat")} →</button>
        </span>
      {/each}
      {#if j?.short && alignJoint(song, order, uid, j.short.length)}
        <button onclick={() => set(alignJoint(song, order, uid, j.short!.length))}>{t("ui.sectionOrderShortFix", { beats: j.short.beats })}</button>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet outPart(p: Part)}
  <button class="out" style:flex-basis={`${(length(p) / toFloat(order.end)) * 100}%`} title={`${nameText(p.from)} · ${bars(p)}`} aria-label={`${t("ui.sectionOrderPut")}: ${nameText(p.from)} ${bars(p)}`} onclick={() => set(putBack(song, order, p))}>
    <b>{nameText(p.from)}</b> <small>{rangeText(partRange(song, p))}</small>
    {#if sheet}<span class="grow"></span><span class="put">{t("ui.sectionOrderPut")}</span>{/if}
  </button>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
<dialog bind:this={dialog} class="section-order" class:sheet tabindex="-1" aria-labelledby="section-order-title" onkeydown={keydown} onclose={() => (onkeep(order), onclose())}>
  <header>
    <h2 id="section-order-title">{t("ui.labSectionOrder")} <small class="lab">{t("ui.labBadge")}</small></h2>
  </header>
  <div class="body">
    <p class="muted">{t("ui.sectionOrderIntro")}</p>

    {#if noMarkers}
      <div class="card divide">
        <p>{t("ui.sectionOrderNoMarkers")}</p>
        <form onsubmit={(e) => (e.preventDefault(), set(divide(song, order, everyBars(song, order.end, every))))}>
          <label>{t("ui.sectionOrderEvery")} <input class="num" type="number" min="1" max="999" step="1" required bind:value={every} /></label>
          <button type="submit">{t("ui.sectionOrderSplitDo")}</button>
        </form>
        <form onsubmit={(e) => (e.preventDefault(), dividePlaces())}>
          <label>{t("ui.sectionOrderPlaces")} <input type="text" bind:value={placesText} oninput={() => (placesBad = false)} placeholder="43, 84:3, 126" aria-invalid={placesBad} /></label>
          <button type="submit" disabled={placesText.trim() === ""}>{t("ui.sectionOrderSplitDo")}</button>
        </form>
        {#if placesBad}<p class="msg-error" role="alert">{t("ui.sectionOrderPlacesBad")}</p>{/if}
      </div>
    {/if}

    {#if !sheet}
      <section aria-labelledby="section-order-now">
        <h3 id="section-order-now">{t("ui.sectionOrderSource")} {#if !noMarkers}<span class="muted">{t("ui.sectionOrderMarkers", { n: markers })}</span>{/if}</h3>
        <div class="now">
          {#each parts as p, k (k)}
            <span class="src" style:flex-grow={length(p)} style:--tint={tint(p.from)} title={`${nameText(p.from)} · ${bars(p)}`}>{nameText(p.from)}</span>
          {/each}
        </div>
      </section>
    {/if}

    <section aria-labelledby="section-order-new">
      <h3 id="section-order-new">
        {t("ui.sectionOrderNew")}
        {#if !sheet}<span class="muted">{t("ui.sectionOrderNewHelp")}</span>{/if}
        <span class="grow"></span>
        {#if same && hasCuts(song, order)}<button onclick={() => set(freshOrder(song))}>{t("ui.sectionOrderClearCuts")}</button>{/if}
        <button class="icon" disabled={past.length === 0} title={t("ui.undo")} aria-label={t("ui.undo")} onclick={back}><Icon name="undo" size={15} /></button>
      </h3>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="order" class:many={order.items.length > 10} class:dragging={drag?.moved} bind:this={row}>
        {#each order.items as x, k (x.uid)}
          {@const left = order.items[k - 1]}
          {#if left}
            {#if joined(left, x)}
              {#if !sheet}<span class="seam" aria-hidden="true"></span>{/if}
            {:else}
              {@const j = jointOf(x.uid)}
              <button
                class="joint"
                class:on={picked?.kind === "joint" && picked.uid === x.uid}
                class:rough={rough(j)}
                aria-pressed={picked?.kind === "joint" && picked.uid === x.uid}
                aria-label={t("ui.sectionOrderJoint", { left: nameText(left.from), right: nameText(x.from) })}
                title={j ? jointNotes(j).join(" · ") : undefined}
                onclick={() => pick("joint", x.uid)}
              ><span aria-hidden="true">◆</span>{#if sheet}<span class="said">{j ? jointNotes(j).join(" · ") : "…"}</span>{/if}</button>
              {#if sheet && pair && picked?.uid === x.uid}{@render jointTools(x.uid, pair[0], pair[1])}{/if}
            {/if}
          {/if}
          <div
            class="item"
            class:on={item === x}
            class:lifted={drag?.moved && drag.uid === x.uid}
            class:drop={dropBefore && dropBefore.uid === x.uid}
            class:drop-end={dropBefore && dropBefore.uid === undefined && x === order.items.filter((o) => o.uid !== drag?.uid).at(-1)}
            data-uid={x.uid}
            style:flex-grow={length(x)}
            style:--tint={tint(x.from)}
          >
            {#if sheet}
              <span class="grip" class:locked={pinned(song, x)} aria-hidden="true" onpointerdown={(e) => dragStart(e, x)} onpointermove={dragMove} onpointerup={() => dragEnd(true)} onpointercancel={() => dragEnd(false)}><Icon name={pinned(song, x) ? "lock" : "menu"} size={15} /></span>
              <span class="face text"><b>{nameText(x.from)}</b> <small>{rangeText(partRange(song, x))}</small></span>
              <button class="icon" aria-label={`${nameText(x.from)}: ${t("ui.sectionOrderEarlier")}`} disabled={!canMove(song, order, x.uid, -1)} onclick={() => set(moveBy(song, order, x.uid, -1))}>↑</button>
              <button class="icon" aria-label={`${nameText(x.from)}: ${t("ui.sectionOrderLater")}`} disabled={!canMove(song, order, x.uid, 1)} onclick={() => set(moveBy(song, order, x.uid, 1))}>↓</button>
              <button class="icon" aria-expanded={item === x} aria-label={t("ui.sectionOrderMoreActions", { name: nameText(x.from) })} onclick={() => pick("item", x.uid)}><Icon name="ellipsis" size={16} /></button>
            {:else}
              <button
                class="face"
                aria-pressed={item === x}
                title={`${nameText(x.from)} · ${bars(x)}`}
                tabindex={item === x || (!item && k === 0) ? 0 : -1}
                onpointerdown={(e) => dragStart(e, x)}
                onpointermove={dragMove}
                onpointerup={() => dragEnd(true)}
                onpointercancel={() => dragEnd(false)}
                onclick={() => pick("item", x.uid)}
              >
                <b>{#if pinned(song, x)}<Icon name="lock" size={12} />{/if}{nameText(x.from)}</b>
                <small>{rangeText(partRange(song, x))}</small>
              </button>
            {/if}
            {#if head?.uid === x.uid}<i class="head-line" style:left={`${head.part * 100}%`} aria-hidden="true"></i>{/if}
          </div>
          {#if sheet && item === x}{@render itemTools(x)}{/if}
        {/each}
        {#if order.items.length === 0}<p class="muted">{t("ui.sectionOrderEmpty")}</p>{/if}
      </div>
      {#if !sheet && item}{@render itemTools(item)}{/if}
      {#if !sheet && pair && picked}{@render jointTools(picked.uid, pair[0], pair[1])}{/if}
    </section>

    {#if out.length > 0}
      <section aria-labelledby="section-order-out">
        <h3 id="section-order-out">{t("ui.sectionOrderOut")}</h3>
        <div class="outs">{#each out as p (`${toFloat(p.from)}`)}{@render outPart(p)}{/each}</div>
      </section>
    {/if}

    <div class="cols">
      <section aria-labelledby="section-order-joints">
        <h3 id="section-order-joints">{t("ui.sectionOrderJoints")}</h3>
        <ul class="notices">
          {#each joints as j (`${j.left}-${j.right}`)}
            <li><span class="mark" class:rough={rough(j)} aria-hidden="true">◆</span><span><strong>{jointTitle(j.left, j.right)}</strong> · {jointNotes(j).join(" · ")}</span></li>
          {/each}
          {#if newJoints.length === 0 && joints.length === 0 && order.items.length > 0}<li><span class="dot" aria-hidden="true"></span><span class="muted">{t("ui.sectionOrderNoJoints")}</span></li>{/if}
          {#each notices as text (text)}<li><span class="dot" aria-hidden="true"></span><span>{text}</span></li>{/each}
        </ul>
        {#if failed}<p class="msg-error" role="alert">{t("ui.sectionOrderFailed")}</p>{/if}
      </section>
      <section aria-labelledby="section-order-length">
        <h3 id="section-order-length">{t("ui.sectionOrderLength")} <span class="muted">{t("ui.sectionOrderLegend")}</span></h3>
        <div class="card sums" class:stale={!fresh} aria-busy={!fresh}>
          {#if plan && order.items.length > 0}
            <p role="status"><strong class="time">{clock(plan.seconds.before)} → {clock(plan.seconds.after)}</strong>
              <span class="muted">{t("ui.sectionOrderSums", { barsBefore: num(plan.bars.before), barsAfter: num(plan.bars.after), notesBefore: num(plan.notes.before), notesAfter: num(plan.notes.after) })}</span></p>
            <p class={over.after > 0 ? "msg-warn" : "good"}><strong>{over.before + over.after === 0 ? t("ui.sectionOrderOverNone") : t("ui.sectionOrderOver", over)}</strong></p>
            <ul class="tracks">
              {#each shownTracks as x (x.id)}
                <li>
                  <span class="name" title={x.name}>{x.name}</span>
                  <span class="bar" aria-hidden="true"><i class="was" style:width={`${(x.before / scale) * 100}%`}></i><i class="will" class:over={x.after > x.limit} style:width={`${(x.after / scale) * 100}%`}></i><i class="limit" style:left={`${(x.limit / scale) * 100}%`}></i></span>
                  <span class="n" class:warn={x.after > x.limit}>{num(x.before)} → <b>{num(x.after)}</b> / {num(x.limit)}</span>
                </li>
              {/each}
            </ul>
            {#if shownTracks.length < tracks.length}<button class="link" onclick={() => (allTracks = true)}>{t("ui.sectionOrderMoreTracks", { n: tracks.length - shownTracks.length })}</button>{/if}
          {:else}<p class="muted">…</p>{/if}
        </div>
      </section>
    </div>
  </div>
  <footer>
    <button disabled={listening !== "all" && (!plan || !fresh)} onclick={hearAll}>{@render playIcon(listening === "all")} {listening === "all" ? t("ui.sectionOrderStop") : t("ui.sectionOrderListen")}</button>
    <button disabled={listening !== "joints" && (!fresh || newJoints.length === 0)} onclick={hearJoints}>{@render playIcon(listening === "joints")} {listening === "joints" ? t("ui.sectionOrderStop") : t("ui.sectionOrderListenJoints")}</button>
    <button disabled={same} onclick={() => set(resetOrder(order))}>{t("ui.sectionOrderReset")}</button>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={same || !fresh || !plan || opening} title={same ? t("ui.sectionOrderSame") : undefined} onclick={open}>{t("ui.sectionOrderOpen")}</button>
  </footer>
</dialog>

<style>
  .section-order {
    width: min(1000px, calc(100vw - 32px));
    max-width: none;
    max-height: calc(100dvh - 24px);
    padding: 0;
    overflow: hidden;
    flex-direction: column;
    font-size: var(--size-body);
    word-break: keep-all;
  }
  .section-order[open] {
    display: flex;
  }
  .section-order:focus {
    outline: none;
  }
  .sheet {
    position: fixed;
    inset: auto 0 0;
    width: auto;
    max-height: 92dvh;
    margin: 0;
    border-width: 1px 0 0;
    border-radius: var(--radius-panel) var(--radius-panel) 0 0;
  }
  header {
    flex: none;
    padding: 16px 20px 6px;
  }
  h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    margin: 0;
  }
  .lab {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-caption);
    font-weight: 600;
    white-space: nowrap;
  }
  h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
    margin: 0 0 6px;
    font-size: var(--size-body);
    font-weight: 600;
  }
  h3 .muted {
    font-weight: 400;
    font-size: var(--size-label);
  }
  p,
  ul {
    margin: 0;
  }
  ul {
    padding: 0;
  }
  li {
    list-style: none;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 6px 20px 14px;
  }
  .body > * {
    flex: none;
  }
  section {
    min-width: 0;
  }
  .grow {
    flex: 1;
  }
  .muted {
    color: var(--muted);
  }
  .warn {
    color: var(--danger);
  }
  .good {
    color: var(--text);
  }
  .card {
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
  }
  .divide {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
    background: var(--bg-raised);
  }
  .divide p {
    flex-basis: 100%;
  }
  .divide form,
  .divide label,
  .split,
  .split label,
  .line label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
  }
  .num {
    width: 4.5em;
  }

  /* 막대: 너비는 길이에 비례하고, 좁아지면 다음 줄로 접는다 */
  .now,
  .order,
  .outs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .now {
    flex-wrap: nowrap;
    gap: 3px;
  }
  .src {
    flex: 1 1 0;
    min-width: 4px;
    height: 26px;
    padding: 3px 6px;
    overflow: hidden;
    text-overflow: clip;
    white-space: nowrap;
    border: 1px solid color-mix(in srgb, var(--tint) 45%, var(--line));
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--tint) 16%, var(--panel));
    font-size: var(--size-label);
  }
  .order {
    align-items: stretch;
    gap: 6px 3px;
  }
  .item {
    position: relative;
    display: flex;
    flex: 1 1 72px;
    min-width: 72px;
    border: 1px solid color-mix(in srgb, var(--tint) 45%, var(--line));
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--tint) 18%, var(--panel));
  }
  /* 구간이 많아 여러 줄로 접히면 마지막 줄만 늘어나지 않게 너비를 같게 둔다 */
  .many .item {
    flex: 0 0 92px !important;
  }
  .item.on {
    box-shadow: 0 0 0 2px var(--accent-focus);
  }
  .item.lifted {
    opacity: 0.45;
  }
  .item.drop::before,
  .item.drop-end::after {
    content: "";
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 3px;
    border-radius: var(--radius-pill);
    background: var(--accent);
  }
  .item.drop::before {
    left: -5px;
  }
  .item.drop-end::after {
    right: -5px;
  }
  .face {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    height: auto;
    min-height: 48px;
    padding: 6px 10px;
    border: 0;
    background: none;
    color: var(--text);
    line-height: 1.35;
    text-align: left;
    touch-action: pan-y;
    cursor: grab;
  }
  .face b,
  .face small,
  .out b {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .face b {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .face small,
  .out small {
    color: var(--muted);
    font-size: var(--size-label);
  }
  .dragging,
  .dragging .face {
    cursor: grabbing;
  }
  .seam {
    flex: none;
    align-self: center;
    width: 2px;
    height: 32px;
    margin: 0 5px;
    border-radius: var(--radius-pill);
    background: var(--line-strong);
  }
  .joint {
    flex: none;
    min-width: 0;
    width: 24px;
    height: auto;
    padding: 0;
    border-color: transparent;
    background: none;
    color: var(--muted);
  }
  .joint.rough,
  .mark.rough {
    color: var(--state-stale);
  }
  .joint:hover {
    background: var(--bg-hover);
  }
  .joint.on {
    border-color: var(--accent-focus);
    box-shadow: inset 0 0 0 1px var(--accent-focus);
  }
  .head-line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--danger);
    pointer-events: none;
  }
  .out {
    flex: 0 1 auto;
    min-width: 72px;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    height: auto;
    padding: 6px 12px;
    border: 1px dashed var(--line-strong);
    background: repeating-linear-gradient(135deg, var(--bg-raised) 0 8px, var(--bg-active) 8px 16px);
    color: var(--muted);
    line-height: 1.35;
    text-align: left;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
  }
  .split {
    flex-basis: 100%;
  }
  .joint-tools {
    margin-top: 8px;
    padding: 0;
    overflow: hidden;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    padding: 8px 12px;
  }
  .line + .line,
  .advice {
    border-top: 1px solid var(--line);
  }
  [role="radiogroup"] + .line {
    border-top: 1px solid var(--line);
  }
  .line h3 {
    margin: 0;
  }
  .advice {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 12px;
  }
  .advice.on {
    background: var(--accent-soft);
  }
  .advice label {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .what {
    display: flex;
    flex-direction: column;
    line-height: 1.45;
  }
  .why {
    color: var(--muted);
    font-size: var(--size-label);
  }
  .why.good {
    color: var(--accent-text);
  }
  .hear,
  footer button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    white-space: nowrap;
  }
  .nudge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 20px;
  }
  .notices li {
    display: flex;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid var(--line-faint);
  }
  .mark {
    flex: none;
    width: 1em;
    color: var(--muted);
  }
  .dot {
    flex: none;
    width: 6px;
    height: 6px;
    margin: 0.55em 0.35em 0;
    border-radius: var(--radius-pill);
    background: var(--muted);
  }
  .sums {
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--bg-raised);
  }
  .sums.stale {
    opacity: 0.6;
  }
  .time {
    font-size: var(--size-title);
  }
  .tracks li {
    display: grid;
    grid-template-columns: 5.5em minmax(40px, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 2px 0;
    font-size: var(--size-label);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    min-width: 10.5em;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .bar {
    position: relative;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--bg-active);
  }
  .bar i {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    border-radius: var(--radius-pill);
  }
  .bar .was {
    background: var(--line-strong);
  }
  .bar .will {
    background: var(--accent);
  }
  .bar .will.over {
    background: var(--danger);
  }
  .bar .limit {
    width: 2px;
    margin-left: -1px;
    border-radius: 0;
    background: var(--text);
  }
  .link {
    align-self: flex-start;
  }
  footer {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px 10px;
    padding: 10px 20px 14px;
    border-top: 1px solid var(--line);
  }
  .spacer {
    flex: 1;
  }

  /* 폰: 막대 대신 세로 목록 */
  .sheet header {
    padding: 12px 14px 6px;
  }
  .sheet .body {
    padding: 6px 14px 12px;
  }
  .sheet .order,
  .sheet .outs {
    flex-direction: column;
    flex-wrap: nowrap;
    gap: 6px;
  }
  .sheet .item {
    flex: none !important;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
  }
  .sheet .face {
    flex-direction: row;
    align-items: baseline;
    gap: 6px;
    min-height: 0;
    padding: 0;
    cursor: default;
  }
  .sheet .item.drop::before,
  .sheet .item.drop-end::after {
    inset: auto 0;
    width: auto;
    height: 3px;
  }
  .sheet .item.drop::before {
    top: -6px;
  }
  .sheet .item.drop-end::after {
    bottom: -6px;
  }
  .grip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    color: var(--muted);
    touch-action: none;
    cursor: grab;
  }
  .grip.locked {
    cursor: default;
  }
  .sheet .joint {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 6px;
    width: 100%;
    min-height: 32px;
    padding: 2px 10px;
    font-size: var(--size-label);
    white-space: normal;
    text-align: left;
  }
  .sheet .tools,
  .sheet .joint-tools {
    margin-top: 0;
  }
  .sheet .advice {
    flex-direction: column;
    align-items: stretch;
  }
  .sheet .out {
    flex: none !important;
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }
  .put {
    color: var(--text);
  }
  .sheet .cols {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .sheet .tracks li {
    grid-template-columns: 4.5em minmax(30px, 1fr) auto;
    gap: 8px;
  }
  .sheet .n {
    min-width: 0;
  }
  .sheet footer {
    flex-wrap: wrap;
    padding: 10px 14px calc(12px + env(safe-area-inset-bottom));
  }
  .sheet footer button {
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 10px;
  }
  .sheet footer .primary {
    flex-basis: 60%;
  }
  .sheet .spacer {
    display: none;
  }
</style>
