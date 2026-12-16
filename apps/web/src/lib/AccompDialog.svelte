<script lang="ts" module>
  import { rat, type AccompPattern, type CellChoice, type ChordKind, type ChordSpan, type ChordWidth, type ModeKey, type Rat } from "@mmlce/core";

  /** 반주 넣을 범위: 고른 음이 걸친 마디 / 고른 마디(반복 구간) / 곡 전체 */
  export type AccompScope = "picked" | "bars" | "song";
  export const ACCOMP_SCOPES: readonly AccompScope[] = ["picked", "bars", "song"];
  /** 범위 하나: 구간과 (고른 음이면) 처음 멜로디 트랙 */
  export interface AccompTarget {
    readonly range: readonly [Rat, Rat];
    readonly trackId?: string | undefined;
  }
  /** 놓을 곳: 멜로디와 같은 악보 / 새 악보 */
  export type AccompPlace = "same" | "new";

  /** 창에서 고른 것 (만든 기록 options에 그대로 적는다, 시간은 "n/d" 글) */
  export interface AccompChoice {
    readonly scope: AccompScope;
    readonly key: ModeKey | undefined;
    readonly span: ChordSpan;
    readonly width: ChordWidth;
    readonly pattern: AccompPattern;
    readonly thin: boolean;
    readonly tie: boolean;
    readonly place: AccompPlace;
    readonly instrument: string;
    readonly vol: number | undefined;
  }
  /** 만든 기록(tool "accomp")의 options */
  export interface AccompMade {
    readonly choice: AccompChoice;
    readonly trackId: string | undefined;
    readonly range: readonly [Rat, Rat] | undefined;
    /** 사람이 고정한 칸: [칸 시작 "n/d", 화음(쉼이면 null)] */
    readonly pinned: readonly (readonly [string, CellChoice])[];
  }

  const PATTERNS: readonly AccompPattern[] = ["hold", "beat", "broken", "bassChord", "bass"];
  const KINDS: readonly ChordKind[] = ["major", "minor", "7", "M7", "m7", "sus4", "sus2", "dim", "aug", "add9"];
  const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T) => (list.includes(v as T) ? (v as T) : fallback);
  const ratOf = (v: unknown): Rat | undefined => {
    if (typeof v !== "string") return undefined;
    const m = /^(-?\d+)\/(\d+)$/.exec(v);
    return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
  };
  function chordOf(v: unknown): CellChoice | undefined {
    if (v === null) return null;
    const o = (v && typeof v === "object" ? v : undefined) as Record<string, unknown> | undefined;
    if (!o || typeof o["root"] !== "number" || !Number.isInteger(o["root"]) || !KINDS.includes(o["kind"] as ChordKind)) return undefined;
    return { root: (((o["root"] as number) % 12) + 12) % 12, kind: o["kind"] as ChordKind };
  }

  /** 저장한 값 → 고르기 (모르는 값은 처음 값) */
  export function parseAccompChoice(raw: unknown): AccompChoice {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const k = (o["key"] && typeof o["key"] === "object" ? o["key"] : undefined) as Record<string, unknown> | undefined;
    const key = k && typeof k["tonic"] === "number" && Number.isInteger(k["tonic"]) && (k["mode"] === "major" || k["mode"] === "minor") ? { tonic: (((k["tonic"] as number) % 12) + 12) % 12, mode: k["mode"] as ModeKey["mode"] } : undefined;
    return {
      scope: pick(o["scope"], ACCOMP_SCOPES, "song"),
      key,
      span: pick(o["span"], ["bar", "half"] as const, "bar"),
      width: pick(o["width"], ["easy", "full"] as const, "easy"),
      pattern: pick(o["pattern"], PATTERNS, "bassChord"),
      thin: o["thin"] === true,
      tie: o["tie"] === true,
      place: pick(o["place"], ["same", "new"] as const, "same"),
      instrument: typeof o["instrument"] === "string" ? o["instrument"] : "",
      vol: typeof o["vol"] === "number" && Number.isInteger(o["vol"]) ? o["vol"] : undefined,
    };
  }
  export function parseAccompMade(raw: unknown): AccompMade {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const r = Array.isArray(o["range"]) ? o["range"].map(ratOf) : [];
    const pinned = Array.isArray(o["pinned"])
      ? o["pinned"].flatMap((x): (readonly [string, CellChoice])[] => {
          if (!Array.isArray(x) || typeof x[0] !== "string" || !ratOf(x[0])) return [];
          const c = chordOf(x[1]);
          return c === undefined ? [] : [[x[0], c] as const];
        })
      : [];
    return {
      choice: parseAccompChoice(o["choice"]),
      trackId: typeof o["trackId"] === "string" ? o["trackId"] : undefined,
      range: r.length === 2 && r[0] && r[1] ? ([r[0], r[1]] as const) : undefined,
      pinned,
    };
  }
