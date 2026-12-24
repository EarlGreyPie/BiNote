<script lang="ts">
  import { barBeatAt, memoMarkers, memoText, type Note, type Rat, type Song, type Track } from "@mmlce/core";
  import type { SongDiagnostic } from "@mmlce/mml";
  import { withGameChars, type TrackAnalysis } from "./analysis";
  import { diag, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { memoWhere } from "./memos";
  import { loadStored, saveStored } from "./persist";
  import { checkKinds, type SongSummary } from "./songSummary";
  import { clock } from "./time";

  /**
   * 새 배치 살펴보기 칸의 아래쪽 (설계 16장): 곡 요약(고른 음이 없을 때) · 검사 종류 · 작업 메모.
   * 새 편집 길을 만들지 않는다. 줄을 누르면 그 자리로 가거나 있는 창을 연다.
   * 검사·메모 묶음은 접힌 채로 시작하고 편 상태는 기기에 기억한다 (설계 16-9). 검사는 펴면 종류마다 한 줄("연주 누락음 12 ⌄")이고,
   * 그 줄을 펴면 그 종류의 자리들이 나온다
   */
  interface Props {
    song: Song;
    summary: SongSummary;
    /** 곡 묶음을 보일지 (고른 음이 없을 때) */
    showSong: boolean;
    /** 곡 처음 조 이름 */
    keyLabel: string;
    /** 글자 수 한도를 넘친 트랙 (악보 순) */
    overTracks: readonly Track[];
    /** 곡 검사 (상태줄 검사 판과 같은 것) */
    diagnostics: readonly SongDiagnostic[];
    /** 트랙마다 글을 짚는 검사 (편집기 머리의 "검사 n"과 같은 것) */
    tracks: readonly TrackAnalysis[];
    /** 트랙마다 게임에 넣는 글의 글자 수 (아직 안 셌으면 undefined) */
    exportChars: ReadonlyMap<string, number> | undefined;
    /** 작업 메모 묶음을 보일지 */
    memos: boolean;
    /** 트랙 id → 화면 트랙 색 */
    colors: ReadonlyMap<string, string>;
    onsonginfo: () => void;
    /** 합주 안내 창 열기 (실험실 ensembleCard). 없으면 버튼을 두지 않는다 */
    onensemble?: (() => void) | undefined;
    onpicktrack: (id: string) => void;
    ongo: (track: Track, note: Note) => void;
    /** 트랙 글의 [from, to)로 가기 (MML 편집기에서 보인다) */
    ontextgo: (trackId: string, from: number, to: number) => void;
    onseek: (at: Rat) => void;
    oneditmemo: (id: string) => void;
  }

  let { song, summary, showSong, keyLabel, overTracks, diagnostics, tracks, exportChars, memos, colors, onsonginfo, onensemble, onpicktrack, ongo, ontextgo, onseek, oneditmemo }: Props = $props();

  /** 검사 한 항목: 단계·코드·글, 어느 트랙의 어디인지, 누르면 갈 곳 */
  interface Entry {
    readonly level: string;
    readonly code: string;
    readonly params?: Readonly<Record<string, string | number>> | undefined;
    readonly track: Track | undefined;
    readonly label: string;
    readonly go: (() => void) | undefined;
  }
  /** 검사가 짚은 글 토막 (길면 앞 12자와 …). 같은 줄이 여럿이어도 어느 것인지 알아보게 */
  function snippetOf(text: string, span: readonly [number, number]): string {
    const s = text.slice(span[0], Math.max(span[0] + 1, span[1])).replace(/\s+/g, " ");
    return s.length > 12 ? `${s.slice(0, 12)}…` : s;
  }
  const entries = $derived.by((): Entry[] => {
    const out: Entry[] = [];
    for (const d of diagnostics) {
      const hit = hitOf(d);
      const track = hit?.track ?? song.tracks.find((tr) => tr.id === d.trackId);
      // 악보 단위 검사(채널 한도 넘침 등)는 트랙·음 없이 playerId만 온다: 악보 이름을 보여 어느 악보인지 알게 한다
      const player = !hit && !track && d.playerId ? song.players.find((p) => p.id === d.playerId)?.name ?? "" : "";
      out.push({ level: d.level, code: d.code, params: d.params, track, label: hit ? placeOf(hit.note) : player, go: hit ? () => ongo(hit.track, hit.note) : undefined });
    }
    for (const a of tracks)
      for (const d of withGameChars(a.diagnostics, exportChars?.get(a.track.id)))
        out.push({ level: d.level, code: d.code, params: d.params, track: a.track, label: snippetOf(a.text, d.span), go: () => ontextgo(a.track.id, d.span[0], d.span[1]) });
    return out;
  });
  const textOf = (e: Entry) => diag(e.params ? { code: e.code, params: e.params } : { code: e.code });
  /** 값 자리를 비운 종류 글 ("범위(…~…) 밖") */
  const kindTextOf = (e: Entry) => diag(e.params ? { code: e.code, params: Object.fromEntries(Object.keys(e.params).map((k) => [k, "…"])) } : { code: e.code });
  const kinds = $derived(checkKinds(entries, textOf, kindTextOf));
  const total = $derived(entries.length);
  /** 펴 둔 검사 종류 (글로 기억: 곡이 바뀌어도 같은 종류는 편 채로) */
  let openKinds = $state<ReadonlySet<string>>(new Set());
  function toggleKind(key: string) {
    const next = new Set(openKinds);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    openKinds = next;
  }
  /** 한 종류를 펴서 보일 자리 수 (넘으면 "n개 더") */
  const SHOWN = 30;
  let moreKinds = $state<ReadonlySet<string>>(new Set());

  function hitOf(d: SongDiagnostic): { track: Track; note: Note } | undefined {
    const track = song.tracks.find((tr) => tr.id === d.trackId);
    const note = track?.notes.find((n) => n.id === d.noteId);
    return track && note ? { track, note } : undefined;
  }
  function placeOf(note: Note): string {
    const at = barBeatAt(song.timeSig, note.start);
    return t("ui.checkPlace", { bar: at.bar, beat: at.beat });
  }

  const memoList = $derived(memos ? memoMarkers(song.markers) : []);
  const CHECKS_KEY = "mmlce.inspector.checksOpen";
  let checksOpen = $state(loadStored(CHECKS_KEY, (raw) => raw === "1"));
  function toggleChecks() {
    checksOpen = !checksOpen;
    saveStored(CHECKS_KEY, checksOpen ? "1" : "0");
  }
  const MEMO_KEY = "mmlce.inspector.memoOpen";
  let memoOpen = $state(loadStored(MEMO_KEY, (raw) => raw === "1"));
  function toggleMemo() {
    memoOpen = !memoOpen;
    saveStored(MEMO_KEY, memoOpen ? "1" : "0");
  }

  const tempoText = $derived(summary.tempoMin === summary.tempoMax ? `t${summary.tempoMin}` : `t${summary.tempoMin} - t${summary.tempoMax}`);
  const changes = $derived(summary.meterChanges + summary.keyChanges);
</script>

{#if showSong}
  <section class="block" aria-label={t("ui.inspectorSong")}>
    <h3>{t("ui.inspectorSong")}</h3>
    <button class="row link" title={t("ui.songInfoHelp")} onclick={onsonginfo}>
      <span class="name-cell">{t("ui.inspectorSongTitle")}</span>
      <span class="value ellipsis">{song.meta.title || t("ui.recoverUntitled")}</span>
    </button>
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongLength")}</span>
      <span class="value digits">{t("ui.inspectorSongLengthValue", { time: clock(summary.seconds), bars: summary.bars })}</span>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.numTempo")}</span>
      <span class="value digits">{tempoText}</span>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongMeterKey")}</span>
      <span class="value">{summary.meter.beats}/{summary.meter.unit} · {keyLabel}{#if changes > 0}<span class="muted">&nbsp;{t("ui.inspectorSongChanges", { count: changes })}</span>{/if}</span>
    </div>
    <div class="row">
      <span class="name-cell">{t("ui.inspectorSongMakeup")}</span>
      <span class="value digits">{t("ui.inspectorSongMakeupValue", { scores: summary.scores, tracks: summary.tracks, notes: summary.notes.toLocaleString() })}</span>
    </div>
    {#if overTracks.length > 0}
      <button class="row link" title={t("ui.inspectorSongOverHelp")} onclick={() => onpicktrack(overTracks[0]!.id)}>
        <span class="name-cell">{t("ui.inspectorChars")}</span>
        <span class="value over">{t("ui.inspectorSongOver", { count: overTracks.length })}</span>
      </button>
    {:else}
      <div class="row">
        <span class="name-cell">{t("ui.inspectorChars")}</span>
        <span class="value muted">{t("ui.inspectorSongCharsOk")}</span>
      </div>
    {/if}
    {#if onensemble}<button class="small ensemble" title={t("ui.labEnsembleHelp")} onclick={onensemble}>{t("ui.labEnsemble")}…</button>{/if}
  </section>
{/if}

<section class="block" aria-label={t("ui.songChecks")}>
  <!-- 검사 묶음은 접힌 채로 시작한다. 접혀 있어도 머리에 개수와 가장 무거운 단계의 점이 보인다 -->
  <h3 class={kinds[0] ? `lv-${kinds[0].level}` : undefined}>
    <button class="fold" aria-expanded={checksOpen} onclick={toggleChecks}>
      {#if kinds.length > 0}<span class="dot"></span>{/if}
      {t("ui.songChecks")}<span class="muted count">{t("ui.checkCount", { count: total })}</span>
      <Icon name={checksOpen ? "chevron-up" : "chevron-down"} size={14} />
    </button>
  </h3>
  {#if !checksOpen}
    <!-- 접힘 -->
  {:else if kinds.length === 0}
    <p class="muted note">{t("ui.inspectorChecksNone")}</p>
  {:else}
    <ul class="kinds">
      {#each kinds as k (k.key)}
        {@const open = openKinds.has(k.key)}
        <li class="lv-{k.level}" title={k.text}>
          <button class="kind" aria-expanded={open} onclick={() => toggleKind(k.key)}>
            <span class="dot"></span>
            <span class="kind-text">{k.text}</span>
            <span class="digits muted">{k.items.length}</span>
            <Icon name={open ? "chevron-up" : "chevron-down"} size={14} />
          </button>
          {#if open}
            <ul class="places">
              {#each moreKinds.has(k.key) ? k.items : k.items.slice(0, SHOWN) as e, i (i)}
                <li>
                  <button class="place" title={`${textOf(e)} · ${t("ui.checkGo")}`} disabled={!e.go} onclick={() => e.go?.()}>
                    {#if e.track}<span class="track-dot" style:--track-color={colors.get(e.track.id) ?? e.track.color}></span><span class="ellipsis">{e.track.name}</span>{/if}
                    <span class={e.track ? "digits muted" : "ellipsis"}>{e.label}</span>
                  </button>
                </li>
              {/each}
              {#if k.items.length > SHOWN && !moreKinds.has(k.key)}
                <li><button class="place more" onclick={() => (moreKinds = new Set([...moreKinds, k.key]))}>{t("ui.checkMore", { count: k.items.length - SHOWN })}</button></li>
              {/if}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

{#if memoList.length > 0}
  <section class="block" aria-label={t("ui.labMemo")}>
    <h3>
      <button class="fold" aria-expanded={memoOpen} onclick={toggleMemo}>
        {t("ui.labMemo")}<span class="muted count">{memoList.length}</span>
        <Icon name={memoOpen ? "chevron-up" : "chevron-down"} size={14} />
      </button>
    </h3>
    {#if memoOpen}
      <ul class="places">
        {#each memoList as m (m.id)}
          <li>
            <!-- 누르면 그 자리로, 두 번 누르면 메모 창 -->
            <button class="place memo" class:done={m.done} title={t("ui.inspectorMemoHelp")} onclick={() => onseek(m.at)} ondblclick={() => oneditmemo(m.id)}>
              <span class="digits muted">{memoWhere(song.timeSig, m)}</span>
              <span class="ellipsis">{memoText(m).split("\n")[0]}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .block {
    display: flex;
    flex-direction: column;
    padding: 0 var(--space-4) var(--space-3);
    font-size: var(--size-body);
  }
  h3 {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    margin: 0 0 var(--space-2);
    font-size: var(--size-label);
    font-weight: 600;
    color: var(--text-secondary);
  }
  .count {
    font-weight: 400;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--row-dense);
  }
  button.row,
  .kind,
  .place,
  .fold {
    width: 100%;
    margin: 0;
    padding: 0 var(--space-1);
    border: 0;
    border-radius: var(--radius-inner);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    min-height: var(--row-dense);
    height: auto;
  }
  button.row {
    padding: 0;
  }
  button.row:hover,
  .kind:hover,
  .place:hover {
    background: var(--bg-hover);
  }
  .fold {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    width: auto;
    padding: 0;
    color: inherit;
  }
  .name-cell {
    flex: 0 1 auto;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-secondary);
  }
  .value {
    flex: 1;
    min-width: 0;
    text-align: right;
  }
  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .digits {
    font-variant-numeric: tabular-nums;
  }
  .over {
    color: var(--danger);
  }
  .note {
    margin: 0;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ensemble {
    align-self: flex-start;
    margin-top: var(--space-2);
  }
  .kind {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--row-dense);
  }
  .kind-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot,
  .track-dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--text-tertiary);
  }
  .lv-error .dot {
    background: var(--danger);
  }
  .lv-warning .dot {
    background: var(--state-stale);
  }
  .track-dot {
    background: var(--track-color);
  }
  .places {
    padding-left: var(--space-4);
  }
  .place {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--row-dense);
  }
  .place .digits {
    margin-left: auto;
    flex: none;
  }
  .place.memo .digits {
    margin-left: 0;
  }
  .place.done {
    opacity: 0.6;
  }
  .more {
    color: var(--text-secondary);
  }
</style>
