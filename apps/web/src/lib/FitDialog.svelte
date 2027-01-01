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
  import FitPane from "./FitPane.svelte";
  import FitPart from "./FitPart.svelte";
  import Icon from "./Icon.svelte";
  import { bookWayName, changesSong } from "./bookWayName";
  import { loadStored, saveStored } from "./persist";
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
   * 다섯 칸의 뼈대가 같다: 접힌 요약 한 줄 → 늘 같은 높이의 탭 줄 → 이 안에서만 스크롤하는 본문 → 늘 보이는 바닥 줄 (FitPane).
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
  const split = $derived(way && changesSong(way) ? way.plan : p.split);
  /** 나누는 중이 아니고 보일 결과가 있는지 */
  const ready = $derived(!p.profile.scoreBook.perPart && !p.splitProgress && !!split);
  /** 선택한 방법이 곡을 바꿔야 하는 것이면 바닥 줄에 실행 버튼을 둔다 */
  const applyWay = $derived(ready && way && changesSong(way) ? way : undefined);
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

  // 요약은 처음에 접혀 있고, 직접 펼치거나 접은 상태를 기억한다
  const SUMMARY_KEY = "mmlce.fitSummary";
  let summaryOpen = $state(loadStored(SUMMARY_KEY, (raw) => raw === "1"));
  function setSummary(open: boolean) {
    if (open === summaryOpen) return;
    summaryOpen = open;
    saveStored(SUMMARY_KEY, open ? "1" : "0");
  }

  // 폰에서는 탭 줄을 옆으로 밀어 보므로, 고른 탭이 보이게 한다
  let strip: HTMLElement;
  $effect(() => {
    void p.tab;
    strip.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
</script>

<dialog bind:this={dialog} onclose={p.onclose}>
  <div class="frame">
  <header>
    <h2>{t("ui.menuFitChars")}</h2>
    <span class="spacer"></span>
    <button class="small" onclick={() => dialog.close()}>{t("ui.close")}</button>
  </header>
  <!-- 요약: 처음에는 한 줄로 접혀 있고, 펼치면 악보마다 트랙 글자 수 막대 (한도를 넘으면 경고 색). 모든 칸에서 같다 -->
  <details class="summary" bind:open={() => summaryOpen, setSummary}>
    <summary>
      {#if !p.chars}
        <span class="muted">{t("ui.fitCounting")}</span>
      {:else if over > 0}
        <span class="msg-warn">{t("ui.fitOver", { count: over, limit })}</span>
      {:else}
        <span>{t("ui.fitAllIn", { limit })}</span>
      {/if}
      <span class="muted">{t("ui.fitPlanTracks", { count: p.song.tracks.length })}{#if books !== undefined}{" · "}{t(perPart ? "ui.scrollCount" : "ui.fitPlanVolumes", { count: books })}{/if}</span>
      <span class="spacer"></span>
      <span class="fold">{t("ui.fitSummary")} <Icon name="chevron-down" size={16} /></span>
    </summary>
    <p class="muted intro">{t("ui.fitIntro", { limit })}</p>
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
  </details>
  {#if slotFit && slotFit.swaps.length > 0}
      <div class="slot-fit">
        <button class="small" title={t("ui.slotFitHelp")} onclick={() => p.onapply(fitSlotsSong(p.profile, p.locked, t("ui.slotFit")))}>{t("ui.slotFit")}</button>
        <SlotSwapNote profile={p.profile} swaps={slotFit.swaps} name={nameOf} />
      </div>
    {/if}

  <div class="tabs" role="tablist" bind:this={strip}>
    {#each tabs as tab (tab.id)}
      <button role="tab" aria-selected={p.tab === tab.id} class:on={p.tab === tab.id} onclick={() => p.ontab(tab.id)}>{t(tab.label)}</button>
    {/each}
  </div>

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
    {:else}
      <FitPane>
        <p class="muted">{t(perPart ? "ui.scrollHelp" : "ui.fitSplitIntro")}</p>
        <FitPart kind="choose">
          {#if ready}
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
          onreduce={scores.some((s) => s.trackIds.length > firstSeat) ? () => p.ontab("merge", firstSeat) : undefined}
        />
      {/if}
          {/if}
          <div class="modes">
            {#if !perPart}
              <label title={t("ui.splitSpreadHint")}>
                <input type="checkbox" checked={p.spreadOn} onchange={(e) => p.onspread(e.currentTarget.checked)} />
                {t("ui.splitSpread")}
              </label>
              <label title={t("ui.splitThoroughHint")}>
                <input type="checkbox" checked={p.thoroughOn} onchange={(e) => p.onthorough(e.currentTarget.checked)} />
                {t("ui.splitThorough")}
              </label>
            {/if}
            <label title={t("ui.splitPreviewHelp")}>
              <input type="checkbox" checked={p.previewOn} onchange={(e) => p.onpreview(e.currentTarget.checked)} />
              {t("ui.splitPreview")}
            </label>
          </div>
        </FitPart>
        {#if perPart}
      <ScrollPanel song={p.song} title={p.title} profile={p.profile} locked={p.locked} onfewer={p.onfewer} onspot={(id, spot) => {
        dialog.close();
        p.onspot(id, spot);
      }} />
        {:else if ready && split}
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
      >
        {#snippet more()}
          {#if trimOn && split.result.needed && split.result.parts.length > 1}
            <div><button class="small" onclick={() => p.ontab("trim")}>{t("ui.trimGo")}</button></div>
          {/if}
        {/snippet}
      </SplitPanel>
        {/if}

        {#snippet note()}
          {#if perPart}
            <span>{t("ui.scrollCount", { count: scrolls })}</span>
            <span class="muted">{t("ui.fitSplitKeeps")}</span>
          {:else if p.splitProgress}
            <progress max="100" value={Math.round(p.splitProgress.fraction * 100)} aria-label={t("ui.split")}></progress>
            <span>{p.progressLabel(p.splitProgress)} {Math.round(p.splitProgress.fraction * 100)}%</span>
          {:else if split}
            <span>{t("ui.fitPlanVolumes", { count: split.result.parts.length })}</span>
            {#if !applyWay}<span class="muted">{t("ui.fitSplitKeeps")}</span>{/if}
          {:else if p.splitError}
            <span class="msg-error">{p.splitError}</span>
          {:else}
            <span class="muted">{p.progressLabel({ stage: "split", fraction: 0 })}</span>
          {/if}
        {/snippet}
        {#snippet action()}
          {#if applyWay}
            <button class="primary" title={t("ui.bookWayApplyHelp")} onclick={() => p.onapplyway(applyWay)}>{t("ui.bookWayApply", { name: bookWayName(applyWay, t) })}</button>
          {/if}
        {/snippet}
      </FitPane>
    {/if}
  </div>
  </div>
</dialog>

<style>
  dialog {
    width: min(760px, calc(100vw - 32px));
    /* 칸을 바꿔도 창 크기와 탭 줄 자리가 그대로이게 높이를 고정한다 */
    height: min(750px, calc(100dvh - 48px));
    max-height: none;
    overflow: hidden;
    box-sizing: border-box;
  }
  dialog[open] {
    display: flex;
  }
  /* 탭 줄과 아래 줄이 창 가장자리까지 닿게, 창의 공통 안 여백(controls.css)만큼 밖으로 넓힌다 */
  .frame {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    margin: calc(-1 * var(--space-5)) calc(-1 * var(--space-6)) calc(-1 * var(--space-6));
  }
  .frame > * {
    flex: none;
  }
  header {
    /* 창 자체는 스크롤하지 않는다. 공통 header의 sticky를 두면 .frame의 음수 여백만큼 내려와 요약을 덮는다 */
    position: static;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px 8px;
  }
  h2 {
    margin: 0;
  }
  .spacer {
    flex: 1;
  }
  .summary {
    border-top: 1px solid var(--line-faint);
  }
  summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    min-height: 36px;
    padding: 4px 16px;
    box-sizing: border-box;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary:hover {
    background: var(--bg-hover);
  }
  .fold {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .fold :global(svg) {
    transition: rotate 120ms;
  }
  .summary[open] .fold :global(svg) {
    rotate: 180deg;
  }
  .intro {
    margin: 0;
    padding: 0 16px 4px;
  }
  .slot-fit {
    padding: 4px 16px;
  }
  .scores {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 4px 16px 8px;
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
    display: flex;
    gap: 4px;
    padding: 0 12px;
    border-bottom: 1px solid var(--line);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tabs button[role="tab"] {
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: none;
    color: inherit;
    padding: 6px 10px;
    flex: none;
    white-space: nowrap;
  }
  .tabs button.on {
    border-bottom-color: var(--accent-focus);
    font-weight: 600;
  }
  .modes {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
  }
  .modes label {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .frame > .pane {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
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
    margin: 8px 16px 0;
  }
</style>