</script>

<script lang="ts">
  import {
    accompTracks,
    add,
    candidateOf,
    chordName,
    chordRoman,
    cmp,
    defaultAccompVolume,
    flatKey,
    INSTRUMENTS,
    maxChordsOf,
    modeKeyName,
    patternFits,
    planAccomp,
    ratKey,
    soundingRangeOf,
    suggestChords,
    timbreBoundaries,
    trackInstrument,
    type AccompPlan,
    type ChordCandidate,
    type GameProfile,
    type Note,
    type Song,
  } from "@mmlce/core";
  import { addAccompTracks, limitOf, optimizeMml, trackLimits, type AccompTrackSpec } from "@mmlce/mml";
  import { instrumentName, t } from "./i18n.svelte";
  import { loadStored, parseJson, saveStored } from "./persist";

  /**
   * 실험실 화음 반주 넣기 (설계_화음_반주넣기.md): 멜로디를 보고 칸마다 화음 후보를 내고, 사람이 고르면 반주 트랙을 깐다.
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
    onlisten: (preview: Song, range: readonly [Rat, Rat]) => void;
    onapply: (result: { command: ReturnType<typeof addAccompTracks>; made: AccompMade; trackId: string; picked: readonly string[]; tracks: number }) => void;
    onclose: () => void;
  }
  let { song, profile, targets, trackId: firstTrack, room, initial, title, onrestore, canWrite, onlisten, onapply, onclose }: Props = $props();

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
  const suggestion = $derived(
    range ? suggestChords(melody, { timeSig: song.timeSig, keys: song.keys, range, span: choice.span, width: choice.width, key: choice.key, pinned }) : [],
  );
  const autoKey = $derived(suggestChords(melody, { timeSig: song.timeSig, keys: song.keys, range: range ?? [rat(0), rat(0)], span: "bar", width: "easy" })[0]?.key);
  const shownKey = $derived(choice.key ?? autoKey ?? { tonic: 0, mode: "major" as const });
  const flat = $derived(flatKey(shownKey));

  // 반주 악기: 같은 악보면 멜로디 트랙 악기, 새 악보면 고른 악기 (없으면 멜로디 악기)
  const melodyInstrument = $derived(melodyTrack ? trackInstrument(song, melodyTrack) : { canonical: "piano" });
  const newInstrument = $derived(choice.instrument && INSTRUMENTS.some((i) => i.id === choice.instrument) ? choice.instrument : melodyInstrument.canonical);
  const instrument = $derived(choice.place === "same" ? melodyInstrument.canonical : newInstrument);
  const sameRoom = $derived(room(trackId));
  const maxTracks = $derived(choice.place === "same" ? sameRoom : maxChordsOf(profile, newInstrument));
  const defaults = $derived(defaultAccompVolume(melody, profile));
  const vol = $derived(Math.max(profile.volume.min, Math.min(profile.volume.max, choice.vol ?? defaults.vol)));
  const bassVol = $derived(Math.max(profile.volume.min, Math.min(profile.volume.max, vol + (defaults.bassVol - defaults.vol))));

  const cells = $derived(suggestion.map((c) => ({ cell: c.cell, choice: c.choice })));
  const plan = $derived.by((): AccompPlan | undefined => {
    if (suggestion.length === 0) return undefined;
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
        cells,
        melody,
        pattern: choice.pattern,
        thin: choice.thin,
        tie: choice.tie,
        range: soundingRangeOf(profile, instrument),
        zones: timbreBoundaries(profile, instrument),
        vol,
        bassVol,
        maxTracks,
        avoid: choice.place === "same" ? song.tracks.filter((tr) => tr.playerId === melodyTrack?.playerId && tr.id !== trackId).flatMap((tr) => tr.notes) : [],
        canWrite,
      },
      newId,
    );
  });
  const specs = $derived.by((): AccompTrackSpec[] => {
    if (!plan?.ok) return [];
    let harmony = 0;
    // 음이 없는 성부는 트랙으로 넣지 않는다 (만든 기록은 음 있는 새 트랙만 되돌리므로 빈 트랙이 남는다)
    return plan.tracks.flatMap((notes, i) => {
      if (notes.length === 0) return [];
      const role = plan.roles[i]!;
      return [{ name: role === "bass" ? t("ui.accompBassName") : t("ui.accompTrackName", { n: ++harmony }), role, notes: notes as Note[] }];
    });
  });
  const command = $derived.by(() => {
    if (!melodyTrack || specs.length === 0) return undefined;
    const target = choice.place === "same" ? { playerId: melodyTrack.playerId } : { player: { canonical: newInstrument, name: instrumentName(newInstrument) } };
    return addAccompTracks(target, specs, title ?? t("ui.labAccomp"), choice.place === "same" ? melodyTrack.instrument : undefined);
  });
  const preview = $derived(command ? command.apply(song) : undefined);
  /** 새 트랙마다 게임 글자 수와 그 자리 한도 */
  const chars = $derived.by(() => {
    if (!preview) return [];
    const limits = trackLimits(preview, profile);
    return preview.tracks
      .filter((tr) => !song.tracks.some((o) => o.id === tr.id))
      .map((tr) => {
        const n = optimizeMml(tr.notes, { lengths: profile.length }).text.length;
        const limit = limitOf(limits, tr.id, profile);
        return { id: tr.id, name: tr.name, n, limit, over: n > limit };
      });
  });
  const anyOver = $derived(chars.some((c) => c.over));
  const ok = $derived(!!plan?.ok && plan.tracks.some((list) => list.length > 0));

  const patternBlocked = (p: AccompPattern) => accompTracks(p, choice.thin) > maxTracks || !patternFits(p, song.timeSig, cells);
  function apply() {
    if (!command || !ok || !range || !melodyTrack) return;
    const made: AccompMade = { choice, trackId, range, pinned: [...pinned] };
    const [from, to] = range;
    const picked = melody.filter((n) => cmp(n.start, to) < 0 && cmp(add(n.start, n.dur), from) > 0).map((n) => n.id);
    onapply({ command, made, trackId, picked, tracks: specs.length });
    dialog.close();
  }
  function listen() {
    if (preview && range) onlisten(preview, range);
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
    if (current) {
      directRoot = current.root;
      directKind = current.kind;
    }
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
  const PATTERN_LABEL = { hold: "ui.accompPatternHold", beat: "ui.accompPatternBeat", broken: "ui.accompPatternBroken", bassChord: "ui.accompPatternBassChord", bass: "ui.accompPatternBass" } as const;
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
    <span>{t("ui.accompSpan")}</span>
    <span class="row">
      <label><input type="radio" name="accomp-span" checked={choice.span === "bar"} onchange={() => set({ span: "bar" })} /> {t("ui.accompSpanBar")}</label>
      <label title={t("ui.accompSpanHalfHelp")}><input type="radio" name="accomp-span" checked={choice.span === "half"} onchange={() => set({ span: "half" })} /> {t("ui.accompSpanHalf")}</label>
    </span>
    <span>{t("ui.accompWidth")}</span>
    <span class="row">
      <label><input type="radio" name="accomp-width" checked={choice.width === "easy"} onchange={() => set({ width: "easy" })} /> {t("ui.accompWidthEasy")}</label>
      <label><input type="radio" name="accomp-width" checked={choice.width === "full"} onchange={() => set({ width: "full" })} /> {t("ui.accompWidthFull")}</label>
    </span>
  </div>

  <h3 title={t("ui.accompChordsHelp")}>{t("ui.accompChords")}</h3>
  {#if suggestion.length === 0}
    <p class="warn">{t("ui.accompNoRange")}</p>
  {:else}
    <div class="cells" role="group" aria-label={t("ui.accompChords")}>
      {#each suggestion as c (ratKey(c.cell.start))}
        {@const start = ratKey(c.cell.start)}
        <button class="cell" class:pinned={c.pinned} class:open={editing === start} aria-expanded={editing === start} title={c.pinned ? t("ui.accompPinnedHelp") : ""} onclick={() => openCell(start, c.choice)}>
          <span class="bar">{c.cell.bar}</span>
          <span class="name">{c.choice ? chordName(c.choice, flat) : t("ui.accompRest")}</span>
          <span class="roman">{roman(c.choice, c.key)}</span>
        </button>
      {/each}
    </div>
    {#if editingCell && editing}
      {@const start = editing}
      <div class="picker">
        {#each editingCandidates as cand (`${cand.chord.root}:${cand.chord.kind}`)}
          <button class="small" onclick={() => setPin(start, cand.chord)}>
            <span class="chord">{chordName(cand.chord, flat)}</span> <span class="roman">{cand.roman}</span>
            {#if pct(cand.share) !== undefined}<span class="muted"> · {t("ui.accompShare", { pct: pct(cand.share)! })}</span>{/if}
          </button>
        {/each}
        {#if !editingCell.hasMelody}<p class="muted fine">{t("ui.accompNoMelody")}</p>{/if}
        <span class="row">
          <span>{t("ui.accompDirect")}</span>
          <select bind:value={directRoot} aria-label={t("ui.accompRoot")}>
            {#each ROOTS as r (r)}<option value={r}>{chordName({ root: r, kind: "major" }, flat)}</option>{/each}
          </select>
          <select bind:value={directKind} aria-label={t("ui.accompKind")}>
            {#each KINDS as kd (kd)}<option value={kd}>{chordName({ root: directRoot, kind: kd }, flat)}</option>{/each}
          </select>
          <button class="small" onclick={() => setPin(start, { root: directRoot, kind: directKind })}>{t("ui.accompSet")}</button>
          <button class="small" onclick={() => setPin(start, null)}>{t("ui.accompRest")}</button>
          {#if editingCell.pinned}<button class="small" onclick={() => setPin(start, "auto")}>{t("ui.accompAuto")}</button>{/if}
        </span>
      </div>
    {/if}
  {/if}

  <div class="grid">
    <span>{t("ui.accompPlace")}</span>
    <span class="row">
      <label title={t("ui.accompPlaceSameHelp")}><input type="radio" name="accomp-place" checked={choice.place === "same"} disabled={sameRoom === 0} onchange={() => set({ place: "same" })} /> {t("ui.accompPlaceSame", { n: sameRoom })}</label>
      <label><input type="radio" name="accomp-place" checked={choice.place === "new"} onchange={() => set({ place: "new" })} /> {t("ui.accompPlaceNew")}</label>
      {#if choice.place === "new"}
        <select value={newInstrument} aria-label={t("ui.accompInstrument")} onchange={(e) => set({ instrument: e.currentTarget.value })}>
          {#each INSTRUMENTS as inst (inst.id)}<option value={inst.id}>{instrumentName(inst.id)}</option>{/each}
        </select>
      {/if}
    </span>
    <span>{t("ui.accompPattern")}</span>
    <span class="row">
      <select value={choice.pattern} onchange={(e) => set({ pattern: e.currentTarget.value as AccompPattern })}>
        {#each PATTERNS as p (p)}<option value={p} disabled={patternBlocked(p)}>{t(PATTERN_LABEL[p])} · {t("ui.accompTracksNeed", { n: accompTracks(p, choice.thin) })}</option>{/each}
      </select>
      {#if choice.pattern === "hold" || choice.pattern === "beat"}
        <label><input type="checkbox" checked={choice.thin} onchange={(e) => set({ thin: e.currentTarget.checked })} /> {t("ui.accompThin")}</label>
      {/if}
      {#if choice.pattern === "hold"}
        <label><input type="checkbox" checked={choice.tie} onchange={(e) => set({ tie: e.currentTarget.checked })} /> {t("ui.accompTie")}</label>
      {/if}
    </span>
    <span>{t("ui.accompVol")}</span>
    <span class="row">
      <input type="number" min={profile.volume.min} max={profile.volume.max} value={vol} onchange={(e) => set({ vol: Number(e.currentTarget.value) })} />
      <span class="muted">{t("ui.accompVolHelp", { bass: bassVol })}</span>
    </span>
  </div>

  {#if plan && !plan.ok}
    <p class="warn">
      {#if plan.reason === "tracks"}{t("ui.accompTracksShort", { have: maxTracks, need: plan.need })}
      {:else if plan.reason === "meter"}{t("ui.accompMeterOff")}
      {:else}{t("ui.accompEmpty")}{/if}
    </p>
  {:else if plan?.ok}
    {#each chars as c (c.id)}
      <p class="muted" class:warn={c.over}>{t("ui.accompChars", { name: c.name, n: c.n, limit: c.limit })}</p>
    {/each}
    {#if anyOver}<p class="warn fine">{t("ui.accompCharsOver")}</p>{/if}
    {#if plan.skipped.low + plan.skipped.unison + plan.skipped.unwritable > 0}
      <p class="muted fine">{t("ui.accompSkipped", { low: plan.skipped.low, unison: plan.skipped.unison, unwritable: plan.skipped.unwritable })}</p>
    {/if}
  {/if}

  <footer class="actions">
    <button disabled={!ok} onclick={listen}>{t("ui.accompListen")}</button>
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
    width: min(640px, calc(100vw - 32px));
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
  .cell.open {
    outline: 2px solid var(--accent);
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
