<script lang="ts">
  import { type Command, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { type BookFit, type BookPlan, type BookProgress, type BookWay, type FewerBooks, fitSlots, fitSlotsSong, limitOf, scoreChunks, slotLimitsDiffer, splitParts, type SplitResult, trackLimits, type UnwritableSpot, widestLimit, type VoicePlace } from "@mmlce/mml";
  import { t } from "./i18n.svelte";
  import LooseMark from "./LooseMark.svelte";
  import { looseView } from "./looseView.svelte";
  import BookWayCards from "./BookWayCards.svelte";
  import type { BookWaysView } from "./bookWaysView.svelte";
  import MergeDialog from "./MergeDialog.svelte";
  import SpreadDialog from "./SpreadDialog.svelte";
  import SplitPanel from "./SplitPanel.svelte";
  import ScrollPanel from "./ScrollPanel.svelte";
  import SlotSwapNote from "./SlotSwapNote.svelte";
  import type { AutoTask } from "./autoVersion";
  import type { FitTab } from "./splitView";
  import FitPlanPanel from "./FitPlanPanel.svelte";
  import { fitPlanSession } from "./fitPlanSession";
  import type { FitPlanCompare, FitPlanMarks } from "./fitPlanJob";
  import TrimPanel from "./TrimPanel.svelte";
  import type { MergeShown } from "./mergeTechnique";
  import type { TrimMarks } from "./trimPlan";

  /**
   * 글자 수 맞추기 창 (곡 메뉴). 트랙마다 게임에 넣는 글자 수를 한눈에 보고, 한 창 안에서
   * 화음 분산(넘친 트랙의 음을 다른 트랙으로) → 화음 병합(트랙 줄이기) → 악보책 나누기 순으로 맞춘다.
   * 실험실 fitTrim이면 마지막 칸(한 장으로 줄이기)에서 음을 덜어 한 장에 맞춘다.
   * 실험실 fitPlan이면 첫 칸(곡 전체 계획)에서 이 방법들을 악기마다 정해 한 번에 적용한다.
   * 칸마다 적용은 지금처럼 실행 취소 한 칸이고, 적용해도 창은 닫히지 않는다 (곡이 바뀌면 칸을 새로 만든다).
   * 글자 수 줄이기(최적화)는 넣지 않는다: 게임에 넣기·내보내기·악보책은 늘 가장 짧은 글을 쓰므로 게임 글자 수가 바뀌지 않는다
   */
  interface Props {
    song: Song;
    /** 악보책 나누기에서 악보 제목으로 복사할 곡 이름 (songTitle) */
    title: string;
    profile: GameProfile;
    colors?: ReadonlyMap<string, string>;
    locked: ReadonlySet<string>;
    activeTrackId?: string | undefined;
    /** 트랙마다 게임에 넣는 글자 수 (MML로 내보내기와 같은 수). 아직 세는 중이면 undefined */
    chars: ReadonlyMap<string, number> | undefined;
    chordsOf: (playerId: string) => number;
    tab: FitTab;
    /** target: 화음 병합 칸을 열 때 채울 목표 트랙 수 */
    ontab: (tab: FitTab, target?: number) => void;
    /** 화음 병합 칸의 처음 목표 트랙 수 */
    mergeTarget?: number | undefined;
    /** 실험실 bookPeople: 악보책 연주 방법. 주지 않으면 선택을 두지 않는다 */
    ways?: BookWaysView | undefined;
    wayListening?: string | undefined;
    onfirstseat: (count: number) => void;
    onlistenway: (way: BookWay, key: string, trackIds: readonly string[] | undefined) => void;
    onapplyway: (way: BookWay) => void;
    /** 화음 분산 칸에서 처음 고를 보내는 트랙 */
    spreadSource?: string | undefined;
    where: (trackId: string) => string;
    onseek: (at: Rat) => void;
    /** task: 큰 작업 전 자동 버전에 적을 작업 (자리 맞추기는 트랙 차례만 바꿔 없다) */
    onapply: (command: Command, task?: AutoTask, into?: string) => void;
    onclose: () => void;
    /** 악보책 나누기 칸: 지금 곡을 나눈 결과 (없으면 나누는 중이거나 아직) */
    split: BookPlan | undefined;
    splitProgress: BookProgress | undefined;
    /** 나누기에 실패했으면 그 알림 */
    splitError?: string | undefined;
    fewer: FewerBooks | "checking" | undefined;
    onfewer: (fit: BookFit | undefined) => void;
    spreadOn: boolean;
    thoroughOn: boolean;
    onspread: (on: boolean) => void;
    onthorough: (on: boolean) => void;
    fixed: readonly Rat[];
    cursor: Rat | undefined;
    onfix: (at: Rat, on: boolean) => void;
    onunfixall: () => void;
    /** 실험실 cutMarker: 고정이 곡의 나눌 자리 마커로 저장된다 */
    cutSaved?: boolean;
    /** 보기에서 이름표를 누른 자르는 자리(온음표 단위). 나누기 칸이 그 줄을 보인 뒤 onshowncut을 부른다 */
    showCut?: number | undefined;
    onshowncut?: () => void;
    onmovecut?: (from: Rat, to: Rat) => void;
    /** 자르는 자리가 넘어가는 방법 (실험실 cutMarker) */
    onpausecut?: ((at: Rat, pause: boolean) => void) | undefined;
    onturn?: (song: Song, result: SplitResult, index: number) => void;
    turning?: number | undefined;
    /** 원곡이나 영상이 열려 있다 */
    against?: boolean;
    /** 피아노롤 위 예상 분할 위치 보기 (보기 메뉴와 같은 설정) */
    previewOn: boolean;
    onpreview: (on: boolean) => void;
    /** 나누기 진행 글 (단계 이름) */
    progressLabel: (progress: BookProgress) => string;
    /** 병합 칸 들어 보기: 미리 듣는 중인지, 들을 곡 넘기기, 멈추기 (MergeDialog) */
    listening?: boolean;
    onlisten?: (song: Song, opts: { from?: Rat | undefined; range?: readonly [Rat, Rat] | undefined; keep?: boolean }) => Promise<boolean>;
    onstoplisten?: () => void;
    /** 1.1 mergeListen: 병합 칸 강조 단추·띠 재생선·롤 표시 */
    mergeLab?: boolean;
    /** 미리 듣는 곡 자리 (온음표) */
    listenAt?: number | undefined;
    /** 게임 길이로 쓸 수 없는 조각 자리로 (창을 닫고 그 음을 고른다) */
    onspot: (trackId: string, spot: UnwritableSpot) => void;
    /** 게임 밖 길이 창으로 (이 창은 닫는다). 나누기 칸에서 막혔으면 고친 뒤 그 칸으로 돌아온다 */
    onfixlengths: (trackIds: readonly string[] | undefined, back: boolean) => void;
    /** 실험실 fitTrim: 한 장으로 줄이기 칸 */
    trimLab?: boolean;
    /** 한 장으로 줄이기 칸에서 세 보기에 표시할 것이 바뀔 때마다 (칸이 사라지면 undefined) */
    ontrimmarks?: (marks: TrimMarks | undefined) => void;
    /** 실험실 fitPlan: 곡 전체 계획 칸에서 세 보기에 표시할 것이 바뀔 때마다 */
    onplanmarks?: (marks: FitPlanMarks | undefined) => void;
    /** 곡 전체 계획에서 악기를 바꾸고 악기와 조 비교 창을 여는 데 쓰는 것 */
    compare: FitPlanCompare;
    /** 곡 전체 계획: 연주 누락음이 남은 자리에 표시 마커를 넣은 곡 */
    markvoices: (song: Song, places: readonly VoicePlace[]) => Song;
    /** 트랙(악보)으로 가기 */
    ontrack?: (trackId: string) => void;
    ondropped?: (shown: MergeShown | undefined) => void;
  }

  let p: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  /** 안내 문구의 한도 (가장 큰 자리 한도). 트랙마다 막대·넘침은 그 트랙 자리 한도로 본다 */
  const limit = $derived(widestLimit(p.profile));
  const limits = $derived(trackLimits(p.song, p.profile));
  const limitFor = (id: string) => limitOf(limits, id, p.profile);
  /** 악보마다 트랙 (게임에 붙여넣는 단위) */
  const scores = $derived(scoreChunks(p.song, p.chordsOf));
  const nameOf = (id: string) => p.song.tracks.find((tr) => tr.id === id)?.name ?? id;
  const color = (id: string) => p.colors?.get(id) ?? p.song.tracks.find((tr) => tr.id === id)?.color ?? "var(--muted)";
  const over = $derived(p.chars ? [...p.chars].filter(([id, n]) => n > limitFor(id)).length : 0);
  const ways = $derived(p.ways?.waysOf(p.song));
  const way = $derived(ways && p.ways?.chosen(p.song));
  /** 트랙을 더하거나 둘이 나눠 연주하는 방법을 선택했으면 그 결과, 아니면 지금 곡을 나눈 결과 */
  const split = $derived(way && (way.added.length > 0 || way.duo) ? way.plan : p.split);
  const firstMax = $derived(p.profile.ensembleSeats?.firstMax ?? 0);
  const firstSeat = $derived(p.ways?.firstSeat ?? firstMax);
  /** 파트마다 이어 읽는 악보책(PC)이면 장 수, 아니면 나눈 권 수 */
  const perPart = $derived(p.profile.scoreBook.perPart);
  const scrolls = $derived(perPart ? splitParts(p.song, p.profile).scrolls : 0);
  const books = $derived(perPart ? (scrolls > 1 ? scrolls : undefined) : split && (split.result.needed || split.result.forced) ? split.result.parts.length : undefined);
  /** 자리 맞추기로 넘침이 줄면 바꿀 자리 (자리마다 한도가 다른 게임만) */
  const slotFit = $derived(slotLimitsDiffer(p.profile) ? fitSlots(p.song, p.profile, p.locked) : undefined);
  /** 악보책을 한 장씩 넣는 게임(모바일)에서만: 이어 읽는 악보책(PC)은 한 장에 맞출 일이 없다 */
  const trimOn = $derived((p.trimLab ?? false) && !perPart);
  const TABS = [
    { id: "plan", label: "ui.fitPlan" },
    { id: "spread", label: "ui.distribute" },
    { id: "merge", label: "ui.merge" },
    { id: "split", label: "ui.split" },
    { id: "trim", label: "ui.fitTrim" },
  ] as const satisfies readonly { id: FitTab; label: string }[];
  const tabs = $derived(TABS.filter((tab) => (tab.id !== "trim" && tab.id !== "plan") || trimOn));
  $effect(() => () => fitPlanSession.close());
</script>

<dialog bind:this={dialog} onclose={p.onclose}>
  <header>
    <h2>{t("ui.menuFitChars")}</h2>
    <span class="spacer"></span>
    <button class="small" onclick={() => dialog.close()}>{t("ui.close")}</button>
  </header>
  {#if p.tab !== "plan"}<p class="muted">{t("ui.fitIntro", { limit })}</p>{/if}

  <!-- 요약: 악보마다 트랙 글자 수 막대 (한도를 넘으면 경고 색). 곡 전체 계획은 악기 줄에 글자 수가 있어 접는다 -->
  {#if p.tab !== "plan"}
  <section class="summary" aria-label={t("ui.fitSummary")}>
    <div class="headline">
      {#if !p.chars}
        <span class="muted">{t("ui.fitCounting")}</span>
      {:else if over > 0}
        <span class="msg-warn">{t("ui.fitOver", { count: over, limit })}</span>
      {:else}
        <span>{t("ui.fitAllIn", { limit })}</span>
      {/if}
      {#if books !== undefined}<span class="muted">· {t(perPart ? "ui.scrollCount" : "ui.splitCount", { count: books })}</span>{/if}
    </div>
    {#if slotFit && slotFit.swaps.length > 0}
      <div class="slot-fit">
        <button class="small" title={t("ui.slotFitHelp")} onclick={() => p.onapply(fitSlotsSong(p.profile, p.locked, t("ui.slotFit")))}>{t("ui.slotFit")}</button>
        <SlotSwapNote profile={p.profile} swaps={slotFit.swaps} name={nameOf} />
      </div>
    {/if}
    <div class="scores">
      {#each scores as score (`${score.playerId}:${score.index}`)}
        <div class="score">
          {#each score.trackIds as id (id)}
            {@const n = p.chars?.get(id)}
            <div class="bar-row" title={`${p.where(id)} ${nameOf(id)}`}>
              <span class="name"><span class="dot" style:background={color(id)}></span>{p.where(id)} {nameOf(id)}</span>
              <span class="bar"><span class="fill" class:full={(n ?? 0) > limitFor(id)} style:width={`${Math.min(100, ((n ?? 0) / limitFor(id)) * 100)}%`}></span></span>
              <span class="num" class:warn={(n ?? 0) > limitFor(id)}>{n ?? "…"}<LooseMark trackId={id} /></span>
            </div>
          {/each}
        </div>
      {/each}
    </div>
  </section>
  {/if}

  {#if looseView.total > 0 && p.tab !== "split"}
    <p class="loose msg-warn">
      {t("ui.looseFitNote", { count: looseView.total })}
      <button
        class="small"
        onclick={() => {
          dialog.close();
          p.onfixlengths(undefined, false);
        }}>{t("ui.looseFitFix")}</button>
    </p>
  {/if}

  <div class="tabs" role="tablist">
    {#each tabs as tab (tab.id)}
      <button role="tab" aria-selected={p.tab === tab.id} class:on={p.tab === tab.id} onclick={() => p.ontab(tab.id)}>{t(tab.label)}</button>
    {/each}
    <span class="spacer"></span>
    <label class="preview" title={t("ui.splitPreviewHelp")}>
      <input type="checkbox" checked={p.previewOn} onchange={(e) => p.onpreview(e.currentTarget.checked)} />
      {t("ui.splitPreview")}
    </label>
  </div>

  <div class="pane" role="tabpanel">
    {#if p.tab === "spread"}
      {#key p.song}
        <SpreadDialog
          embedded
          song={p.song}
          {...p.colors ? { colors: p.colors } : {}}
          profile={p.profile}
          locked={p.locked}
          initialSource={p.spreadSource}
          where={p.where}
          onseek={p.onseek}
          onsplit={() => p.ontab("split")}
          ontrim={trimOn ? () => p.ontab("trim") : undefined}
          onapply={(command) => p.onapply(command, "spread")}
          onclose={() => {}}
        />
      {/key}
    {:else if p.tab === "merge"}
      {#key p.song}
        <MergeDialog
          embedded
          song={p.song}
          {...p.colors ? { colors: p.colors } : {}}
          profile={p.profile}
          locked={p.locked}
          activeTrackId={p.activeTrackId}
          cursor={p.cursor}
          listening={p.listening ?? false}
          {...p.onlisten ? { onlisten: p.onlisten } : {}}
          {...p.onstoplisten ? { onstoplisten: p.onstoplisten } : {}}
          lab={p.mergeLab ?? false}
          listenAt={p.listenAt}
          {...p.ondropped ? { ondropped: p.ondropped } : {}}
          initialTarget={p.mergeTarget}
          where={p.where}
          onseek={p.onseek}
          onapply={(command, into) => p.onapply(command, "merge", into)}
          onclose={() => {}}
        />
      {/key}
    {:else if p.tab === "plan" && trimOn}
      {#key p.song}
        <FitPlanPanel
          song={p.song}
          {...p.colors ? { colors: p.colors } : {}}
          profile={p.profile}
          locked={p.locked}
          activeTrackId={p.activeTrackId}
          where={p.where}
          cursor={p.cursor}
          listening={p.listening ?? false}
          listenAt={p.listenAt}
          onlisten={p.onlisten}
          onstoplisten={p.onstoplisten}
          compare={p.compare}
          marked={p.markvoices}
          onmarks={p.onplanmarks}
          ontrack={p.ontrack}
          onseek={p.onseek}
          ontab={p.ontab}
          onapply={(command, into) => p.onapply(command, "fitPlan", into)}
        />
      {/key}
    {:else if p.tab === "trim" && trimOn}
      {#key p.song}
        <TrimPanel
          song={p.song}
          {...p.colors ? { colors: p.colors } : {}}
          profile={p.profile}
          locked={p.locked}
          chars={p.chars}
          books={perPart || split?.result.needed ? books : undefined}
          cursor={p.cursor}
          listening={p.listening ?? false}
          listenAt={p.listenAt}
          onlisten={p.onlisten}
          onstoplisten={p.onstoplisten}
          onmarks={p.ontrimmarks}
          onseek={p.onseek}
          ontab={p.ontab}
          onapply={(command) => p.onapply(command, "fitTrim")}
        />
      {/key}
    {:else if perPart}
      <ScrollPanel song={p.song} title={p.title} profile={p.profile} locked={p.locked} onfewer={p.onfewer} onspot={(id, spot) => {
        dialog.close();
        p.onspot(id, spot);
      }} />
    {:else if p.splitProgress}
      <p class="muted" role="status">
        {p.progressLabel(p.splitProgress)} {Math.round(p.splitProgress.fraction * 100)}%
      </p>
    {:else if split}
      {#if ways && way && p.ways}
        <BookWayCards
          {ways}
          chosen={way}
          profile={p.profile}
          {firstSeat}
          {firstMax}
          adding={p.ways.adding}
          listening={p.wayListening}
          onpick={(w) => {
            p.onstoplisten?.();
            p.ways?.pick(w);
          }}
          onfirstseat={p.onfirstseat}
          onlisten={(key, ids) => p.onlistenway(way, key, ids)}
          onapply={p.onapplyway}
          onreduce={scores.some((s) => s.trackIds.length > firstSeat) ? () => p.ontab("merge", firstSeat) : undefined}
        />
      {/if}
      {#if trimOn && split.result.needed && split.result.parts.length > 1}
        <p><button class="small" onclick={() => p.ontab("trim")}>{t("ui.trimGo")}</button></p>
      {/if}
      <SplitPanel
        song={split.song}
        title={p.title}
        result={split.result}
        profile={p.profile}
        spread={split === p.split ? split.spread : undefined}
        {limit}
        maxChords={p.chordsOf}
        pasteLimit={p.profile.maxChordsPerPlayer}
        fewer={split === p.split ? p.fewer : undefined}
        onfewer={p.onfewer}
        spreadOn={p.spreadOn}
        thoroughOn={p.thoroughOn}
        onspread={p.onspread}
        onthorough={p.onthorough}
        fixed={p.fixed}
        cursor={p.cursor}
        onfix={p.onfix}
        onunfixall={p.onunfixall}
        saved={p.cutSaved ?? false}
        onmove={p.onmovecut}
        onpause={p.onpausecut}
        onturn={p.onturn}
        turning={p.turning}
        against={p.against ?? false}
        showCut={p.showCut}
        onshowncut={p.onshowncut}
        maxLength={p.profile.length.max}
        onspot={(id, spot) => {
          dialog.close();
          p.onspot(id, spot);
        }}
        onfixlengths={(ids) => {
          dialog.close();
          p.onfixlengths(ids, true);
        }}
        onseek={p.onseek}
        maxBooks={p.profile.scoreBook.maxScores}
      />
    {:else if p.splitError}
      <p class="msg-error">{p.splitError}</p>
    {:else}
      <p class="muted">{p.progressLabel({ stage: "split", fraction: 0 })}</p>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(760px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
  }
  header,
  .tabs,
  .headline {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
  }
  .spacer {
    flex: 1;
  }
  .summary {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 6px 10px;
    margin: 8px 0;
  }
  .scores {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 4px;
    max-height: 30dvh;
    overflow-y: auto;
  }
  .score + .score {
    border-top: 1px dashed var(--line);
    padding-top: 4px;
  }
  .bar-row {
    display: grid;
    grid-template-columns: minmax(0, 14em) 1fr 4em;
    align-items: center;
    gap: 8px;
    font-size: var(--size-body);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    margin-right: 4px;
    vertical-align: middle;
  }
  .bar {
    height: 8px;
    border-radius: var(--radius-check);
    background: color-mix(in srgb, var(--line) 60%, transparent);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .fill.full {
    background: var(--danger);
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .tabs {
    border-bottom: 1px solid var(--line);
    margin-top: 8px;
  }
  .tabs button[role="tab"] {
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: none;
    color: inherit;
    padding: 6px 10px;
  }
  .tabs button.on {
    border-bottom-color: var(--accent-focus);
    font-weight: 600;
  }
  .preview {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: var(--size-body);
  }
  .pane {
    padding-top: 6px;
  }
  .warn {
    color: var(--danger);
  }
  @media (max-width: 520px) {
    .bar-row {
      grid-template-columns: minmax(0, 8em) 1fr 3.5em;
    }
  }
  .loose {
    margin: 4px 0;
  }
</style>
