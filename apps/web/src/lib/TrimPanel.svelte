<script lang="ts">
  import { barAt, barBeatAt, toFloat, type Command, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
  import { limitOf, trackLimits, trimSong, trimWeights, widestLimit, type HitLength, type MergeWeight, type TrimLevel, type TrimLevelResult, type TrimProgress, type TrimResult, type TrimWhy } from "@mmlce/mml";
  import { untrack } from "svelte";
  import { barViewNotes, listenBarOf, mergeListenSong, pitchLabel, type MergeListenMode } from "./chordTools";
  import { DropListen } from "./dropListen.svelte";
  import DropListenRow from "./DropListenRow.svelte";
  import FitPane from "./FitPane.svelte";
  import FitPart from "./FitPart.svelte";
  import HitFit from "./HitFit.svelte";
  import { t } from "./i18n.svelte";
  import { trimJob } from "./jobs";
  import MergeBarView from "./MergeBarView.svelte";
  import { MERGE_WEIGHTS } from "./mergeReport";
  import type { FitTab } from "./splitView";
  import { boundLevel, dropCount, droppedNotes, dropsByBar, firstLevel, isShorter, joinCount, trimMarks, type TrimBarGroup, type TrimMarks } from "./trimPlan";

  /**
   * 한 장으로 줄이기 칸 (실험실 fitTrim, 글자 수 맞추기 창의 마지막 칸). 화음 분산을 해도 한도를 넘는 곡에서 음을 덜어 한 장에 맞춘다.
   * 넘친 트랙이 있으면 칸을 열 때 바로 워커에서 계산한다. 끝난 단계부터 보여 주고, 중요도·옵션·지키기를 바꾸면 다시 계산한다.
   * 지킨 음 목록은 이 칸이 사라지면 함께 사라진다 (곡에 저장하지 않는다). 곡은 적용을 눌러야 바뀐다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    colors?: ReadonlyMap<string, string>;
    locked: ReadonlySet<string>;
    /** 트랙마다 게임에 넣는 글자 수. 아직 세는 중이면 undefined */
    chars: ReadonlyMap<string, number> | undefined;
    /** 음을 빼지 않고 나누면 몇 권인지 (나눠 봤으면) */
    books: number | undefined;
    cursor?: Rat | undefined;
    listening: boolean;
    listenAt?: number | undefined;
    onlisten?: ((song: Song, opts: { from?: Rat | undefined; range?: readonly [Rat, Rat] | undefined; keep?: boolean }) => Promise<boolean>) | undefined;
    onstoplisten?: (() => void) | undefined;
    onmarks?: ((marks: TrimMarks | undefined) => void) | undefined;
    onseek: (at: Rat) => void;
    ontab: (tab: FitTab) => void;
    onapply: (command: Command) => void;
  }
  let { song, profile, colors, locked, chars, books, cursor, listening, listenAt, onlisten, onstoplisten, onmarks, onseek, ontab, onapply }: Props = $props();

  const LEVELS = [
    { id: "sound", label: "ui.trimLevelSound", help: "ui.trimLevelSoundHelp" },
    { id: "double", label: "ui.trimLevelDouble", help: "ui.trimLevelDoubleHelp" },
    { id: "inner", label: "ui.trimLevelInner", help: "ui.trimLevelInnerHelp" },
  ] as const satisfies readonly { id: TrimLevel; label: string; help: string }[];
  const WEIGHT_LABEL = { guard: "ui.mergeWeightGuard", high: "ui.mergeWeightHigh", normal: "ui.mergeWeightNormal", low: "ui.mergeWeightLow" } as const satisfies Record<MergeWeight, string>;
  const WHY_LABEL = { double: "ui.mergeReasonDoubled", inner: "ui.mergeReasonMiddle", high: "ui.trimReasonHigh", low: "ui.trimReasonLow", join: "ui.trimReasonJoin", hit: "ui.trimReasonHit" } as const satisfies Record<TrimWhy, string>;
  /** 빠지는 음 목록에서 한 번에 보이는 마디 수 */
  const PAGE = 20;

  const limits = $derived(trackLimits(song, profile));
  const limitFor = (id: string) => limitOf(limits, id, profile);
  const over = $derived(chars ? song.tracks.filter((tr) => (chars.get(tr.id) ?? 0) > limitFor(tr.id)) : []);
  const name = (id: string) => song.tracks.find((tr) => tr.id === id)?.name ?? "";
  const color = (id: string) => colors?.get(id) ?? song.tracks.find((tr) => tr.id === id)?.color ?? "var(--muted)";

  // 칸은 곡마다 새로 만들어진다 (FitDialog의 key)
  // svelte-ignore state_referenced_locally
  let weights = $state<Record<string, MergeWeight>>(trimWeights(song));
  let outer = $state(false);
  let moreRest = $state(false);
  let longer = $state<HitLength>("none");
  let keepHits = $state.raw<ReadonlySet<string>>(new Set());
  let keep = $state.raw<ReadonlySet<string>>(new Set());

  // ── 계산 ──
  const job = trimJob();
  /** 넘친 트랙이 있어 계산할 것이 있는지 */
  const needed = $derived(over.length > 0);
  let progress = $state.raw<TrimProgress | undefined>(undefined);
  let busy = $state(false);
  let ended = $state<"stopped" | "failed" | undefined>(undefined);
  let result = $state.raw<TrimResult | undefined>(undefined);
  let levels = $state.raw<readonly TrimLevelResult[]>([]);
  let picked = $state<TrimLevel | undefined>(undefined);
  /** 직접 선택한 단계는 다시 계산해도 그대로 둔다 */
  let byHand = false;
  let shownBars = $state(PAGE);

  function show(found: readonly TrimLevelResult[]) {
    if (found.length !== levels.length) levels = [...levels, ...found.slice(levels.length).map((l) => boundLevel(song, l))];
    if (!byHand || !levels.some((l) => l.level === picked)) picked = firstLevel(levels) ?? picked;
  }
  $effect(() => {
    if (!needed) return;
    const request = { song, profile, locked: [...locked], weights: $state.snapshot(weights), keep: [...keep], outer, moreRest, longer, keepHits: [...keepHits] };
    let live = true;
    untrack(() => {
      levels = [];
      result = undefined;
      progress = undefined;
      ended = undefined;
      shownBars = PAGE;
      busy = true;
    });
    void job
      .run(request, (p) => {
        if (!live) return;
        progress = p;
        show(p.levels);
      })
      .then((found) => {
        if (!live || !busy) return;
        busy = false;
        if (!found) return void (ended = "failed");
        result = found;
        show(found.levels);
      });
    return () => {
      live = false;
      job.cancel();
    };
  });
  $effect(() => () => job.dispose());
  function stop() {
    busy = false;
    ended = "stopped";
    job.cancel();
  }
  /** 단계 셋을 같은 폭으로 센 진행률 */
  const percent = $derived.by(() => {
    if (!progress) return undefined;
    const part = progress.need > 0 ? Math.min(1, Math.max(0, progress.cut / progress.need)) : 0;
    return Math.min(99, Math.floor(((Math.min(progress.levels.length, LEVELS.length - 1) + part) / LEVELS.length) * 100));
  });

  const level = $derived(levels.find((l) => l.level === picked));
  const drops = $derived(level ? dropCount(level) : 0);
  const groups = $derived<readonly TrimBarGroup[]>(level ? dropsByBar(level, (n) => barAt(song.timeSig, n.start)) : []);
  /** 바뀐 트랙의 글자 수 */
  const changedChars = $derived(level?.chars.filter((c) => c.before !== c.after) ?? []);

  function keepNotes(notes: readonly Note[]) {
    keep = new Set([...keep, ...notes.map((n) => n.id)]);
  }
  /** 많이 빠지는 마디의 음을 모두 지킨다 (그 연주자의 음) */
  function keepBar(group: TrimBarGroup) {
    const players = new Set(group.heavy.map((h) => h.playerId));
    keepNotes(song.tracks.filter((tr) => players.has(tr.playerId)).flatMap((tr) => tr.notes.filter((n) => barAt(song.timeSig, n.start) === group.bar)));
  }
  function place(at: Rat): string {
    const b = barBeatAt(song.timeSig, at);
    return t("ui.checkPlace", { bar: b.bar, beat: b.beat });
  }

  // ── 들어 보기 ──
  const gone = $derived(level ? droppedNotes(level) : []);
  const touched = $derived(level ? [...gone.map((d) => d.note), ...level.trimmed.flatMap((c) => c.notes)] : []);
  const after = $derived(level?.song);
  const canListen = $derived(!!onlisten && !!level && touched.length > 0);
  /** 병합 창의 듣기와 마디 그림이 쓰는 모양 */
  const heard = $derived({ song: after ?? song, dropped: gone, moves: [] });
  const everyTrack = $derived(song.tracks.map((tr) => tr.id));
  const make = (mode: MergeListenMode) => (mode === "after" && !after ? undefined : mergeListenSong(song, heard, everyTrack, mode, false, profile));
  const ear = new DropListen(() => ({ song, can: canListen, notes: gone.length > 0 ? gone.map((d) => d.note) : touched, cursor, listening, make, onlisten, onstop: onstoplisten }));
  const silent = $derived(gone.length > 0 && gone.every((d) => d.note.vol <= 0));
  const barView = $derived(level && ear.shownBar !== undefined && ear.bars[ear.shownBar] ? barViewNotes(song, heard, everyTrack.filter((id) => song.tracks.some((tr) => tr.id === id && !tr.mute)), ear.bars[ear.shownBar]!) : undefined);
  const barHead = $derived.by(() => {
    const b = ear.shownBar !== undefined ? ear.bars[ear.shownBar] : undefined;
    if (!b || !ear.barListening || ear.barIndex !== ear.shownBar || listenAt === undefined) return undefined;
    const from = toFloat(b.from);
    const length = toFloat(b.to) - from;
    return length > 0 ? Math.min(1, Math.max(0, (listenAt - from) / length)) : undefined;
  });
  // 결과나 단계가 바뀌면 옛 소리를 멈춘다. 칸이 사라질 때도 멈춘다
  $effect(() => {
    void level;
    untrack(() => ear.reset());
  });
  $effect(() => () => untrack(() => onstoplisten?.()));
  // 세 보기에 빠지는 음, 길이가 바뀌는 음, 많이 빠지는 마디를 표시하게 알린다
  $effect(() => {
    const marks = level ? trimMarks(song, level) : undefined;
    untrack(() => onmarks?.(marks));
  });
  $effect(() => () => untrack(() => onmarks?.(undefined)));

  function apply() {
    if (!after || busy) return;
    onapply(trimSong(song, after, t("ui.fitTrim")));
  }
  const listNames = (ids: readonly string[]) => ids.map(name).join(", ");
