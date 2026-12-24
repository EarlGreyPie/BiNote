<script lang="ts">
  import { type Command, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { autoSpreadSpans, findSpreadSpans, frontSeats, movedToBack, limitOf, trackLimits, widestLimit, spansOverlap, spreadCandidates, spreadResult, spreadSong, type SpreadResult, type SpreadSpan } from "@mmlce/mml";
  import { untrack } from "svelte";
  import { t } from "./i18n.svelte";
  import { previewRows } from "./output";
  import SlotSwapNote from "./SlotSwapNote.svelte";
  import { defaultSpreadSource, gameCharsOf, songEnd, spanX } from "./chordTools";

  /**
   * 화음 분산 창 (곡 메뉴, MML로 내보내기 창의 [화음 분산…]). 글자 수가 넘치는 트랙에서 다른 트랙으로 마디 구간째 음을 옮긴다.
   * 받을 트랙을 고르면 "빈 곳 찾기"가 옮길 수 있는 구간을 늘어놓고, 사용자가 구간을 체크하거나 "넘친 만큼 고르기"로 고른다.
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
    /** 이 연주자가 트랙을 더하면 악보가 하나 더 생기는지 */
    newScoreOnAdd: (playerId: string) => boolean;
    onseek: (at: Rat) => void;
    /** 보내는 트랙과 같은 악보에 빈 트랙을 더한다 (실행 취소 한 칸, 창은 그대로) */
    onaddtrack: (playerId: string) => void;
    onsplit: () => void;
    /** 글자 수 조정하기 칸으로 (실험실 fitTrim. 없으면 링크를 두지 않는다) */
    ontrim?: (() => void) | undefined;
    onapply: (command: Command) => void;
    onclose: () => void;
    /** 글자 수 맞추기 창의 한 칸으로 넣는다: 따로 창을 띄우지 않고, 적용해도 닫지 않는다 (취소 단추 없음) */
    embedded?: boolean;
  }

  let { song, colors, profile, locked, initialSource, where, newScoreOnAdd, onseek, onaddtrack, onsplit, ontrim, onapply, onclose, embedded = false }: Props = $props();

  let dialog: HTMLElement;
  /** 창을 닫는다 (글자 수 맞추기 창 안이면 닫지 않는다: 곡이 바뀌면 그 창이 이 칸을 새로 만든다) */
  function finish() {
    if (!embedded) (dialog as HTMLDialogElement).close();
  }
  /** 트랙마다 자리 글자 수 한도 (자리마다 다를 수 있다) */
  const limits = $derived(trackLimits(song, profile));
  const limitFor = (id: string) => limitOf(limits, id, profile);
  /**
   * 트랙 글자 수는 게임 글자 수 (가장 짧게 다시 쓴 글, 창 위 막대와 같은 수)로 본다. 분산은 옮긴 트랙을 가장 짧게 다시 쓰므로
   * 원문 글자 수로 넘침을 보면, 원문만 길고 게임에서는 한도 안인 트랙을 넘친다고 하고 자동 고르기는 아무것도 못 고른다
   */
  const chars = $derived(gameCharsOf(song, profile));
  // svelte-ignore state_referenced_locally
  let source = $state(defaultSpreadSource(song, (id) => limitOf(trackLimits(song, profile), id, profile), locked, initialSource, gameCharsOf(song, profile)) ?? "");
  /** 보내는 트랙 자리의 글자 수 한도 */
  const limit = $derived(limitFor(source));
  const candidates = $derived(source ? spreadCandidates(song, profile, source, locked) : []);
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
  const spans = $derived(source ? findSpreadSpans(song, source, targets) : []);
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

  const name = (id: string) => song.tracks.find((tr) => tr.id === id)?.name ?? "";
  const color = (id: string) => colors?.get(id) ?? song.tracks.find((tr) => tr.id === id)?.color ?? "var(--muted)";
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
    const base = song;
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
  const rows = $derived(result && result.moved > 0 ? previewRows(song, result.song, profile, (s) => (s === song ? chars : gameCharsOf(s, profile))) : []);
  const sourceChars = $derived(source ? chars(source) : 0);
  /** 앞자리에서 4번 이후 트랙으로 간 음 수 (혼자 치면 들리지 않는다) */
  const toBack = $derived(result && result.moved > 0 ? movedToBack(song, result.song, profile) : 0);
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
      const chosen = autoSpreadSpans(song, profile, source, spans, locked, pickedSpans);
      picked = chosen.map((s) => s.id);
      autoNone = chosen.length === before;
      picking = false;
    }, 20);
  }


  /** 고르기를 모두 지운다 (보내는 트랙·받을 트랙을 바꿀 때도) */
  function unpick() {
    picked = [];
    autoNone = false;
  }

  function toggle(span: SpreadSpan, on: boolean) {
    autoNone = false;
    picked = on ? [...picked, span.id] : picked.filter((id) => id !== span.id);
  }
  /** 이미 고른 다른 구간과 시간이 겹치면 고를 수 없다 */
  const clash = (span: SpreadSpan) => pickedSpans.some((p) => p.id !== span.id && spansOverlap(p, span));

  const end = $derived(songEnd(song));
  const player = $derived(song.tracks.find((tr) => tr.id === source)?.playerId);

  $effect(() => {
    if (!embedded) (dialog as HTMLDialogElement).showModal();
  });

  function apply() {
    if (!result || result.moved === 0 || busy) return;
    onapply(spreadSong(profile, source, pickedSpans, locked, t("ui.distribute"), slots));
    finish();
  }
