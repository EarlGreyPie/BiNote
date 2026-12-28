<script lang="ts">
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import {
    accompRecordCells,
    accompTracks,
    add,
    autoTensions,
    barAt,
    barBounds,
    candidateOf,
    chordCells,
    chordName,
    chordRoman,
    chordsForCells,
    cmp,
    defaultAccompVolume,
    diatonic,
    flatKey,
    INSTRUMENTS,
    isPending,
    maxChordsOf,
    meterAt,
    meterGrid,
    modeKeyName,
    planAccomp,
    rat,
    ratKey,
    RHYTHM_GROUPS,
    rhythmMisfit,
    rhythmOf,
    RHYTHMS,
    songChordNames,
    soundingRangeOf,
    sub,
    suggestChords,
    SWING_RATIOS,
    TENSION_NAMES,
    tensionBlock,
    tensionPitchClass,
    TENSIONS,
    timbreBoundaries,
    toFloat,
    trackInstrument,
    div,
    usesCount,
    type AccompCellResult,
    type AccompChord,
    type AccompPlan,
    type CellChoice,
    type CellSuggestion,
    type ChordCandidate,
    type ChordKind,
    type GameProfile,
    type ModeKey,
    type Note,
    type Rat,
    type RhythmRow,
    type Song,
    type Tension,
  } from "@mmlce/core";
  import { addAccompTracks, measureTracks, scorePeople, type AccompTrackSpec } from "@mmlce/mml";
  import { instrumentName, t } from "./i18n.svelte";
  import { ACCOMP_COUNTS, ACCOMP_KINDS, ACCOMP_SCOPES, accompCountOf, parseAccompChoice, widthChange, type AccompChoice, type AccompMade, type AccompScope, type AccompTarget } from "./accompOptions";
  import { loadStored, parseJson, saveStored } from "./persist";

  /**
   * 실험실 화음 반주 넣기 (설계_화음_반주넣기.md): 멜로디를 보고 칸마다 화음 후보를 내고, 고른 리듬으로 반주 트랙을 깐다.
   * 리듬·텐션·접어 넣기는 @mmlce/core(accomp.ts, accomp-rhythms.ts)가 셈하고, 여기서는 고르기와 보여 주기만 한다.
   * 피아노롤·타브·오선보 어디서 열어도 같은 창이다 (멜로디 트랙과 범위만 고른다). 늘 새 트랙에만 넣고, 만든 기록(tool "accomp")으로
   * 원래대로 되돌리기·다시 고치기가 된다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    /** 범위마다 구간. 쓸 수 없는 범위는 undefined */
    targets: Readonly<Record<AccompScope, AccompTarget | undefined>>;
    /** 처음 멜로디 트랙 */
    trackId: string;
    /** 같은 악보에 더할 수 있는 트랙 수 (멜로디 악보가 그 연주자 마지막 악보가 아니면 0) */
    room: (trackId: string) => number;
    /** 다시 고치기: 만들 때 고른 것 */
    initial?: AccompMade | undefined;
    title?: string | undefined;
    onrestore?: (() => void) | undefined;
    canWrite: (dur: Rat) => boolean;
    /** 들어 보는 중인지 */
    listening: boolean;
    onlisten: (preview: Song, range: readonly [Rat, Rat]) => void;
    /** 들어 보는 중에 반주가 바뀜 (멈추지 않고 이어 듣는다) */
    onfollow: (preview: Song, range: readonly [Rat, Rat]) => void;
    onstop: () => void;
    onapply: (result: { command: ReturnType<typeof addAccompTracks>; made: AccompMade; trackId: string; picked: readonly string[]; tracks: number }) => void;
    onclose: () => void;
  }
  let { song, profile, targets, trackId: firstTrack, room, initial, title, onrestore, canWrite, listening, onlisten, onfollow, onstop, onapply, onclose }: Props = $props();

  const KEY = "mmlce.accomp";
  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  const stored = initial?.choice ?? loadStored(KEY, (raw) => parseAccompChoice(parseJson(raw)));
  // svelte-ignore state_referenced_locally
  let choice = $state<AccompChoice>(targets[stored.scope] ? stored : { ...stored, scope: ACCOMP_SCOPES.find((s) => targets[s]) ?? "song" });
  // svelte-ignore state_referenced_locally
  let trackId = $state(initial?.trackId && song.tracks.some((tr) => tr.id === initial.trackId) ? initial.trackId : firstTrack);
  // svelte-ignore state_referenced_locally
  let pinned = $state<ReadonlyMap<string, CellChoice>>(new Map(initial?.pinned ?? []));
  /** 화음을 고르는 칸 (칸 시작 "n/d") */
  let editing = $state<string | undefined>(undefined);
  let directRoot = $state(0);
  let directKind = $state<ChordKind>("major");
  /** 직접 선택의 텐션. undefined면 창의 기본값을 따른다 */
  let directTensions = $state.raw<AccompChord["tensions"]>(undefined);
  /** 이유를 보여 줄 흐린 텐션 버튼 (마우스를 올리거나 누른 것) */
  let hinted = $state<Tension | undefined>(undefined);
  function set(change: Partial<AccompChoice>) {
    choice = { ...choice, ...change };
    // 저장은 창 설정만 (칸마다 고른 화음은 곡마다 달라 기억하지 않는다)
    if (!initial) saveStored(KEY, JSON.stringify(choice));
  }
  $effect(() => {
    dialog.showModal();
  });

  const melodyTracks = $derived(song.tracks.filter((tr) => tr.notes.length > 0));
  const melodyTrack = $derived(song.tracks.find((tr) => tr.id === trackId));
  const melody = $derived(melodyTrack?.notes ?? []);
  const range = $derived.by((): readonly [Rat, Rat] | undefined => {
    if (initial?.range && choice.scope === initial.choice.scope) return initial.range;
    return targets[choice.scope]?.range;
  });
  /** 곡에서 지금 울리는 확실한 화음 (화음 이름 줄의 계산, 흐린 ? 화음은 뺀다). 멜로디로만 추천할 때는 셈하지 않는다 */
  const fromSong = $derived(choice.source === "found");
  const named = $derived(fromSong ? songChordNames(song).filter((c) => c.sure === "sure") : []);
  const found = $derived(range && named.length > 0 ? chordsForCells(named, chordCells(song.timeSig, range, choice.span)) : undefined);
  const suggestion = $derived(
    range
      ? suggestChords(melody, { timeSig: song.timeSig, keys: song.keys, range, span: choice.span, width: choice.width, key: choice.key, pinned, found: found && new Map([...found].map(([at, c]) => [at, c.chord])) })
      : [],
  );
  const foundCount = $derived(suggestion.filter((c) => c.found).length);
  const melodyCount = $derived(suggestion.filter((c) => !c.found && !c.pinned && c.choice).length);
  const mixedCount = $derived(suggestion.filter((c) => c.found && found?.get(ratKey(c.cell.start))?.mixed).length);
  const autoKey = $derived(suggestChords(melody, { timeSig: song.timeSig, keys: song.keys, range: range ?? [rat(0), rat(0)], span: "bar", width: "easy" })[0]?.key);
  const shownKey = $derived(choice.key ?? autoKey ?? { tonic: 0, mode: "major" as const });
  const flat = $derived(flatKey(shownKey));
  /** 곡에서 찾은 화음은 화음 이름 줄과 같은 이름으로 적는다 (♯·♭) */
  const flatOf = (c: CellSuggestion) => (c.found ? (found?.get(ratKey(c.cell.start))?.flat ?? flat) : flat);

  // 반주 악기: 같은 악보면 멜로디 트랙 악기, 새 악보면 고른 악기 (없으면 멜로디 악기)
  const melodyInstrument = $derived(melodyTrack ? trackInstrument(song, melodyTrack) : { canonical: "piano" });
  const newInstrument = $derived(choice.instrument && INSTRUMENTS.some((i) => i.id === choice.instrument) ? choice.instrument : melodyInstrument.canonical);
  const sameRoom = $derived(room(trackId));
  /** 같은 악보에 자리가 없으면 새 악보에 넣는다 */
  const place = $derived(sameRoom === 0 ? ("new" as const) : choice.place);
  const instrument = $derived(place === "same" ? melodyInstrument.canonical : newInstrument);
  const maxTracks = $derived(place === "same" ? sameRoom : maxChordsOf(profile, newInstrument));
  const count = $derived(accompCountOf({ count: choice.count, place }));
  // 사람 수: 한 사람이 들려주는 트랙 수를 넘으면 사람이 더 필요하다. 넘어도 막지는 않는다 (GameProfile.ensembleSeats)
  const scoreInstrument = $derived(song.players.find((p) => p.id === melodyTrack?.playerId)?.instrument.canonical ?? melodyInstrument.canonical);
  /** 같은 악보에 이미 있는 트랙 수 */
  const usedTracks = $derived(place === "same" ? Math.max(1, maxChordsOf(profile, scoreInstrument) - sameRoom) : 0);
  const peopleFor = (tracks: number) => scorePeople(profile, place === "same" ? scoreInstrument : newInstrument, usedTracks + tracks);
  const firstMax = $derived(profile.ensembleSeats?.firstMax);
  const soloRoom = $derived(firstMax === undefined ? sameRoom : Math.max(0, Math.min(sameRoom, firstMax - Math.max(1, maxChordsOf(profile, scoreInstrument) - sameRoom))));
  const defaults = $derived(defaultAccompVolume(melody, profile));
  const vol = $derived(Math.max(profile.volume.min, Math.min(profile.volume.max, choice.vol ?? defaults.vol)));
  const bassVol = $derived(Math.max(profile.volume.min, Math.min(profile.volume.max, vol + (defaults.bassVol - defaults.vol))));

  const row = $derived(rhythmOf(choice.rhythm));
  const cells = $derived(suggestion.map((c) => ({ cell: c.cell, choice: c.choice, key: c.key, pinned: c.pinned })));
  const plan = $derived(planOf(cells));
  function planOf(list: typeof cells): AccompPlan | undefined {
    if (list.length === 0) return undefined;
    // 음 ID는 곡 전체에서 겹치면 안 된다 (만든 기록 찾기·복사가 ID로 음을 모은다). 이미 있는 반주의 ac1… 를 피해 새로 짓는다
    const used = new Set(song.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    let k = 0;
    const newId = () => {
      let id: string;
      do id = `ac${++k}`;
      while (used.has(id));
      used.add(id);
      return id;
    };
    return planAccomp(
      {
        timeSig: song.timeSig,
        cells: list,
        melody,
        pattern: choice.rhythm,
        count,
        tension: choice.tension,
        avoidClash: choice.avoid,
        swing: choice.swing,
        push: choice.push,
        volRange: profile.volume,
        tie: choice.tie,
        range: soundingRangeOf(profile, instrument),
        zones: timbreBoundaries(profile, instrument),
        vol,
        bassVol,
        maxTracks,
        avoid: place === "same" ? song.tracks.filter((tr) => tr.playerId === melodyTrack?.playerId && tr.id !== trackId).flatMap((tr) => tr.notes) : [],
        canWrite,
      },
      newId,
    );
  }
  const specs = $derived.by((): AccompTrackSpec[] => {
    if (!plan?.ok) return [];
    let harmony = 0;
    // 음이 없는 성부는 트랙으로 넣지 않는다 (만든 기록은 음 있는 새 트랙만 되돌리므로 빈 트랙이 남는다)
    return plan.tracks.flatMap((notes, i) => {
      if (notes.length === 0) return [];
      const role = plan.roles[i]!;
      return [{ name: role === "bass" ? t(plan.folded ? "ui.accompFoldName" : "ui.accompBassName") : t("ui.accompTrackName", { n: ++harmony }), role, notes: notes as Note[] }];
    });
  });
  const command = $derived.by(() => {
    if (!melodyTrack || specs.length === 0) return undefined;
    const target = place === "same" ? { playerId: melodyTrack.playerId } : { player: { canonical: newInstrument, name: instrumentName(newInstrument) } };
    return addAccompTracks(target, specs, title ?? t("ui.labAccomp"), place === "same" ? melodyTrack.instrument : undefined);
  });
  const preview = $derived(command ? command.apply(song) : undefined);
  /** 새 트랙마다 게임 글자 수와 그 자리 한도 */
  const chars = $derived.by(() => {
    if (!preview) return [];
    const measured = measureTracks(preview, profile);
    return preview.tracks
      .filter((tr) => !song.tracks.some((o) => o.id === tr.id))
      .map((tr) => {
        const { chars: n, limit } = measured.get(tr.id)!;
        return { id: tr.id, name: tr.name, n, limit, over: n > limit };
      });
  });
  const anyOver = $derived(chars.some((c) => c.over));
  const ok = $derived(!!plan?.ok && plan.tracks.some((list) => list.length > 0));

  /** 베이스 트랙이 글자 수 한도의 80%를 넘었는지 (낮은 음과 높은 음을 오가 먼저 찬다) */
  const bassFull = $derived(!!plan?.ok && plan.roles[0] === "bass" && !!chars[0] && chars[0].n > chars[0].limit * 0.8);
  const people = $derived(plan?.ok ? peopleFor(specs.length) : 1);
  /** 한 사람이 연주할 수 있게 줄일 화음 음 수 */
  const fewer = $derived(people > 1 && usesCount(choice.rhythm) ? [...ACCOMP_COUNTS].reverse().find((n) => n < count && peopleFor(accompTracks(choice.rhythm, n)) === 1) : undefined);

  const meterText = (m: readonly [number, number]) => `${m[0]}/${m[1]}`;
  /** 화음을 넣는 칸의 박자가 하나뿐인지 */
  const oneMeter = $derived(new Set(cells.filter((c) => c.choice).map((c) => meterText([meterAt(song.timeSig, c.cell.start).beats, meterAt(song.timeSig, c.cell.start).unit]))).size <= 1);
  function rhythmInfo(r: RhythmRow): { blocked: boolean; sub: string; trail: string } {
    const need = accompTracks(r.id, count);
    const meters = r.meters ? r.meters.map(meterText).join(" ") : t("ui.accompAnyMeter");
    const off = rhythmMisfit(r, song.timeSig, cells);
    if (off) return { blocked: true, sub: t(oneMeter ? "ui.accompMisfit" : "ui.accompMisfitPart", { now: meterText(off), meters }), trail: "" };
    if (need > maxTracks) return { blocked: true, sub: t("ui.accompRowShort", { have: maxTracks, need }), trail: "" };
    const parts = [r.swing ? `${meters} ${t("ui.accompSwing")}` : meters];
    if (r.tempo) parts.push(t("ui.accompTempo", { from: r.tempo[0], to: r.tempo[1] }));
    if ("grid" in r && r.bass === "walk" && r.id !== "walking") parts.push(t("ui.accompWalking"));
    if ("grid" in r && r.bars === 2) parts.push(t("ui.accompTwoBars"));
    return { blocked: false, sub: parts.join(" · "), trail: t(place === "same" ? "ui.accompRowSame" : "ui.accompRowNew", { n: need, people: peopleFor(need) }) };
  }
  let listBox: HTMLElement | undefined = $state();
  $effect(() => {
    listBox?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  });

  // 들어 보는 중에 반주가 바뀌면 이어서 들려준다. 소리를 준비하는 사이 바꾼 것은 재생이 시작될 때 넣도록,
  // followed는 지금 화면의 반주가 아니라 마지막으로 들려 달라고 한 반주로 둔다
  let followed: Song | undefined;
  $effect(() => {
    const now = preview;
    const on = range;
    if (!listening || !now || !on || now === followed) return;
    followed = now;
    onfollow(now, on);
  });
  function apply() {
    if (!command || !ok || !range || !melodyTrack) return;
    const made: AccompMade = { choice, trackId, range, pinned: [...pinned], cells: plan?.ok ? accompRecordCells(plan.cells, (_, i) => (suggestion[i] ? flatOf(suggestion[i]) : flat)) : undefined };
    const [from, to] = range;
    const picked = melody.filter((n) => cmp(n.start, to) < 0 && cmp(add(n.start, n.dur), from) > 0).map((n) => n.id);
    onapply({ command, made, trackId, picked, tracks: specs.length });
    dialog.close();
  }
  function listen() {
    if (!preview || !range) return;
    followed = preview;
    onlisten(preview, range);
  }
  function setPin(start: string, value: CellChoice | "auto") {
    const next = new Map(pinned);
    if (value === "auto") next.delete(start);
    else next.set(start, value);
    pinned = next;
    editing = undefined;
  }
  function openCell(start: string, current: CellChoice) {
    editing = editing === start ? undefined : start;
    hinted = undefined;
    directTensions = current?.tensions;
    if (current) {
      directRoot = current.root;
      directKind = current.kind;
    }
  }
  const editingIndex = $derived(suggestion.findIndex((c) => ratKey(c.cell.start) === editing));
  const direct = $derived<AccompChord>({ root: directRoot, kind: directKind, ...(directTensions !== undefined ? { tensions: directTensions } : {}) });
  /** 텐션을 고르지 않은 것(창의 기본값)과 "없음"으로 고른 것([])은 다르다 */
  const tensionKey = (x: AccompChord["tensions"]) => (Array.isArray(x) ? `[${x.join()}]` : String(x));
  const sameAsNow = $derived.by(() => {
    const now = suggestion[editingIndex]?.choice;
    return !!now && now.root === direct.root && now.kind === direct.kind && tensionKey(now.tensions) === tensionKey(direct.tensions);
  });
  /** 여는 칸의 결과. 직접 선택을 바꾸는 중이면 정했을 때의 결과를 미리 보여 준다 */
  const editingResult = $derived.by((): AccompCellResult | undefined => {
    if (editingIndex < 0) return undefined;
    const p = sameAsNow || !cells[editingIndex]?.choice ? plan : planOf(cells.map((c, i) => (i === editingIndex ? { ...c, choice: direct, pinned: true } : c)));
    return p?.ok ? p.cells[editingIndex] : undefined;
  });
  /** 켜져 있는 텐션 (자동이면 자동이 고른 것) */
  const wantedTensions = $derived(directTensions ?? choice.tension);
  const shownTensions = $derived.by((): readonly Tension[] => {
    if (wantedTensions === "none") return [];
    if (wantedTensions === "auto") return autoTensions(direct, suggestion[editingIndex]?.key ?? shownKey);
    return wantedTensions;
  });
  function toggleTension(x: Tension) {
    hinted = undefined;
    if (tensionBlock(direct, x)) {
      hinted = x;
      return;
    }
    // 자동이 고른 텐션도 켜진 것으로 보이므로, 보이는 그대로에서 켜고 끈다
    const list = shownTensions;
    directTensions = list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
  }
  /** 근음이나 종류를 바꾸면 그 화음에 넣을 수 없는 텐션은 끈다 */
  function setDirect(change: { root?: number; kind?: ChordKind }) {
    directRoot = change.root ?? directRoot;
    directKind = change.kind ?? directKind;
    const now = { root: directRoot, kind: directKind };
    if (Array.isArray(directTensions)) directTensions = (directTensions as readonly Tension[]).filter((x) => !tensionBlock(now, x));
  }
  const noteName = (pc: number) => chordName({ root: ((pc % 12) + 12) % 12, kind: "major" }, flat);
  /** 근음에서 반음 수 → 몇 음인지 */
  function roleName(root: number, kind: ChordKind, pc: number): string {
    const step = (((pc - root) % 12) + 12) % 12;
    if (step === 0) return t("ui.accompRoleRoot");
    const n = step === 9 ? (kind === "dim7" ? 7 : 6) : [1, 2, 2, 3, 3, 4, 5, 5, 5, 6, 7, 7][step]!;
    return t("ui.accompRoleNth", { n: kind === "add9" && step === 2 ? 9 : n });
  }
  const blockHint = $derived.by(() => {
    const x = hinted ?? TENSIONS.find((y) => tensionBlock(direct, y)?.reason === "clash");
    const block = x && tensionBlock(direct, x);
    if (!x || !block) return undefined;
    const chord = chordName({ root: directRoot, kind: directKind }, flat);
    const tension = TENSION_NAMES[x];
    if (block.reason === "has") return t("ui.accompBlockHas", { tension, chord });
    const why = t("ui.accompBlockClash", { tension, note: noteName(tensionPitchClass(direct, x)), chord, role: roleName(directRoot, directKind, block.pc), tone: noteName(block.pc) });
    if (block.kind) return `${why} ${t("ui.accompBlockKind", { kind: block.kind })}`;
    return block.tension ? `${why} ${t("ui.accompBlockTension", { tension: TENSION_NAMES[block.tension] })}` : why;
  });
  /** 부딪힌 칸의 이유 */
  function clashText(r: AccompCellResult, asFlat: boolean): string | undefined {
    const c = r.clash;
    const chord = r.from ?? r.chord;
    if (!c || !chord) return undefined;
    const bar = barAt(song.timeSig, c.at);
    const beat = Math.floor(toFloat(div(sub(c.at, barBounds(song.timeSig, bar)[0]), meterGrid(meterAt(song.timeSig, c.at)).beat)) + 1e-9) + 1;
    const key = c.fix === "chord" ? "ui.accompClashChord" : c.fix === "omit" ? "ui.accompClashOmit" : "ui.accompClashNone";
    return t(key, {
      bar,
      beat,
      note: noteName(c.melody),
      tone: noteName(c.pc),
      chord: chordName(chord, asFlat),
      role: c.tension ? t("ui.accompRoleNth", { n: TENSION_NAMES[c.tension] }) : roleName(chord.root, chord.kind, c.pc),
      to: r.chord ? chordName(r.chord, asFlat) : "",
    });
  }
  const editingCell = $derived(suggestion.find((c) => ratKey(c.cell.start) === editing));
  /** 고르는 칸의 후보 3개 (지금 고른 화음이 후보 밖이면 그것도) */
  const editingCandidates = $derived.by((): ChordCandidate[] => {
    const c = editingCell;
    if (!c) return [];
    const top = c.candidates.slice(0, 3);
    if (c.choice && !top.some((x) => x.chord.root === c.choice!.root && x.chord.kind === c.choice!.kind)) top.push(candidateOf(c.choice, melody, c.cell, c.key, song.timeSig));
    return top;
  });
  const roman = (c: CellChoice, key: ModeKey) => (c ? chordRoman(c, key) : "");
  const pct = (share: number | undefined) => (share === undefined ? undefined : Math.round(share * 100));
  const KEY_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((tonic) => [
    { tonic, mode: "major" as const },
    { tonic, mode: "minor" as const },
  ]);
  const keyValue = (k: ModeKey | undefined) => (k ? `${k.tonic}:${k.mode}` : "auto");
  function keyLabel(k: ModeKey): string {
    return t(k.mode === "major" ? "ui.accompKeyMajor" : "ui.accompKeyMinor", { name: modeKeyName(k, flatKey(k)) });
  }
  const SCOPE_LABEL = { picked: "ui.accompScopePicked", bars: "ui.accompScopeBars", song: "ui.accompScopeSong" } as const;
  const WIDTHS = [["easy", "ui.accompWidthEasy"], ["full", "ui.accompWidthFull"], ["jazz", "ui.accompWidthJazz"]] as const;
  const ROOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{title ?? t("ui.labAccomp")}</h2>
  <p class="muted">{t("ui.accompIntro")}</p>
  <div class="grid">
    <span>{t("ui.accompMelody")}</span>
    <span class="row">
      <select value={trackId} onchange={(e) => ((trackId = e.currentTarget.value), (pinned = new Map()))}>
        {#each melodyTracks as tr (tr.id)}<option value={tr.id}>{tr.name}</option>{/each}
      </select>
    </span>
    <span>{t("ui.accompScope")}</span>
    <span class="row">
      {#each ACCOMP_SCOPES as sc (sc)}
        <label><input type="radio" name="accomp-scope" checked={choice.scope === sc} disabled={!targets[sc]} onchange={() => ((pinned = new Map()), set({ scope: sc }))} /> {t(SCOPE_LABEL[sc])}</label>
      {/each}
    </span>
    <span>{t("ui.accompKey")}</span>
    <span class="row">
      <select
        value={keyValue(choice.key)}
        onchange={(e) => {
          const v = e.currentTarget.value;
          const [tonic, mode] = v.split(":");
          set({ key: v === "auto" ? undefined : { tonic: Number(tonic), mode: mode === "minor" ? "minor" : "major" } });
        }}
      >
        <option value="auto">{t("ui.accompKeyAuto", { key: autoKey ? keyLabel(autoKey) : "-" })}</option>
        {#each KEY_OPTIONS as k (keyValue(k))}<option value={keyValue(k)}>{keyLabel(k)}</option>{/each}
      </select>
    </span>
    <span>{t("ui.accompSource")}</span>
    <span class="row">
      <label title={t("ui.accompSourceFoundHelp")}><input type="radio" name="accomp-source" checked={fromSong} onchange={() => set({ source: "found" })} /> {t("ui.accompSourceFound")}</label>
      <label><input type="radio" name="accomp-source" checked={!fromSong} onchange={() => set({ source: "melody" })} /> {t("ui.accompSourceMelody")}</label>
    </span>
    <span>{t("ui.accompSpan")}</span>
    <span class="row">
      <label><input type="radio" name="accomp-span" checked={choice.span === "bar"} onchange={() => set({ span: "bar" })} /> {t("ui.accompSpanBar")}</label>
      <label title={t("ui.accompSpanHalfHelp")}><input type="radio" name="accomp-span" checked={choice.span === "half"} onchange={() => set({ span: "half" })} /> {t("ui.accompSpanHalf")}</label>
    </span>
    <span>{t("ui.accompWidth")}</span>
    <span class="row">
      {#each WIDTHS as [width, label] (width)}
        <label><input type="radio" name="accomp-width" checked={choice.width === width} onchange={() => set(widthChange(width, choice.width))} /> {t(label)}</label>
      {/each}
    </span>
    <span>{t("ui.accompTension")}</span>
    <span class="row">
      <span class="seg" role="group" aria-label={t("ui.accompTension")}>
        <button class:on={choice.tension === "none"} aria-pressed={choice.tension === "none"} onclick={() => set({ tension: "none" })}>{t("ui.accompTensionNone")}</button>
        <button class:on={choice.tension === "auto"} aria-pressed={choice.tension === "auto"} onclick={() => set({ tension: "auto" })}>{t("ui.accompTensionAuto")}</button>
      </span>
      <span class="muted fine">{t("ui.accompTensionHelp")}</span>
    </span>
    <span>{t("ui.accompAvoid")}</span>
    <span class="row">
      <label><input type="checkbox" checked={choice.avoid} onchange={(e) => set({ avoid: e.currentTarget.checked })} /> {t("ui.accompAvoidOn")}</label>
      <span class="muted fine">{t("ui.accompAvoidHelp")}</span>
    </span>
  </div>

  <h3 title={t("ui.accompChordsHelp")}>{t("ui.accompChords")}</h3>
  {#if suggestion.length === 0}
    <p class="warn">{t("ui.accompNoRange")}</p>
  {:else}
    {#if fromSong}
      <p class="muted fine" data-accomp-found>
        {foundCount > 0 ? t("ui.accompFoundCount", { found: foundCount, melody: melodyCount }) : t("ui.accompFoundNone")}
        {#if mixedCount > 0}{t("ui.accompFoundMixed", { n: mixedCount })}{/if}
      </p>
    {/if}
    <div class="cells" role="group" aria-label={t("ui.accompChords")}>
      {#each suggestion as c, i (ratKey(c.cell.start))}
        {@const start = ratKey(c.cell.start)}
        {@const made = plan?.ok ? plan.cells[i] : undefined}
        {@const clash = made?.clash}
        <button class="cell" class:pinned={c.pinned} class:guess={foundCount > 0 && !c.found && !c.pinned} class:open={editing === start} aria-expanded={editing === start} title={made && clash ? clashText(made, flatOf(c)) : c.pinned ? t("ui.accompPinnedHelp") : c.found ? t("ui.accompFoundHelp") : ""} onclick={() => openCell(start, c.choice)}>
          <span class="bar">{c.cell.bar}</span>
          <span class="name">{c.choice ? chordName(made?.chord ?? { root: c.choice.root, kind: c.choice.kind }, flatOf(c)) : t("ui.accompRest")}</span>
          <span class="roman">{roman(c.choice, c.key)}</span>
          {#if clash}<span class="mark" aria-hidden="true">{clash.fix === "none" ? "◇" : "◆"}</span>{/if}
        </button>
      {/each}
    </div>
    {#if editingCell && editing}
      {@const start = editing}
      {@const now = plan?.ok ? plan.cells[editingIndex] : undefined}
      <div class="picker">
        {#if now?.clash}
          <p class="why">
            <span aria-hidden="true">{now.clash.fix === "none" ? "◇" : "◆"}</span>
            <span>{clashText(now, flatOf(editingCell))}</span>
            {#if now.clash.fix !== "none" && editingCell.choice}
              {@const keep = editingCell.choice}
              <button class="small" onclick={() => setPin(start, keep)}>{t("ui.accompClashKeep", { chord: chordName(now.from ?? { root: keep.root, kind: keep.kind }, flatOf(editingCell)) })}</button>
            {/if}
          </p>
        {/if}
        <span class="row">
        {#each editingCandidates as cand (`${cand.chord.root}:${cand.chord.kind}`)}
          <button class="small cand" onclick={() => setPin(start, cand.chord)}>
            <span class="chord">{chordName(cand.chord, flatOf(editingCell))}</span>
            <span class="roman">{cand.roman}</span>
            {#if pct(cand.share) !== undefined}<span class="muted">{t("ui.accompShare", { pct: pct(cand.share)! })}</span>{/if}
          </button>
        {/each}
        </span>
        {#if !editingCell.hasMelody && !editingCell.found}<p class="muted fine">{t("ui.accompNoMelody")}</p>{/if}
        <span class="row">
          <span>{t("ui.accompDirect")}</span>
          <select value={directRoot} onchange={(e) => setDirect({ root: Number(e.currentTarget.value) })} aria-label={t("ui.accompRoot")}>
            {#each ROOTS as r (r)}<option value={r}>{chordName({ root: r, kind: "major" }, flat)}</option>{/each}
          </select>
          <select value={directKind} onchange={(e) => setDirect({ kind: e.currentTarget.value as ChordKind })} aria-label={t("ui.accompKind")}>
            {#each ACCOMP_KINDS as kd (kd)}<option value={kd}>{chordName({ root: directRoot, kind: kd }, flat)}</option>{/each}
          </select>
        </span>
        <div class="row" role="group" aria-label={t("ui.accompTension")}>
          <span>{t("ui.accompTension")}</span>
          <button class="small tension" class:on={wantedTensions === "auto"} aria-pressed={wantedTensions === "auto"} onclick={() => (directTensions = "auto")}>{t("ui.accompTensionAuto")}</button>
          <button class="small tension" class:on={shownTensions.length === 0 && wantedTensions !== "auto"} aria-pressed={shownTensions.length === 0 && wantedTensions !== "auto"} onclick={() => (directTensions = [])}>{t("ui.accompTensionCellNone")}</button>
          {#each TENSIONS as x (x)}
            {@const blocked = tensionBlock(direct, x) !== undefined}
            {@const outside = !blocked && !diatonic(editingCell.key).has(tensionPitchClass(direct, x))}
            <button
              class="small tension"
              class:on={shownTensions.includes(x)}
              class:blocked
              aria-pressed={shownTensions.includes(x)}
              aria-disabled={blocked || undefined}
              title={outside ? t("ui.accompOutOfKey") : undefined}
              onpointerenter={() => (hinted = blocked ? x : undefined)}
              onfocus={() => (hinted = blocked ? x : undefined)}
              onclick={() => toggleTension(x)}>{TENSION_NAMES[x]}{#if outside}<span class="dot" aria-hidden="true">·</span>{/if}</button
            >
          {/each}
        </div>
        {#if blockHint}<p class="hint fine" aria-live="polite">{blockHint}</p>{/if}
        {#if shownTensions.length > 0 && editingResult?.chord && !editingResult.chord.tensions && !editingResult.clash}<p class="muted fine">{t("ui.accompTensionSilent")}</p>{/if}
        <span class="row now">
          {#if editingResult?.chord}
            <span class="muted">{t("ui.accompNow")}</span>
            <strong>{chordName(editingResult.chord, flatOf(editingCell))}</strong>
            <span class="muted fine">
              {editingResult.bass !== undefined ? t("ui.accompHeardBass", { bass: noteName(editingResult.bass), tones: editingResult.tones.map(noteName).join(" ") }) : t("ui.accompHeard", { tones: editingResult.tones.map(noteName).join(" ") })}
            </span>
          {/if}
          <span class="spacer"></span>
          <button class="small" onclick={() => setPin(start, direct)}>{t("ui.accompSet")}</button>
          <button class="small" onclick={() => setPin(start, null)}>{t("ui.accompRest")}</button>
          {#if editingCell.pinned}<button class="small" onclick={() => setPin(start, "auto")}>{t("ui.accompAuto")}</button>{/if}
        </span>
      </div>
    {/if}
  {/if}

  <h3>{t("ui.accompSection")}</h3>
  <div class="two">
    <div class="rhythms" bind:this={listBox}>
      <ListPanel ariaLabel={t("ui.accompRhythm")}>
        {#each RHYTHM_GROUPS as g (g)}
          <div role="group" aria-label={t(`ui.accompGroup.${g}`)}>
            <div class="group" aria-hidden="true">{t(`ui.accompGroup.${g}`)}</div>
            {#each RHYTHMS.filter((r) => r.group === g) as r (r.id)}
              {@const info = rhythmInfo(r)}
              <ListRow size="twoLine" selected={choice.rhythm === r.id} disabled={info.blocked} {...info.blocked ? { title: info.sub } : {}} onselect={() => set({ rhythm: r.id })}>
                {t(`ui.accompRhythm.${r.id}`)}
                {#snippet sub()}{info.sub}{/snippet}
                {#snippet trail()}<span class="fine">{info.trail}</span>{/snippet}
              </ListRow>
            {/each}
          </div>
        {/each}
      </ListPanel>
    </div>
    <div>
      <div class="grid side">
        <span>{t("ui.accompPlay")}</span>
        <span class="row">
          <label title={t("ui.accompPlaceSameHelp")}><input type="radio" name="accomp-place" checked={place === "same"} disabled={sameRoom === 0} onchange={() => set({ place: "same", count: undefined })} /> {t("ui.accompPlaySame")} <span class="muted fine">{t("ui.accompPlaySameNote", { n: soloRoom })}</span></label>
          <label><input type="radio" name="accomp-place" checked={place === "new"} onchange={() => set({ place: "new", count: undefined })} /> {t("ui.accompPlayNew")} <span class="muted fine">{t("ui.accompPlayNewNote")}</span></label>
          {#if place === "new"}
            <select value={newInstrument} aria-label={t("ui.accompInstrument")} onchange={(e) => set({ instrument: e.currentTarget.value })}>
              {#each INSTRUMENTS as inst (inst.id)}<option value={inst.id}>{instrumentName(inst.id)}</option>{/each}
            </select>
          {/if}
        </span>
        {#if usesCount(choice.rhythm)}
          <span>{t("ui.accompCount")}</span>
          <span class="row">
            <span class="seg" role="group" aria-label={t("ui.accompCount")}>
              {#each ACCOMP_COUNTS as n (n)}<button class:on={count === n} aria-pressed={count === n} disabled={accompTracks(choice.rhythm, n) > maxTracks} onclick={() => set({ count: n })}>{n}</button>{/each}
            </span>
            <span class="muted fine">{t("ui.accompCountHelp")}</span>
          </span>
        {/if}
        {#if row.swing}
          <span>{t("ui.accompSwingRatio")}</span>
          <span class="row">
            <span class="seg" role="group" aria-label={t("ui.accompSwingRatio")}>
              {#each SWING_RATIOS as x (x)}<button class:on={choice.swing === x} aria-pressed={choice.swing === x} onclick={() => set({ swing: x })}>{x}</button>{/each}
            </span>
            {#if row.push}
              <label title={t("ui.accompPushHelp")}><input type="checkbox" checked={choice.push} onchange={(e) => set({ push: e.currentTarget.checked })} /> {t("ui.accompPush")}</label>
            {/if}
          </span>
        {/if}
        {#if choice.rhythm === "hold"}
          <span></span>
          <label><input type="checkbox" checked={choice.tie} onchange={(e) => set({ tie: e.currentTarget.checked })} /> {t("ui.accompTie")}</label>
        {/if}
        <span>{t("ui.accompVol")}</span>
        <span class="row">
          <input type="number" min={profile.volume.min} max={profile.volume.max} value={vol} aria-label={t("ui.accompVol")} onchange={(e) => set({ vol: Number(e.currentTarget.value) })} />
          <span class="muted fine">{t("ui.accompVolHelp", { bass: bassVol })}</span>
        </span>
      </div>

      {#if plan && !plan.ok}
        <p class="warn">
          {#if plan.reason === "tracks"}{t("ui.accompTracksShort", { have: maxTracks, need: plan.need })}
          {:else if plan.reason === "meter"}{t("ui.accompMeterOff", { now: plan.meter ? meterText(plan.meter) : "" })}
          {:else}{t("ui.accompEmpty")}{/if}
        </p>
      {:else if plan?.ok}
        <div class="sum" data-accomp-sum>
          <strong class="people" class:more={people > 1}>
            {#if place === "same"}{t(people > 1 ? "ui.accompSumSameMore" : "ui.accompSumSame", { n: usedTracks + specs.length, people })}
            {:else}{t(people > 1 ? "ui.accompSumNewMore" : "ui.accompSumNew", { n: specs.length, people })}{/if}
          </strong>
          {#if people > 1 && firstMax !== undefined}
            <p class="muted fine">{t("ui.accompSumLimit", { max: firstMax })}{#if fewer !== undefined}{" "}{t("ui.accompSumFewer", { n: fewer })}{/if}</p>
          {:else if place === "new"}
            <p class="muted fine">{t("ui.accompSumNewNote", { instrument: instrumentName(newInstrument) })}</p>
          {:else if count === 2 && choice.tension === "auto" && usesCount(choice.rhythm)}
            <p class="muted fine">{t("ui.accompSumTension")}</p>
          {/if}
          <div class="bars">
            {#each chars as c (c.id)}
              <span>{c.name}</span>
              <span class="meter" aria-hidden="true"><i class:over={c.over} style:width="{Math.min(100, (c.n / c.limit) * 100)}%"></i></span>
              <span class="chars" class:warn={c.over}>{t("ui.accompChars", { n: c.n.toLocaleString(), limit: c.limit.toLocaleString() })}</span>
            {/each}
          </div>
          {#if anyOver}<p class="warn fine">{t("ui.accompCharsOver")}</p>{:else if bassFull}<p class="muted fine">{t("ui.accompBassFull")}</p>{/if}
          {#if plan.adjusted.thinned + plan.adjusted.together > 0}<p class="muted fine">{t("ui.accompAdjusted", { thinned: plan.adjusted.thinned, together: plan.adjusted.together })}</p>{/if}
          {#if plan.skipped.low + plan.skipped.unison + plan.skipped.unwritable > 0}
            <p class="muted fine">{t("ui.accompSkipped", { low: plan.skipped.low, unison: plan.skipped.unison, unwritable: plan.skipped.unwritable })}</p>
          {/if}
          {#if plan.folded && isPending(profile, "accompFold")}<p class="muted fine">{t("ui.accompPending")}</p>{/if}
        </div>
      {/if}
    </div>
  </div>

  <footer class="actions">
    <button disabled={!ok && !listening} onclick={() => (listening ? onstop() : listen())}>{t(listening ? "ui.accompListenStop" : "ui.accompListen")}</button>
    <span class="muted fine listen-help">{t("ui.accompListenHelp")}</span>
    <span class="spacer"></span>
    {#if onrestore}
      <button
        title={t("ui.madeRestoreHelp")}
        onclick={() => {
          onrestore?.();
          dialog.close();
        }}>{t("ui.madeRestoreButton")}</button
      >
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!ok} onclick={apply}>{t("ui.accompApply")}</button>
  </footer>
</dialog>

<style>
  dialog {
    width: min(800px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  h3 {
    margin: 12px 0 6px;
    font-size: var(--size-body);
  }
  .grid {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px 12px;
    margin-top: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  .cells {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .cell {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    min-width: 52px;
    padding: 2px 6px;
    line-height: 1.2;
  }
  .cell.pinned .name {
    font-weight: 600;
    text-decoration: underline;
  }
  .cell.guess .name {
    color: var(--muted);
  }
  .cell.open {
    outline: 2px solid var(--accent-focus);
  }
  .mark {
    position: absolute;
    top: 0;
    right: 3px;
    font-size: var(--size-caption);
    line-height: 1.2;
    color: var(--warn);
  }
  .why {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin: 0;
    padding: 4px 8px;
    border-radius: var(--radius-inner);
    background: color-mix(in srgb, var(--warn) 12%, transparent);
  }
  .tension.on {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
  }
  .tension.blocked {
    border-style: dashed;
    opacity: var(--disabled-opacity);
  }
  .hint {
    margin: 0;
    color: var(--warn);
  }
  .now {
    align-self: stretch;
  }
  .two {
    display: grid;
    grid-template-columns: minmax(0, 330px) minmax(0, 1fr);
    gap: 12px 16px;
    align-items: start;
  }
  .two > * {
    min-width: 0;
  }
  .rhythms {
    display: grid;
    height: 380px;
    /* 목록 판의 그림자가 잘리지 않게 */
    padding: 1px;
  }
  .group {
    padding: 6px var(--space-4) 2px;
    font-size: var(--size-caption);
    font-weight: 600;
    color: var(--text-secondary);
  }
  .grid.side {
    margin-top: 0;
  }
  .sum {
    margin-top: 10px;
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
  }
  .sum p {
    margin: 4px 0 0;
  }
  .people.more {
    color: var(--warn);
  }
  .bars {
    display: grid;
    grid-template-columns: auto minmax(40px, 1fr) auto;
    align-items: center;
    gap: 2px 10px;
    margin-top: 6px;
    font-size: var(--size-label);
  }
  .chars {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .meter {
    height: 5px;
    border-radius: var(--progress-radius);
    background: var(--bg-hover);
    overflow: hidden;
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--accent-focus);
  }
  .meter i.over {
    background: var(--danger);
  }
  @media (max-width: 700px) {
    .two {
      grid-template-columns: minmax(0, 1fr);
    }
    .rhythms {
      height: 260px;
    }
    .listen-help {
      display: none;
    }
  }
  .cand {
    gap: 6px;
  }
  .chord {
    font-weight: 600;
  }
  .bar,
  .roman {
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .picker {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    margin: 6px 0;
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
  }
  input[type="number"] {
    width: 4.5em;
  }
  .spacer {
    flex: 1;
  }
  .muted {
    color: var(--muted);
    margin: 4px 0;
  }
  .fine {
    font-size: var(--size-label);
  }
  .warn {
    color: var(--danger);
    margin: 4px 0;
  }
</style>
