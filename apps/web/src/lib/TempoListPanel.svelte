<script lang="ts">
  import { barBeatAt, cmp, toFloat, type Rat, type Song } from "@mmlce/core";
  import { tempoRows, type TempoChange, type TempoRow } from "@mmlce/mml";
  import { floatWindow } from "./floatWindow";
  import { t } from "./i18n.svelte";

  /**
   * 템포 목록 창 (곡 → 템포 ▸, 실험실). 모달이 아니라 띄운 채로 곡을 보며 쓴다 (오른쪽 아래).
   * 목록은 늘 지금 곡에서 다시 만든다: 실행 취소·다른 편집으로 곡이 바뀌면 따라오고, 없어진 줄의 고름은 풀리며,
   * 적던 값은 버리고 새 값을 보인다. 곡을 바꾸는 것은 모두 앱의 명령으로 넘긴다 (실행 취소 한 칸씩)
   */
  interface Props {
    song: Song;
    tempoRange: { readonly min: number; readonly max: number };
    /** 반복 구간 (온음표 분수). 없으면 "반복 구간 안만"을 못 고른다 */
    loop: readonly [Rat, Rat] | undefined;
    /** 커서·재생선 자리 (온음표 단위). 그 자리에서 울리는 템포 줄을 표시한다 */
    now: number | undefined;
    /** 곡 템포가 빠진 악보 수 */
    missing: number;
    onseek: (at: Rat) => void;
    onset: (at: Rat, bpm: number) => void;
    onremove: (ats: readonly Rat[]) => void;
    onchange: (ats: readonly Rat[], change: TempoChange) => void;
    /** 같은 값 템포 지우기 (ats가 있으면 그 자리만) */
    onremovesame: (ats: readonly Rat[] | undefined) => void;
    /** 커서 자리에 템포 넣기 (Alt+B 창) */
    oninsert: () => void;
    onfill: () => void;
    onclose: () => void;
  }

  let { song, tempoRange, loop, now, missing, onseek, onset, onremove, onchange, onremovesame, oninsert, onfill, onclose }: Props = $props();

  const key = (at: Rat) => `${at.n}/${at.d}`;
  let onlyLoop = $state(false);
  const allRows = $derived(tempoRows(song, tempoRange));
  const rows = $derived(onlyLoop && loop ? allRows.filter((r) => cmp(r.at, loop[0]) >= 0 && cmp(r.at, loop[1]) < 0) : allRows);
  const sameCount = $derived(rows.filter((r) => r.same && cmp(r.at, { n: 0, d: 1 }) > 0).length);

  /** 고른 줄 (자리 키). 목록에 없는 키는 쓰지 않는다 */
  let picked = $state<ReadonlySet<string>>(new Set());
  const pickedRows = $derived(rows.filter((r) => picked.has(key(r.at))));
  $effect(() => {
    // 곡이 바뀌어 없어진 줄의 고름은 푼다
    const live = new Set(rows.map((r) => key(r.at)));
    if ([...picked].some((k) => !live.has(k))) picked = new Set([...picked].filter((k) => live.has(k)));
  });
  function toggle(r: TempoRow, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(key(r.at));
    else next.delete(key(r.at));
    picked = next;
  }
  const allPicked = $derived(rows.length > 0 && pickedRows.length === rows.length);
  function toggleAll(on: boolean) {
    picked = on ? new Set(rows.map((r) => key(r.at))) : new Set();
  }

  /** 지금 울리는 템포 줄 */
  const hereIndex = $derived.by(() => {
    if (now === undefined) return -1;
    let found = -1;
    rows.forEach((r, k) => {
      if (toFloat(r.at) <= now + 1e-9) found = k;
    });
    return found;
  });

  /** 값 칸: 바꾸면(Enter·칸 떠남) 바로 넣는다. 정수가 아니거나 1 미만이면 받지 않고 앞 값으로 되돌린다 */
  function commitValue(r: TempoRow, input: HTMLInputElement) {
    const v = Number(input.value);
    if (!Number.isInteger(v) || v < 1 || v > 999) {
      input.value = String(r.bpm);
      return;
    }
    if (v !== r.bpm) onset(r.at, v);
  }

  let bulkMode = $state<"add" | "scale">("add");
  let bulkValue = $state(10);
  const bulkOk = $derived(Number.isFinite(bulkValue) && (bulkMode === "add" ? Number.isInteger(bulkValue) && bulkValue !== 0 : bulkValue > 0 && bulkValue !== 100 && bulkValue <= 1000));
  function bulk() {
    if (!bulkOk || pickedRows.length === 0) return;
    onchange(
      pickedRows.map((r) => r.at),
      { mode: bulkMode, value: bulkValue },
    );
  }

  const where = (at: Rat) => {
    const { bar, beat } = barBeatAt(song.timeSig, at);
    return `${bar}:${Number.isInteger(beat) ? beat : beat.toFixed(2)}`;
  };
  const clock = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s - m * 60;
    return `${m}:${sec < 10 ? "0" : ""}${sec.toFixed(1)}`;
  };
  const changeText = (r: TempoRow) => (r.change === undefined ? "" : `${r.change > 0 ? "+" : ""}${r.change}%`);

  /** 줄이 많아도 끊기지 않게 보이는 줄만 그린다 (줄 높이 고정) */
  const ROW = 30;
  let scrollTop = $state(0);
  let viewHeight = $state(300);
  const first = $derived(Math.max(0, Math.floor(scrollTop / ROW) - 5));
  const last = $derived(Math.min(rows.length, Math.ceil((scrollTop + viewHeight) / ROW) + 5));
  const shown = $derived(rows.slice(first, last));

  let panel: HTMLDialogElement;