</script>

<svelte:element this={embedded ? "div" : "dialog"} bind:this={dialog} class:embedded {...embedded ? {} : { onclose }}>
  {#if !embedded}<h2>{t("ui.distribute")}</h2>{/if}
  <p class="muted">{t("ui.spreadIntro")}</p>

  <label class="row">
    {t("ui.spreadSource")}
    <select bind:value={source} onchange={unpick}>
      {#each song.tracks.filter((tr) => !locked.has(tr.id)) as tr (tr.id)}
        {@const count = chars(tr.id)}
        <option value={tr.id}>{where(tr.id)} {tr.name} · {t("ui.spreadChars", { count })}{count > limitFor(tr.id) ? " ⚠" : ""}</option>
      {/each}
    </select>
  </label>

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
    {#if player}
      <div class="row">
        <!-- 악보가 꽉 차면 더한 트랙은 다음 악보로 가서 받을 수 없다 -->
        {#if newScoreOnAdd(player)}
          <span class="muted small">{t("ui.previewAddTrackNewScore")}</span>
        {:else}
          <button class="small" onclick={() => onaddtrack(player)}>{t("ui.spreadAddTrack")}</button>
        {/if}
      </div>
    {/if}
  </fieldset>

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
        <p class="warn small" role="status">{t("ui.spreadAutoNone")}</p>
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

  {#if busy}
    <p class="muted">{t("ui.spreadCounting")}</p>
  {:else if result?.kept}
    <p class="warn">{t(result.kept === "sound" ? "ui.spreadKeptSound" : result.kept === "tempo" ? "ui.compactKeptTempo" : "ui.compactKept")}</p>
  {:else if result && result.moved > 0}
    <p>{t("ui.spreadSummary", { moved: result.moved })}</p>
    {#if toBack > 0}<p class="warn small" role="status">{t("ui.spreadToBack", { count: toBack, seat: frontSeats(profile) + 1 })}</p>{/if}
    <SlotSwapNote {profile} swaps={result.swaps} name={(id) => song.tracks.find((tr) => tr.id === id)?.name ?? id} bind:on={slots} />
    <table>
      <thead>
        <tr><th>{t("ui.previewTrack")}</th><th>{t("ui.previewBefore")}</th><th>{t("ui.previewAfter")}</th></tr>
      </thead>
      <tbody>
        {#each rows as r (r.trackId)}
          <tr>
            <td><span class="muted">{where(r.trackId)}</span> {r.name}</td>
            <td class="num" class:full={r.before > r.limit}>{r.before}</td>
            <td class="num" class:full={r.after > r.limit}>{r.after} <span class="muted">({r.after - r.before >= 0 ? "+" : ""}{r.after - r.before})</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#if !busy && stillOver > 0}
    <p class="warn">
      {t("ui.previewStillOver", { count: stillOver, limit: source ? limitFor(source) : widestLimit(profile) })}
      <button class="small" onclick={onsplit}>{t("ui.split")}…</button>
      {#if ontrim}<button class="small" onclick={ontrim}>{t("ui.trimGo")}</button>{/if}
    </p>
  {/if}

  <footer>
    {#if !embedded}<button onclick={() => (dialog as HTMLDialogElement).close()}>{t("ui.cancel")}</button>{/if}
    <button class="primary" disabled={busy || !result || result.moved === 0} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</svelte:element>

<style>
  .embedded {
    display: block;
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
  .full,
  .warn {
    color: var(--danger);
  }
  .small {
    font-size: var(--size-label);
  }
  footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }
</style>
