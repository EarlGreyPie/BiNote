<script lang="ts">
  import {
    barBounds,
    chordName,
    chordTones,
    chordUnits,
    cmp,
    flatKey,
    ratKey,
    songChordNames,
    sub,
    toFloat,
    ZERO,
    type AccompChord,
    type ChordKind,
    type GameProfile,
    type ModeKey,
    type Rat,
    type ReharmCandidate,
    type Song,
    type Tension,
    type Track,
  } from "@mmlce/core";
  import { measureTracks, scoreEnd } from "@mmlce/mml";
  import { onDestroy, onMount, tick } from "svelte";
  import { ACCOMP_KINDS } from "./accompOptions";
  import { accompClashText, KEY_OPTIONS, keyLabel, keyValue, parseKey, pitchName } from "./accompText";
  import { i18n, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import LinePicker from "./LinePicker.svelte";
  import { directCandidate, reharmKey, reharmList, reharmMelody, reharmTracks, reharmWork, type ReharmOutcome } from "./reharmEdit";
  import { clashNotes, partsName, reasonText } from "./reharmText";

  /**
   * 실험실 화음 바꾸기 (설계_화음_바꾸기.md 4절): 한 칸의 화음을 다른 후보로 들어 보고 바꾼다.
   * 피아노롤·타브·오선보가 이 창 하나를 같이 쓴다. PC에서는 누른 이름 가까이에, 폰에서는 화면 아래에서 올라온다.
   * 후보와 바뀔 음은 @mmlce/core와 reharmEdit.ts가 셈하고, 여기서는 보여 주기와 고르기만 한다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    /** 처음 열 자리 (이 자리가 든 칸) */
    at: Rat;
    /** 누른 이름의 화면 자리. 없으면 가운데 */
    anchor: { readonly x: number; readonly y: number } | undefined;
    locked: ReadonlySet<string>;
    colors?: ReadonlyMap<string, string> | undefined;
    /** 같은 악보에 더할 수 있는 트랙 수 (화음 반주 넣기와 같은 셈) */
    room: (song: Song, trackId: string) => number;
    canWrite: (dur: Rat) => boolean;
    listening: boolean;
    onlisten: (preview: Song, range: readonly [Rat, Rat]) => void;
    onstop: () => void;
    onapply: (outcome: ReharmOutcome, note: { bar: number; from: string; to: string }) => void;
    onclose: () => void;
  }
  let { song, profile, at, anchor, locked, colors, room, canWrite, listening, onlisten, onstop, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const units = $derived(chordUnits(songChordNames(song), song.timeSig, scoreEnd(song.tracks, undefined, profile.length)));
  // svelte-ignore state_referenced_locally
  let index = $state(Math.max(0, units.findIndex((u) => toFloat(at) < toFloat(u.end) - 1e-6)));
  const unit = $derived(units[index]);
  const prev = $derived(units[index - 1]);
  const next = $derived(units[index + 1]);

  // ── 멜로디, 반주 트랙, 조: 처음 값을 짐작하고 사람이 바꿀 수 있다 (창을 닫으면 잊는다) ──
  let melodyPick = $state<string | undefined>(undefined);
  let keyPick = $state.raw<ModeKey | undefined>(undefined);
  let excluded = $state.raw<ReadonlySet<string>>(new Set());
  let tracksOpen = $state(false);
  const melodyId = $derived(melodyPick ?? (unit && reharmMelody(song, unit)));
  const melody = $derived(song.tracks.find((tr) => tr.id === melodyId)?.notes ?? []);
  const lines = $derived.by((): Track[] => {
    const ids = new Set(reharmTracks(song, melodyId));
    return song.tracks.filter((tr) => ids.has(tr.id) && !locked.has(tr.id));
  });
  const trackIds = $derived(lines.filter((tr) => !excluded.has(tr.id)).map((tr) => tr.id));
  const autoKey = $derived(reharmKey(song, melody, unit?.start ?? ZERO));
  const key = $derived(keyPick ?? autoKey.key);
  const flat = $derived(keyPick ? flatKey(keyPick) : autoKey.flat);

  // ── 지금 화음 확인: 애매한 칸과 이름을 읽지 못한 칸은 먼저 지금 화음을 정한다 ──
  let confirmed = $state.raw<ReadonlyMap<string, { chord: AccompChord; flat: boolean }>>(new Map());
  let confirmPick = $state<"read" | "other" | "direct">("read");
  let directRoot = $state(0);
  let directKind = $state<ChordKind>("major");
  const direct = $derived<AccompChord>({ root: directRoot, kind: directKind });
  const named = $derived(unit?.now[0]);
  const sure = $derived(unit && (confirmed.get(ratKey(unit.start)) ?? (named && named.sure !== "weak" ? { chord: named.chord, flat: named.flat } : undefined)));
  const guess = $derived(confirmPick === "direct" || !named ? { chord: direct, flat } : { chord: confirmPick === "other" && named.other ? named.other : named.chord, flat: named.flat });
  /** 바꾸기 전 화음 (이미 바꾼 칸이면 기록의 원래 화음) */
  const from = $derived(unit?.changed ? { chord: unit.changed.before, flat: unit.changed.beforeFlat } : sure);

  const work = $derived(unit && from ? reharmWork({ song, profile, canWrite, room, label: t("ui.labReharm") }, unit, from, melodyId, trackIds) : undefined);
  /** 반주 음이 하나도 없는 칸 */
  const silent = $derived(!!unit && !song.tracks.some((tr) => trackIds.includes(tr.id) && tr.notes.some((n) => cmp(n.start, unit.start) >= 0 && cmp(n.start, unit.end) < 0)));

  interface Row {
    readonly id: string;
    readonly name: string;
    readonly way: ReharmCandidate["way"] | "original";
    readonly c?: ReharmCandidate;
    readonly outcome: ReharmOutcome;
  }
  const rowId = (c: ReharmCandidate) => `${c.way}:${c.parts.map((p) => `${p.chord.root}${p.chord.kind}`).join("|")}`;
  /** 지금 울리는 화음과 같은 후보 (이미 바꾼 칸에서) */
  const isNow = (c: ReharmCandidate) => !!unit?.changed && c.parts.length === unit.now.length && c.parts.every((p, i) => p.chord.root === unit.now[i]!.chord.root && p.chord.kind === unit.now[i]!.chord.kind);
  const listed = $derived.by((): { rows: Row[]; clash: ReharmCandidate[]; same: { c: ReharmCandidate; bass: boolean }[] } => {
    const rows: Row[] = [];
    const clash: ReharmCandidate[] = [];
    const same: { c: ReharmCandidate; bass: boolean }[] = [];
    if (!unit || !work?.hasNotes || silent) return { rows, clash, same };
    const back = work.restore?.();
    if (back) rows.push({ id: "original", name: chordName(work.from.chord, work.from.flat), way: "original", outcome: back });
    for (const c of reharmList(song, unit, work.from, next?.now[0]?.chord, melodyId, key, flat, work.canSplit)) {
      if (isNow(c)) continue;
      if (c.fit === "clash") {
        clash.push(c);
        continue;
      }
      const outcome = work.apply(c.parts, c.way);
      if (!outcome) continue;
      if (outcome.same) same.push({ c, bass: outcome.bass });
      else rows.push({ id: rowId(c), name: partsName(c.parts), way: c.way, c, outcome });
    }
    return { rows, clash, same };
  });
  /** 직접 선택한 화음 (마지막 줄) */
  let directOpen = $state(false);
  const directRow = $derived.by((): Row | undefined => {
    if (!directOpen || !unit || !work?.hasNotes || silent) return undefined;
    const c = directCandidate(song, unit, direct, melodyId, key, flat);
    const outcome = work.apply(c.parts, "direct");
    return outcome && { id: "direct", name: partsName(c.parts), way: "direct", c, outcome };
  });

  const FOLD = 6;
  let more = $state(false);
  const plain = $derived(listed.rows.filter((r) => r.c?.fit !== "strong"));
  const strong = $derived(listed.rows.filter((r) => r.c?.fit === "strong"));
  const hiddenCount = $derived(more ? 0 : Math.max(0, listed.rows.length - FOLD));
  const shownPlain = $derived(hiddenCount > 0 ? plain.slice(0, FOLD) : plain);
  const shownStrong = $derived(hiddenCount > 0 ? strong.slice(0, Math.max(0, FOLD - plain.length)) : strong);
  const shown = $derived([...shownPlain, ...shownStrong, ...(directRow ? [directRow] : [])]);

  let pickedId = $state<string | undefined>(undefined);
  const picked = $derived(shown.find((r) => r.id === pickedId) ?? shown[0]);
  /** 직접 선택한 화음이 지금 소리와 같으면 바꿀 것이 없다 */
  const nothing = $derived(!!picked && picked.way === "direct" && picked.outcome.same);
  const preview = $derived(picked?.outcome.command.apply(song));
  const blocked = $derived(!!preview && preview.tracks.some((tr) => locked.has(tr.id) && tr.notes !== song.tracks.find((o) => o.id === tr.id)?.notes));

  // ── 글자 수: 바뀌는 트랙만 ──
  const measured = $derived(measureTracks(song, profile));
  const chars = $derived.by(() => {
    if (!preview) return [];
    const after = measureTracks(preview, profile);
    return preview.tracks.flatMap((tr) => {
      const was = song.tracks.find((o) => o.id === tr.id);
      if (!was || was.notes === tr.notes) return [];
      const { chars: n, limit } = after.get(tr.id)!;
      return [{ id: tr.id, name: tr.name, before: measured.get(tr.id)!.chars, after: n, limit, over: n > limit }];
    });
  });
  const clashes = $derived(picked && unit ? picked.outcome.cells.flatMap((c) => accompClashText(c, song.timeSig, flat, picked.c?.parts[0]?.flat ?? flat) ?? []) : []);

  // ── 들어 보기: 앞 한 마디부터 뒤 한 마디까지 ──
  /** 지금 들려주는 줄 (now = 바꾸기 전) */
  let heard = $state<string | undefined>(undefined);
  const playing = $derived(listening ? heard : undefined);
  function listen(id: string, target: Song | undefined) {
    if (!target || !unit) return;
    if (playing === id) {
      onstop();
      return;
    }
    heard = id;
    const [first] = barBounds(song.timeSig, Math.max(1, unit.bar - 1));
    const last = barBounds(song.timeSig, unit.bar + 1)[1];
    const end = scoreEnd(song.tracks, undefined, profile.length);
    onlisten(target, [first, cmp(last, end) < 0 ? last : end]);
  }
  const listenRow = (r: Row) => listen(r.id, r.outcome.command.apply(song));
  /** 확인할 화음: 멜로디와 그 화음을 길게 누른 소리 */
  function listenChord(id: string, chord: AccompChord) {
    const like = song.tracks.find((tr) => trackIds.includes(tr.id)) ?? song.tracks.find((tr) => tr.id === melodyId);
    if (!unit || !like) return;
    if (playing === id) {
      onstop();
      return;
    }
    heard = id;
    const dur = { start: unit.start, dur: sub(unit.end, unit.start) };
    const tones = chordTones(chord, Array.isArray(chord.tensions) ? (chord.tensions as readonly Tension[]) : []).map((x, i) => (i === 0 ? 48 : 60) + x.pc);
    const { mml: _mml, comments: _comments, ...rest } = like;
    const tracks: Track[] = tones.map((pitch, i) => ({ ...rest, id: `reharm-${i}`, mute: false, solo: false, notes: [{ id: `reharm-n${i}`, ...dur, pitch, vol: 9, tie: "none" }] }));
    onlisten({ ...song, tracks: [...song.tracks.filter((tr) => tr.id === melodyId), ...tracks] }, [unit.start, unit.end]);
  }

  // ── 움직이기 ──
  function go(by: number) {
    const to = index + by;
    if (to < 0 || to >= units.length) return;
    if (listening) onstop();
    index = to;
    reset();
  }
  function reset() {
    pickedId = undefined;
    more = false;
    directOpen = false;
    confirmPick = named ? "read" : "direct";
    const c = named?.chord;
    directRoot = c?.root ?? key.tonic;
    directKind = c && ACCOMP_KINDS.includes(c.kind) ? c.kind : "major";
  }
  // svelte-ignore state_referenced_locally
  reset();
  function select(r: Row, play: boolean) {
    pickedId = r.id;
    if (play) listenRow(r);
  }
  function step(by: number) {
    const i = shown.findIndex((r) => r.id === picked?.id);
    const to = shown[Math.max(0, Math.min(shown.length - 1, i + by))];
    if (to) pickedId = to.id;
    void tick().then(() => dialog?.querySelector('[role="option"][aria-selected="true"]')?.scrollIntoView({ block: "nearest" }));
  }
  function settleNow() {
    if (!unit) return;
    if (listening) onstop();
    confirmed = new Map([...confirmed, [ratKey(unit.start), guess]]);
    void tick().then(() => dialog?.querySelector<HTMLElement>(".list")?.focus({ preventScroll: true }));
  }
  function apply() {
    if (!picked || !unit || blocked || nothing) return;
    onapply(picked.outcome, { bar: unit.bar, from: nowName, to: picked.name });
    dialog.close();
  }
  const nowName = $derived(!unit ? "" : unit.now.length > 0 && !confirmed.has(ratKey(unit.start)) ? partsName(unit.now) + (named?.sure === "weak" ? " ?" : "") : sure ? chordName(sure.chord, sure.flat) : "");

  function keydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    // 고르기 상자와 체크 상자는 자기 키를 그대로 쓴다
    if (target.closest("select, input")) return;
    const button = target.closest("button, summary");
    if (button && (e.key === "Enter" || e.key === " ")) return;
    const run =
      e.key === "ArrowLeft" ? () => go(-1)
      : e.key === "ArrowRight" ? () => go(1)
      : !from ? (e.key === "Enter" ? settleNow : undefined)
      : e.key === "ArrowUp" ? () => step(-1)
      : e.key === "ArrowDown" ? () => step(1)
      : e.key === " " ? () => picked && listenRow(picked)
      : e.code === "KeyO" ? () => listen("now", song)
      : e.key === "Enter" ? apply
      : undefined;
    if (!run) return;
    e.preventDefault();
    e.stopPropagation();
    run();
  }

  // ── 자리: PC는 누른 이름 가까이, 폰은 아래에서 (악기 창과 같은 기준) ──
  let width = $state(innerWidth);
  let height = $state(innerHeight);
  const sheet = $derived(width < 600 || height < 480);
  let pos = $state({ left: 0, top: 0 });
  let placed = $state(false);
  function placeNear() {
    placed = true;
    if (!dialog || sheet) return;
    const [w, h, margin, gap] = [dialog.offsetWidth, dialog.offsetHeight, 8, 16];
    let left = (width - w) / 2;
    let top = (height - h) / 2;
    if (anchor) {
      left = anchor.x - 24;
      if (anchor.y + gap + h <= height - margin) top = anchor.y + gap;
      else if (anchor.y - gap - h >= margin) top = anchor.y - gap - h;
      else {
        // 위아래로 다 들어가지 않으면 누른 이름을 가리지 않게 옆에
        top = height - margin - h;
        left = anchor.x + 72 + w <= width - margin ? anchor.x + 72 : anchor.x - 24 - w;
      }
    }
    pos = { left: Math.max(margin, Math.min(left, width - w - margin)), top: Math.max(margin, top) };
  }
  $effect(() => {
    void [sheet, width, height, anchor];
    placeNear();
  });
  let before: Element | null = null;
  onMount(() => {
    before = document.activeElement;
    dialog.showModal();
    const watch = new ResizeObserver(placeNear);
    watch.observe(dialog);
    void tick().then(() => (dialog.querySelector<HTMLElement>(".list") ?? dialog.querySelector<HTMLElement>("[data-first]"))?.focus({ preventScroll: true }));
    return () => watch.disconnect();
  });
  onDestroy(() => {
    const now = document.activeElement;
    if ((!now || now === document.body || dialog?.contains(now)) && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
  });
  /** 바깥에서 누르기 시작해 바깥에서 떼면 닫는다 (이름을 누른 손을 떼는 것은 바깥 누르기가 아니다) */
  let downOutside = false;
  const outside = (e: MouseEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  const num = (n: number) => n.toLocaleString(i18n.locale);
  const ROOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const melodyTracks = $derived(song.tracks.filter((tr) => tr.notes.length > 0));
  const tonesOf = (chord: AccompChord, asFlat: boolean) => chordTones(chord, []).map((x) => pitchName(x.pc, asFlat)).join(" ");
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#snippet chordSelects()}
  <select value={directRoot} aria-label={t("ui.accompRoot")} onchange={(e) => (directRoot = Number(e.currentTarget.value))}>
    {#each ROOTS as r (r)}<option value={r}>{pitchName(r, flat)}</option>{/each}
  </select>
  <select value={directKind} aria-label={t("ui.accompKind")} onchange={(e) => (directKind = e.currentTarget.value as ChordKind)}>
    {#each ACCOMP_KINDS as kd (kd)}<option value={kd}>{chordName({ root: directRoot, kind: kd }, flat)}</option>{/each}
  </select>
{/snippet}

{#snippet playMark(id: string)}<span class="play" class:on={playing === id} aria-hidden="true"><Icon name={playing === id ? "stop" : "play"} size={12} /></span>{/snippet}

{#snippet optionRow(r: Row)}
  <!-- svelte-ignore a11y_click_events_have_key_events (자판은 창의 keydown이 맡는다: 위아래, Space, Enter) -->
  <div class="option" class:picked={picked?.id === r.id} id="reharm-{r.id}" role="option" tabindex="-1" aria-selected={picked?.id === r.id} title={t("ui.reharmListen", { chord: r.name })} onclick={() => select(r, true)}>
    {@render playMark(r.id)}
    <span class="text">
      <span class="head">
        <strong>{r.name}</strong>
        <span class="muted way">{t(`ui.reharmWay.${r.way}`)}</span>
        {#if r.c}<span class="fit {r.c.fit}">{t(`ui.reharmFit.${r.c.fit}`)}</span>{/if}
      </span>
      <span class="why">{r.c && unit && work ? reasonText(r.c, { from: work.from, prev, next, flat }) : t("ui.reharmWhyBack")}</span>
    </span>
  </div>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class="reharm"
  class:sheet
  class:placed
  style:left={sheet ? undefined : `${pos.left}px`}
  style:top={sheet ? undefined : `${pos.top}px`}
  aria-labelledby="reharm-title"
  onpointerdown={(e) => (downOutside = outside(e))}
  onclick={(e) => downOutside && outside(e) && dialog.close()}
  onkeydown={keydown}
  {onclose}
>
  <header>
    <h2 id="reharm-title">{t("ui.labReharm")}</h2>
    {#if unit}
      <span class="muted place" aria-live="polite">
        {#if unit.changed && from}{t("ui.reharmPlaceWas", { bar: unit.bar, chord: nowName, before: chordName(from.chord, from.flat) })}
        {:else if nowName}{t("ui.reharmPlace", { bar: unit.bar, chord: nowName })}
        {:else}{t("ui.reharmPlaceBlank", { bar: unit.bar })}{/if}
      </span>
    {/if}
    <button type="button" class="icon" disabled={index <= 0} title={t("ui.reharmPrev")} aria-label={t("ui.reharmPrev")} onclick={() => go(-1)}><Icon name="chevron-left" /></button>
    <button type="button" class="icon" disabled={index >= units.length - 1} title={t("ui.reharmNext")} aria-label={t("ui.reharmNext")} onclick={() => go(1)}><Icon name="chevron-right" /></button>
    <button type="button" class="icon" title={t("ui.close")} aria-label={t("ui.close")} onclick={() => dialog.close()}><Icon name="x" /></button>
  </header>

  <div class="body">
    <div class="setup">
      <label>
        <span class="muted">{t("ui.accompKey")}</span>
        <select value={keyValue(keyPick)} onchange={(e) => ((keyPick = parseKey(e.currentTarget.value)), (pickedId = undefined))}>
          <option value="auto">{t("ui.accompKeyAuto", { key: keyLabel(autoKey.key) })}</option>
          {#each KEY_OPTIONS as k (keyValue(k))}<option value={keyValue(k)}>{keyLabel(k)}</option>{/each}
        </select>
      </label>
      <label>
        <span class="muted">{t("ui.accompMelody")}</span>
        <select value={melodyId} onchange={(e) => ((melodyPick = e.currentTarget.value), (pickedId = undefined))}>
          {#each melodyTracks as tr (tr.id)}<option value={tr.id}>{tr.name}</option>{/each}
        </select>
      </label>
      <button type="button" class="tracks" aria-expanded={tracksOpen} title={t("ui.reharmTracksHelp")} onclick={() => (tracksOpen = !tracksOpen)}>
        <Icon name={tracksOpen ? "chevron-down" : "chevron-right"} size={14} />
        <span class="muted">{t("ui.reharmTracks")}</span>
        <span class="ellipsis">{lines.filter((tr) => trackIds.includes(tr.id)).map((tr) => tr.name).join(", ") || t("ui.reharmTracksNone")}</span>
      </button>
      {#if tracksOpen}<LinePicker tracks={lines} {excluded} {colors} label={t("ui.reharmTracks")} help={t("ui.reharmTracksHelp")} onchange={(x) => ((excluded = x), (pickedId = undefined))} />{/if}
    </div>

    {#if silent || !unit}
      <p class="note" data-reharm-silent>{t("ui.reharmNoNotes")}</p>
    {:else if !from}
      <div class="note" data-reharm-confirm>
        <strong>{t("ui.reharmConfirm")}</strong>
        <p>{t("ui.reharmConfirmHelp")}</p>
      </div>
      <div class="confirm" role="radiogroup" aria-label={t("ui.reharmConfirm")}>
        {#if named}
          {#each [{ id: "read" as const, chord: named.chord }, ...(named.other ? [{ id: "other" as const, chord: named.other }] : [])] as x (x.id)}
            <div class="line">
              <label><input type="radio" name="reharm-confirm" checked={confirmPick === x.id} onchange={() => (confirmPick = x.id)} data-first={x.id === "read" || undefined} /> <strong>{chordName(x.chord, named.flat)}</strong> <span class="muted">{tonesOf(x.chord, named.flat)}</span></label>
              <button type="button" class="small" aria-label={t("ui.reharmListen", { chord: chordName(x.chord, named.flat) })} onclick={() => listenChord(x.id, x.chord)}>{@render playMark(x.id)}</button>
            </div>
          {/each}
        {/if}
        <div class="line">
          <label><input type="radio" name="reharm-confirm" checked={confirmPick === "direct"} onchange={() => (confirmPick = "direct")} data-first={!named || undefined} /> {t("ui.accompDirect")}</label>
          <span class="selects">{@render chordSelects()}</span>
          <button type="button" class="small" aria-label={t("ui.reharmListen", { chord: chordName(direct, flat) })} onclick={() => ((confirmPick = "direct"), listenChord("direct", direct))}>{@render playMark("direct")}</button>
        </div>
      </div>
      <p class="muted fine">{t("ui.reharmConfirmNote")}</p>
    {:else}
      <div class="list" role="listbox" tabindex="0" aria-label={t("ui.reharmList")} aria-activedescendant={picked ? `reharm-${picked.id}` : undefined} title={t("ui.reharmKeys")}>
        {#each shownPlain as r (r.id)}{@render optionRow(r)}{/each}
        {#if shownStrong.length > 0}
          <div class="rule" role="presentation">{t("ui.reharmStrong")}</div>
          {#each shownStrong as r (r.id)}{@render optionRow(r)}{/each}
        {/if}
        {#if directRow}{@render optionRow(directRow)}{/if}
        {#if shown.length === 0}<p class="note" role="presentation">{t("ui.reharmEmpty")}</p>{/if}
      </div>
      {#if hiddenCount > 0}<button type="button" class="small" onclick={() => (more = true)}>{t("ui.reharmMore", { n: hiddenCount })}</button>{/if}
      <div class="line">
        <label><input type="checkbox" checked={directOpen} onchange={(e) => ((directOpen = e.currentTarget.checked), (pickedId = directOpen ? "direct" : undefined))} /> {t("ui.accompDirect")}</label>
        {#if directOpen}<span class="selects">{@render chordSelects()}</span>{/if}
      </div>
      {#if listed.clash.length > 0}
        <details class="left">
          <summary>{t("ui.reharmClashed", { n: listed.clash.length })}</summary>
          <ul>
            {#each listed.clash as c (rowId(c))}<li>{t("ui.reharmClashedWhy", { chord: partsName(c.parts), note: clashNotes(c) })}</li>{/each}
          </ul>
        </details>
      {/if}
      {#if listed.same.length > 0}
        <details class="left">
          <summary>{t("ui.reharmSame", { n: listed.same.length })}</summary>
          <ul>
            {#each listed.same as x (rowId(x.c))}<li>{t(x.bass ? "ui.reharmSameWhy" : "ui.reharmSameBass", { chord: partsName(x.c.parts), now: work ? chordName(work.from.chord, work.from.flat) : "" })}</li>{/each}
          </ul>
        </details>
      {/if}
      {#if picked}
        <div class="sum" data-reharm-sum>
          {#each clashes as text (text)}<p class="warn"><span aria-hidden="true">◇</span> {text}</p>{/each}
          {#if work?.route === "move" && picked.way !== "original"}
            <p>{t("ui.reharmMoved", { n: picked.outcome.total, m: picked.outcome.moved })}</p>
            {#if picked.outcome.carried > 0}<p>{t("ui.reharmCarried", { n: picked.outcome.carried })}</p>{/if}
            {#if picked.outcome.stuck > 0}<p class="warn">{t("ui.reharmStuck", { n: picked.outcome.stuck })}</p>{/if}
          {/if}
          {#if picked.outcome.edited > 0}<p>{t("ui.reharmEdited", { n: picked.outcome.edited })}</p>{/if}
          {#if blocked}<p class="warn">{t("ui.trackLockedFlash")}</p>{/if}
          {#if nothing}<p>{t(picked.outcome.bass ? "ui.reharmSameWhy" : "ui.reharmSameBass", { chord: picked.name, now: work ? chordName(work.from.chord, work.from.flat) : "" })}</p>{/if}
          <p>
            <span class="muted">{t("ui.reharmChars")}:</span>
            {#each chars as c, i (c.id)}{i > 0 ? ", " : ""}<span class:over={c.over}>{t("ui.reharmCharsRow", { name: c.name, before: num(c.before), after: num(c.after) })}</span>{:else}{t("ui.reharmCharsSame")}{/each}
            {#if chars[0]}<span class="muted">({t("ui.reharmCharsLimit", { limit: num(chars[0].limit) })})</span>{/if}
          </p>
        </div>
      {/if}
    {/if}
  </div>

  <footer>
    {#if from && !silent}
      <button type="button" onclick={() => listen("now", song)}><Icon name={playing === "now" ? "stop" : "play"} size={12} /> {t(playing === "now" ? "ui.accompListenStop" : unit?.changed ? "ui.reharmListenNow" : "ui.reharmListenBefore")}</button>
    {/if}
    <span class="spacer"></span>
    <button type="button" onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    {#if !silent && unit}
      {#if from}<button type="button" class="primary" disabled={!picked || blocked || nothing} onclick={apply}>{t("ui.reharmApply")}</button>
      {:else}<button type="button" class="primary" onclick={settleNow}>{t("ui.reharmConfirmNext")}</button>{/if}
    {/if}
  </footer>
</dialog>

<style>
  .reharm {
    position: fixed;
    inset: auto;
    width: 400px;
    max-width: calc(100vw - 16px);
    max-height: calc(100dvh - 16px);
    margin: 0;
    padding: 0;
    /* 자리를 재기 전에는 숨긴다 (왼쪽 위에 번쩍이지 않게) */
    opacity: 0;
    overflow: hidden;
    flex-direction: column;
    font-size: var(--size-body);
    user-select: none;
    -webkit-user-select: none;
  }
  .reharm[open] {
    display: flex;
  }
  .reharm.placed {
    opacity: 1;
  }
  .reharm:not(.sheet)::backdrop {
    background: transparent;
  }
  .reharm.sheet::backdrop {
    background: var(--scrim);
  }
  .sheet {
    left: 0;
    right: 0;
    bottom: 0;
    width: auto;
    max-width: none;
    max-height: 85dvh;
    border-width: 1px 0 0;
    border-radius: var(--radius-panel) var(--radius-panel) 0 0;
  }
  header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 12px 6px 14px;
  }
  h2 {
    flex: none;
    margin: 0;
    font-size: var(--size-title);
    font-weight: 600;
    white-space: nowrap;
  }
  .place {
    flex: 1;
    min-width: 0;
    margin: 0 4px;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 2px 14px 10px;
  }
  .body > * {
    flex: none;
  }
  .body > .small {
    align-self: flex-start;
  }
  .setup {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    font-size: var(--size-label);
  }
  .setup label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .setup select {
    max-width: 150px;
  }
  .tracks {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 0 4px 0 0;
    border: none;
    background: none;
    font-size: inherit;
  }
  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border-radius: var(--radius-control);
    outline-offset: 2px;
  }
  .option {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    cursor: pointer;
  }
  .option:hover {
    background: var(--bg-hover);
  }
  .option.picked {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
  }
  .play {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    background: var(--button-face);
  }
  .picked .play,
  .play.on {
    border-color: transparent;
    background: var(--accent);
    color: var(--on-accent);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
  }
  .head strong {
    font-size: var(--size-title);
  }
  .why {
    color: var(--text-secondary);
    font-size: var(--size-label);
    line-height: 1.4;
  }
  .fit {
    margin-left: auto;
    padding: 0 8px;
    border: 1px solid currentColor;
    border-radius: var(--radius-pill);
    font-size: var(--size-caption);
    white-space: nowrap;
    color: var(--accent-text);
  }
  .fit.good {
    color: var(--state-live);
  }
  .fit.strong,
  .fit.clash {
    color: var(--warn);
  }
  .rule {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
    font-size: var(--size-label);
  }
  .rule::after {
    content: "";
    flex: 1;
    border-top: 1px solid var(--line);
  }
  .note {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    background: var(--bg-raised);
  }
  .note p {
    margin: 2px 0 0;
  }
  .confirm {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }
  .line label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .line .small {
    margin-left: auto;
    padding: 1px;
    border: none;
    background: none;
  }
  .selects {
    display: inline-flex;
    gap: 6px;
  }
  .left {
    color: var(--muted);
    font-size: var(--size-label);
  }
  .left summary {
    cursor: pointer;
  }
  .left ul {
    margin: 2px 0 0;
    padding-left: 18px;
  }
  .sum {
    font-size: var(--size-label);
  }
  .sum p {
    margin: 0 0 2px;
  }
  .muted {
    color: var(--muted);
  }
  .fine {
    margin: 0;
    font-size: var(--size-label);
  }
  .warn {
    color: var(--warn);
  }
  .over {
    color: var(--danger);
  }
  footer button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    white-space: nowrap;
  }
  footer {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 14px 12px;
    border-top: 1px solid var(--line);
  }
  .spacer {
    flex: 1;
  }
  .sheet header,
  .sheet .body,
  .sheet footer {
    padding-left: max(16px, env(safe-area-inset-left));
    padding-right: max(16px, env(safe-area-inset-right));
  }
  .sheet footer {
    padding-bottom: max(12px, env(safe-area-inset-bottom));
  }
  :global([data-density="roomy"]) .option {
    padding: 9px 12px;
  }
</style>