</script>

<dialog class="panel" bind:this={panel} use:floatWindow={{ id: "tempoList" }} {onclose} aria-label={t("ui.tempoList")}>
  <header>
    <strong>{t("ui.tempoList")}</strong>
    <span class="muted small">{t("ui.tempoListCount", { n: rows.length })}</span>
    <span class="grow"></span>
    <button class="small" onclick={() => panel.close()} aria-label={t("ui.close")}>✕</button>
  </header>
  <div class="tools small">
    <label title={loop ? undefined : t("ui.tempoListNoLoop")}><input type="checkbox" bind:checked={onlyLoop} disabled={!loop} />{t("ui.tempoListOnlyLoop")}</label>
    <button class="small" onclick={oninsert} title={t("ui.tempoListInsertHelp")}>{t("ui.tempoListInsert")}</button>
    <button class="small" disabled={sameCount === 0} onclick={() => onremovesame(onlyLoop && loop ? rows.map((r) => r.at) : undefined)} title={t("ui.tempoListSameHelp")}>
      {t("ui.tempoListSame", { n: sameCount })}
    </button>
    {#if missing > 0}<button class="small" onclick={onfill} title={t("ui.tempoFillScoresHelp")}>{t("ui.tempoFillScores")} ({missing})</button>{/if}
  </div>
  {#if pickedRows.length > 0}
    <div class="tools small bulk">
      <span>{t("ui.tempoListPicked", { n: pickedRows.length })}</span>
      <select bind:value={bulkMode} aria-label={t("ui.tempoListBulkMode")}>
        <option value="add">± BPM</option>
        <option value="scale">%</option>
      </select>
      <input class="num" type="number" step="1" bind:value={bulkValue} aria-label={t("ui.tempoListBulkValue")} />
      <button class="small" disabled={!bulkOk} onclick={bulk}>{t("ui.eventApply")}</button>
      <button class="small" onclick={() => onremove(pickedRows.map((r) => r.at))}>{t("ui.tempoListDeletePicked")}</button>
    </div>
  {/if}
  {#if rows.length === 0}
    <p class="muted small">{t("ui.tempoListEmpty")}</p>
  {:else}
    <div class="head small muted">
      <input type="checkbox" checked={allPicked} onchange={(e) => toggleAll(e.currentTarget.checked)} aria-label={t("ui.tempoListPickAll")} />
      <span class="where">{t("ui.tempoListWhere")}</span>
      <span class="bpm">t</span>
      <span class="chg">%</span>
      <span class="time">{t("ui.tempoListTime")}</span>
      <span class="marks"></span>
    </div>
    <div class="list" bind:clientHeight={viewHeight} onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}>
      <div style="height: {rows.length * ROW}px; position: relative;">
        <!-- 곡이 바뀌면 적던 값은 버리고 새 값으로 다시 그린다 -->
        {#key song}
        {#each shown as r, i (key(r.at))}
          {@const k = first + i}
          <div class="row" class:here={k === hereIndex} class:picked={picked.has(key(r.at))} style="top: {k * ROW}px">
            <input type="checkbox" checked={picked.has(key(r.at))} onchange={(e) => toggle(r, e.currentTarget.checked)} aria-label={t("ui.tempoListPick", { where: where(r.at) })} />
            <button class="where go" onclick={() => onseek(r.at)} title={t("ui.tempoListGo")}>{where(r.at)}</button>
            <input
              class="bpm"
              type="number"
              step="1"
              min="1"
              max="999"
              value={r.bpm}
              class:out={r.outOfRange}
              aria-label={t("ui.tempoListValue", { where: where(r.at) })}
              onchange={(e) => commitValue(r, e.currentTarget)}
              onkeydown={(e) => {
                if (e.key === "Enter" && !e.isComposing) e.currentTarget.blur();
                // Esc로 창을 닫을 때 적던 값이 곡에 들어가지 않게 앞 값으로 되돌린다
                if (e.key === "Escape") e.currentTarget.value = String(r.bpm);
              }}
            />
            <span class="chg">{changeText(r)}</span>
            <span class="time">{clock(r.seconds)}</span>
            <span class="marks">
              {#if r.outOfRange}<span class="mark state-name" title={t("ui.tempoListOutHelp", { min: tempoRange.min, max: tempoRange.max })}>{t("ui.tempoListOut")}</span>{/if}
              {#if r.jump}<span class="mark state-name" title={t("ui.tempoListJumpHelp")}>{t("ui.tempoListJump")}</span>{/if}
              {#if r.same}<span class="mark" title={t("ui.tempoListSameMarkHelp")}>{t("ui.tempoListSameMark")}</span>{/if}
              {#if r.midNote}<span class="mark" title={t("ui.tempoListMidHelp")}>{t("ui.tempoListMid")}</span>{/if}
            </span>
            <button class="small del" onclick={() => onremove([r.at])} aria-label={t("ui.tempoListDelete", { where: where(r.at) })} title={t("ui.tempoListDelete", { where: where(r.at) })}>✕</button>
          </div>
        {/each}
        {/key}
      </div>
    </div>
  {/if}
</dialog>

<style>
  .panel {
    position: fixed;
    inset: auto 16px 40px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    width: min(460px, calc(100vw - 32px));
    max-height: min(65vh, calc(100vh - 80px));
    display: flex;
    flex-direction: column;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    padding: 0 10px 8px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.3);
  }
  .panel:not([open]) {
    display: none;
  }
  header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 0 6px;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: var(--size-label);
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-bottom: 6px;
  }
  .tools label {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .bulk .num {
    width: 4.5em;
  }
  .head,
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .head {
    padding: 2px 0;
    border-bottom: 1px solid var(--line);
  }
  .list {
    flex: 1;
    min-height: 120px;
    overflow: auto;
  }
  .row {
    position: absolute;
    left: 0;
    right: 0;
    height: 30px;
    border-bottom: 1px solid var(--line);
    font-size: var(--size-label);
  }
  .row.here {
    background: var(--bg-hover);
  }
  .row.picked {
    background: var(--accent-soft);
  }
  .where {
    width: 4.6em;
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .go {
    text-align: left;
    background: none;
    border: none;
    color: inherit;
    padding: 2px;
    cursor: pointer;
  }
  .bpm {
    width: 4.2em;
    flex: none;
  }
  input.bpm {
    padding: 1px 4px;
  }
  input.bpm.out {
    color: var(--danger);
  }
  .chg {
    width: 4em;
    flex: none;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .time {
    width: 3.6em;
    flex: none;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .marks {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 3px;
    overflow: hidden;
  }
  .mark {
    font-size: var(--size-label);
    padding: 0 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    white-space: nowrap;
  }
  .mark.state-name {
    border-color: currentColor;
  }
  .del {
    flex: none;
    padding: 1px 6px;
  }
</style>