</script>

<section class="trim" aria-label={t("ui.fitTrim")}>
<FitPane>
  <p class="muted">{t("ui.trimAbout")}</p>
  {#if !chars}
    <p class="muted" role="status">{t("ui.fitCounting")}</p>
  {:else if over.length === 0}
    <p>{t("ui.trimAllIn", { limit: widestLimit(profile) })}</p>
  {:else}
    <p class="muted">{t("ui.trimIntro", { limit: widestLimit(profile) })}</p>
      <FitPart kind="choose">
      {#if levels.length > 0 || busy}
        <div class="levels" role="radiogroup" aria-label={t("ui.trimLevel")}>
          {#each LEVELS as l (l.id)}
            {@const done = levels.find((x) => x.level === l.id)}
            <label class="level" class:on={picked === l.id && !!done} class:off={!done}>
              <span class="name">
                <input
                  type="radio"
                  name="trim-level"
                  checked={picked === l.id && !!done}
                  disabled={!done}
                  onchange={() => {
                    byHand = true;
                    picked = l.id;
                    shownBars = PAGE;
                  }}
                />
                <strong>{t(l.label)}</strong>
              </span>
              <span class="muted small">{t(l.help)}</span>
              {#if done}
                <span class="stat">{dropCount(done) > 0 ? t("ui.mergeTargetDrop", { count: dropCount(done) }) : t("ui.mergeTargetNoDrop")}</span>
                <span class="stat" class:warn={!done.fits}>{done.fits ? t("ui.trimFits") : t("ui.trimLeft", { left: done.left })}</span>
              {:else}
                <span class="stat muted">{t(busy ? "ui.trimWaiting" : "ui.trimNotDone")}</span>
              {/if}
            </label>
          {/each}
        </div>
      {/if}

      <table class="weights">
        <thead><tr><th>{t("ui.previewTrack")}</th><th>{t("ui.mergeWeight")}</th></tr></thead>
        <tbody>
          {#each over as tr (tr.id)}
            {@const now = changedChars.find((c) => c.trackId === tr.id)}
            <tr>
              <td>
                <span class="dot" style:background={color(tr.id)}></span>
                {tr.name}
                <span class="muted count">{chars.get(tr.id)}{#if now}{" → "}{now.after}{/if} / {limitFor(tr.id)}</span>
              </td>
              <td>
                <select value={weights[tr.id] ?? "normal"} disabled={locked.has(tr.id)} aria-label={`${tr.name} ${t("ui.mergeWeight")}`} onchange={(e) => (weights[tr.id] = e.currentTarget.value as MergeWeight)}>
                  {#each MERGE_WEIGHTS as w (w)}<option value={w}>{t(WEIGHT_LABEL[w])}</option>{/each}
                </select>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="muted small">{t("ui.trimWeightHelp")}</p>
      <label class="outer">
        <input type="checkbox" bind:checked={moreRest} />
        {t("ui.trimMoreRest")}
        <span class="muted small">{t("ui.trimMoreRestHelp")}</span>
      </label>
      {#if (result?.percussion?.length ?? 0) > 0 || longer !== "none"}
        <div role="group" aria-label={t("ui.fitPlanPerc")}>
          <h3>{t("ui.fitPlanPerc")}</h3>
          <HitFit
            {longer}
            onlonger={(l) => (longer = l)}
            lengths={result?.percussion ?? []}
            hits={level?.hits ?? []}
            onkeep={(key, on) => {
              const next = new Set(keepHits);
              if (on) next.add(key);
              else next.delete(key);
              keepHits = next;
            }}
            {name}
          />
        </div>
      {/if}
      <label class="outer">
        <input type="checkbox" bind:checked={outer} />
        {t("ui.trimOuter")}
        <span class="muted small">
          {t("ui.trimOuterHelp")}
          {#if !outer && result?.outer}
            {t(result.outer.fits ? "ui.trimOuterFits" : "ui.trimOuterOver", { high: result.outer.high, low: result.outer.low, left: result.outer.left })}
          {/if}
        </span>
      </label>
      {#if result && result.made > 0}<p class="muted small">{t("ui.trimMade", { count: result.made })}</p>{/if}
      {#if keep.size > 0}
        <p class="small">{t("ui.trimKept", { count: keep.size })} <button class="small" onclick={() => (keep = new Set())}>{t("ui.trimKeptClear")}</button></p>
      {/if}

      </FitPart>
      <FitPart kind="result">
      {#if result?.status === "spread"}
        <p>{t("ui.trimSpreadOnly")} <button class="small" onclick={() => ontab("spread")}>{t("ui.distribute")}</button></p>
      {:else if result?.status === "stuck"}
        {@const guarded = result.stuck.filter((id) => locked.has(id) || weights[id] === "guard")}
        {@const text = result.stuck.filter((id) => !guarded.includes(id))}
        {#if guarded.length > 0}<p class="msg-warn">{t("ui.trimStuckGuard", { list: listNames(guarded) })}</p>{/if}
        {#if text.length > 0}<p class="msg-warn">{t("ui.trimStuckText", { list: listNames(text) })}</p>{/if}
      {/if}
      {#if level}
        <div class="cards">
          <div class="card">
            <strong>{books !== undefined && books > 1 ? t("ui.trimKeepAll", { books }) : t("ui.trimKeepAllMany")}</strong>
            <span class="muted">{t("ui.trimKeepAllHelp")}</span>
            <button class="small" onclick={() => ontab("split")}>{t("ui.split")}</button>
          </div>
          <div class="card" class:on={level.fits}>
            {#if level.fits}
              <strong>{drops > 0 ? t("ui.trimOne", { count: drops }) : t("ui.trimOneNone")}</strong>
            {:else}
              <strong class="msg-warn">{t("ui.trimNoFit")}</strong>
              <span class="muted">{level.level === "inner" ? t("ui.trimNoFitHelp", { left: level.left }) : t("ui.trimLeft", { left: level.left })}</span>
            {/if}
            {#if joinCount(level) > 0}<span class="muted">{t("ui.trimJoined", { count: joinCount(level) })}</span>{/if}
            {#if level.trimmed.length > 0}<span class="muted">{t("ui.trimTouched", { count: level.trimmed.length })}</span>{/if}
            {#if result && result.spread > 0}<span class="muted">{t("ui.trimSpread", { count: result.spread })}</span>{/if}
          </div>
        </div>
      {/if}
      {#if !level && (!result || result.status === "fits")}<p class="muted">{t(busy ? "ui.trimWaiting" : "ui.trimNotDone")}</p>{/if}
      </FitPart>

      {#if level}
        {#if canListen}
          <DropListenRow
            {ear}
            modes={[
              { id: "before", label: "ui.trimBefore" },
              { id: "after", label: "ui.trimAfter", disabled: !after },
              { id: "dropped", label: "ui.mergeListenDropped", disabled: gone.length === 0 },
            ]}
            {listening}
            {silent}
          >
            {#if barView && ear.shownBar !== undefined}
              <MergeBarView view={barView} title={t("ui.mergeListenBar", { bar: ear.barLabel(ear.shownBar), n: ear.shownBar + 1, count: ear.bars.length })} mode={ear.mode} head={barHead} {color} onpick={(note) => onseek(note.start)} />
            {/if}
          </DropListenRow>
        {/if}

        {#if groups.length > 0 || level.trimmed.length > 0}
        <FitPart kind="detail">
        {#if groups.length > 0}
          <h3>{t("ui.trimList")}</h3>
          <ul class="bars">
            {#each groups.slice(0, shownBars) as g (g.bar)}
              {@const at = canListen ? listenBarOf(ear.bars, song, g.drops[0]!.notes[0]!) : -1}
              {@const here = ear.barListening && at >= 0 && at === ear.barIndex}
              <li class:here>
                <div class="bar-head" class:warn={g.heavy.length > 0}>
                  {#if at >= 0}
                    <button class="small play" aria-pressed={here} title={t("ui.mergeListenThisBar")} aria-label={`${t("ui.trimBar", { bar: g.bar })} ${t("ui.mergeListenThisBar")}`} onclick={() => ear.listenBar(at)}>{here ? "■" : "▶"}</button>
                  {/if}
                  <strong>{t("ui.trimBar", { bar: g.bar })}</strong>
                  {#if g.heavy.length > 0}
                    <span>{t("ui.trimHeavy", { notes: g.heavy.reduce((n, h) => n + h.notes, 0), lost: g.heavy.reduce((n, h) => n + h.lost, 0) })}</span>
                    <button class="small" onclick={() => keepBar(g)}>{t("ui.trimKeepBar")}</button>
                  {/if}
                </div>
                <ul>
                  {#each g.drops as d (d.notes[0]!.id)}
                    {@const head = d.notes[0]!}
                    <li class="drop">
                      <button class="small link" onclick={() => onseek(head.start)}>{place(head.start)}</button>
                      <span class="what"><span class="dot" style:background={color(d.trackId)}></span> {name(d.trackId)} · {pitchLabel(head.pitch)} <span class="muted">v{head.vol} · {t(WHY_LABEL[d.why])}</span></span>
                      <button class="small" aria-label={`${place(head.start)} ${pitchLabel(head.pitch)} ${t("ui.trimKeep")}`} onclick={() => keepNotes(d.notes)}>{t("ui.trimKeep")}</button>
                    </li>
                  {/each}
                </ul>
              </li>
            {/each}
          </ul>
          {#if groups.length > shownBars}
            <button class="small more" onclick={() => (shownBars += PAGE)}>{t("ui.trimMore", { count: Math.min(PAGE, groups.length - shownBars) })}</button>
          {/if}
        {/if}
        {#if level.trimmed.length > 0}
          <details>
            <summary>{t("ui.trimTouchedList", { count: level.trimmed.length })}</summary>
            <ul class="touched">
              {#each level.trimmed as c (c.notes[0]!.id)}
                {@const head = c.notes[0]!}
                <li>
                  <button class="small link" onclick={() => onseek(head.start)}>{place(head.start)}</button>
                  <span class="dot" style:background={color(c.trackId)}></span>
                  {name(c.trackId)} · {pitchLabel(head.pitch)}
                  <span class="muted">
                    {#if c.vol !== undefined}v{head.vol} → v{c.vol}{:else}v{head.vol}{/if}
                    {#if c.end}{" · "}{t(isShorter(c) ? "ui.trimShorter" : "ui.trimLonger")}{/if}
                  </span>
                </li>
              {/each}
            </ul>
          </details>
        {/if}
        </FitPart>
        {/if}
      {/if}
  {/if}

  {#snippet note()}
    {#if needed}
      {#if busy}
        <progress max="100" value={percent ?? 0} aria-label={t("ui.fitTrim")}></progress>
        <span>{percent === undefined ? t("ui.trimBusyFirst") : t("ui.trimBusy", { percent })}</span>
        <button class="small" onclick={stop}>{t("ui.mergeTargetStop")}</button>
      {:else if ended}
        <span class:msg-error={ended === "failed"}>{t(ended === "failed" ? "ui.trimFailed" : "ui.trimStopped")}</span>
        <button
          class="small"
          onclick={() => {
            // 같은 조건으로 다시 계산한다
            keep = new Set(keep);
          }}>{t("ui.fitPlanAgain")}</button>
      {:else if level?.fits}
        <span class:lost={drops > 0}>{drops > 0 ? t("ui.trimOne", { count: drops }) : t("ui.trimOneNone")}</span>
      {:else}
        <span class="muted">{t("ui.fitNothing")}</span>
      {/if}
    {:else if chars}
      <span class="muted">{t("ui.fitPlanSame")}</span>
    {/if}
  {/snippet}
  {#snippet action()}
    <button class="primary" disabled={busy || !after} onclick={apply}>{drops > 0 && after ? t("ui.trimApply", { count: drops }) : t("ui.apply")}</button>
  {/snippet}
</FitPane>
</section>

<style>
  .trim {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  p,
  h3 {
    margin: 0;
  }
  .bar-head,
  .name,
  .drop {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }
  .levels {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .card,
  .level {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
    min-width: 0;
    padding: var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--panel);
  }
  .card > strong {
    font-size: var(--size-title);
  }
  .level {
    cursor: pointer;
  }
  .level.off {
    cursor: default;
  }
  .card.on,
  .level.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, var(--panel));
  }
  .name input {
    margin: 0;
  }
  .stat,
  .count {
    font-variant-numeric: tabular-nums;
  }
  .warn {
    color: var(--danger);
  }
  .small {
    font-size: var(--size-label);
  }
  .weights {
    border-collapse: collapse;
    width: 100%;
  }
  .weights th,
  .weights td {
    padding: 3px 6px;
    border-bottom: 1px solid var(--line);
    text-align: left;
  }
  .weights th:last-child,
  .weights td:last-child {
    text-align: right;
    width: 8em;
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    vertical-align: middle;
  }
  .outer {
    display: block;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .bars {
    max-height: 40dvh;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  .bars > li {
    padding: 4px 10px;
  }
  .bars > li + li {
    border-top: 1px solid var(--line);
  }
  .bars > li.here {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }
  .drop {
    flex-wrap: nowrap;
    padding: 1px 0;
  }
  .what {
    flex: 1;
    min-width: 0;
  }
  .play {
    min-width: 2em;
  }
  .link {
    white-space: nowrap;
  }
  .more {
    align-self: flex-start;
  }
  .touched {
    max-height: 160px;
    overflow-y: auto;
    font-variant-numeric: tabular-nums;
  }
  .lost {
    font-weight: 600;
  }
  @media (max-width: 520px) {
    .cards,
    .levels {
      grid-template-columns: 1fr;
    }
  }
</style>
