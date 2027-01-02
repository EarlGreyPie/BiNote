<script lang="ts">
  import { duoPlayBlock, duoPlays, isSoloInstrument, type GameProfile, type Rat, type Song, type TempoEvent } from "@mmlce/core";
  import { cutPlaces, gamePaste, pasteTempoChoices, slotLimitsDiffer, widestLimit, type UnwritableSpot } from "@mmlce/mml";
  import type { MessageKey } from "@mmlce/i18n";
  import { instrumentName, t } from "./i18n.svelte";
  import BlockedNote from "./BlockedNote.svelte";
  import Icon from "./Icon.svelte";
  import { isCopied, newTracksToPick, nextExportPick, pasteOrderAdd, pasteOrderMove, pasteOrderOf, pasteOrderRemove, pasteOrderShift, pasteSlots, songOrdered, tracksLeftOut, trackStamp, type ExportResume, type OutputRow, type PasteOrder, type TempoAdvice } from "./output";
  import { looseCounts, sumOf } from "./looseLength";
  import { pasteTitle } from "./pasteTitle";
  import TitleCopy from "./TitleCopy.svelte";
  import { tick, untrack, type Snippet } from "svelte";
  import { duoBlockText, duoPlayerText } from "./duoPlay";
  import { flip } from "svelte/animate";
  import { scaleText, tempoConvertNotice, tempoConvertPlan, type TempoConvertOutcome } from "./tempoConvert";

  /**
   * MML로 내보내기 (출력 점검판, 파일·곡 메뉴). 구조 목록처럼 악보 줄 아래에 트랙 줄을 두고, 모든 악보의 트랙에서
   * 붙여넣기 한 번에 넣을 트랙(게임 악보 한도, 6개)을 골라 MML@ 글 하나로 복사한다. 복사한 트랙은 "복사됨"으로 표시하고
   * 아직 복사하지 않은 트랙을 다음 복사에 미리 체크한다. 아래 "템포 넣기"(기본 켬)를 켜면 복사마다 템포로 시작한다
   * (게임은 붙여넣은 글 하나만 보고, 템포가 없으면 t120으로 친다). 창을 띄운 채 화음 분산·글자 수 줄이기를 하면 수가 바로 바뀐다.
   * 위에는 게임 범위 밖 템포와 글자 수 넘침을 고칠 방법을 모아 둔다
   */
  interface Props {
    song: Song;
    /** 악보 제목으로 복사할 곡 이름 (songTitle) */
    title: string;
    rows: readonly OutputRow[];
    tempo: readonly TempoAdvice[];
    profile: GameProfile;
    /** 악보 하나에 담는 트랙 수 (연주자 악기의 화음 수 한도) */
    chordsOf: (playerId: string) => number;
    /** 트랙 id → 복사할 때의 도장 (곡을 열면 비운다) */
    copied: ReadonlyMap<string, string> | undefined;
    oncopied: (stamps: ReadonlyMap<string, string>) => void;
    /** 트랙 id → 화면의 트랙 색 (붙여넣는 순서 목록에 점으로) */
    colors?: ReadonlyMap<string, string>;
    /** 트랙 이름을 누르면 그 트랙으로 */
    ontrack: (trackId: string) => void;
    /** 템포 자리로 커서 옮기기 */
    onseek: (at: Rat) => void;
    /**
     * 범위 밖 템포 안내 한 줄을 실제 시간 유지 템포 변환으로 고친다 (실행 취소 한 칸). 결과를 돌려주고,
     * 잠근 트랙 확인에서 그만두면 undefined
     */
    onconvert: (advice: TempoAdvice) => Promise<TempoConvertOutcome | undefined>;
    /** 화음 분산 창 열기 (처음 고를 보내는 트랙 = 한도를 넘는 첫 트랙) */
    ondistribute: (source?: string) => void;
    onsplit: () => void;
    /** 접힘·오류·경고 표시를 누르면 창을 닫고 상태줄 검사 목록을 연다 (그 자리로 가는 단추가 있다) */
    onchecks: () => void;
    /** 게임 길이로 쓸 수 없는 조각 자리로 (창을 닫고 그 음을 고른다) */
    onspot: (trackId: string, spot: UnwritableSpot) => void;
    /** 막힌 트랙의 게임 밖 길이를 고치러 간다 (이 창은 닫힌다). 고치면 resume으로 다시 열려 하려던 복사를 이어서 한다 */
    onfixlengths: (trackIds: readonly string[], resume: ExportResume) => void;
    resume?: ExportResume | undefined;
    /** 악보를 둘이 나눠 연주하게 켜고 끈다 (실험실 duoPlay). 실험실을 끄면 주지 않고, 이미 켠 악보에만 끄는 칸을 둔다 */
    onduo: (playerId: string, on: boolean) => void;
    duoLab: boolean;
    /** 창 맨 위의 합주 안내 띠 (실험실 ensembleCard). 창을 닫고 할 일을 넘길 길을 받는다 */
    ensemble?: Snippet<[(run: () => void) => void]> | undefined;
    onclose: () => void;
  }

  let { song, title, rows, tempo, profile, chordsOf, copied, colors, oncopied, ontrack, onseek, onconvert, ondistribute, onsplit, onchecks, onspot, onfixlengths, resume, onduo, duoLab, ensemble, onclose }: Props = $props();
  const limit = $derived(widestLimit(profile));
  /** 자리마다 한도가 다른 게임(PC)은 붙이는 순서 = 자리라서 순서를 바꾸면 한도가 달라진다. 늘 곡 순서로만 붙인다 */
  const fixedOrder = $derived(slotLimitsDiffer(profile));
  const tempoRange = $derived(profile.tempo);
  /** 붙여넣기 한 번에 넣을 수 있는 트랙 수 */
  const pickLimit = $derived(profile.maxChordsPerPlayer);

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });
  /** 창을 닫고 할 일 (트랙·자리로 가기, 나누기) */
  function closeThen(run: () => void) {
    dialog.close();
    run();
  }

  const done = (id: string) => isCopied(song, copied, id);
  const trackIdsOf = (row: OutputRow) => row.tracks.map((tr) => tr.trackId);
  /** 곡 순서 = 창의 목록 차례 (악보 차례, 그 안에서 트랙 차례) */
  const songIds = $derived(rows.flatMap(trackIdsOf));
  /**
   * 고른 트랙과 붙여넣는 순서. 기본은 늘 곡 순서이고, 순서 목록에서 직접 옮겼을 때만 그 순서를 따른다
   * (규칙은 output.ts의 pasteOrder*)
   */
  // svelte-ignore state_referenced_locally
  let picked = $state.raw<PasteOrder>(resume?.picked ?? { ids: nextExportPick(rows.map((r) => ({ trackIds: trackIdsOf(r) })), done, profile.maxChordsPerPlayer), custom: false });
  /** 곡이 바뀌어 없어진 트랙은 고른 것에서 빼고, 곡 순서일 때는 지금 곡 순서로 세운다 */
  const order = $derived(
    pasteOrderOf(
      { ids: picked.ids.filter((id) => song.tracks.some((tr) => tr.id === id)), custom: picked.custom && !fixedOrder },
      songIds,
    ),
  );
  const chosen = $derived(order.ids);
  const full = $derived(chosen.length >= pickLimit);
  /** 방금 복사한 트랙 수 (복사했다는 알림. 고른 것을 바꾸면 지운다) */
  let justCopied = $state(0);

  /** 사용자가 직접 뺀 트랙 (새로 생긴 트랙을 함께 고를 때 다시 켜지 않는다) */
  const off = new Set<string>();
  const scoreIds = $derived(rows.map((r) => ({ trackIds: trackIdsOf(r) })));
  // 창을 띄운 채 화음 분산으로 트랙이 늘면, 고른 악보의 새 트랙은 함께 고른다 (안 고르면 옮긴 음이 복사에서 빠진다)
  let before: ReadonlySet<string> = new Set(untrack(() => songIds));
  $effect(() => {
    const scores = scoreIds;
    untrack(() => {
      const add = newTracksToPick(scores, before, chosen, off, pickLimit);
      before = new Set(songIds);
      if (add.length === 0) return;
      justCopied = 0;
      picked = pasteOrderAdd(order, add, songIds);
    });
  });
  /** 악보 일부만 골라 복사에서 빠지는, 음이 있는 트랙 */
  const leftOut = $derived(tracksLeftOut(scoreIds, chosen, (id) => (song.tracks.find((tr) => tr.id === id)?.notes.length ?? 0) > 0, done));

  function toggleTrack(id: string) {
    justCopied = 0;
    if (chosen.includes(id)) off.add(id);
    else off.delete(id);
    if (chosen.includes(id)) picked = pasteOrderRemove(order, [id], songIds);
    else if (!full) picked = pasteOrderAdd(order, [id], songIds);
  }
  /** 악보 체크: 다 골랐으면 모두 빼고, 아니면 남은 트랙을 모두 더한다 (한도를 넘으면 못 누른다) */
  function toggleScore(row: OutputRow) {
    justCopied = 0;
    const ids = trackIdsOf(row);
    const all = ids.every((id) => chosen.includes(id));
    for (const id of ids) {
      if (all) off.add(id);
      else off.delete(id);
    }
    picked = all ? pasteOrderRemove(order, ids, songIds) : pasteOrderAdd(order, ids, songIds);
  }
  const scoreRoom = (row: OutputRow) => chosen.length + trackIdsOf(row).filter((id) => !chosen.includes(id)).length <= pickLimit;

  /** 둘이 나눠 연주 칸을 두는 줄: 그 악보의 첫 줄. 악보를 나눠 맡지 않는 게임(PC)에는 두지 않는다 */
  const duoShown = (row: OutputRow) => row.index === 0 && profile.ensembleSeats !== null && (duoLab || song.players.find((p) => p.id === row.playerId)?.duoPlay === true);
  async function toggleDuo(row: OutputRow, on: boolean) {
    justCopied = 0;
    onduo(row.playerId, on);
    // 붙여넣는 장이 바뀌므로 다 복사해 접은 악보를 펴고, 다음에 복사할 장을 다시 선택한다
    collapsed = new Set([...collapsed].filter((key) => !key.startsWith(`${row.playerId}:`)));
    await tick();
    picked = { ids: nextExportPick(rows.map((r) => ({ trackIds: trackIdsOf(r) })), done, pickLimit), custom: false };
  }
  const scoreName = (row: OutputRow) => (row.person ? `${t("ui.scoreN", { n: row.number })} · ${duoPlayerText(row.person, t)}` : t("ui.scoreN", { n: row.number }));

  // 악보 접기: 기본은 모두 펼침. 다 복사한 악보는 복사할 때 접는다 (다시 펼칠 수 있다)
  let collapsed = $state<ReadonlySet<string>>(new Set());
  const rowKey = (row: OutputRow) => `${row.playerId}:${row.index}`;
  function toggleCollapse(row: OutputRow) {
    const next = new Set(collapsed);
    if (!next.delete(rowKey(row))) next.add(rowKey(row));
    collapsed = next;
  }

  // 템포 넣기 (기본 켬). 고른 악보끼리 원문 템포가 다르면 넣을 템포를 고르고, 이 창에서는 다음 복사에도 그 템포를 쓴다
  // svelte-ignore state_referenced_locally
  let withTempo = $state(resume?.withTempo ?? true);
  // svelte-ignore state_referenced_locally
  let tempoKey = $state<string | undefined>(resume?.tempoKey);
  const choices = $derived(withTempo && chosen.length > 0 ? pasteTempoChoices(song, chosen, chordsOf) : []);
  const tempoPick = $derived(choices.find((c) => c.key === tempoKey) ?? choices[0]);
  /** 섞인 악보를 복사할 때 쓴 템포. 남은 트랙이 한 악보뿐이라 고를 거리가 없어져도 창을 닫을 때까지 이 템포로 넣는다 */
  // svelte-ignore state_referenced_locally
  let keptTempo = $state.raw<readonly TempoEvent[] | undefined>(resume?.keptTempo);
  const tempoMap = $derived(tempoPick?.tempo ?? keptTempo);

  /** 붙여넣는 글 안의 칸 차례 (곡 구조는 그대로). 곡 순서가 기본이고 목록에서 직접 옮기면 그 순서 */
  const pasteOrder = $derived(chosen);
  const reordered = $derived(!fixedOrder && order.custom);
  /** 트랙이 든 악보 번호 (순서 목록에 같은 이름 트랙을 가리려고) */
  const scoreNumberOf = (id: string) => rows.find((r) => r.tracks.some((tr) => tr.trackId === id))?.number;
  let orderList = $state<HTMLOListElement>();
  /**
   * 옮긴 것이 눈에 보이게: 줄이 새 칸으로 미끄러져 가고(flip), 손으로 옮긴 줄은 색을 달리하며,
   * 방금 놓은 줄은 잠깐 반짝인다. 움직임 줄이기 설정이면 미끄러지지 않고 색만 바뀐다
   */
  const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const slideMs = reduceMotion ? 0 : 180;
  /** 곡 순서였다면 몇 번 칸인지 (0부터, 옮긴 줄 설명에 쓴다) */
  const songSlot = $derived(new Map(songOrdered(songIds, chosen).map((id, k) => [id, k])));
  /**
   * 손으로 옮긴 트랙 (끌어 놓거나 ▲ ▼를 누른 줄). 밀려난 다른 줄은 넣지 않아, 무엇을 옮겼는지만 색으로 보인다.
   * 곡 순서로 돌아가면(곡 순서로 단추, 복사, 옮겨서 같아짐) 비운다
   */
  let touched = $state<ReadonlySet<string>>(new Set());
  const touch = (id: string) => (touched = new Set([...touched, id]));
  $effect(() => {
    if (!order.custom && touched.size > 0) touched = new Set();
  });
  const movedLine = (id: string) => order.custom && touched.has(id);
  let landed = $state<string | undefined>(undefined);
  let landedTimer: ReturnType<typeof setTimeout> | undefined;
  function land(id: string) {
    clearTimeout(landedTimer);
    landed = undefined;
    // 같은 줄을 잇달아 옮겨도 다시 반짝이게 한 틀 쉬고 붙인다
    requestAnimationFrame(() => {
      landed = id;
      landedTimer = setTimeout(() => (landed = undefined), 900);
    });
  }
  $effect(() => () => clearTimeout(landedTimer));
  async function shiftOrder(id: string, step: -1 | 1) {
    if (fixedOrder) return;
    const before = picked;
    picked = pasteOrderShift(order, id, step, songIds);
    if (picked !== before) {
      touch(id);
      land(id);
    }
    justCopied = 0;
    // 옮긴 뒤에도 같은 줄의 단추에 초점을 둔다 (끝 칸에 닿아 그 단추가 꺼지면 반대 단추로)
    await tick();
    const line = orderList?.querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"]`);
    const want = line?.querySelector<HTMLButtonElement>(step < 0 ? "button.up" : "button.down");
    const other = line?.querySelector<HTMLButtonElement>(step < 0 ? "button.down" : "button.up");
    (want && !want.disabled ? want : other)?.focus();
  }

  /**
   * 끌어 옮기기: 줄 앞 손잡이를 잡고 위아래로 끄는 동안 칸이 바로 바뀌고, 놓으면 끝난다.
   * 끄는 줄이 자리를 바꾸면 목록이 그 줄을 다시 넣으면서 손잡이가 포인터 잡기를 잃으므로 (손가락이면 그 뒤 움직임이 다른 줄로 간다),
   * 손잡이에 잡아 두지 않고 끄는 동안 창(window)에서 같은 손가락·마우스의 움직임만 받는다
   */
  let dragging = $state<string | undefined>(undefined);
  let dragPointer: number | undefined;
  function gripDown(e: PointerEvent, id: string) {
    if (e.button !== 0 || dragging !== undefined) return;
    e.preventDefault();
    dragging = id;
    dragPointer = e.pointerId;
    justCopied = 0;
    window.addEventListener("pointermove", gripMove);
    window.addEventListener("pointerup", gripUp);
    window.addEventListener("pointercancel", gripUp);
  }
  function gripMove(e: PointerEvent) {
    if (dragging === undefined || e.pointerId !== dragPointer || !orderList) return;
    // 끄는 줄을 뺀 줄 가운데, 가운데 높이가 손가락보다 위인 줄 수 = 들어갈 차례.
    // 줄이 미끄러지는 동안(flip)에는 화면 자리가 흔들리므로 움직임을 뺀 자리(offsetTop)로 잰다
    const top = orderList.getBoundingClientRect().top - orderList.scrollTop;
    const base = orderList.offsetTop;
    const others = [...orderList.querySelectorAll<HTMLElement>("li[data-id]")].filter((li) => li.dataset.id !== dragging);
    const to = others.filter((li) => e.clientY > top + (li.offsetTop - base) + li.offsetHeight / 2).length;
    picked = pasteOrderMove(order, dragging, to, songIds);
  }
  function gripUp(e?: PointerEvent) {
    if (e && e.pointerId !== dragPointer) return;
    if (e && dragging !== undefined && order.custom) {
      touch(dragging);
      land(dragging);
    }
    dragging = undefined;
    dragPointer = undefined;
    window.removeEventListener("pointermove", gripMove);
    window.removeEventListener("pointerup", gripUp);
    window.removeEventListener("pointercancel", gripUp);
  }
  // 끄는 중에 창이 닫혀도 창(window)에 단 것을 떼어 낸다
  $effect(() => () => gripUp());

  const paste = $derived(
    chosen.length > 0 ? gamePaste(song, chosen, chordsOf, pickLimit, { tempo: withTempo, tempoMap, charLimit: limit, order: pasteOrder }) : undefined,
  );
  const pastedCount = (id: string) => paste?.written.get(id)?.length;
  /** 붙여넣는 글 안 그 트랙 자리의 글자 수 한도 (게임이 자리마다 한도가 다를 수 있다) */
  const pastedLimit = (id: string) => paste?.limits.get(id) ?? limit;
  const pasteOver = $derived(paste ? [...paste.written].some(([id, text]) => text.length > pastedLimit(id)) : false);
  /**
   * 게임 칸 목록 (1.1.0에 실험실에서 정식으로): 순서 목록에 소리 없는 트랙·빈 칸까지 실제로 붙는 칸을 모두 보이고, 줄을 끌어 옮기며,
   * 넓은 화면에서는 고르는 목록 오른쪽에 게임 칸 1-6을 나란히 둔다. 늘 켜져 있다 (false 쪽 갈래는 rc.4 모양 목록으로, 되돌릴 때를 위해 남겨 둔다)
   */
  const slotsLab = true;
  let wide = $state(false);
  $effect(() => {
    const media = window.matchMedia("(min-width: 1000px)");
    wide = media.matches;
    const changed = () => (wide = media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  });
  const twoCol = $derived(slotsLab && wide);
  /** 한 단인 좁은 화면에서는 붙여넣는 순서를 한 줄로 접어 트랙 목록에 자리를 준다. 두 단이면 접지 않는다 */
  let orderOpen = $state(false);
  const orderShown = $derived(twoCol || orderOpen);
  type Line = ReturnType<typeof pasteSlots>[number] | { readonly kind: "free" | "tempo" };
  /** 순서 목록 줄. 실험실이면 실제 붙는 칸 모두 (두 단이면 남은 게임 칸도 흐리게), 아니면 고른 트랙만 */
  const lines = $derived.by((): Line[] => {
    if (!slotsLab) return pasteOrder.map((id, pick) => ({ kind: "track", id, pick }));
    const list: Line[] = paste ? pasteSlots(paste.pasted, chosen) : [];
    if (paste?.tempoTrack !== undefined) list.push({ kind: "tempo" });
    if (twoCol) while (list.length < pickLimit) list.push({ kind: "free" });
    return list;
  });
  const showOrder = $derived(slotsLab ? chosen.length > 0 && (twoCol || lines.length > 1) : pasteOrder.length > 1);
  /** 고르는 목록의 칸 번호: 실험실이면 실제 붙는 칸, 아니면 고른 트랙 사이 차례 */
  const slotOf = (id: string) => (slotsLab && paste ? paste.pasted.indexOf(id) : pasteOrder.indexOf(id)) + 1;
  /** 고른 트랙이 둘이 나눠 연주하는 악보의 한 사람 몫과 같다: 나머지 트랙은 소리 없이 붙는다 */
  const duoSheet = $derived(rows.find((r) => r.person !== undefined && r.tracks.length === chosen.length && r.tracks.every((tr) => chosen.includes(tr.trackId))));
  const silentHint = $derived(duoSheet ? t("ui.duoSilentHint") : t("ui.pasteSilentHint"));
  const soloSize = $derived(Math.min(...song.players.filter((p) => isSoloInstrument(profile, p.instrument.canonical)).map((p) => chordsOf(p.id))));
  /** 오르골·축음기나 한 사람 몫만 든 붙여넣기에서 소리가 나는 앞 칸 수 (그 뒤에 선을 긋는다) */
  const soundEnd = $derived(
    duoSheet ? profile.ensembleSeats?.firstMax :
    slotsLab && paste && paste.trackIds.some((id) => isSoloInstrument(profile, song.players.find((p) => p.id === song.tracks.find((tr) => tr.id === id)?.playerId)?.instrument.canonical))
      ? soloSize
      : undefined,
  );

  const silent = $derived(paste ? paste.pasted.filter((id): id is string => id !== null && !paste.trackIds.includes(id)) : []);
  const nameOf = (id: string) => song.tracks.find((tr) => tr.id === id)?.name ?? id;
  const silentOver = $derived(silent.filter((id) => (pastedCount(id) ?? 0) > pastedLimit(id)).map(nameOf));
  /** 오르골·축음기 트랙이 붙여넣는 글의 소리 칸(앞 화음 수만큼) 밖에 놓였다 */
  const soloMuted = $derived(
    paste
      ? paste.pasted
          .map((id, k) => ({ id, k }))
          .filter(({ id, k }) => {
            const track = id === null ? undefined : song.tracks.find((tr) => tr.id === id);
            const player = track && song.players.find((p) => p.id === track.playerId);
            return track !== undefined && paste.trackIds.includes(track.id) && isSoloInstrument(profile, player?.instrument.canonical) && k >= chordsOf(track.playerId);
          })
          .map(({ id }) => nameOf(id!))
      : [],
  );

  const tempoText = (list: readonly TempoEvent[]) => (list.length === 0 ? "t120" : list.length === 1 ? `t${list[0]!.bpm}` : `t${list[0]!.bpm} → …`);
  const scoreList = (scores: readonly number[]) => scores.map((k) => k + 1).join("·");

  async function copy() {
    // 고른 것을 바꾸면 paste가 다시 계산되므로 복사한 글을 붙잡아 둔다
    const sent = paste;
    // 게임이 못 읽는 길이가 있으면 내보내지 않는다 (까닭과 자리는 단추 위에 보인다)
    if (!sent || sent.blocked.length > 0) return;
    const mixedTempo = withTempo && choices.length > 0 ? tempoPick?.tempo : undefined;
    try {
      await navigator.clipboard.writeText(sent.text);
    } catch {
      justCopied = 0;
      return;
    }
    const stamps = new Map(copied ?? []);
    for (const id of sent.trackIds) {
      const track = song.tracks.find((tr) => tr.id === id);
      if (track) stamps.set(id, trackStamp(song, track));
    }
    oncopied(stamps);
    if (mixedTempo) keptTempo = mixedTempo;
    const now = (id: string) => isCopied(song, stamps, id);
    // 다 복사한 악보는 접고, 아직 복사하지 않은 트랙을 다음 복사에 미리 체크한다
    const fold = new Set(collapsed);
    for (const row of rows) if (trackIdsOf(row).every(now) && trackIdsOf(row).some((id) => sent.trackIds.includes(id))) fold.add(rowKey(row));
    collapsed = fold;
    picked = { ids: nextExportPick(rows.map((r) => ({ trackIds: trackIdsOf(r) })), now, pickLimit), custom: false };
    justCopied = sent.trackIds.length;
  }

  // 게임 밖 길이를 고치고 돌아왔으면 하려던 복사를 이어서 한다 (브라우저가 막으면 고른 것이 그대로 남아 단추로 복사한다)
  $effect(() => {
    if (untrack(() => resume)) void untrack(copy);
  });
  /** 게임 밖 길이 창에서 고칠 수 있는 곳 수. 높이가 범위 밖이라 화면의 글을 그대로 쓰는 트랙(c64&c128)은 막혀도 고칠 길이가 없다: 그때는 단추를 두지 않는다 */
  const looseFixable = $derived(paste ? sumOf(looseCounts(song, profile.length), new Set(paste.blocked.map((b) => b.trackId))) : 0);
  function fixLengths() {
    if (!paste || paste.blocked.length === 0) return;
    const ids = paste.blocked.map((b) => b.trackId);
    const back: ExportResume = { picked: { ids: chosen, custom: order.custom }, withTempo, tempoKey: tempoPick?.key ?? tempoKey, keptTempo };
    closeThen(() => onfixlengths(ids, back));
  }

  /**
   * 실제 시간 유지 템포 변환을 누른 결과. 거절은 그 줄 아래에(곡이 그대로인 동안), 바꾼 알림은 안내 맨 위에
   * (그 줄은 범위 안이 되어 사라지므로. 실행 취소 등으로 곡이 바뀌면 지운다) 보인다
   */
  let convertNote = $state.raw<{ song: Song; key?: string; text: string; bad: boolean } | undefined>(undefined);
  const adviceKey = (a: TempoAdvice) => `${a.at.n}/${a.at.d}`;
  const shownNote = $derived(convertNote?.song === song ? convertNote : undefined);
  async function convert(a: TempoAdvice) {
    const before = song;
    const outcome = await onconvert(a);
    if (!outcome) return;
    const note = tempoConvertNotice(before, a, outcome, profile.length.max, t);
    convertNote = outcome.kind === "done" ? { song: outcome.song, text: note.text, bad: false } : { song: before, key: adviceKey(a), text: note.text, bad: note.bad };
  }

  /** 게임 길이로 쓸 수 없는 조각이 있어 넣을 수 없는 악보 */
  const cannot = (r: OutputRow) => r.over || r.errors > 0 || r.blocked.length > 0;
  /** 악보 수 (둘이 나눠 연주하는 악보의 두 장은 하나로 센다) */
  const scoreCount = $derived(new Set(rows.map((r) => r.number)).size);
  /** 쓸 수 있는 나눌 자리 마커 수 (파트마다 이어 읽는 악보집은 마커로 나누지 않는다) */
  const cuts = $derived(profile.scoreBook.perPart ? [] : cutPlaces(song).filter((c) => !c.trouble));
  const pauseCount = $derived(cuts.filter((c) => c.marker.pause).length);
  const overCount = $derived(rows.filter((r) => r.over).length);
  const fixCount = $derived(rows.filter(cannot).length);
  const allCopied = $derived(rows.length > 0 && rows.every((r) => trackIdsOf(r).every(done)));
</script>

{#snippet orderPanel()}
  {#if showOrder && fixedOrder}
    <p class="muted note">{t("ui.exportOrderFixed")}</p>
  {:else if showOrder}
    <div class="paste-order" class:unfolded={!twoCol && orderOpen}>
      <div class="order-head">
        {#if twoCol}
          <span class="muted" title={t("ui.exportOrderHelp")}>{t("ui.exportOrder")}</span>
        {:else}
          <button class="fold order-fold" title={t("ui.exportOrderHelp")} aria-expanded={orderOpen} onclick={() => (orderOpen = !orderOpen)}>
            <Icon name={orderOpen ? "chevron-down" : "chevron-right"} size={14} />
            {t("ui.exportOrder")}
          </button>
        {/if}
        {#if reordered}
          <span class="badge state-name">{t("ui.exportOrderCustom")}</span>
          <button class="small" onclick={() => (picked = { ids: chosen, custom: false })}>{t("ui.exportOrderReset")}</button>
        {/if}
      </div>
      {#if orderShown}
      <ol bind:this={orderList} aria-label={t("ui.exportOrder")}>
        {#if !slotsLab}
          <!-- 실험실을 끄면 1.0.1과 같은 목록: 고른 트랙만, 옮긴 줄은 새 칸으로 미끄러져 간다 (flip은 each 바로 아래 한 요소에만 붙는다) -->
          {#each pasteOrder as id, k (id)}
            {@const score = scoreNumberOf(id)}
            {@const moved = movedLine(id)}
            <li
              data-id={id}
              class:dragging={dragging === id}
              class:moved
              class:landed={landed === id}
              title={moved ? t("ui.exportOrderMovedLine", { from: (songSlot.get(id) ?? k) + 1, to: k + 1 }) : undefined}
              animate:flip={{ duration: slideMs }}>
              <span class="grip" title={t("ui.exportOrderDrag")} aria-hidden="true" onpointerdown={(e) => gripDown(e, id)}>⠿</span>
              <span class="slot">{k + 1}</span>
              <span class="dot" style:background={colors?.get(id) ?? song.tracks.find((tr) => tr.id === id)?.color ?? "var(--line)"}></span>
              {#if score !== undefined}<span class="muted">{t("ui.scoreN", { n: score })}</span>{/if}
              <span class="order-name">{nameOf(id)}</span>
              <button class="move up" disabled={k === 0} title={t("ui.exportOrderEarlier")} aria-label={`${nameOf(id)}: ${t("ui.exportOrderEarlier")}`} onclick={() => shiftOrder(id, -1)}>▲</button>
              <button class="move down" disabled={k === pasteOrder.length - 1} title={t("ui.exportOrderLater")} aria-label={`${nameOf(id)}: ${t("ui.exportOrderLater")}`} onclick={() => shiftOrder(id, 1)}>▼</button>
            </li>
          {/each}
        {:else}
        {#each lines as line, k (line.kind === "track" || line.kind === "silent" ? `${line.kind}:${line.id}` : `${line.kind}:${k}`)}
          {#if soundEnd !== undefined && k === soundEnd && k < (paste?.pasted.length ?? 0)}
            <li class="mute-line" role="separator"><span>{t("ui.exportSlotsMuted")}</span></li>
          {/if}
          {#if line.kind === "track"}
            {@const id = line.id}
            {@const score = scoreNumberOf(id)}
            {@const moved = movedLine(id)}
            <!-- 실험실 게임 칸 목록: 칸 사이에 구분선·빈 칸이 끼어 미끄러짐(flip)은 못 쓰고, 옮긴 줄 색과 반짝임만 -->
            <li
              data-id={id}
              class:dragging={dragging === id}
              class:moved
              class:landed={landed === id}
              title={moved ? t("ui.exportOrderMovedLine", { from: (songSlot.get(id) ?? line.pick) + 1, to: line.pick + 1 }) : undefined}>
              <span class="grip" title={t("ui.exportOrderDrag")} aria-hidden="true" onpointerdown={(e) => gripDown(e, id)}>⠿</span>
              <span class="slot">{k + 1}</span>
              <span class="dot" style:background={colors?.get(id) ?? song.tracks.find((tr) => tr.id === id)?.color ?? "var(--line)"}></span>
              {#if score !== undefined}<span class="muted">{t("ui.scoreN", { n: score })}</span>{/if}
              <span class="order-name">{nameOf(id)}</span>
              <button class="move up" disabled={line.pick === 0} title={t("ui.exportOrderEarlier")} aria-label={`${nameOf(id)}: ${t("ui.exportOrderEarlier")}`} onclick={() => shiftOrder(id, -1)}>▲</button>
              <button class="move down" disabled={line.pick === pasteOrder.length - 1} title={t("ui.exportOrderLater")} aria-label={`${nameOf(id)}: ${t("ui.exportOrderLater")}`} onclick={() => shiftOrder(id, 1)}>▼</button>
            </li>
          {:else if line.kind === "silent"}
            {@const score = scoreNumberOf(line.id)}
            <li class="ghost" title={silentHint}>
              <span class="slot">{k + 1}</span>
              <span class="dot" style:background={colors?.get(line.id) ?? "var(--line)"}></span>
              {#if score !== undefined}<span>{t("ui.scoreN", { n: score })}</span>{/if}
              <span class="order-name">{nameOf(line.id)}</span>
              <span class="tag">{t("ui.exportSlotSilent")}</span>
            </li>
          {:else if line.kind === "tempo"}
            <li class="ghost" title={t("ui.tempoTrackHint")}><span class="slot">{k + 1}</span><span class="order-name">{t("ui.tempoTrack")}</span></li>
          {:else if line.kind === "empty"}
            <li class="ghost"><span class="slot">{k + 1}</span><span class="order-name">{t("ui.exportSlotEmpty")}</span></li>
          {:else}
            <li class="ghost free"><span class="slot">{k + 1}</span><span class="order-name">—</span></li>
          {/if}
        {/each}
        {/if}
      </ol>
      {/if}
    </div>
  {/if}
{/snippet}

<dialog class="output" class:wide={twoCol} bind:this={dialog} {onclose}>
  <header>
    <h2>{t("ui.outputTitle")}</h2>
    <span class="muted">
      {fixCount === 0 && tempo.length === 0 ? t("ui.outputSummaryOk", { count: scoreCount }) : t("ui.outputSummaryFix", { count: scoreCount, fix: fixCount })}
    </span>
    <span class="spacer"></span>
    <button class="small" onclick={() => dialog.close()}>{t("ui.close")}</button>
  </header>
  <p class="muted help">{t("ui.outputHelp", { max: pickLimit })}</p>
  {@render ensemble?.(closeThen)}
  {#if profile.exportNotice}<p class="note msg-warn">{t(profile.exportNotice as MessageKey)}</p>{/if}

  {#if cuts.length > 0}
    <p class="note">
      {pauseCount > 0 ? t("ui.outputCutMarkersPause", { count: cuts.length, pause: pauseCount }) : t("ui.outputCutMarkers", { count: cuts.length })}
      <button class="small" onclick={() => closeThen(onsplit)}>{t("ui.split")}…</button>
    </p>
  {/if}

  {#if tempo.length > 0 || overCount > 0 || (shownNote && !shownNote.key)}
    <ul class="advice">
      {#if shownNote && !shownNote.key}<li class="msg-done" role="status">{shownNote.text}</li>{/if}
      {#each tempo as a (adviceKey(a))}
        {@const plan = tempoConvertPlan(song, a, tempoRange)}
        <li class="msg-warn">
          {a.high
            ? t("ui.outputTempoHigh", { bpm: a.bpm, bar: a.bar, beat: a.beat, min: tempoRange.min, max: tempoRange.max, factor: a.factor, to: a.to, quarter: 4 * a.factor })
            : t("ui.outputTempoLow", { bpm: a.bpm, bar: a.bar, beat: a.beat, min: tempoRange.min, max: tempoRange.max, factor: a.factor, to: a.to })}
          <span class="acts">
            {#if plan}
              <button class="small" title={t("ui.outputTempoConvertHelp", { to: a.to, scale: scaleText(plan.scale) })} onclick={() => convert(a)}>{t("ui.outputTempoConvert")}</button>
            {/if}
            <button class="small" onclick={() => closeThen(() => onseek(a.at))}>{t("ui.outputTempoGo")}</button>
          </span>
          {#if shownNote?.key === adviceKey(a)}<p class="note" class:msg-error={shownNote.bad} role="status">{shownNote.text}</p>{/if}
        </li>
      {/each}
      {#if overCount > 0}
        <li class="msg-warn">
          {t("ui.outputOver", { limit, count: overCount })}
          <span class="acts">
            <button class="small" title={t("ui.distributeHelp")} onclick={() => ondistribute(rows.flatMap((r) => r.tracks).find((tr) => tr.over)?.trackId)}>{t("ui.distribute")}…</button>
            <button class="small" onclick={() => closeThen(onsplit)}>{t("ui.split")}…</button>
          </span>
        </li>
      {/if}
    </ul>
  {/if}

  <div class="body" class:two={twoCol}>
  <ul class="rows">
    {#each rows as row (rowKey(row))}
      {@const ids = trackIdsOf(row)}
      {@const all = ids.every((id) => chosen.includes(id))}
      {@const some = !all && ids.some((id) => chosen.includes(id))}
      {@const open = !collapsed.has(rowKey(row))}
      <li class="row">
        <div class="head">
          <button class="fold" onclick={() => toggleCollapse(row)} title={open ? t("ui.exportCollapse") : t("ui.exportExpand")} aria-expanded={open}>
            <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
          </button>
          <label class="pick" title={!all && !scoreRoom(row) ? t("ui.exportLimit", { max: pickLimit }) : undefined}>
            <input type="checkbox" checked={all} indeterminate={some} disabled={!all && !scoreRoom(row)} onchange={() => toggleScore(row)} />
            <strong>{scoreName(row)}</strong>
          </label>
          <span>{instrumentName(row.instrument)}</span>
          <span class="muted">{t("ui.outputTracks", { count: row.tracks.length, max: row.maxChords })}</span>
          {#if ids.every(done)}<span class="badge ok">{t("ui.exportCopiedMark")}</span>{/if}
          {#if row.fold > 0}<button class="badge state-name link" title={t("ui.outputChecksHint")} onclick={() => closeThen(onchecks)}>{t("ui.outputFold", { count: row.fold })}</button>{/if}
          {#if row.errors > 0}<button class="badge bad link" title={t("ui.outputChecksHint")} onclick={() => closeThen(onchecks)}>{t("ui.outputErrors", { count: row.errors })}</button>{/if}
          {#if row.warnings > 0}<button class="badge state-name link" title={t("ui.outputChecksHint")} onclick={() => closeThen(onchecks)}>{t("ui.outputWarnings", { count: row.warnings })}</button>{/if}
          <TitleCopy end title={pasteTitle(title, { score: row.number, scores: scoreCount, person: row.person }, t)} name={scoreName(row)} />
        </div>
        {#if duoShown(row)}
          {@const block = duoPlayBlock(song, row.playerId, profile)}
          <div class="duo">
            <label class="pick" class:off={block !== undefined}>
              <input type="checkbox" checked={duoPlays(song, row.playerId, profile)} disabled={block !== undefined} onchange={(e) => toggleDuo(row, e.currentTarget.checked)} />
              {t("ui.duoPlay")}
            </label>
            <span class="muted">{duoBlockText(block, profile, t) ?? t("ui.duoPlayHelp", { count: profile.ensembleSeats?.firstMax ?? 0 })}</span>
          </div>
        {/if}
        {#if open}
          <div class="tracks">
            {#each row.tracks as tr (tr.trackId)}
              {@const on = chosen.includes(tr.trackId)}
              {@const count = on ? (pastedCount(tr.trackId) ?? tr.count) : tr.count}
              {@const cap = on ? pastedLimit(tr.trackId) : tr.limit}
              {@const was = copied?.has(tr.trackId) ?? false}
              <div class="track" class:full={count > cap}>
                <label class="pick" title={!on && full ? t("ui.exportLimit", { max: pickLimit }) : undefined}>
                  <input type="checkbox" checked={on} disabled={!on && full} onchange={() => toggleTrack(tr.trackId)} />
                </label>
                <button class="name" onclick={() => closeThen(() => ontrack(tr.trackId))} title={t("ui.outputTrackGo")}>{tr.name}</button>
                {#if on && showOrder}
                  {@const slot = slotOf(tr.trackId)}
                  <span class="slot" class:moved={movedLine(tr.trackId)} title={t("ui.exportOrderSlot", { n: slot })} aria-label={t("ui.exportOrderSlot", { n: slot })}>{slot}</span>
                {/if}
                <span class="bar"><span style:width="{Math.min(100, (count / cap) * 100)}%"></span></span>
                <span class="count">{count}/{cap}</span>
                {#if done(tr.trackId)}<span class="badge ok">{t("ui.exportCopiedMark")}</span>{:else if was}<span class="badge state-name">{t("ui.exportChangedMark")}</span>{/if}
              </div>
            {/each}
          </div>
          {#if row.blocked.length > 0 && !row.blocked.some((b) => chosen.includes(b.trackId))}<BlockedNote {song} blocked={row.blocked} max={profile.length.max} ongo={(id, spot) => closeThen(() => onspot(id, spot))} />{/if}
          {#if row.asIs.length > 0}<p class="muted note">{t("ui.outputAsIs")}</p>{/if}
        {/if}
      </li>
    {/each}
  </ul>
  {#if twoCol}<aside class="slots">{@render orderPanel()}</aside>{/if}
  </div>

  <footer>
    <label class="pick">
      <input type="checkbox" bind:checked={withTempo} />
      {t("ui.exportTempo")}
    </label>
    {#if !withTempo}
      <p class="muted note">{t("ui.exportTempoOff")}</p>
    {:else if choices.length > 0}
      <div class="tempo-pick">
        <p class="note msg-warn">{t("ui.exportTempoMixed")}</p>
        {#each choices as c (c.key)}
          <label class="pick">
            <input type="radio" name="export-tempo" checked={c === tempoPick} onchange={() => (tempoKey = c.key)} />
            {t("ui.exportTempoChoice", { scores: scoreList(c.scores), tempo: tempoText(c.tempo) })}
          </label>
        {/each}
      </div>
    {:else if keptTempo}
      <p class="muted note">{t("ui.exportTempoKept", { tempo: tempoText(keptTempo) })}</p>
    {/if}
    {#if !twoCol}{@render orderPanel()}{/if}
    {#if silent.length > 0 && (!slotsLab || (!orderShown && !duoSheet))}<p class="muted note" title={t("ui.pasteSilentHint")}>{t("ui.pasteSilent", { count: silent.length })} · {t("ui.pasteSilentHint")}</p>{/if}
    {#if duoSheet && silent.length > 0}<p class="muted note">{t("ui.pasteSilent", { count: silent.length })} · {silentHint}</p>{/if}
    {#if paste?.tempoTrack !== undefined}<p class="muted note tempo-track">{t("ui.tempoTrackAdded", { limit })}</p>{/if}
    {#if silentOver.length > 0}<p class="note msg-warn">{t("ui.outputSilentOver", { names: silentOver.join(", "), limit })}</p>{/if}
    {#if soloMuted.length > 0}<p class="note msg-warn">{t("ui.exportSoloChannel", { names: soloMuted.join(", "), count: soloSize })}</p>{/if}
    {#if paste}<BlockedNote {song} blocked={paste.blocked} max={profile.length.max} ongo={(id, spot) => closeThen(() => onspot(id, spot))} />{/if}
    {#if paste && paste.asIs.length > 0}<p class="muted note">{t("ui.outputAsIs")}</p>{/if}
    {#if paste?.filled}<p class="muted note end-filled">{t("ui.exportEndFilled")}</p>{/if}
    {#if paste?.short}<p class="note msg-warn">{t("ui.exportEndShort")}</p>{/if}
    {#if paste && paste.moved.length > 0}<p class="muted note">{t("ui.outputTempoMoved", { count: paste.moved.length })}</p>{/if}
    {#if paste && paste.inNote.length > 0}<p class="note msg-warn">{t("ui.outputTempoInNote", { count: paste.inNote.length })}</p>{/if}
    {#if leftOut.length > 0}
      <p class="note msg-warn left-out" role="status">
        {t("ui.exportLeftOut", { names: leftOut.map((id) => (scoreCount > 1 ? `${t("ui.scoreN", { n: scoreNumberOf(id) ?? 1 })} ${nameOf(id)}` : nameOf(id))).join(", ") })}
      </p>
    {/if}
    <div class="copy-row">
      <span class="muted">{chosen.length === 0 && allCopied ? t("ui.exportAllCopied") : t("ui.exportPicked", { count: chosen.length, max: pickLimit })}</span>
      {#if justCopied > 0}<span class="badge ok">{t("ui.exportDone", { count: justCopied })}</span>{/if}
      <span class="spacer"></span>
      {#if looseFixable > 0}
        <button class="primary" onclick={fixLengths}>{t("ui.looseFixThen", { count: looseFixable })}</button>
      {/if}
      <button class:primary={looseFixable === 0} data-guide="output.copy" disabled={!paste || paste.blocked.length > 0} onclick={copy} title={chosen.length === 0 ? t("ui.exportNone") : undefined}>
        {pasteOver ? t("ui.exportCopyOver") : t("ui.exportCopy")}
      </button>
    </div>
  </footer>
</dialog>

<style>
  .output {
    width: min(760px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    padding: 12px 16px;
  }
  .output::backdrop {
    background: var(--scrim);
  }
  header,
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
  }
  .spacer {
    flex: 1;
  }
  .help {
    margin: 4px 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .advice {
    margin-bottom: var(--space-4);
  }
  .advice li + li {
    margin-top: var(--space-2);
  }
  .acts {
    display: inline-flex;
    gap: 6px;
    margin-left: 6px;
  }
  .badge.bad {
    color: var(--danger);
  }
  .row {
    border-top: 1px solid var(--line);
    padding: 6px 0;
  }
  .duo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 10px;
    padding-left: 28px;
  }
  .duo .off {
    color: var(--muted);
  }
  .badge {
    font-size: var(--size-caption);
  }
  .paste-order {
    margin: 6px 0 4px;
  }
  /* 바닥 줄에서 펼치면 한 줄을 다 쓴다 */
  .paste-order.unfolded {
    flex-basis: 100%;
  }
  .output.wide {
    width: min(1080px, calc(100vw - 32px));
  }
  .body.two {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 16px;
    align-items: start;
  }
  .slots {
    position: sticky;
    top: 0;
    border-left: 1px solid var(--line);
    padding-left: 12px;
  }
  .slots .paste-order ol {
    max-height: none;
  }
  .paste-order li.ghost {
    color: var(--muted, #888);
    opacity: 0.75;
  }
  .paste-order li.free {
    opacity: 0.4;
  }
  .paste-order li.mute-line {
    border-top: 1px dashed var(--ev-marker);
    margin: 4px 0 2px;
    padding-top: 2px;
    font-size: var(--size-label);
    color: var(--text-secondary);
  }
  .tag {
    font-size: var(--size-caption);
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    padding: 0 3px;
  }
  .order-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    /* "직접 정한 순서"·곡 순서로 단추가 나타나도 목록이 아래로 밀리지 않게 (끄는 중에 줄이 손가락 밑에서 움직이면 엉뚱한 칸에 놓인다) */
    min-height: 36px;
  }
  .paste-order li {
    border-left: 3px solid transparent;
    border-radius: var(--radius-check);
    transition: background-color 0.4s;
  }
  /* 손으로 옮긴 줄 (끌어 놓거나 ▲ ▼를 누른 줄) */
  .paste-order li.moved {
    background: var(--accent-soft);
    border-left-color: var(--accent-focus);
  }
  .slot.moved {
    background: var(--accent-fill);
    color: var(--on-accent);
  }
  .paste-order li.dragging {
    background: color-mix(in srgb, var(--accent) 26%, transparent);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
    position: relative;
    z-index: 1;
  }
  /* 방금 놓은 줄: 잠깐 진하게 반짝였다가 옮긴 줄 색으로 돌아간다 */
  .paste-order li.landed {
    animation: landed 0.9s ease-out;
  }
  @keyframes landed {
    from {
      background: color-mix(in srgb, var(--accent) 45%, transparent);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .paste-order li {
      transition: none;
    }
    .paste-order li.landed {
      animation: none;
    }
  }
  /* 손가락으로 잡기 쉽게 (보이는 점은 그대로, 잡는 자리만 넓게) */
  .grip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    min-height: 28px;
    padding: 0 4px;
    cursor: grab;
    touch-action: none;
    user-select: none;
    color: var(--muted, #888);
  }
  .paste-order ol {
    list-style: none;
    margin: 2px 0 0;
    padding: 0;
    max-height: 30dvh;
    overflow-y: auto;
  }
  .paste-order li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 1px 0;
  }
  .order-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* 손가락·펜으로 누를 크기 */
  .move {
    min-width: 32px;
    min-height: 28px;
    padding: 0 6px;
    line-height: 1;
  }
  .slot {
    display: inline-block;
    min-width: 1.4em;
    padding: 0 3px;
    border-radius: var(--radius-check);
    background: var(--line);
    font-size: var(--size-caption);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex: none;
  }
  button.badge.link {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    text-decoration: underline dotted;
  }
  .tracks {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 4px 0 0 22px;
  }
  .track {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 4px;
  }
  .name,
  .fold {
    border: none;
    background: none;
    padding: 2px 4px;
    font: inherit;
    color: inherit;
    cursor: pointer;
    border-radius: var(--radius-check);
  }
  .fold {
    display: inline-flex;
    padding: 2px;
  }
  .order-fold {
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 2px 8px 2px 2px;
  }
  .name:hover,
  .fold:hover {
    background: var(--hover, rgba(127, 127, 127, 0.12));
  }
  .pick {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }
  .badge.ok {
    color: var(--accent-text);
  }
  footer {
    position: sticky;
    bottom: -12px;
    margin: 6px -16px -12px;
    padding: 8px 16px 12px;
    border-top: 1px solid var(--line);
    background: var(--panel);
  }
  .tempo-pick {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 4px;
  }
  .copy-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
  }
  .bar {
    display: inline-block;
    width: 56px;
    height: 6px;
    border-radius: var(--radius-check);
    background: var(--line);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .track.full .bar span {
    background: var(--danger);
  }
  .track.full .count {
    color: var(--danger);
  }
  .count {
    font-variant-numeric: tabular-nums;
    font-size: var(--size-label);
  }
  .note {
    margin: 2px 0 0;
    font-size: var(--size-label);
  }
</style>
