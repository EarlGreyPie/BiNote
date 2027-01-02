<script lang="ts">
  import { type Command, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { autoSpreadSpans, brokenByMerge, findSpreadSpans, movedToBack, limitOf, trackLimits, widestLimit, spansOverlap, spreadCandidates, spreadResult, spreadRoom, spreadSong, withSpreadTrack, type SpreadResult, type SpreadSpan } from "@mmlce/mml";
  import { untrack } from "svelte";
  import { t } from "./i18n.svelte";
  import { previewRows } from "./output";
  import { nextTrackName } from "./trackName";
  import FitPane from "./FitPane.svelte";
  import FitPart from "./FitPart.svelte";
  import SlotSwapNote from "./SlotSwapNote.svelte";
  import { defaultSpreadSource, gameCharsOf, songEnd, spanX } from "./chordTools";

  /**
   * 화음 분산 창 (곡 메뉴, MML로 내보내기 창의 [화음 분산…]). 글자 수가 넘치는 트랙에서 다른 트랙으로 마디 구간째 음을 옮긴다.
   * 받을 트랙을 고르면 "빈 곳 찾기"가 옮길 수 있는 구간을 늘어놓고, 사용자가 구간을 체크하거나 "넘친 만큼 고르기"로 고른다.
   * 악보에 빈 자리가 있으면 맨 위 "빈 트랙을 더해 나누기"가 받을 빈 트랙을 더하고 구간까지 고른다. 더한 트랙은 적용하기 전에는
   * 이 창에만 있어서(work), 닫으면 남지 않고 적용은 실행 취소 한 칸이다.
   * 체크를 바꿀 때마다 적용한 결과(글자 수 전후)를 다시 계산해 보여 준다. 음은 빼지 않는다 (자리만 바꾼다)
   */
  interface Props {
    /** 화면 트랙 색 (트랙 목록·롤과 같은 색). 없는 트랙은 저장된 색 */
    colors?: ReadonlyMap<string, string>;
    song: Song;
    profile: GameProfile;
    locked: ReadonlySet<string>;
    /** 처음 고를 보내는 트랙 (MML로 내보내기 창에서 연 경우 그 줄의 넘치는 트랙) */
    initialSource?: string | undefined;
    /** 트랙 이름 앞에 붙일 악보 이름 */
    where: (trackId: string) => string;
    onseek: (at: Rat) => void;
    onsplit: () => void;
    /** 한 장으로 줄이기 칸으로 (실험실 fitTrim. 없으면 링크를 두지 않는다) */
    ontrim?: (() => void) | undefined;
    onapply: (command: Command) => void;
    onclose: () => void;
    /** 글자 수 맞추기 창의 한 칸으로 넣는다: 따로 창을 띄우지 않고, 적용해도 닫지 않는다 (취소 단추 없음) */
    embedded?: boolean;
  }

  let { song, colors, profile, locked, initialSource, where, onseek, onsplit, ontrim, onapply, onclose, embedded = false }: Props = $props();

  let dialog: HTMLElement;
  /** 창을 닫는다 (글자 수 맞추기 창 안이면 닫지 않는다: 곡이 바뀌면 그 창이 이 칸을 새로 만든다) */
  function finish() {
    if (!embedded) (dialog as HTMLDialogElement).close();
  }
  // svelte-ignore state_referenced_locally
  let source = $state(defaultSpreadSource(song, (id) => limitOf(trackLimits(song, profile), id, profile), locked, initialSource, gameCharsOf(song, profile)) ?? "");
  /** 이 창에서 더한 빈 받을 트랙 수. 적용할 때 분산과 함께 곡에 넣는다 */
  let added = $state(0);
  function withBlanks(base: Song, sourceId: string, count: number): Song {
    let next = base;
    const player = base.tracks.find((tr) => tr.id === sourceId)?.playerId;
    for (let k = 0; k < count && player !== undefined; k++) next = withSpreadTrack(next, sourceId, nextTrackName(next, player, undefined, (n) => t("ui.newTrackName", { n })));
    return next;
  }
  /** 이 창이 다루는 곡: 곡 + 더한 빈 트랙 */
  const work = $derived(added > 0 ? withBlanks(song, source, added) : song);
  /** 트랙마다 자리 글자 수 한도 (자리마다 다를 수 있다) */
  const limits = $derived(trackLimits(work, profile));
  const limitFor = (id: string) => limitOf(limits, id, profile);
  /**
   * 트랙 글자 수는 게임 글자 수 (가장 짧게 다시 쓴 글, 창 위 막대와 같은 수)로 본다. 분산은 옮긴 트랙을 가장 짧게 다시 쓰므로
   * 원문 글자 수로 넘침을 보면, 원문만 길고 게임에서는 한도 안인 트랙을 넘친다고 하고 자동 고르기는 아무것도 못 고른다
   */
  const chars = $derived(gameCharsOf(work, profile));
  /** 보내는 트랙 자리의 글자 수 한도 */
  const limit = $derived(limitFor(source));
  const candidates = $derived(source ? spreadCandidates(work, profile, source, locked) : []);
  /** 보내는 트랙의 악보에 빈 트랙을 더할 자리가 있나 */
  const room = $derived(source ? spreadRoom(work, profile, source) : false);
  /** 받을 트랙 (처음엔 받을 수 있는 트랙 모두) */
  let targets = $state<string[]>([]);
  /** 이미 본 받을 수 있는 트랙 (새로 생긴 트랙만 저절로 체크한다) */
  const known = new Set<string>();
  $effect(() => {
    // 보내는 트랙을 바꾸거나 트랙을 더하면 받을 수 있는 트랙을 새로 고른다 (더한 트랙은 체크해 둔다)
    const open = candidates.filter((c) => !c.block).map((c) => c.trackId);
    untrack(() => {
      const kept = targets.filter((id) => open.includes(id));
      targets = kept.length > 0 ? [...kept, ...open.filter((id) => !known.has(id))] : open;
      for (const id of open) known.add(id);
    });
  });
  const spans = $derived(source ? findSpreadSpans(work, source, targets) : []);
  /** 체크한 구간 id */
  let picked = $state<string[]>([]);
  const pickedSpans = $derived(spans.filter((s) => picked.includes(s.id)));
  $effect(() => {
    // 구간 목록이 바뀌면 없어진 구간 체크는 지운다
    const ids = new Set(spans.map((s) => s.id));
    untrack(() => {
      if (picked.some((id) => !ids.has(id))) picked = picked.filter((id) => ids.has(id));
    });
  });

  const name = (id: string) => work.tracks.find((tr) => tr.id === id)?.name ?? "";
  const color = (id: string) => colors?.get(id) ?? work.tracks.find((tr) => tr.id === id)?.color ?? "var(--muted)";
  const blockText = { locked: "ui.spreadBlockLocked", score: "ui.spreadBlockScore", sound: "ui.spreadBlockSound" } as const;

  /** 적용한 결과 (체크를 바꾸면 잠깐 뒤에 다시 센다: 출력기로 모든 트랙을 다시 써 봐야 해서 느리다) */
  let result = $state.raw<SpreadResult | undefined>(undefined);
  let busy = $state(false);
  /** 자리 맞추기 (자리마다 한도가 다른 게임만) */
  let slots = $state(true);
  $effect(() => {
    const fit = slots;
    const chosen = pickedSpans;
    const from = source;
    const base = work;
    if (chosen.length === 0 || !from) {
      result = undefined;
      busy = false;
      return;
    }
    busy = true;
    const timer = setTimeout(() => {
      result = spreadResult(base, profile, from, chosen, locked, fit);
      busy = false;
    }, 120);
    return () => clearTimeout(timer);
  });
  const rows = $derived(result && result.moved > 0 ? previewRows(work, result.song, profile, (s) => (s === work ? chars : gameCharsOf(s, profile))) : []);
  const sourceChars = $derived(source ? chars(source) : 0);
  /** 앞자리에서 혼자 치면 들리지 않는 트랙으로 간 음 수 */
  const toBack = $derived(result && result.moved > 0 ? movedToBack(work, result.song, profile) : { count: 0, seat: 0 });
  /** 옮기면 원래대로 되돌리기와 다시 고치기를 못 하게 되는 만든 기록 수 */
  const broken = $derived(result && result.moved > 0 ? brokenByMerge(work, result.song) : 0);
  /** 고른 구간을 옮긴 뒤 보내는 트랙이 아직 넘치나 */
  const sourceOver = $derived((rows.find((r) => r.trackId === source)?.after ?? sourceChars) > limit);
  const stillOver = $derived(result && result.moved > 0 ? rows.filter((r) => r.after > r.limit).length : sourceChars > limit ? 1 : 0);

  let picking = $state(false);
  /** 자동 고르기가 더 고르지 못했다 (받을 트랙에 여유가 없음). 고르기를 바꾸면 지운다 */
  let autoNone = $state(false);
  function autoPick() {
    if (!source || picking) return;
    picking = true;
    autoNone = false;
    // 계산이 길 수 있어 "고르는 중"을 먼저 그린 뒤 고른다
    setTimeout(() => {
      const before = pickedSpans.length;
      const chosen = autoSpreadSpans(work, profile, source, spans, locked, pickedSpans);
      picked = chosen.map((s) => s.id);
      autoNone = chosen.length === before;
      picking = false;
    }, 20);
  }

  /** 빈 트랙을 더해 나누어 봤는데도 넘친다 (마디선을 걸치는 음이 많은 곡 등). 고르기를 바꾸면 지운다 */
  let blankShort = $state(false);
  /** "빈 트랙을 더해 나누기"를 보일 때. 악보책 나누기는 이 길이 없을 때만 권한다 */
  const offerBlank = $derived(sourceOver && room && !blankShort);
  /** 빈 트랙 더하기 + 자동으로 선택. 하나로 모자라면 자리가 있는 만큼 더하고, 더 줄지 않으면 멈춘다. 적용은 직접 누른다 */
  function spreadToBlank() {
    if (!source || picking) return;
    picking = true;
    autoNone = false;
    setTimeout(() => {
      const from = source;
      let best: { count: number; chars: number; targets: string[]; spans: string[] } | undefined;
      for (let count = added + 1; ; count++) {
        const base = withBlanks(song, from, count - 1);
        if (!spreadRoom(base, profile, from)) break;
        const next = withBlanks(song, from, count);
        const blanks = next.tracks.filter((tr) => !work.tracks.some((o) => o.id === tr.id)).map((tr) => tr.id);
        const receive = [...targets, ...blanks];
        const chosen = autoSpreadSpans(next, profile, from, findSpreadSpans(next, from, receive), locked);
        const after = spreadResult(next, profile, from, chosen, locked, slots);
        const left = gameCharsOf(after.song, profile)(from);
        if (after.moved === 0 || (best && left >= best.chars)) break;
        best = { count, chars: left, targets: receive, spans: chosen.map((s) => s.id) };
        if (left <= limitOf(trackLimits(after.song, profile), from, profile)) break;
      }
      if (best) {
        added = best.count;
        targets = best.targets;
        for (const id of best.targets) known.add(id);
        picked = best.spans;
      }
      blankShort = !best || best.chars > limit;
      autoNone = !best;
      picking = false;
    }, 20);
  }

  /** 고르기를 모두 지운다 (받을 트랙을 바꿀 때도) */
  function unpick() {
    picked = [];
    autoNone = false;
    blankShort = false;
  }
  /** 보내는 트랙을 바꾸면 더한 빈 트랙도 치운다 (그 트랙의 악보와 소리에 맞춰 더한 것이라) */
  function changeSource() {
    added = 0;
    unpick();
  }

  function toggle(span: SpreadSpan, on: boolean) {
    autoNone = false;
    picked = on ? [...picked, span.id] : picked.filter((id) => id !== span.id);
  }
  /** 옮겨도 넘치는 트랙이 남아 악보책 나누기를 권할 때 */
  const showOver = $derived(!busy && !picking && stillOver > 0 && (!room || blankShort));
  /** 이미 고른 다른 구간과 시간이 겹치면 고를 수 없다 */
  const clash = (span: SpreadSpan) => pickedSpans.some((p) => p.id !== span.id && spansOverlap(p, span));

  const end = $derived(songEnd(song));

  $effect(() => {
    if (!embedded) (dialog as HTMLDialogElement).showModal();
  });

  function apply() {
    if (!result || result.moved === 0 || busy) return;
    const from = source;
    const count = added;
    onapply(spreadSong(profile, from, pickedSpans, locked, t("ui.distribute"), slots, (base) => withBlanks(base, from, count)));
    finish();
  }
</script>

<svelte:element this={embedded ? "div" : "dialog"} bind:this={dialog} class:embedded {...embedded ? {} : { onclose }}>
<FitPane framed={embedded}>
  {#if !embedded}<h2>{t("ui.distribute")}</h2>{/if}
  <p class="muted">{t("ui.spreadIntro")}</p>

  <FitPart kind="choose">
  <label class="row">
    {t("ui.spreadSource")}
    <select bind:value={source} onchange={changeSource}>
      {#each song.tracks.filter((tr) => !locked.has(tr.id)) as tr (tr.id)}
        {@const count = chars(tr.id)}
        <option value={tr.id}>{where(tr.id)} {tr.name} · {t("ui.spreadChars", { count })}{count > limitFor(tr.id) ? " ⚠" : ""}</option>
      {/each}
    </select>
  </label>

  {#if offerBlank}
    <div class="blank-offer">
      <p>{t("ui.spreadBlankOffer")}</p>
      <button disabled={picking} onclick={spreadToBlank}>{picking ? t("ui.spreadPicking") : t("ui.spreadToBlank")}</button>
    </div>
  {/if}

  <fieldset>
    <legend>{t("ui.spreadTargets")}</legend>
    {#if candidates.length === 0}
      <p class="muted">{t("ui.spreadNoTargets")}</p>
    {/if}
    {#each candidates as c (c.trackId)}
      <label class:off={!!c.block} title={c.block ? t(blockText[c.block]) : ""}>
        <input type="checkbox" value={c.trackId} bind:group={targets} disabled={!!c.block} onchange={unpick} />
        <span class="dot" style:background={color(c.trackId)}></span>
        {name(c.trackId)} <span class="muted">· {t("ui.spreadChars", { count: chars(c.trackId) })}</span>
        {#if c.block}<span class="muted">({t(blockText[c.block])})</span>{/if}
      </label>
    {/each}
    {#if source}
      <div class="row">
        <!-- 악보가 꽉 차면 더한 트랙은 다음 악보로 가서 받을 수 없다 -->
        {#if room}
          <button class="small" onclick={() => (added += 1)}>{t("ui.spreadAddTrack")}</button>
        {:else}
          <span class="muted small">{t("ui.previewAddTrackNewScore")}</span>
        {/if}
      </div>
    {/if}
  </fieldset>

  <!-- 옮길 곳이 없어도 빈 트랙을 더하면 되면 "없습니다"라고 하지 않는다 (위의 단추가 그 길이다) -->
  {#if spans.length > 0 || !offerBlank}
  <fieldset>
    <legend>{t("ui.spreadFind")} <span class="muted">({spans.length})</span></legend>
    {#if spans.length === 0}
      <p class="muted">{t("ui.spreadNoSpans")}</p>
    {:else}
      <svg class="strip" viewBox="0 0 1000 {12 * (targets.length + 1) + 4}" preserveAspectRatio="none" role="img" aria-label={t("ui.spreadFind")}>
        <rect x="0" y="2" width="1000" height="10" class="lane" />
        {#each targets as id, k (id)}
          <rect x="0" y={14 + 12 * k} width="1000" height="10" class="lane" />
        {/each}
        {#each spans as s (s.id)}
          {@const k = targets.indexOf(s.targetId)}
          {@const x = spanX(s.from, end) * 1000}
          {@const w = Math.max(2, (spanX(s.to, end) - spanX(s.from, end)) * 1000)}
          <rect {x} y={14 + 12 * k} width={w} height="10" fill={color(s.targetId)} opacity={picked.includes(s.id) ? 0.95 : 0.25} />
          {#if picked.includes(s.id)}<rect {x} y="2" width={w} height="10" fill={color(source)} opacity="0.9" />{/if}
        {/each}
      </svg>
      <div class="row">
        <button class="small" disabled={picking || sourceChars <= limit} onclick={autoPick}>{picking ? t("ui.spreadPicking") : t("ui.spreadAuto")}</button>
        <button class="small" disabled={picked.length === 0} onclick={unpick}>{t("ui.spreadClear")}</button>
      </div>
      {#if sourceChars <= limit}
        <p class="muted small">{t("ui.spreadAutoFits", { limit })}</p>
      {:else if autoNone}
        <p class="msg-warn small" role="status">{t("ui.spreadAutoNone")}</p>
      {/if}
      <ul class="spans">
        {#each spans as s (s.id)}
          <li class:off={clash(s)}>
            <label>
              <input type="checkbox" checked={picked.includes(s.id)} disabled={clash(s)} onchange={(e) => toggle(s, e.currentTarget.checked)} />
              <span class="dot" style:background={color(s.targetId)}></span>
              {name(s.targetId)} · {s.bars[0] === s.bars[1] ? t("ui.spreadBar", { bar: s.bars[0] }) : t("ui.spreadBars", { from: s.bars[0], to: s.bars[1] })}
              <span class="muted">· {s.take === 0 ? t("ui.spreadGiveEmpty", { count: s.give }) : t("ui.spreadGiveSwap", { count: s.give, take: s.take })}</span>
            </label>
            <button class="small link" onclick={() => onseek(s.from)}>{t("ui.outputTempoGo")}</button>
          </li>
        {/each}
      </ul>
    {/if}
  </fieldset>
  {/if}

  </FitPart>

  {#if busy || result?.kept || (result && result.moved > 0) || showOver}
  <FitPart kind="result">
  {#if busy}
    <p class="muted">{t("ui.spreadCounting")}</p>
  {:else if result?.kept}
    <p class="msg-warn">{t(result.kept === "sound" ? "ui.spreadKeptSound" : result.kept === "tempo" ? "ui.compactKeptTempo" : "ui.compactKept")}</p>
  {:else if result && result.moved > 0}
    <p>{t("ui.spreadSummary", { moved: result.moved })}</p>
    {#if toBack.count > 0}<p class="msg-warn small" role="status">{t("ui.spreadToBack", { ...toBack })}</p>{/if}
    {#if broken > 0}<p class="msg-warn small" role="status">{t("ui.spreadBrokenMade", { count: broken })}</p>{/if}
    <SlotSwapNote {profile} swaps={result.swaps} name={(id) => name(id) || id} bind:on={slots} />
  {/if}
  {#if showOver}
    <p class="msg-warn">
      {t("ui.previewStillOver", { count: stillOver, limit: source ? limitFor(source) : widestLimit(profile) })}
      <button class="small" onclick={onsplit}>{t("ui.split")}…</button>
      {#if ontrim}<button class="small" onclick={ontrim}>{t("ui.trimGo")}</button>{/if}
    </p>
  {/if}
  </FitPart>
  {/if}
  {#if !busy && result && result.moved > 0}
  <FitPart kind="detail">
    <table>
      <thead>
        <tr><th>{t("ui.previewTrack")}</th><th>{t("ui.previewBefore")}</th><th>{t("ui.previewAfter")}</th></tr>
      </thead>
      <tbody>
        {#each rows as r (r.trackId)}
          <tr>
            <td><span class="muted">{where(r.trackId) || where(source)}</span> {r.name}</td>
            <td class="num" class:full={r.before > r.limit}>{r.before}</td>
            <td class="num" class:full={r.after > r.limit}>{r.after} <span class="muted">({r.after - r.before >= 0 ? "+" : ""}{r.after - r.before})</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </FitPart>
  {/if}

  {#snippet note()}
    {#if busy}
      <span class="muted">{t("ui.spreadCounting")}</span>
    {:else if result && result.moved > 0}
      <span>{t("ui.fitSpreadNote", { moved: result.moved })}</span>
      <span>{t("ui.mergeTargetNoDrop")}</span>
    {:else}
      <span class="muted">{t("ui.fitNothing")}</span>
    {/if}
  {/snippet}
  {#snippet action()}
    {#if !embedded}<button onclick={() => (dialog as HTMLDialogElement).close()}>{t("ui.cancel")}</button>{/if}
    <button class="primary" disabled={busy || !result || result.moved === 0} onclick={apply}>{t("ui.apply")}</button>
  {/snippet}
</FitPane>
</svelte:element>

<style>
  .embedded {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  dialog {
    width: min(600px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
  }
  h2 {
    margin: 0 0 6px;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    margin: 8px 0;
    padding: 6px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  select {
    max-width: 100%;
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    vertical-align: middle;
  }
  .off {
    opacity: 0.5;
  }
  .strip {
    width: 100%;
    height: auto;
    max-height: 90px;
  }
  .lane {
    fill: var(--line);
    opacity: 0.4;
  }
  .blank-offer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin: 8px 0;
  }
  .blank-offer p {
    margin: 0;
    flex: 1 1 260px;
  }
  .spans {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 220px;
    overflow-y: auto;
  }
  .spans li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 2px 0;
    border-bottom: 1px solid var(--line);
  }
  .link {
    white-space: nowrap;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    text-align: left;
    padding: 3px 6px;
    border-bottom: 1px solid var(--line);
  }
  .num {
    text-align: right;
    white-space: nowrap;
  }
  th:not(:first-child) {
    text-align: right;
  }
  .full {
    color: var(--danger);
  }
  .small {
    font-size: var(--size-label);
  }
</style>
