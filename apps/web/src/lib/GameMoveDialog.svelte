<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import { PROFILES, songProfile, usesTicks, type GameProfile, type Song } from "@mmlce/core";
  import { gameMovePlan, KEEP_INSTRUMENT, type GameMoveChoices, type GameMoveOptions, type GameMovePlan, type MoveSlot, type TupletChoices } from "@mmlce/mml";
  import type { MessageKey } from "@mmlce/i18n";
  import { gameKind, gameName, gameShort } from "./gameLook";
  import { instrumentName, t } from "./i18n.svelte";
  import TupletRuns from "./TupletRuns.svelte";

  /**
   * 다른 게임용으로 옮기기 창 (실험실 gameMove). 곡 전체에 한 번 하는 일이라 세 보기에서 같은 창이다.
   * 악기, 높이, 악보 나누기, 길이의 계산과 수는 모두 gameMovePlan의 것이고, 적용도 그 계획의 곡을 그대로 넣는다
   */
  export type GameMoveHow = "copy" | "inPlace";
  interface Props {
    song: Song;
    /** 음이 쓰인 게임과 옮길 게임 (프로필 id) */
    from: string;
    to: string;
    options: GameMoveOptions;
    /** 사본에 붙일 제목 */
    copyTitle: (to: GameProfile) => string;
    /** 남길 버전의 이름 */
    versionName: (from: GameProfile) => string;
    trackLabel: (id: string) => string;
    listening: boolean;
    onlisten: (song: Song) => void;
    onstoplisten: () => void;
    /** 옮겼으면 true. false면 창을 그대로 둔다 */
    onapply: (plan: GameMovePlan, how: GameMoveHow) => Promise<boolean>;
    onclose: () => void;
  }
  let { song, from, to, options, copyTitle, versionName, trackLabel, listening, onlisten, onstoplisten, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  const profileOf = (id: string) => songProfile({ meta: { profileId: id } });
  const games = Object.values(PROFILES);
  /** 옮길 수 있는 게임: 다른 게임만 (같은 게임의 노래 파트만 다른 것은 게임 바꾸기로 충분하다) */
  const targets = (id: string) => games.filter((g) => gameKind(g.id) !== gameKind(id));
  // svelte-ignore state_referenced_locally
  let fromId = $state(profileOf(from).id);
  // svelte-ignore state_referenced_locally
  let toId = $state(targets(profileOf(from).id).some((g) => g.id === to) ? to : targets(profileOf(from).id)[0]!.id);
  let instruments = $state.raw<Readonly<Record<string, string>>>({});
  let octaves = $state.raw<Readonly<Record<string, number>>>({});
  let split = $state(true);
  let seats = $state(true);
  let lengths = $state.raw<TupletChoices>({});
  let how = $state<GameMoveHow>("copy");
  let busy = $state(false);

  const choices = $derived<GameMoveChoices>({ instruments, octaves, split, seats, lengths });
  const source = $derived(profileOf(fromId));
  const target = $derived(profileOf(toId));
  const plan = $derived(gameMovePlan(song, source, target, choices, options));
  const missing = $derived(plan.slots.filter((s) => s.to === undefined).length);
  const gameLabel = $derived(gameName(gameKind(toId)));

  function setFrom(id: string) {
    fromId = id;
    if (!targets(id).some((g) => g.id === toId)) toId = targets(id)[0]!.id;
    reset();
  }
  function setTo(id: string) {
    toId = id;
    reset();
  }
  /** 게임이 바뀌면 악기 이름과 옥타브의 뜻이 달라지므로 고른 것을 비운다 */
  function reset() {
    onstoplisten();
    instruments = {};
    octaves = {};
    lengths = {};
  }
  function setInstrument(slot: MoveSlot, id: string) {
    onstoplisten();
    if (id) instruments = { ...instruments, [slot.key]: id };
    // 악기마다 적는 높이가 다르므로 더 옮긴 옥타브는 처음으로
    const { [slot.key]: _old, ...rest } = octaves;
    octaves = rest;
  }

  const several = $derived(new Set(plan.slots.map((s) => s.playerId).filter((id, k, all) => all.indexOf(id) !== k)));
  function slotName(slot: MoveSlot): string {
    const name = song.players.find((p) => p.id === slot.playerId)?.name || instrumentName(slot.from);
    return several.has(slot.playerId) ? `${name} · ${instrumentName(slot.from)}` : name;
  }
  function writtenText(octave: number): string {
    return octave === 0 ? t("ui.gameMoveWrittenSame") : octave < 0 ? t("ui.gameMoveWrittenDown", { n: -octave }) : t("ui.gameMoveWrittenUp", { n: octave });
  }
  /** 적는 높이의 선택지: 들리는 높이를 그대로 둔 것이 기본값이고, 더 옮기면 얼마나 다르게 들리는지 함께 적는다 */
  function octaveText(slot: MoveSlot, k: number): string {
    const written = writtenText(slot.written - slot.octave + k);
    return k === 0 ? written : t(k < 0 ? "ui.gameMoveHeardDown" : "ui.gameMoveHeardUp", { written, n: Math.abs(k) });
  }
  const OCTAVES = [-2, -1, 0, 1, 2];
  const num = (n: number) => n.toLocaleString();
  const optionText = (c: { canonical: string; octaves: number }, slot: MoveSlot) =>
    slot.fixed ? instrumentName(c.canonical) : t("ui.gameMoveOption", { name: instrumentName(c.canonical), count: num(c.octaves) });

  const names = (ids: readonly string[]) => ids.map((id) => song.players.find((p) => p.id === id)?.name ?? "").join(", ");
  const after = $derived([
    ...(plan.over > 0 ? [plan.pages ? t("ui.gameMoveOverPages", { count: plan.over, pages: plan.pages }) : t("ui.gameMoveOver", { count: plan.over })] : []),
    ...plan.checks.map((c) => t(`ui.gameMoveCheck.${c.code}` as MessageKey, { count: num(c.count) })),
    ...(plan.untied > 0 ? [t("ui.gameMoveUntied", { count: plan.untied })] : []),
    ...(plan.retuned.length > 0 ? [t("ui.gameMoveRetuned", { names: names(plan.retuned) })] : []),
  ]);

  async function apply() {
    if (busy || !plan.ready) return;
    busy = true;
    onstoplisten();
    try {
      // 사본을 열면 곡과 함께 창이 먼저 닫힌다
      if (await onapply(plan, how)) dialog?.close();
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="game-move-title">
<DialogFrame>
{#snippet head()}
  <h2 id="game-move-title">{t("ui.gameMoveTo", { game: gameLabel })}</h2>
{/snippet}
  <p class="muted">{t("ui.gameMoveHelp")}</p>
  <div class="games">
    <label title={t("ui.gameMoveFromHelp")}>
      {t("ui.gameMoveFrom")}
      <select value={fromId} onchange={(e) => setFrom(e.currentTarget.value)}>
        {#each games as g (g.id)}<option value={g.id}>{t(`ui.profileName.${g.id}` as MessageKey)}</option>{/each}
      </select>
    </label>
    <label>
      {t("ui.gameMoveTarget")}
      <select value={toId} onchange={(e) => setTo(e.currentTarget.value)}>
        {#each targets(fromId) as g (g.id)}<option value={g.id}>{t(`ui.profileName.${g.id}` as MessageKey)}</option>{/each}
      </select>
    </label>
  </div>

  <section aria-labelledby="game-move-scores">
    <h3 id="game-move-scores">{t("ui.gameMoveScores")}</h3>
    <div class="slots">
      <div class="slot titles" aria-hidden="true">
        <span>{t("ui.gameMoveScore")}</span>
        <span>{t("ui.gameMoveInstrument")}</span>
        <span>{t("ui.gameMoveWritten")}</span>
        <span class="n">{t("ui.gameMoveSame")}</span>
        <span class="n">{t("ui.gameMoveChanged")}</span>
      </div>
      {#each plan.slots as slot (slot.key)}
        {@const name = slotName(slot)}
        {@const advised = slot.candidates.filter((c) => c.recommended)}
        <div class="slot" role="group" aria-label={name} data-slot={slot.key}>
          <span class="name">{name} <span class="muted small">{t("ui.gameMoveTracks", { count: slot.trackIds.length })}</span></span>
          <span class="cell">
            <span class="cap" aria-hidden="true">{t("ui.gameMoveInstrument")}</span>
            <select
              class:needed={slot.to === undefined}
              aria-label={`${name}: ${t("ui.gameMoveInstrument")}`}
              value={slot.kept ? KEEP_INSTRUMENT : (slot.to ?? "")}
              onchange={(e) => setInstrument(slot, e.currentTarget.value)}
            >
              {#if slot.to === undefined}<option value="">{t("ui.gameMovePick")}</option>{/if}
              {#if !slot.missing}<option value={slot.from}>{instrumentName(slot.from)}</option>{/if}
              <option value={KEEP_INSTRUMENT}>{t("ui.gameMoveKeep")}</option>
              <optgroup label={t("ui.gameMoveAdvised")}>
                {#each advised.filter((c) => c.canonical !== slot.from) as c (c.canonical)}<option value={c.canonical}>{optionText(c, slot)}</option>{/each}
              </optgroup>
              <optgroup label={t("ui.gameMoveOthers")}>
                {#each slot.candidates.filter((c) => !c.recommended && c.canonical !== slot.from) as c (c.canonical)}<option value={c.canonical}>{optionText(c, slot)}</option>{/each}
              </optgroup>
            </select>
          </span>
          <span class="cell">
            <span class="cap" aria-hidden="true">{t("ui.gameMoveWritten")}</span>
            {#if slot.to === undefined || slot.kept || slot.fixed}
              <span class="muted">{slot.to === undefined ? "–" : writtenText(0)}</span>
            {:else}
              <select
                aria-label={`${name}: ${t("ui.gameMoveWritten")}`}
                value={slot.octave}
                onchange={(e) => (onstoplisten(), (octaves = { ...octaves, [slot.key]: Number(e.currentTarget.value) }))}
              >
                {#each OCTAVES as k (k)}<option value={k}>{octaveText(slot, k)}</option>{/each}
              </select>
            {/if}
          </span>
          {#if slot.to !== undefined && !slot.kept}
            <span class="n"><span class="cap">{t("ui.gameMoveSame")}</span> {num(slot.counts.notes - slot.counts.octaves - slot.counts.other)}</span>
            <span class="n" class:warned={slot.counts.octaves > 0}><span class="cap">{t("ui.gameMoveChanged")}</span> {num(slot.counts.octaves)}</span>
          {:else}<span class="n muted">–</span><span class="n muted">–</span>{/if}
        </div>
      {/each}
    </div>
    {#if missing > 0}<p class="msg-warn" role="status">{t("ui.gameMoveMissing", { count: missing })}</p>{/if}
    {#each plan.slots as slot (slot.key)}
      {#if slot.better}
        {@const better = slot.better}
        <div class="msg-warn better">
          <span>{t("ui.gameMoveBetter", { name: slotName(slot), count: num(slot.counts.octaves), better: instrumentName(better.canonical), less: num(better.octaves) })}</span>
          <button class="small" onclick={() => setInstrument(slot, better.canonical)}>{t("ui.gameMoveUse", { name: instrumentName(better.canonical) })}</button>
        </div>
      {/if}
      {#if slot.counts.sounding > 0}<p class="msg-warn">{t("ui.gameMoveSounding", { name: slotName(slot), count: num(slot.counts.sounding) })}</p>{/if}
      {#if slot.counts.other > 0}<p class="msg-warn">{t("ui.gameMoveOther", { name: slotName(slot), count: num(slot.counts.other) })}</p>{/if}
    {/each}
    {#if target.maxChordsPerPlayer < source.maxChordsPerPlayer}
      <label class="check"><input type="checkbox" bind:checked={split} /><span>{t("ui.gameMoveSplit", { max: target.maxChordsPerPlayer })}{#if plan.added > 0}{" "}<span class="muted small">{t("ui.gameMoveAdded", { before: song.players.length, after: song.players.length + plan.added })}</span>{/if}</span></label>
    {/if}
    {#if target.trackCharLimits}
      <label class="check"><input type="checkbox" bind:checked={seats} /><span>{t("ui.gameMoveSeats")} <span class="tag" title={t("ui.gameMoveSeatsHelp")}>{t("ui.pendingTag")}</span></span></label>
    {/if}
  </section>

  {#if !usesTicks(target.length) && plan.lengths && plan.lengths.runs.length > 0}
    <section aria-labelledby="game-move-lengths">
      <h3 id="game-move-lengths">{t("ui.gameMoveLengths")}</h3>
      <p class="muted small">{t("ui.gameMoveLengthsHelp")}</p>
      <TupletRuns {song} plan={plan.lengths} choose={lengths} onchoose={(c) => (onstoplisten(), (lengths = c))} {trackLabel} />
    </section>
  {/if}

  {#if plan.ready}
    <section aria-labelledby="game-move-after">
      <h3 id="game-move-after">{t("ui.gameMoveAfter")}</h3>
      {#if after.length > 0}
        <p class="muted small">{t("ui.gameMoveAfterHelp")}</p>
        <ul class="after">{#each after as line (line)}<li>{line}</li>{/each}</ul>
      {:else}<p class="muted">{t("ui.gameMoveAfterNone")}</p>{/if}
    </section>
  {/if}

  <fieldset>
    <legend>{t("ui.gameMoveKeepSong")}</legend>
    <label class="check">
      <input type="radio" name="game-move-how" value="copy" bind:group={how} />
      <span>
        {t("ui.gameMoveCopy")} <span class="tag good">{t("ui.instrumentKeyAdvice")}</span>
        <span class="muted small sub">{t("ui.gameMoveCopyHelp", { title: copyTitle(target), version: versionName(source) })}</span>
      </span>
    </label>
    <label class="check">
      <input type="radio" name="game-move-how" value="inPlace" bind:group={how} />
      <span>{t("ui.gameMoveInPlace")}<span class="muted small sub">{t("ui.gameMoveInPlaceHelp", { version: versionName(source) })}</span></span>
    </label>
  </fieldset>

{#snippet foot()}
    <button aria-pressed={listening} disabled={!listening && !plan.song} title={t("ui.gameMoveListenHelp", { game: gameShort(gameKind(toId)) })} onclick={() => (listening ? onstoplisten() : plan.song && onlisten(plan.song))}>
      {listening ? `■ ${t("ui.mergeListenStop")}` : `▶ ${t("ui.mergeListen")}`}
    </button>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!plan.ready || busy} onclick={apply}>{t("ui.gameMoveApply")}</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(860px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 var(--space-4);
  }
  h3 {
    margin: 0;
    font-size: inherit;
  }
  p {
    margin: var(--space-2) 0 0;
  }
  section,
  fieldset {
    margin: var(--space-6) 0 0;
  }
  fieldset {
    min-width: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    font-weight: 600;
  }
  .small {
    font-size: var(--size-caption);
  }
  .games {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4) var(--space-6);
    margin-top: var(--space-5);
  }
  .games label {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-width: 0;
  }
  select {
    min-width: 0;
    max-width: 100%;
  }
  .slots {
    margin-top: var(--space-4);
  }
  .slot {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1.5fr) minmax(0, 1.3fr) 6.5em 6.5em;
    align-items: center;
    gap: var(--space-4) var(--space-5);
    padding: var(--space-4) 0;
    border-bottom: 1px solid var(--line-faint);
  }
  .titles {
    align-items: end;
    color: var(--muted);
    font-size: var(--size-caption);
    border-bottom-color: var(--line);
    word-break: keep-all;
  }
  .cell {
    min-width: 0;
  }
  .cell select {
    width: 100%;
  }
  .cap {
    display: none;
  }
  .n {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .warned {
    color: var(--state-stale-text, var(--state-stale));
    font-weight: 600;
  }
  .needed {
    border-color: var(--state-stale-icon);
    background: var(--state-stale-soft);
  }
  .better {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  .better span {
    flex: 1 1 18em;
  }
  .msg-warn {
    margin-top: var(--space-4);
  }
  .check {
    display: flex;
    align-items: baseline;
    gap: var(--space-4);
    margin-top: var(--space-4);
  }
  .sub {
    display: block;
  }
  .after {
    margin: var(--space-4) 0 0;
    padding-left: 1.4em;
  }
  .tag {
    padding: 0 6px;
    border-radius: var(--radius-control);
    border: 1px solid var(--line);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
  .tag.good {
    color: var(--state-live);
  }
  .spacer {
    flex: 1;
  }
  /* 좁은 화면: 표 대신 악보마다 카드 한 장 (시안 6) */
  @media (max-width: 640px) {
    .titles {
      display: none;
    }
    .slot {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
      margin-top: var(--space-4);
      padding: var(--space-5);
      border: 1px solid var(--line);
      border-radius: var(--radius-control);
    }
    .name {
      font-weight: 600;
    }
    .cell {
      display: grid;
      grid-template-columns: 5.5em minmax(0, 1fr);
      align-items: center;
      gap: var(--space-4);
    }
    .cap {
      display: inline;
      color: var(--muted);
      font-size: var(--size-label);
      font-weight: 400;
    }
    .n {
      text-align: left;
    }
    .n.muted {
      display: none;
    }
    .games label {
      flex: 1 1 100%;
      justify-content: space-between;
    }
  }
</style>
