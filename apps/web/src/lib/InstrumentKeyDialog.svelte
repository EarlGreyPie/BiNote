<script lang="ts">
  import { isSoloInstrument, keyAt, maxChordsOf, shiftFifths, valuesUnknown, ZERO, type GameProfile, type Song } from "@mmlce/core";
  import {
    bestOctave,
    canPlaySlot,
    heardOctave,
    instrumentAdvice,
    KEY_SHIFTS,
    OCTAVE_SHIFTS,
    overLimit,
    pitchedInstruments,
    toneOf,
    type CaseStats,
    type InstrumentCase,
    type InstrumentSlot,
  } from "@mmlce/mml";
  import { onDestroy, untrack } from "svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import { caseKey, signedCount as signed, slotInstrument, slotOctave, withSlot, type CountedRow, type CountItem } from "./instrumentKeyJob";
  import { instrumentKeyJob } from "./jobs";
  import { keyOptionLabel } from "./keyLabel";
  import { scoreTuningOf, type ScoreTuning } from "./tunings";

  /**
   * 악기와 조 비교 창 (실험실 instrumentKey, 세 보기 공통): 곡 전체의 조 13줄과 악보마다의 악기를 나란히 놓고
   * 접히는 음, 음색 경계, 먼저 끝나는 긴 음, 글자 수를 비교한다. 적용하기 전에는 곡을 바꾸지 않는다.
   * 값은 워커가 줄마다 세어 보내고, 한 번 센 경우는 창이 열려 있는 동안 다시 세지 않는다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    /** 악기 목록에서 선택할 수 있는 악보(와 그 안의 악기)와 이름 */
    slots: readonly { readonly slot: InstrumentSlot; readonly label: string }[];
    /** 처음 보일 악보 (지금 선택한 트랙의 악보) */
    initialSlot: string | undefined;
    /** 처음 선택할 경우 (곡 전체 계획에서 열 때 계획에 넣어 둔 악기와 옥타브) */
    initialCase?: InstrumentCase | undefined;
    /** 곡 전체 계획에서 열었을 때: 곡에 적용하지 않고 선택한 악기와 옥타브를 계획에 넣는다. 조는 곡 전체의 일이라 선택할 수 없다 */
    onput?: ((c: InstrumentCase) => void) | undefined;
    /** 번호로만 아는 악기의 실제 악기 (트랙 id → 악기) */
    sounding: Readonly<Record<string, string>>;
    /** 튜닝을 정하지 않은 악보가 쓰는 튜닝 */
    tuning: ScoreTuning;
    locked: ReadonlySet<string>;
    trackLabel: (id: string) => string;
    /** 대조할 소리나 영상이 열려 있는지 */
    hasReference: boolean;
    listening: boolean;
    onlisten: (c: InstrumentCase) => void;
    onstoplisten: () => void;
    /** 적용했으면 true (잠근 트랙 물음에서 취소하면 false: 창을 그대로 둔다) */
    onapply: (c: InstrumentCase, stats: CaseStats) => Promise<boolean>;
    onclose: () => void;
  }

  let { song, profile, slots, initialSlot, initialCase, onput, sounding, tuning, locked, trackLabel, hasReference, listening, onlisten, onstoplisten, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const SAME: InstrumentCase = { semitones: 0, instruments: {}, octaves: {} };
  // svelte-ignore state_referenced_locally
  const start = initialCase ?? SAME;
  let choice = $state.raw<InstrumentCase>(start);
  // svelte-ignore state_referenced_locally
  let slotKey = $state(slots.find((s) => s.slot.key === initialSlot)?.slot.key ?? slots[0]?.slot.key ?? "");
  /** 폰에서 보일 칸 */
  // svelte-ignore state_referenced_locally
  let pane = $state<"keys" | "instruments">(onput ? "instruments" : "keys");
  /** 센 줄 (줄 열쇠 → 값) */
  let rows = $state.raw<ReadonlyMap<string, CountedRow>>(new Map());
  let failed = $state(false);
  let applying = $state(false);
  /** 트랙별 글자 수를 펼친 줄 */
  let opened = $state<string | undefined>(undefined);

  const slot = $derived(slots.find((s) => s.slot.key === slotKey)?.slot);
  const empty = $derived(slots.every(({ slot: s }) => s.pitchless || s.trackIds.every((id) => song.tracks.find((tr) => tr.id === id)?.notes.length === 0)));
  const instruments = $derived.by(() => {
    if (!slot || slot.pitchless) return [];
    const list = pitchedInstruments(profile);
    // 번호로만 아는 악기처럼 목록에 없는 악기를 쓰는 악보는 지금 악기를 맨 앞에 둔다
    return list.includes(slot.canonical) ? list : [slot.canonical, ...list];
  });
  const chosen = $derived(slot ? slotInstrument(choice, slot) : "");
  const chosenOctave = $derived(slot ? slotOctave(choice, slot) : 0);
  const slotLocked = $derived(!!slot && song.tracks.some((tr) => tr.playerId === slot.playerId && locked.has(tr.id)));
  const soloBlocked = $derived(slot ? instruments.filter((id) => (onput ? isSoloInstrument(profile, id) : !canPlaySlot(song, profile, slot, id))) : []);

  const keysId = (c: InstrumentCase) => `k|${caseKey(c)}`;
  /** 악기 목록의 값은 그 악보만 세므로, 다른 악보에서 선택한 것은 열쇠에 넣지 않는다 */
  function ownCase(c: InstrumentCase, s: InstrumentSlot): InstrumentCase {
    const mine = new Set(slots.filter((x) => x.slot.playerId === s.playerId).map((x) => x.slot.key));
    const keep = <T,>(r: Readonly<Record<string, T>>) => Object.fromEntries(Object.entries(r).filter(([k]) => mine.has(k)));
    return { semitones: c.semitones, instruments: keep(c.instruments), octaves: keep(c.octaves) };
  }
  const slotId = (c: InstrumentCase, s: InstrumentSlot) => `s|${s.playerId}|${caseKey(ownCase(c, s))}`;
  const autoId = (c: InstrumentCase, s: InstrumentSlot, canonical: string) => `a|${s.key}|${canonical}|${caseKey(withSlot(ownCase(c, s), s, s.canonical, 0))}`;

  /** 화면에 필요한 줄. 앞에 있는 것부터 센다: 위쪽 두 칸, 선택한 줄, 그다음 두 목록을 번갈아 */
  const wanted = $derived.by<CountItem[]>(() => {
    if (empty) return [];
    const keyItem = (c: InstrumentCase): CountItem => ({ id: keysId(c), case: c });
    const keyRows = KEY_SHIFTS.map((semitones) => keyItem({ ...choice, semitones }));
    const instRows: CountItem[] = [];
    if (slot) for (const canonical of instruments) instRows.push({ id: autoId(choice, slot, canonical), case: ownCase(choice, slot), slot, auto: canonical });
    const out = [keyItem(SAME), keyItem(choice), ...(slot && instruments.length > 0 ? [{ id: slotId(choice, slot), case: ownCase(choice, slot), slot }] : [])];
    for (let i = 0; i < Math.max(keyRows.length, instRows.length); i++) out.push(...[keyRows[i], instRows[i]].filter((x) => x !== undefined));
    return [...new Map(out.map((x) => [x.id, x])).values()];
  });

  const job = instrumentKeyJob();
  // 악보나 게임이 바뀌면 센 값을 버린다
  $effect(() => {
    void [song, profile, sounding, tuning];
    rows = new Map();
  });
  $effect(() => {
    void [song, profile, sounding, tuning];
    const items = wanted.filter((x) => !untrack(() => rows).has(x.id));
    failed = false;
    if (items.length === 0) return job.cancel();
    const request = { song, profile, sounding, tuning, items };
    void job
      .run(request, (row) => {
        const next = new Map(rows).set(row.id, row);
        // 정한 옥타브로 센 값은 그 줄을 선택했을 때도 쓴다
        const item = items.find((x) => x.id === row.id);
        if (item?.slot && item.auto !== undefined) next.set(slotId(row.case, item.slot), row);
        rows = next;
      })
      .then((done) => {
        if (done === undefined && job.lastError) failed = true;
      });
  });
  onDestroy(() => job.cancel());

  $effect(() => {
    dialog.showModal();
  });

  const now = $derived(rows.get(keysId(SAME)));
  const selected = $derived(rows.get(keysId(choice)));
  const changed = $derived(keysId(choice) !== keysId(onput ? start : SAME));
  const keyRows = $derived(KEY_SHIFTS.map((semitones) => ({ semitones, id: keysId({ ...choice, semitones }), row: rows.get(keysId({ ...choice, semitones })) })));
  const instrumentRows = $derived(
    slot
      ? instruments.map((canonical) => {
          const auto = rows.get(autoId(choice, slot, canonical));
          const on = canonical === chosen;
          const row = on ? (rows.get(slotId(choice, slot)) ?? undefined) : auto;
          return { canonical, on, row, auto, octave: on ? chosenOctave : auto && slotOctave(auto.case, slot), unknown: valuesUnknown(profile, canonical) };
        })
      : [],
  );
  const advice = $derived(
    slot && instrumentRows.length > 0 && instrumentRows.every((r) => r.auto)
      ? instrumentAdvice(profile, instrumentRows.map((r) => ({ canonical: r.canonical, octave: slotOctave(r.auto!.case, slot), stats: r.auto!.stats })), slot.canonical).filter((id) => !slotLocked && !soloBlocked.includes(id))
      : [],
  );
  const keysTabbed = $derived(song.players.some((p) => scoreTuningOf(p.tab)));
  const slotTabbed = $derived(song.players.some((p) => p.id === slot?.playerId && scoreTuningOf(p.tab)));

  type Metric = (row: CountedRow) => number | undefined;
  const METRICS = {
    folded: (r) => r.stats?.folded,
    crossed: (r) => r.stats?.crossed,
    cut: (r) => r.stats?.cut,
    tab: (r) => r.tabMissing,
    chars: (r) => r.stats?.chars,
    longest: (r) => r.stats?.longest,
  } as const satisfies Record<string, Metric>;
  type Bests = Partial<Record<keyof typeof METRICS, number>>;
  /** 열마다 가장 좋은 값. 줄마다 같으면 표시하지 않고, 아직 세는 중이면 비운다 (표시가 옮겨 다니지 않게) */
  function bestsOf(list: readonly (CountedRow | undefined)[]): Bests {
    if (list.some((r) => !r)) return {};
    return Object.fromEntries(
      Object.entries(METRICS).flatMap(([key, of]) => {
        const values = list.flatMap((r) => of(r!) ?? []);
        const low = Math.min(...values);
        return values.some((v) => v !== low) ? [[key, low]] : [];
      }),
    );
  }
  const keyBests = $derived(bestsOf(keyRows.map((r) => r.row)));
  const instrumentBests = $derived(bestsOf(instrumentRows.map((r) => r.row)));

  const num = (n: number) => n.toLocaleString();
  const keyText = (semitones: number) => (semitones === 0 ? t("ui.instrumentKeySameKey") : t("ui.instrumentKeyShift", { n: signed(semitones) }));
  const keyName = (semitones: number) => (song.keys && song.keys.length > 0 ? keyOptionLabel(shiftFifths(keyAt(song.keys, ZERO), semitones)).split(" · ")[0]! : "");
  /** 위쪽 칸의 악기 이름. 악기를 여럿 쓰는 곡이면 선택한 악보의 것만 적는다 */
  const caseText = (c: InstrumentCase) => {
    const octave = slot ? slotOctave(c, slot) : 0;
    const name = slot ? instrumentName(slotInstrument(c, slot)) : "";
    return [octave === 0 ? name : `${name} (${t("ui.instrumentKeyOctaveN", { n: signed(octave) })})`, keyText(c.semitones)].filter(Boolean).join(" · ");
  };
  /** 악기를 바꾼 다른 악보 (위쪽 칸은 지금 보는 악보만 적으므로 함께 알린다) */
  const alsoChanged = $derived(slots.filter((s) => s.slot.key !== slotKey && (s.slot.key in choice.instruments || s.slot.key in choice.octaves)).map((s) => `${s.label} → ${instrumentName(slotInstrument(choice, s.slot))}`));
  const heardText = (canonical: string, octave: number) => {
    if (!slot || valuesUnknown(profile, canonical)) return "";
    const heard = heardOctave(profile, slot.canonical, canonical, octave);
    if (heard === octave) return "";
    return heard === 0 ? t("ui.instrumentKeyHeardSame") : t("ui.instrumentKeyHeard", { n: signed(heard) });
  };
  const toneText = (canonical: string) => {
    const tone = toneOf(profile, canonical);
    return tone === undefined ? t("ui.pendingTag") : t(tone === "holds" ? "ui.instrumentKeyHolds" : "ui.instrumentKeyFades");
  };

  function choose(next: InstrumentCase) {
    if (caseKey(next) === caseKey(choice)) return;
    if (listening) onstoplisten();
    choice = next;
  }
  function chooseInstrument(canonical: string) {
    if (!slot || canonical === chosen) return;
    const auto = rows.get(autoId(choice, slot, canonical));
    choose(withSlot(choice, slot, canonical, auto ? slotOctave(auto.case, slot) : bestOctave(song, profile, slot, canonical, choice.semitones)));
  }
  function moveOctave(by: number) {
    if (slot && OCTAVE_SHIFTS.includes(chosenOctave + by)) choose(withSlot(choice, slot, chosen, chosenOctave + by));
  }
  const blockedRow = (canonical: string) => canonical !== slot?.canonical && (slotLocked || soloBlocked.includes(canonical));
  const canListen = $derived(!empty && (!selected || selected.stats !== undefined));
  const ready = $derived(changed && !!selected?.stats && !applying);
  const unknownChosen = $derived([...new Set(slots.map((s) => slotInstrument(choice, s.slot)))].filter((id) => valuesUnknown(profile, id)));

  async function apply() {
    const stats = selected?.stats;
    if (!ready || !stats) return;
    if (onput) {
      onput(choice);
      return dialog.close();
    }
    applying = true;
    const done = await onapply(choice, stats);
    applying = false;
    if (done) dialog.close();
  }
</script>

{#snippet value(row: CountedRow | undefined, n: number | undefined, best: number | undefined, bad = false)}
  {#if !row}<span class="muted">…</span>
  {:else if !row.stats}<span class="muted">–</span>
  {:else if n === undefined}<span class="muted">{t("ui.pendingTag")}</span>
  {:else}<span class:bad={bad && n > 0} class:best={!(bad && n > 0) && n === best}>{num(n)}</span>{/if}
{/snippet}

{#snippet crossed(row: CountedRow | undefined, best: number | undefined)}
  {@render value(row, row?.stats?.crossed, best)}
  {#if row?.stats && row.stats.crossed !== undefined && row.stats.tied > 0}<span class="sub bad" title={t("ui.instrumentKeyTiedHelp")}>& {num(row.stats.tied)}</span>{/if}
{/snippet}

{#snippet chars(id: string, row: CountedRow | undefined, best: number | undefined)}
  {#if row?.stats}
    <button
      class="chars"
      aria-expanded={opened === id}
      title={t("ui.instrumentKeyCharsHelp")}
      onclick={(e) => {
        e.stopPropagation();
        opened = opened === id ? undefined : id;
      }}>{@render value(row, row.stats.chars, best)}</button
    >
    {#if overLimit(row.stats) > 0}<span class="over bad">{t("ui.instrumentKeyOver", { count: overLimit(row.stats) })}</span>{/if}
  {:else}{@render value(row, undefined, undefined)}{/if}
{/snippet}

{#snippet trackChars(row: CountedRow | undefined, span: number)}
  {#if row?.stats}
    <tr class="tracks">
      <td colspan={span}>
        {#each row.stats.tracks as x (x.trackId)}<span class:bad={x.chars > x.limit}>{trackLabel(x.trackId)} {num(x.chars)}</span>{/each}
      </td>
    </tr>
  {/if}
{/snippet}

{#snippet figure(label: string, row: CountedRow | undefined, of: Metric)}
  {@const n = row && of(row)}
  {@const was = now && of(now)}
  <span>
    {label}
    <b>{#if !row}…{:else if !row.stats}–{:else if n === undefined}{t("ui.pendingTag")}{:else}{num(n)}{/if}</b>
    {#if row !== now && n !== undefined && was !== undefined && n !== was}<span class={n > was ? "bad" : "best"}>({n > was ? "+" : "−"}{num(Math.abs(n - was))})</span>{/if}
  </span>
{/snippet}

{#snippet card(title: string, c: InstrumentCase, row: CountedRow | undefined, sel: boolean)}
  <section class="card" class:sel aria-label={title} aria-live={sel ? "polite" : undefined}>
    <h3>{title}</h3>
    <div class="big">{caseText(c)}</div>
    {#if sel && alsoChanged.length > 0}<div class="muted small">{alsoChanged.join(", ")}</div>{/if}
    <div class="figures">
      {@render figure(t("ui.instrumentKeyFolded"), row, METRICS.folded)}
      {@render figure(t("ui.instrumentKeyCrossed"), row, METRICS.crossed)}
      {@render figure(t("ui.instrumentKeyCut"), row, METRICS.cut)}
      {#if keysTabbed}{@render figure(t("ui.instrumentKeyTab"), row, METRICS.tab)}{/if}
      {@render figure(t("ui.instrumentKeyChars"), row, METRICS.chars)}
      {@render figure(t("ui.instrumentKeyLongest"), row, METRICS.longest)}
    </div>
  </section>
{/snippet}

<dialog bind:this={dialog} class="instrument-key" {onclose}>
  <h2>{t("ui.instrumentKey")}</h2>
  {#if empty}
    <p class="muted">{t("ui.instrumentKeyEmpty")}</p>
  {:else}
    <div class="cards">
      <div class="now-card">{@render card(t("ui.instrumentKeyNow"), SAME, now, false)}</div>
      {@render card(t("ui.instrumentKeySelected"), choice, selected, true)}
    </div>
    {#if failed}<p class="msg-error">{t("ui.instrumentKeyFailed")}</p>{/if}
    {#if hasReference && choice.semitones !== 0}<p class="msg-warn">{t("ui.instrumentKeyReference")}</p>{/if}
    {#each unknownChosen as id (id)}<p class="msg-warn">{t("ui.instrumentKeyUnknown", { name: instrumentName(id) })}</p>{/each}
    {#if selected && !selected.stats}<p class="msg-warn">{t("ui.instrumentKeyRange")}</p>{/if}
    <div class="seg panes" role="group" aria-label={t("ui.instrumentKey")}>
      <button class:on={pane === "keys"} aria-pressed={pane === "keys"} onclick={() => (pane = "keys")}>{t("ui.instrumentKeyPaneKeys")}</button>
      <button class:on={pane === "instruments"} aria-pressed={pane === "instruments"} onclick={() => (pane = "instruments")}>{t("ui.instrumentKeyInstrument")}</button>
    </div>
    <div class="lists">
      <section class="list" class:off={pane !== "keys"} aria-label={t("ui.instrumentKeyKeys")}>
        <h3>{t("ui.instrumentKeyKeys")}</h3>
        <p class="muted small">{t(onput ? "ui.instrumentKeyKeysPlan" : "ui.instrumentKeyKeysHelp")}</p>
        <table>
          <thead>
            <tr>
              <th>{t("ui.semitones")}</th>
              <th title={t("ui.instrumentKeyFoldedHelp")}>{t("ui.instrumentKeyFolded")}</th>
              <th title={t("ui.instrumentKeyCrossedHelp")}>{t("ui.instrumentKeyCrossed")}</th>
              <th title={t("ui.instrumentKeyCutHelp")}>{t("ui.instrumentKeyCut")}</th>
              {#if keysTabbed}<th>{t("ui.instrumentKeyTab")}</th>{/if}
              <th>{t("ui.instrumentKeyCharsTotal")}</th>
              <th class="wide">{t("ui.instrumentKeyLongest")}</th>
            </tr>
          </thead>
          <tbody>
            {#each keyRows as { semitones, id, row } (semitones)}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
              <tr class:now={semitones === 0} class:sel={semitones === choice.semitones} data-shift={semitones} onclick={() => onput || (row && !row.stats) || choose({ ...choice, semitones })}>
                <td>
                  <label>
                    <input type="radio" name="instrument-key-shift" checked={semitones === choice.semitones} disabled={!!onput || (!!row && !row.stats)} onchange={() => choose({ ...choice, semitones })} />
                    <span class="name">
                      <span>{signed(semitones)}</span>
                      {#if semitones === 0}<span class="tag">{t("ui.instrumentKeyNow")}</span>{/if}
                      {#if keyName(semitones)}<span class="sub">{keyName(semitones)}</span>{/if}
                    </span>
                  </label>
                </td>
                <td>{@render value(row, row?.stats?.folded, keyBests.folded, true)}</td>
                <td>{@render crossed(row, keyBests.crossed)}</td>
                <td>{@render value(row, row?.stats?.cut, keyBests.cut, true)}</td>
                {#if keysTabbed}<td>{@render value(row, row?.tabMissing, keyBests.tab, true)}</td>{/if}
                <td>{@render chars(id, row, keyBests.chars)}</td>
                <td class="wide">{@render value(row, row?.stats?.longest, keyBests.longest)}{#if row?.stats}<span class="sub">/ {num(row.stats.limit)}</span>{/if}</td>
              </tr>
              {#if opened === id}{@render trackChars(row, keysTabbed ? 7 : 6)}{/if}
            {/each}
          </tbody>
        </table>
        {#if selected?.stats?.partial}<p class="muted small">{t("ui.instrumentKeyPartial")}</p>{/if}
      </section>
      <section class="list" class:off={pane !== "instruments"} aria-label={t("ui.instrumentKeyInstrument")}>
        <div class="head">
          <h3>{t("ui.instrumentKeyInstrument")}</h3>
          {#if slots.length > 1}
            <select aria-label={t("ui.instrumentKeyScore")} bind:value={slotKey}>
              {#each slots as s (s.slot.key)}<option value={s.slot.key}>{s.label}</option>{/each}
            </select>
          {:else}<span class="muted">{slots[0]?.label ?? ""}</span>{/if}
        </div>
        {#if !slot || slot.pitchless}
          <p class="muted">{t("ui.instrumentKeyPitchless")}</p>
        {:else}
          <p class="muted small">{t("ui.instrumentKeyInstrumentsHelp")}</p>
          <table>
            <thead>
              <tr>
                <th>{t("ui.instrumentKeyInstrument")}</th>
                <th class="wide">{t("ui.instrumentKeyTone")}</th>
                <th>{t("ui.instrumentKeyOctave")}</th>
                <th title={t("ui.instrumentKeyFoldedHelp")}>{t("ui.instrumentKeyFolded")}</th>
                <th title={t("ui.instrumentKeyCrossedHelp")}>{t("ui.instrumentKeyCrossed")}</th>
                <th title={t("ui.instrumentKeyCutHelp")}>{t("ui.instrumentKeyCut")}</th>
                {#if slotTabbed}<th>{t("ui.instrumentKeyTab")}</th>{/if}
                <th class="wide">{t("ui.instrumentKeyChars")}</th>
              </tr>
            </thead>
            <tbody>
              {#each instrumentRows as r (r.canonical)}
                {@const blocked = blockedRow(r.canonical)}
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                <tr class:now={r.canonical === slot.canonical} class:sel={r.on} class:dim={r.unknown || blocked} data-instrument={r.canonical} onclick={() => blocked || chooseInstrument(r.canonical)}>
                  <td>
                    <label>
                      <input type="radio" name="instrument-key-instrument" checked={r.on} disabled={blocked} onchange={() => chooseInstrument(r.canonical)} />
                      <span class="name">
                        <span>{instrumentName(r.canonical)}</span>
                        {#if r.canonical === slot.canonical}<span class="tag">{t("ui.instrumentKeyNow")}</span>{/if}
                        {#if advice.includes(r.canonical)}<span class="tag good">{t("ui.instrumentKeyAdvice")}</span>{/if}
                        {#if r.unknown}<span class="tag state-name">{t("ui.pendingTag")}</span>{/if}
                      </span>
                    </label>
                  </td>
                  <td class="wide">{toneText(r.canonical)}</td>
                  <td>
                    {#if r.on && r.canonical !== slot.canonical}
                      <span class="octave">
                        <button class="small" aria-label={t("ui.octaveDown")} disabled={!OCTAVE_SHIFTS.includes(chosenOctave - 1)} onclick={(e) => (e.stopPropagation(), moveOctave(-1))}>−</button>
                        <span>{chosenOctave === 0 ? t("ui.instrumentKeyKeep") : signed(chosenOctave)}</span>
                        <button class="small" aria-label={t("ui.octaveUp")} disabled={!OCTAVE_SHIFTS.includes(chosenOctave + 1)} onclick={(e) => (e.stopPropagation(), moveOctave(1))}>+</button>
                      </span>
                    {:else if r.octave === undefined}<span class="muted">…</span>
                    {:else}{r.octave === 0 ? t("ui.instrumentKeyKeep") : signed(r.octave)}{/if}
                    {#if r.octave !== undefined && heardText(r.canonical, r.octave)}<span class="sub heard">{heardText(r.canonical, r.octave)}</span>{/if}
                  </td>
                  <td>{@render value(r.row, r.row?.stats?.folded, instrumentBests.folded, true)}</td>
                  <td>{@render crossed(r.row, instrumentBests.crossed)}</td>
                  <td>{@render value(r.row, r.row?.stats?.cut, instrumentBests.cut, true)}</td>
                  {#if slotTabbed}<td>{@render value(r.row, r.row?.tabMissing, instrumentBests.tab, true)}</td>{/if}
                  <td class="wide">{@render chars(`i|${r.canonical}`, r.row, instrumentBests.chars)}</td>
                </tr>
                {#if opened === `i|${r.canonical}`}{@render trackChars(r.row, slotTabbed ? 8 : 7)}{/if}
              {/each}
            </tbody>
          </table>
          {#if slotLocked}<p class="muted small">{t("ui.instrumentKeyLocked")}</p>
          {:else if soloBlocked.length > 0 && onput}<p class="muted small">{t("ui.instrumentKeySoloPlan", { names: soloBlocked.map(instrumentName).join(", ") })}</p>
          {:else if soloBlocked.length > 0}
            <p class="muted small">
              {t("ui.instrumentKeySolo", { names: soloBlocked.map(instrumentName).join(", "), max: Math.min(...soloBlocked.filter((id) => isSoloInstrument(profile, id)).map((id) => maxChordsOf(profile, id))) })}
            </p>
          {/if}
          <p class="muted small">{t("ui.instrumentKeyAdviceHelp")}</p>
        {/if}
      </section>
    </div>
  {/if}
  <div class="actions">
    {#if !empty}
      <button aria-pressed={listening} disabled={!listening && !canListen} title={t("ui.instrumentKeyListenHelp")} onclick={() => (listening ? onstoplisten() : onlisten(choice))}>
        {listening ? `■ ${t("ui.mergeListenStop")}` : `▶ ${t("ui.mergeListen")}`}
      </button>
      <span class="muted small wide">{t("ui.instrumentKeyListenHelp")}</span>
    {/if}
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    <button class="primary" disabled={!ready} onclick={apply}>{t(onput ? "ui.instrumentKeyPut" : "ui.apply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(1240px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 10px;
  }
  h3 {
    margin: 0;
    font-size: inherit;
  }
  .small {
    font-size: var(--size-caption);
  }
  p {
    margin: 4px 0 0;
  }
  .msg-error,
  .msg-warn {
    margin-top: 8px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .now-card {
    display: grid;
  }
  .card {
    min-width: 0;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .card.sel {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .card h3 {
    color: var(--muted);
    font-size: var(--size-caption);
  }
  .big {
    font-weight: 600;
  }
  .figures {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    margin-top: 4px;
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
  }
  .panes {
    display: none;
    margin-top: 10px;
  }
  .lists {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr);
    gap: 20px;
    margin-top: 12px;
  }
  .list {
    min-width: 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .head select {
    min-width: 0;
  }
  table {
    width: 100%;
    margin-top: 6px;
    border-collapse: collapse;
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 3px 6px;
    text-align: right;
    border-bottom: 1px solid var(--line-faint);
  }
  th {
    color: var(--muted);
    font-size: var(--size-caption);
    font-weight: 500;
    line-height: 1.3;
    vertical-align: bottom;
    border-bottom-color: var(--line);
    word-break: keep-all;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
  tbody tr:not(.tracks, .dim) {
    cursor: pointer;
  }
  tr.now td {
    background: var(--bg-active);
  }
  tr.sel td {
    background: var(--accent-soft);
  }
  tr.sel td:first-child {
    box-shadow: inset 3px 0 0 var(--accent);
    font-weight: 600;
  }
  tr.dim td {
    color: var(--muted);
  }
  td label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 6px;
  }
  .tracks td {
    font-size: var(--size-label);
  }
  .tracks span {
    display: inline-block;
    margin-right: 12px;
  }
  .tag {
    padding: 0 6px;
    border-radius: var(--radius-control);
    border: 1px solid var(--line);
    font-size: var(--size-caption);
    font-weight: 500;
    white-space: nowrap;
  }
  .tag.good {
    color: var(--state-live);
  }
  .name .sub {
    margin: 0;
  }
  .sub {
    margin-left: 3px;
    color: var(--muted);
    font-size: var(--size-caption);
    font-weight: 400;
    white-space: nowrap;
  }
  .heard,
  .over {
    display: block;
    margin: 0;
    font-size: var(--size-caption);
  }
  .best {
    color: var(--state-live);
    font-weight: 600;
  }
  .sub.bad,
  .bad {
    color: var(--danger);
  }
  .chars {
    min-height: 0;
    padding: 0 4px;
    border-color: transparent;
    background: none;
    font: inherit;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
  }
  .octave {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .octave button {
    display: inline-grid;
    place-items: center;
    min-width: 26px;
    min-height: 26px;
    padding: 0;
  }
  .spacer {
    flex: 1;
  }
  @media (max-width: 899px) {
    .panes {
      display: flex;
    }
    .panes button {
      flex: 1;
    }
    .lists {
      grid-template-columns: minmax(0, 1fr);
    }
    .list.off {
      display: none;
    }
  }
  @media (max-width: 599px) {
    .cards {
      grid-template-columns: minmax(0, 1fr);
    }
    .now-card,
    .wide {
      display: none;
    }
    th,
    td {
      padding: 5px 3px;
    }
    td:first-child label {
      min-height: 32px;
    }
    .octave button {
      min-width: 32px;
      min-height: 32px;
    }
    /* 목록이 길어 창 안을 넘기므로, 적용과 들어 보기는 늘 보이게 */
    .actions {
      position: sticky;
      bottom: -16px;
      margin-bottom: -16px;
      padding: 8px 0 16px;
      background: var(--bg-panel);
    }
  }
</style>
