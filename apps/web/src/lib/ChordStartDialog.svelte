<script lang="ts">
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import {
    accompTracks,
    changeStartBars,
    changeStartKey,
    chordName,
    chordRoman,
    cmp,
    eraseChord,
    flatKey,
    isPending,
    keyChords,
    nextChords,
    pickProgression,
    pressChord,
    PROGRESSIONS,
    progressionChords,
    ratKey,
    relativeKey,
    RHYTHM_GROUPS,
    rhythmTempo,
    SEED_DENSITIES,
    START_BARS,
    startCells,
    startJazz,
    sub,
    toFloat,
    trackInstrument,
    type AccompChord,
    type CellChoice,
    type GameProfile,
    type Note,
    type ProgressionId,
    type Rat,
    type SeedCandidate,
    type Song,
    type StartPick,
    type StartState,
  } from "@mmlce/core";
  import { measureTracks, scorePeople, type MadeStep, type VoiceDropOptions } from "@mmlce/mml";
  import { onMount } from "svelte";
  import { closeGuard } from "./closeGuard";
  import AccompCellEditor from "./AccompCellEditor.svelte";
  import { accompVoice } from "./accompPlan";
  import { accompClashText, accompVoiceText, KEY_OPTIONS, keyLabel, keyValue, parseKey } from "./accompText";
  import { FIRST_STATE, melodyLonger, rhythmFor, seedMeter, START_METERS, startCellName, startResult, startRhythms, startSeeds, tripletOf, tripletShown, type StartChoice, type StartPlace, type StartReopen } from "./chordStart";
  import { i18n, instrumentName, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";

  /**
   * 실험실 화음으로 시작: 빈 곡에서 화음을 누르면 반주 2트랙이 깔리고, 규칙으로 만든 멜로디 후보를 들어 보고 골라 넣는다.
   * 셈은 @mmlce/core(chord-start.ts, melody-seed.ts)와 chordStart.ts에 있고 여기서는 고르기와 보여 주기만 한다.
   * 음 자리를 화면에서 읽지 않으므로 피아노롤·타브·오선보에서 같은 창이다
   */
  interface Props {
    /** 넣기 전 곡. 다시 고치기면 옛 반주를 되돌린 곡 */
    song: Song;
    /** 다시 고치기에서 멜로디 후보까지 되돌린 곡 (되돌릴 수 없으면 song) */
    bare: Song;
    profile: GameProfile;
    trackId: string;
    room: (song: Song, trackId: string) => number;
    canWrite: (dur: Rat) => boolean;
    /** 실제로 소리 나는 악기 (연주 누락음을 곡 검사와 같게 센다) */
    canonicalOf: VoiceDropOptions["canonicalOf"];
    origin: Rat;
    reopen?: StartReopen | undefined;
    title?: string | undefined;
    /** 멜로디 트랙이 잠겨 후보로 바꿀 수 없음 */
    melodyLocked: boolean;
    listening: boolean;
    onlisten: (preview: Song, range: readonly [Rat, Rat]) => void;
    onfollow: (preview: Song, range: readonly [Rat, Rat]) => void;
    onstop: () => void;
    /** 화음 버튼의 소리 한 번 */
    onchord: (chord: AccompChord) => void;
    onapply: (result: { steps: readonly MadeStep[]; melody: "seed" | "none" | "keep"; tracks: number }) => void;
    onrestore?: (() => void) | undefined;
    /** 화음 반주 넣기 창으로 */
    onaccomp?: (() => void) | undefined;
    onclose: () => void;
  }
  let { song, bare, profile, trackId, room, canWrite, canonicalOf, origin, reopen, title, melodyLocked, listening, onlisten, onfollow, onstop, onchord, onapply, onrestore, onaccomp, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let choice = $state.raw<StartChoice>(reopen?.choice ?? { state: FIRST_STATE, meter: [4, 4], tempo: rhythmTempo("ballad"), rhythm: "ballad", density: "normal", number: 1 });
  /** 템포를 직접 고쳤는지. 고치기 전에는 리듬을 바꾸면 템포도 바뀐다 */
  let tempoSet = $state(false);
  /** 지금 칸 (마디 순서 0부터) */
  let at = $state(0);
  /** 화음을 정하는 칸 (칸 시작 "n/d") */
  let editing = $state<string | undefined>(undefined);
  /** 멜로디 트랙의 음을 그대로 두는지 (다시 고치기에서 손으로 고친 멜로디) */
  // svelte-ignore state_referenced_locally
  const kept = reopen?.melody === "edited" || reopen?.melody === "other";
  // svelte-ignore state_referenced_locally
  let keep = $state(kept || melodyLocked);
  /** 조가 저절로 바뀌었다는 알림 */
  let notice = $state("");

  // 여기서 고른 것은 어디에도 기억하지 않으므로, 연 뒤에 바꾼 것이 있으면 닫기 전에 묻는다
  const edits = () => JSON.stringify([choice, keep], (_, v: unknown) => (v instanceof Map ? [...v] : v));
  const opened = edits();
  const guard = closeGuard({
    dialog: () => dialog,
    unsaved: () => (edits() === opened ? undefined : { title: t("ui.askDropEdits"), body: t("ui.askDropEditsBody"), action: t("ui.askDropEditsAction"), danger: true }),
    onclose: () => onclose(),
  });

  const state0 = $derived(choice.state);
  const flat = $derived(flatKey(state0.key));
  const jazz = $derived(startJazz(state0));
  const filled = $derived(startCells(state0));
  const place = $derived<StartPlace>({ song: keep ? song : bare, profile, trackId, origin, fresh: !reopen, room, canWrite, old: reopen?.old });

  // ── 멜로디 후보 ──
  const PAGE = 3;
  // svelte-ignore state_referenced_locally
  let page = $state(Math.floor(((reopen?.choice.number ?? 1) - 1) / PAGE));
  const fours = $derived(seedMeter(choice.meter));
  const seeds = $derived(keep ? [] : startSeeds(choice, place, Math.max((page + 1) * PAGE, choice.number ?? 0)));
  const shown = $derived(seeds.slice(page * PAGE, (page + 1) * PAGE));
  /** 고른 후보. 화음이 바뀌어 그 번호가 없어졌으면 마지막 후보 */
  const seed = $derived(choice.number === undefined ? undefined : (seeds[choice.number - 1] ?? seeds.at(-1)));

  const names = {
    label: t("ui.labChordStart"),
    bass: t("ui.accompBassName"),
    fold: t("ui.accompFoldName"),
    harmony: (n: number) => t("ui.accompTrackName", { n }),
    instrument: instrumentName,
  };
  const result = $derived(startResult(choice, place, keep ? "keep" : seed, names, reopen?.seedId));
  const plan = $derived(result.plan);
  const melody = $derived(result.preview.tracks.find((tr) => tr.id === trackId)?.notes ?? []);

  // ── 요약 ──
  const chars = $derived.by(() => {
    if (!result.steps) return [];
    const measured = measureTracks(result.preview, profile);
    const old = new Set(place.song.tracks.map((tr) => tr.id));
    return result.preview.tracks
      .filter((tr) => tr.id === trackId || !old.has(tr.id))
      .map((tr) => {
        const { chars: n, limit } = measured.get(tr.id)!;
        return { id: tr.id, name: tr.id === trackId ? t("ui.chordStartMelodyName") : tr.name, n, limit, over: n > limit };
      });
  });
  const limits = $derived(new Set(chars.map((c) => c.limit)));
  const people = $derived.by(() => {
    const track = result.preview.tracks.find((tr) => tr.id === trackId);
    return track ? scorePeople(profile, trackInstrument(result.preview, track).canonical, result.preview.tracks.filter((tr) => tr.playerId === track.playerId).length) : 1;
  });
  /** 넣으면 생기는, 게임에서 음이 빠질 자리와 아슬아슬한 자리 */
  const voice = $derived(result.steps ? accompVoice(place.song, result.preview, profile, canonicalOf) : { drop: 0, near: 0 });
  const longer = $derived(keep && melodyLonger(result.preview, trackId, result.range[1]));

  // ── 바꾸기 ──
  function set(change: Partial<StartChoice>) {
    choice = { ...choice, ...change };
  }
  function setState(next: StartState) {
    editing = undefined;
    set({ state: next });
  }
  /** 바꾼 것을 바로 들려준다. 듣는 중이면 아래 $effect가 이어 붙인다 */
  function sound() {
    if (!listening) listen();
  }
  function press(i: number) {
    const chord = buttons[i]?.chord;
    if (!chord) return;
    notice = "";
    setState(pressChord(state0, at, chord));
    at = Math.min(at + 1, state0.bars - 1);
    if (!listening) onchord(chord);
  }
  function progression(id: ProgressionId) {
    const next = pickProgression(state0, id);
    notice = next.key.mode === state0.key.mode ? "" : t(next.key.mode === "minor" ? "ui.chordStartToMinor" : "ui.chordStartToMajor", { key: keyLabel(next.key) });
    setState(next);
    at = Math.min(next.presses.length, next.bars - 1);
    sound();
  }
  function erase() {
    const next = eraseChord(state0, at);
    notice = "";
    setState(next.state);
    at = Math.min(next.at, state0.bars - 1);
  }
  function clear() {
    notice = "";
    setState({ ...state0, presses: [], prog: undefined, picks: new Map() });
    at = 0;
  }
  function setBars(bars: number) {
    setState(changeStartBars(state0, bars));
    at = Math.min(at, bars - 1);
  }
  function setRhythm(rhythm: StartChoice["rhythm"], play = true) {
    set({ rhythm, ...(tempoSet || reopen ? {} : { tempo: rhythmTempo(rhythm) }) });
    if (play) sound();
  }
  function setMeter(text: string) {
    const meter = START_METERS.find((m) => meterText(m) === text);
    if (!meter) return;
    editing = undefined;
    set({ meter });
    setRhythm(rhythmFor(meter, choice.rhythm), false);
  }
  function setTempo(input: HTMLInputElement) {
    const n = Math.round(Number(input.value));
    if (input.value.trim() !== "" && Number.isFinite(n)) {
      tempoSet = true;
      set({ tempo: Math.max(profile.tempo.min, Math.min(profile.tempo.max, n)) });
    }
    input.value = String(choice.tempo);
  }
  function pickSeed(s: SeedCandidate) {
    if (choice.number === s.number && listening) return onstop();
    set({ number: s.number });
    sound();
  }
  function setPick(value: CellChoice | "auto") {
    const cell = editingCell;
    if (!cell) return;
    const i = cell.cell.bar - firstBar;
    const picks = new Map(state0.picks);
    const now = filled[i]!;
    if (value === "auto") picks.delete(i);
    else {
      // 반으로 나눈 마디면 고른 절반만 바꾼다
      const pick: StartPick = now.half === undefined ? { chord: value } : secondHalf ? { chord: now.chord, half: value } : { chord: value, half: now.half };
      picks.set(i, pick);
    }
    setState({ ...state0, picks });
  }

  const meterText = (m: readonly [number, number]) => `${m[0]}/${m[1]}`;
  const buttons = $derived(keyChords(state0.key));
  const before = $derived.by(() => {
    const c = at > 0 ? filled[at - 1] : undefined;
    return c && (c.half ?? c.chord);
  });
  const next = $derived(nextChords(before, state0.key));
  const isNext = (c: AccompChord) => next.some((x) => x.root === c.root && x.kind === c.kind);
  const firstBar = $derived(result.cells[0]?.cell.bar ?? 1);
  const editingIndex = $derived(result.cells.findIndex((c) => ratKey(c.cell.start) === editing));
  const editingCell = $derived(result.cells[editingIndex]);
  const secondHalf = $derived(!!editingCell && result.cells[editingIndex - 1]?.cell.bar === editingCell.cell.bar);
  const endCell = $derived(filled.at(-1)?.source === "end" ? startCells({ ...state0, endTonic: false }).at(-1)?.chord : undefined);
  const rhythms = $derived(startRhythms(choice.meter));
  const num = (n: number) => n.toLocaleString(i18n.locale);
  function openCell(start: string, bar: number) {
    at = bar - firstBar;
    editing = editing === start ? undefined : start;
  }

  // ── 들어 보기 ──
  let followed: Song | undefined;
  $effect(() => {
    const now = result;
    if (!listening || !now.steps || now.preview === followed) return;
    followed = now.preview;
    onfollow(now.preview, now.range);
  });
  function listen() {
    if (!result.steps) return;
    followed = result.preview;
    onlisten(result.preview, result.range);
  }
  function apply() {
    if (!result.steps) return;
    onapply({ steps: result.steps, melody: keep ? "keep" : seed ? "seed" : "none", tracks: result.specs.length });
    guard.leave();
  }

  // ── 단축키 (창이 열려 있을 때만) ──
  /** 마우스나 손가락으로 눌러 초점이 남은 버튼. 여기서는 Enter와 Space가 그 버튼이 아니라 창의 단축키다 */
  let pointed: EventTarget | null = null;
  function keydown(e: KeyboardEvent) {
    guard.onkeydown(e);
    if (e.key === "Tab") pointed = null;
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.closest("select, input:not([type=checkbox])")) return;
    // 키보드로 옮겨 간 버튼에서는 Enter와 Space가 그 버튼을 누른다
    if ((e.key === "Enter" || e.key === " ") && target !== dialog && target !== pointed) return;
    const digit = /^(?:Digit|Numpad)([1-7])$/.exec(e.code)?.[1];
    const run =
      digit && !e.shiftKey ? () => press(Number(digit) - 1)
      : e.key === "Backspace" ? erase
      : e.key === "ArrowLeft" ? () => (at = Math.max(0, at - 1))
      : e.key === "ArrowRight" ? () => (at = Math.min(state0.bars - 1, at + 1))
      : e.key === " " ? () => (listening ? onstop() : listen())
      : e.key === "Enter" ? apply
      : undefined;
    if (!run) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat && !e.key.startsWith("Arrow") && e.key !== "Backspace") return;
    run();
  }

  let width = $state(innerWidth);
  let height = $state(innerHeight);
  /** 폰: 아래에서 올라오는 창 */
  const sheet = $derived(width < 600 || height < 480);
  /** 진행과 리듬을 옆 목록으로 둘 자리가 없음 */
  const narrow = $derived(width < 900 || height < 480);
  let listBox: HTMLElement | undefined = $state();
  onMount(() => {
    dialog.showModal();
    // 조 상자에 초점이 가면 숫자 키를 받지 못한다
    dialog.focus({ preventScroll: true });
    listBox?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  });

  // ── 후보 그림: 마디 줄과 음의 높낮이 ──
  const THUMB = { w: 240, h: 44, low: 62, high: 83 };
  const thumbX = (r: Rat) => (toFloat(sub(r, origin)) / state0.bars) * THUMB.w;
  function thumbNote(n: Note, list: readonly Note[]) {
    const low = Math.min(THUMB.low, ...list.map((x) => x.pitch - 2));
    const high = Math.max(THUMB.high, ...list.map((x) => x.pitch + 2));
    return { x: thumbX(n.start), y: THUMB.h - ((n.pitch - low) / (high - low)) * THUMB.h - 1.7, width: Math.max(1.5, (toFloat(n.dur) / state0.bars) * THUMB.w - 1), height: 3.4 };
  }
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#snippet playMark(on: boolean)}<span class="play" class:on aria-hidden="true"><Icon name={on ? "stop" : "play"} size={12} /></span>{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
<dialog bind:this={dialog} class="chord-start" class:sheet class:narrow tabindex="-1" aria-labelledby="chord-start-title" onkeydown={keydown} onclick={(e) => { if (e.detail > 0) pointed = document.activeElement; }} oncancel={guard.oncancel} onclose={guard.onclose}>
  <header>
    <h2 id="chord-start-title">{title ?? t("ui.labChordStart")} <small class="lab">{t("ui.labBadge")}</small></h2>
  </header>
  <div class="body">
    <p class="muted intro">{t("ui.labChordStartHelp")}</p>

    <div class="setup" role="group">
      <label>
        <span class="muted">{t("ui.accompKey")}</span>
        <select value={keyValue(state0.key)} disabled={!!reopen} onchange={(e) => { const key = parseKey(e.currentTarget.value); notice = ""; if (key) setState(changeStartKey(state0, key)); }}>
          {#each KEY_OPTIONS as k (keyValue(k))}<option value={keyValue(k)}>{keyLabel(k)}</option>{/each}
        </select>
      </label>
      <label>
        <span class="muted">{t("ui.chordStartMeter")}</span>
        <select value={meterText(choice.meter)} disabled={!!reopen} onchange={(e) => setMeter(e.currentTarget.value)}>
          {#each START_METERS as m (meterText(m))}<option>{meterText(m)}</option>{/each}
          {#if !START_METERS.some((m) => meterText(m) === meterText(choice.meter))}<option>{meterText(choice.meter)}</option>{/if}
        </select>
      </label>
      <label>
        <span class="muted">{t("ui.chordStartTempo")}</span>
        <input type="number" inputmode="numeric" min={profile.tempo.min} max={profile.tempo.max} value={choice.tempo} disabled={!!reopen} onchange={(e) => setTempo(e.currentTarget)} />
      </label>
      <span class="field">
        <span class="muted">{t("ui.chordStartBars")}</span>
        <span class="seg" role="group" aria-label={t("ui.chordStartBars")}>
          {#each START_BARS as n (n)}<button type="button" class:on={state0.bars === n} aria-pressed={state0.bars === n} onclick={() => setBars(n)}>{n}</button>{/each}
        </span>
      </span>
      <label><input type="checkbox" checked={state0.endTonic} onchange={(e) => setState({ ...state0, endTonic: e.currentTarget.checked })} /> {t("ui.chordStartEnd")}</label>
      {#if reopen}<span class="muted fine">{t("ui.chordStartFixed")}</span>{/if}
    </div>
    <p class="notice msg-info" aria-live="polite" hidden={!notice}>{notice}</p>

    <div class="cols">
      <section aria-labelledby="chord-start-prog">
        <h3 id="chord-start-prog">{t("ui.chordStartProg")}</h3>
        <div class="progs">
          {#each PROGRESSIONS as p (p.id)}
            {@const key = p.mode === state0.key.mode ? state0.key : relativeKey(state0.key)}
            <button type="button" class="prog" class:on={state0.prog === p.id} aria-pressed={state0.prog === p.id} onclick={() => progression(p.id)}>
              <span>{t(`ui.chordStartProg.${p.id}`)}</span>
              <small>{progressionChords(p.id, key.tonic).map((c) => chordName(c, flat)).join(" ")}</small>
            </button>
          {/each}
        </div>
      </section>

      <section aria-labelledby="chord-start-chords">
        <h3 id="chord-start-chords">{t("ui.chordStartChords")} <span class="muted fine">{t("ui.chordStartChordsHelp")}</span></h3>
        <div class="keys">
          {#each buttons as b, i (b.roman)}
            <button type="button" class="key" class:next={isNext(b.chord)} aria-label="{chordName(b.chord, flat)} {b.roman}" onclick={() => press(i)}>
              <kbd aria-hidden="true">{i + 1}</kbd>
              <b>{chordName(b.chord, flat)}</b>
              <small>{b.roman}</small>
            </button>
          {/each}
        </div>
        <p class="muted fine">
          {before ? t("ui.chordStartNext", { chord: chordName(before, flat) }) : t("ui.chordStartNextFirst")}
          <span class="pc">{t("ui.chordStartKeys")}</span>
        </p>

        <h3>{t("ui.accompChords")} <span class="muted fine">{t("ui.chordStartCellsHelp")}</span></h3>
        <div class="cells" role="group" aria-label={t("ui.accompChords")}>
          {#each filled as c, i (i)}
            {@const mine = result.cells.flatMap((x, k) => (x.cell.bar - firstBar === i ? [k] : []))}
            <div class="bar" class:cur={i === at}>
              {#each mine as k (k)}
                {@const x = result.cells[k]!}
                {@const start = ratKey(x.cell.start)}
                {@const made = plan.ok ? plan.cells[k] : undefined}
                {@const clash = made?.clash}
                <button
                  type="button"
                  class="cell {c.source}"
                  class:open={editing === start}
                  aria-current={i === at || undefined}
                  aria-expanded={editing === start}
                  title={made && clash ? accompClashText(made, result.preview.timeSig, flat, flat) : undefined}
                  onclick={() => openCell(start, x.cell.bar)}
                >
                  <small>{k === mine[0] ? i + 1 : " "}</small>
                  <b>{x.choice ? chordName(made?.chord ?? x.choice, flat) : t("ui.accompRest")}</b>
                  {#if clash}<span class="mark" aria-hidden="true">{clash.fix === "none" ? "◇" : "◆"}</span>{/if}
                </button>
              {/each}
            </div>
          {/each}
        </div>
        {#if editingCell && editing}
          {#key `${editing} ${chordRoman(editingCell.choice ?? { root: 0, kind: "major" }, state0.key)}`}
            <AccompCellEditor
              cell={editingCell}
              now={plan.ok ? plan.cells[editingIndex] : undefined}
              preview={(chord) => {
                const p = result.planWith(editingIndex, chord);
                return p.ok ? p.cells[editingIndex] : undefined;
              }}
              {melody}
              timeSig={result.preview.timeSig}
              tension={jazz ? "auto" : "none"}
              {flat}
              cellFlat={flat}
              releasable={filled[editingCell.cell.bar - firstBar]?.source === "picked"}
              releaseLabel={t("ui.chordStartRelease")}
              hideNoMelody
              onset={setPick}
            />
          {/key}
        {/if}
        <div class="tools">
          <button type="button" class="small" onclick={erase}><Icon name="backspace" size={14} /> {t("ui.chordStartErase")}</button>
          <button type="button" class="small" disabled={state0.presses.length === 0 && state0.picks.size === 0} onclick={clear}>{t("ui.chordStartClear")}</button>
          <span class="muted fine">
            {#if filled.some((c) => c.source === "repeat")}{t("ui.chordStartNoteRepeat")}{/if}
            {#if endCell && filled.at(-1)?.chord && chordName(endCell, flat) !== chordName(filled.at(-1)!.chord!, flat)}{t("ui.chordStartNoteEnd", { bar: state0.bars, chord: chordName(endCell, flat) })}{/if}
          </span>
        </div>
      </section>

      <section aria-labelledby="chord-start-rhythm">
        <h3 id="chord-start-rhythm">{t("ui.accompRhythm")}</h3>
        {#if narrow}
          <select class="rhythm" value={choice.rhythm} aria-labelledby="chord-start-rhythm" onchange={(e) => setRhythm(e.currentTarget.value as StartChoice["rhythm"])}>
            {#each RHYTHM_GROUPS as g (g)}
              {@const list = rhythms.filter((r) => r.group === g)}
              {#if list.length > 0}
                <optgroup label={t(`ui.accompGroup.${g}`)}>
                  {#each list as r (r.id)}<option value={r.id}>{t(`ui.accompRhythm.${r.id}`)} · {t("ui.chordStartTracks", { n: accompTracks(r.id, 2) })}</option>{/each}
                </optgroup>
              {/if}
            {/each}
          </select>
        {:else}
          <div class="rhythms" bind:this={listBox}>
            <ListPanel ariaLabel={t("ui.accompRhythm")}>
              {#each RHYTHM_GROUPS as g (g)}
                {@const list = rhythms.filter((r) => r.group === g)}
                {#if list.length > 0}
                  <div role="group" aria-label={t(`ui.accompGroup.${g}`)}>
                    <div class="group" aria-hidden="true">{t(`ui.accompGroup.${g}`)}</div>
                    {#each list as r (r.id)}
                      <ListRow size="twoLine" selected={choice.rhythm === r.id} onselect={() => setRhythm(r.id)}>
                        {t(`ui.accompRhythm.${r.id}`)}
                        {#snippet sub()}{[t("ui.chordStartTracks", { n: accompTracks(r.id, 2) }), ...(r.swing ? [t("ui.accompSwing")] : []), ...(r.tempo ? [t("ui.accompTempo", { from: r.tempo[0], to: r.tempo[1] })] : [])].join(" · ")}{/snippet}
                      </ListRow>
                    {/each}
                  </div>
                {/if}
              {/each}
            </ListPanel>
          </div>
        {/if}
      </section>
    </div>

    <section class="melody" aria-labelledby="chord-start-melody">
      <div class="head">
        <h3 id="chord-start-melody">{t("ui.chordStartMelody")}</h3>
        {#if !keep && fours}
          <span class="seg" role="group" aria-label={t("ui.chordStartDensity")}>
            {#each SEED_DENSITIES as d (d)}<button type="button" class:on={choice.density === d} aria-pressed={choice.density === d} onclick={() => (set({ density: d }), sound())}>{t(`ui.chordStartDensity.${d}`)}</button>{/each}
          </span>
          {#if tripletShown(choice, place)}
            {@const calm = choice.density === "calm"}
            <label title={t("ui.chordStartTripletHelp")}><input type="checkbox" checked={!calm && tripletOf(choice, place)} disabled={calm} onchange={(e) => (set({ triplet: e.currentTarget.checked }), sound())} /> {t("ui.chordStartTriplet")}</label>
          {/if}
          <span class="muted fine wide">{t("ui.chordStartMelodyHelp")}</span>
        {/if}
      </div>
      {#if keep}
        <p class="notice msg-warn" data-chord-start-kept>
          <span>{t(reopen?.melody === "edited" ? "ui.chordStartEdited" : "ui.chordStartOther")}</span>
          <button type="button" class="small" disabled={melodyLocked || !fours} onclick={() => ((keep = false), choice.number === undefined && set({ number: 1 }), sound())}>{t("ui.chordStartReplace")}</button>
        </p>
        {#if longer}<p class="msg-warn">{t("ui.chordStartLonger")}</p>{/if}
      {:else if !fours}
        <p class="notice msg-warn" data-chord-start-meter>{t("ui.chordStartMeterOff", { meter: meterText(choice.meter) })}</p>
      {:else if seeds.length === 0 && choice.number !== undefined}
        <p class="notice msg-warn">{t("ui.chordStartNarrow")}</p>
      {:else}
        <div class="seeds">
          {#each shown as s (s.number)}
            {@const on = seed?.number === s.number}
            <button type="button" class="seed" class:on aria-pressed={on} onclick={() => pickSeed(s)}>
              {@render playMark(on && listening)}
              <span class="pic">
                <b>{t("ui.chordStartSeed", { n: s.number })}</b>
                <svg viewBox="0 0 {THUMB.w} {THUMB.h}" preserveAspectRatio="none" aria-hidden="true">
                  {#each { length: state0.bars - 1 } as _, i (i)}
                    <line x1={((i + 1) * THUMB.w) / state0.bars} x2={((i + 1) * THUMB.w) / state0.bars} y1="0" y2={THUMB.h} class:strong={(i + 1) % 4 === 0} />
                  {/each}
                  {#each s.notes as n, i (i)}<rect {...thumbNote(n, s.notes)} rx="1.2" />{/each}
                </svg>
              </span>
            </button>
          {/each}
          <div class="side">
            <span class="pager">
              {#if page > 0}<button type="button" class="icon" title={t("ui.chordStartBack")} aria-label={t("ui.chordStartBack")} onclick={() => (page = 0)}><Icon name="chevron-left" size={14} /></button>{/if}
              <button type="button" disabled={shown.length < PAGE} onclick={() => page++}>{t("ui.chordStartMore")} <Icon name="chevron-right" size={14} /></button>
            </span>
            <button type="button" class:on={choice.number === undefined} aria-pressed={choice.number === undefined} onclick={() => (set({ number: undefined }), sound())}>{t("ui.chordStartNoMelody")}</button>
          </div>
        </div>
        {#if kept}<button type="button" class="small" onclick={() => (keep = true)}>{t("ui.chordStartKeep")}</button>{/if}
      {/if}
    </section>

    {#if !plan.ok}
      <p class="msg-warn">{t(plan.reason === "tracks" ? "ui.accompTracksShort" : "ui.accompEmpty", { have: room(place.song, trackId), need: plan.need })}</p>
    {:else}
      <div class="sum" data-chord-start-sum>
        <strong class:msg-warn={people > 1}>{t(melody.length > 0 ? "ui.chordStartSum" : "ui.chordStartSumEmpty", { n: result.specs.length })} · {t(people > 1 ? "ui.chordStartPeople" : "ui.chordStartSolo", { people })}</strong>
        <span class="muted">
          {#each chars as c, i (c.id)}{i > 0 ? " · " : ""}<span class:warn={c.over}>{t("ui.chordStartChars", { name: c.name, n: num(c.n) })}{limits.size > 1 ? ` ${t("ui.chordStartLimit", { limit: num(c.limit) })}` : ""}</span>{/each}
          {#if limits.size === 1}{t("ui.chordStartLimit", { limit: num([...limits][0]!) })}{/if}
        </span>
        {#if chars.some((c) => c.over)}<p class="msg-warn fine">{t("ui.accompCharsOver")}</p>{/if}
        {#if voice.drop + voice.near > 0}<p class="fine {voice.drop > 0 ? 'msg-warn' : 'muted'}" data-accomp-voice>{accompVoiceText(voice)}</p>{/if}
        {#if melody.length === 0 && isPending(profile, "emptyFirstTrack")}<p class="muted fine">{t("ui.chordStartPending")}</p>{/if}
      </div>
    {/if}
    {#if onaccomp}<button type="button" class="small to-accomp" title={t("ui.chordStartAccompHelp")} onclick={() => void guard.request(onaccomp)}>{t("ui.chordStartAccomp")}</button>{/if}
  </div>

  <footer>
    <button type="button" disabled={!result.steps && !listening} onclick={() => (listening ? onstop() : listen())}><Icon name={listening ? "stop" : "play"} size={12} /> {t(listening ? "ui.accompListenStop" : "ui.accompListen")}</button>
    <span class="muted fine wide">{t("ui.chordStartListenHelp")}</span>
    <span class="spacer"></span>
    {#if onrestore}<button type="button" title={t("ui.madeRestoreHelp")} onclick={() => (onrestore(), guard.leave())}>{t("ui.madeRestoreButton")}</button>{/if}
    <button type="button" onclick={() => void guard.request()}>{t("ui.cancel")}</button>
    <button type="button" class="primary" disabled={!result.steps} onclick={apply}>{t("ui.accompApply")}</button>
  </footer>
</dialog>

<style>
  .chord-start {
    width: min(1120px, calc(100vw - 32px));
    max-width: none;
    max-height: calc(100dvh - 24px);
    padding: 0;
    overflow: hidden;
    flex-direction: column;
    font-size: var(--size-body);
    word-break: keep-all;
  }
  .chord-start[open] {
    display: flex;
  }
  .chord-start:focus {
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
    margin: 0 0 6px;
    font-size: var(--size-body);
    font-weight: 600;
  }
  p + h3 {
    margin-top: 12px;
  }
  h3 .muted {
    font-weight: 400;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 10px 20px 12px;
  }
  .body > * {
    flex: none;
  }
  p {
    margin: 0;
  }
  .setup {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 18px;
    padding: 8px 12px;
    border-radius: var(--radius-card);
    background: var(--bg-raised);
  }
  .setup label,
  .field {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  input[type="number"] {
    width: 4.5em;
  }
  .notice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
  }
  .notice[hidden] {
    display: none;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 220px) minmax(0, 1fr) minmax(0, 236px);
    gap: 16px;
    align-items: start;
  }
  .narrow .cols {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  section {
    min-width: 0;
  }
  .progs {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .prog {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    height: auto;
    padding: 5px 12px;
    line-height: 1.35;
    text-align: left;
  }
  .prog small {
    color: var(--muted);
    font-size: var(--size-label);
  }
  .narrow .progs {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sheet .progs {
    flex-wrap: nowrap;
    margin: 0 -14px;
    padding: 1px 14px 4px;
    overflow-x: auto;
  }
  .sheet .prog {
    flex: none;
  }
  .prog.on,
  .side button.on {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
  }
  .keys {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 6px;
  }
  .key {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0;
    height: auto;
    min-height: 68px;
    padding: 12px 2px 6px;
    touch-action: manipulation;
  }
  .key b {
    font-size: var(--size-title-large);
    line-height: 1.2;
  }
  .key small,
  .cell small {
    color: var(--muted);
    font-size: var(--size-caption);
  }
  .key kbd {
    position: absolute;
    top: 4px;
    left: 5px;
    padding: 0 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    color: var(--muted);
    font: inherit;
    font-size: var(--size-caption);
    line-height: 1.3;
  }
  .key.next {
    border-color: var(--accent-focus);
    box-shadow: inset 0 0 0 1px var(--accent-focus);
  }
  .cells {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 6px;
  }
  .bar {
    display: flex;
    min-width: 0;
    border-radius: var(--radius-control);
  }
  .bar.cur {
    box-shadow: 0 0 0 2px var(--accent-focus);
  }
  .cell {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0;
    height: auto;
    padding: 3px 1px 5px;
    line-height: 1.25;
    touch-action: manipulation;
  }
  .cell b {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cell.repeat b {
    color: var(--muted);
    font-weight: 400;
  }
  .cell.end b {
    color: var(--accent-text);
  }
  .cell.picked b {
    text-decoration: underline;
  }
  .cell.open {
    background: var(--accent-soft);
  }
  .mark {
    position: absolute;
    top: 1px;
    right: 3px;
    color: var(--state-stale);
    font-size: var(--size-caption);
    line-height: 1.2;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    margin-top: 8px;
  }
  .tools .small {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .rhythms {
    display: grid;
    height: 368px;
    /* 목록 판의 그림자가 잘리지 않게 */
    padding: 1px;
  }
  .group {
    padding: 6px var(--space-4) 2px;
    font-size: var(--size-caption);
    font-weight: 600;
    color: var(--text-secondary);
  }
  .rhythm {
    width: 100%;
    max-width: 420px;
  }
  .melody {
    padding-top: 12px;
    border-top: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
  .melody > .small {
    align-self: flex-start;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
  }
  .head h3 {
    margin: 0;
  }
  .seeds {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(120px, 150px);
    gap: 10px;
  }
  .seed {
    display: flex;
    align-items: center;
    gap: 10px;
    height: auto;
    padding: 7px 10px;
    text-align: left;
  }
  .seed.on {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1px var(--accent-focus);
  }
  .play {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-pill);
    background: var(--bg-hover);
  }
  .seed.on .play {
    background: var(--accent-fill);
    color: var(--on-accent);
  }
  .pic {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  svg {
    display: block;
  }
  .pic svg {
    width: 100%;
    height: 44px;
  }
  line {
    stroke: var(--line);
    vector-effect: non-scaling-stroke;
  }
  line.strong {
    stroke: var(--muted);
  }
  rect {
    fill: var(--muted);
  }
  .seed.on rect {
    fill: var(--accent-text);
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .side button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .pager {
    flex: 1;
    display: flex;
    gap: 4px;
  }
  .pager .icon {
    flex: none;
  }
  .sum {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
  }
  .sum p {
    flex-basis: 100%;
  }
  .to-accomp {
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
  footer button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  .spacer {
    flex: 1;
  }
  .muted {
    color: var(--muted);
  }
  .fine {
    font-size: var(--size-label);
  }
  .warn {
    color: var(--danger);
  }
  .narrow .seeds {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .narrow .side {
    grid-column: 1 / -1;
    flex-direction: row;
  }
  .narrow .wide {
    display: none;
  }
  .sheet .keys,
  .sheet .cells {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .sheet .key {
    min-height: 56px;
    padding: 6px 2px;
  }
  .sheet .key kbd,
  .sheet .pc {
    display: none;
  }
  .sheet .seeds {
    grid-template-columns: minmax(0, 1fr);
  }
  .sheet header {
    padding: 12px 14px 6px;
  }
  .sheet .body {
    padding: 10px 14px;
  }
  .sheet footer {
    flex-wrap: wrap;
    padding: 10px 14px calc(12px + env(safe-area-inset-bottom));
  }
  .sheet footer button {
    flex: 1;
  }
  .sheet .spacer {
    display: none;
  }
  /* 터치 화면 간격이면 글쇠 안내를 두지 않는다 */
  :global([data-density="roomy"]) .pc {
    display: none;
  }
</style>
