<script lang="ts" module>
  import type { TopicStatus } from "./guide/engine";
  /** 따라 하기 목록 한 줄 */
  export interface GuideTopicRow {
    readonly id: string;
    readonly title: string;
    readonly about: string;
    readonly minutes: number;
    readonly status: TopicStatus;
    /** 골라서 하는 "더 해 보기" 조각 (진행: 끝, 하는 중) */
    readonly parts: readonly { readonly id: string; readonly title: string; readonly state?: "done" | "doing" }[];
  }
  /** 보기 단추 하나 */
  export type GuideView = "roll" | "tab" | "staff";
  /** 이어 하기 줄 (하던 주제가 있을 때) */
  export interface GuideResume {
    readonly topic: string;
    readonly part: string;
    readonly label: string;
  }
</script>

<script lang="ts">
  import { EXAMPLES, type ExampleId } from "./examples";
  import { i18n, t } from "./i18n.svelte";
  import { guideUrl, quickGuideUrl } from "./links";

  /**
   * 튜토리얼 창·카드 (설계_단축키_튜토리얼 13장): 배우는 차례대로 세 묶음
   * ① 시작하기(소리 준비 → 기본 기능 써 보기 → 게임에 넣기) ② 예제 곡으로 연습하기 ③ 기능별로 써 보기.
   * 곡·주제 하나에 한 줄이고, 보기는 줄 오른쪽 보기 단추로 고른다. 하던 주제가 있으면 맨 위에 "이어 하기".
   * 창이 넉넉하면 두 기둥(①② | ③), 좁으면 한 기둥, 폰은 ③을 접어 둔다. 누르는 것은 모두 컨트롤 높이(PC 32px, 터치 44px)를 지킨다.
   * 첫 화면에서는 카드로 두고(닫으면 이 브라우저에서 다시 안 보임), ? 메뉴로 열면 같은 내용을 창으로 띄운다.
   * 화면 자리가 아니라 명령·메뉴 이름으로 가리킨다 (배치가 바뀌어도 글이 낡지 않게)
   */
  interface Props {
    /** 창으로 띄울지 (? 메뉴로 열었을 때) */
    dialog?: boolean;
    onexample: (id: ExampleId) => void;
    /** 기능 따라 하기 주제 (소리 준비·게임에 넣기는 ①, 나머지는 ③). 없으면 예제만 보인다 */
    topics?: readonly GuideTopicRow[];
    /** 예제 곡 따라 하기 주제 (id = 예제 id). 있으면 예제 줄이 따라 하기를 연다 */
    examples?: readonly GuideTopicRow[];
    /** 기본 기능 써 보기 (키보드용, 터치용). 첫 줄이 이 기기에 맞는 것, 둘째가 "터치로 하기"·"키보드로 하기" 단추 */
    basics?: readonly GuideTopicRow[];
    /** 기본 기능 써 보기의 기본 조각을 끝냈는지 (아니면 예제 묶음 제목 옆에 흐린 안내) */
    basicsDone?: boolean;
    /** 글쇠판이 있을 법한 기기 (둘째 기본 기능 단추 글: 터치로 하기 / 키보드로 하기) */
    keyboard?: boolean;
    resume?: GuideResume | undefined;
    /** 주제(조각)를 연다. view: 그 보기로 */
    onguide?: (topic: string, part?: string, view?: GuideView) => void;
    /** 단축키 목록 (단축키 창) */
    onkeymap?: () => void;
    onclose: () => void;
  }

  let { dialog = false, onexample, topics = [], examples = [], basics = [], basicsDone = false, keyboard = true, resume, onguide, onkeymap, onclose }: Props = $props();

  /** ① 시작하기 묶음의 기능 주제 (기본 기능 써 보기는 이 둘 사이) */
  const START = ["sound", "game"];
  const startRow = (id: string) => topics.find((r) => r.id === id);
  /** ③ 기능별로 써 보기: 명령 찾기 → MIDI 건반 → MIDI 파일 (못 하는 주제는 흐리게 끝에) */
  const ORDER = ["finder", "midi", "midiFile"];
  const rank = (id: string) => (ORDER.indexOf(id) + ORDER.length + 1) % (ORDER.length + 1);
  const featureRows = $derived.by(() => {
    const list = topics.filter((r) => !START.includes(r.id)).sort((a, b) => rank(a.id) - rank(b.id));
    return [...list.filter((r) => r.status.kind !== "unavailable"), ...list.filter((r) => r.status.kind === "unavailable")];
  });
  /** 펼친 "더 해 보기" (하는 중인 조각이 있는 주제는 처음부터 펼친다) */
  let unfolded = $state<Record<string, boolean>>({});
  const isOpen = (row: GuideTopicRow) => unfolded[row.id] ?? row.parts.some((p) => p.state === "doing");
  /** 폰: ③을 접어 둔다 */
  const phone = typeof matchMedia === "function" && matchMedia("(max-width: 600px)").matches;

  let box = $state<HTMLDialogElement>();
  $effect(() => {
    if (dialog) box?.showModal();
  });

  function pick(id: ExampleId) {
    if (dialog) box?.close();
    onexample(id);
  }
  function guideOpen(topic: string, part?: string, view?: GuideView) {
    if (dialog) box?.close();
    onguide?.(topic, part, view);
  }
  function keymapOpen() {
    if (dialog) box?.close();
    onkeymap?.();
  }
  const VIEW_LABEL = { roll: "ui.pianoRoll", tab: "ui.tabView", staff: "ui.staffView" } as const;
  /** 예제의 보기 단추: 그 곡의 기본 보기 먼저, 기타 예제는 피아노롤도 (예제를 오선보로 하는 것은 이번 범위가 아님) */
  const exampleViews = (view: "roll" | "tab"): GuideView[] => (view === "tab" ? ["tab", "roll"] : ["roll"]);
  /** 줄 오른쪽 회색 글: 걸리는 시간 · 진행 */
  const metaText = (row: GuideTopicRow) => t("guide.minutes", { n: row.minutes }) + (statusText(row.status) ? ` · ${statusText(row.status)}` : "");
  const statusText = (s: TopicStatus) =>
    s.kind === "new" ? "" : s.kind === "doing" ? t("guide.statusDoing", { at: s.at, of: s.of }) : s.kind === "done" ? t("guide.statusDone") : t(s.why);
  const partState = (state: "done" | "doing" | undefined) => (state === "done" ? " ✓" : state === "doing" ? ` · ${t("guide.partDoing")}` : "");
</script>

<!-- 주제 한 줄: 줄 단추(이름·설명) + 오른쪽 보기 단추 + 아래 "더 해 보기 n개" 접기 단추 -->
{#snippet topicRow(row: GuideTopicRow, views: readonly GuideView[], extra: { label: string; topic: string } | undefined)}
  {@const off = row.status.kind === "unavailable"}
  <li class:off>
    <div class="row-box">
      <button class="row" data-guide="guide.topic.{row.id}" disabled={off} onclick={() => guideOpen(row.id)}>
        <span class="name">{row.title}{row.status.kind === "done" ? " ✓" : ""}</span>
        <span class="about">{row.about} · {metaText(row)}</span>
      </button>
      {#if (views.length > 1 || extra) && !off}
        <span class="chips">
          {#each views as v (v)}<button class="chip" data-guide="guide.topic.{row.id}.{v}" onclick={() => guideOpen(row.id, undefined, v)}>{t(VIEW_LABEL[v])}</button>{/each}
          {#if extra}<button class="chip" data-guide="guide.topic.{extra.topic}" onclick={() => guideOpen(extra.topic)}>{extra.label}</button>{/if}
        </span>
      {:else if views.length === 1}
        <span class="chips"><span class="chip tag">{t(VIEW_LABEL[views[0]!])}</span></span>
      {/if}
    </div>
    {#if row.parts.length > 0 && !off}
      <button class="fold" data-guide="guide.more.{row.id}" onclick={() => (unfolded = { ...unfolded, [row.id]: !isOpen(row) })} aria-expanded={isOpen(row)}>
        {t("guide.moreCount", { n: row.parts.length })} {isOpen(row) ? "▾" : "▸"}
      </button>
      {#if isOpen(row)}
        <ul class="rows parts">
          {#each row.parts as p (p.id)}
            <li><button class="row part" data-guide="guide.part.{row.id}.{p.id}" onclick={() => guideOpen(row.id, p.id)}><span class="name">{p.title}{partState(p.state)}</span></button></li>
          {/each}
        </ul>
      {/if}
    {/if}
  </li>
{/snippet}

{#snippet exampleGroup()}
  <section class="group">
    <h3><span class="num">2</span>{t("ui.firstStepsExamples")} <span class="sub">{basicsDone || basics.length === 0 ? t("guide.groupExamplesSub") : t("guide.groupExamplesAfter")}</span></h3>
    <ul class="rows">
      {#each EXAMPLES as ex (ex.id)}
        {@const lesson = onguide ? examples.find((r) => r.id === ex.id) : undefined}
        {#if lesson}
          {@render topicRow(lesson, exampleViews(ex.view), undefined)}
        {:else}
          <li>
            <button class="row" data-guide="firstSteps.example.{ex.id}" onclick={() => pick(ex.id)}>
              <span class="name">{t(ex.title)}</span>
              <span class="about">{t(ex.about)}</span>
            </button>
          </li>
        {/if}
      {/each}
    </ul>
  </section>
{/snippet}

{#snippet body()}
  <div class="head">
    <h2>{t("ui.firstStepsTitle")}</h2>
    {#if !dialog}
      <button class="icon close" title={t("ui.firstStepsClose")} aria-label={t("ui.firstStepsClose")} onclick={onclose}>×</button>
    {/if}
  </div>
  <p class="lead">{onguide ? t("guide.cardLead") : t("ui.firstStepsLead")}</p>
  {#if resume && onguide}
    <button class="row resume" data-guide="guide.resume" onclick={() => guideOpen(resume.topic, resume.part)}>
      <span class="name">{t("guide.resume", { name: resume.label })}</span>
      <span class="about">{t("guide.resumeHint")}</span>
    </button>
  {/if}
  {#if onguide}
    <div class="cols">
      <div class="col">
        <section class="group">
          <h3><span class="num">1</span>{t("guide.groupStart")} <span class="sub">{t("guide.groupStartSub")}</span></h3>
          <ul class="rows">
            {#if startRow("sound")}{@render topicRow(startRow("sound")!, [], undefined)}{/if}
            {#if basics[0]}
              {@render topicRow(basics[0], ["roll", "tab", "staff"], basics[1] ? { label: t(keyboard ? "guide.basics.touchLink" : "guide.basics.keyboardLink"), topic: basics[1].id } : undefined)}
            {/if}
            {#if startRow("game")}{@render topicRow(startRow("game")!, [], undefined)}{/if}
          </ul>
        </section>
        {@render exampleGroup()}
      </div>
      <div class="col">
        {#if featureRows.length > 0}
          <details class="group features" open={!phone}>
            <summary><h3><span class="num">3</span>{t("guide.listTitle")} <span class="sub">{t("guide.groupFeaturesSub")}</span></h3></summary>
            <ul class="rows">
              {#each featureRows as row (row.id)}{@render topicRow(row, [], undefined)}{/each}
            </ul>
          </details>
        {/if}
        <p class="foot">
          <a class="link" href={quickGuideUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.firstStepsQuick")}</a>
          · <a class="link" href={guideUrl(i18n.locale)} target="_blank" rel="noopener">{t("guide.guidebook")}</a>
          {#if onkeymap}· <button class="link inline" onclick={keymapOpen}>{t("guide.keymapList")}</button>{/if}
          {#if !dialog}<br /><span class="muted">{t("ui.firstStepsReopen")}</span>{/if}
        </p>
      </div>
    </div>
  {:else}
    {@render exampleGroup()}
    <p class="foot">
      <a class="link" href={quickGuideUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.firstStepsQuick")}</a>
      {#if !dialog}<span class="muted"> · {t("ui.firstStepsReopen")}</span>{/if}
    </p>
  {/if}
{/snippet}

{#if dialog}
  <dialog bind:this={box} {onclose} class="first-steps wide">
    {@render body()}
    <div class="actions">
      <button onclick={() => box?.close()}>{t("ui.firstStepsClose")}</button>
    </div>
  </dialog>
{:else}
  <section class="first-steps card" aria-label={t("ui.firstStepsTitle")}>
    {@render body()}
  </section>
{/if}

<style>
  .first-steps {
    /* 누르는 것의 높이: 공통 UI 규격 컨트롤 높이 (PC 32px, 터치 44px) */
    --tap: 32px;
    width: min(440px, calc(100vw - 32px));
    box-sizing: border-box;
    container-type: inline-size;
  }
  :global([data-density="roomy"]) .first-steps {
    --tap: 44px;
  }
  /* 창: 넉넉하면 두 기둥이 되게 넓힌다 */
  .first-steps.wide {
    width: min(980px, calc(100vw - 32px));
  }
  .card {
    padding: 12px 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
    background: var(--panel);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  h2 {
    margin: 0;
    font-size: var(--size-title);
  }
  h3 {
    display: inline-flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 6px;
    margin: 12px 0 6px;
    font-size: var(--size-body);
  }
  .num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    align-self: center;
    width: 1.6em;
    height: 1.6em;
    line-height: 1;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent, #fff);
    font-size: var(--size-caption);
  }
  .sub {
    color: var(--muted);
    font-size: var(--size-label);
    font-weight: 400;
  }
  .lead {
    margin: 4px 0 8px;
  }
  .cols {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0 20px;
  }
  @container (min-width: 860px) {
    .cols {
      grid-template-columns: 1fr 1fr;
    }
  }
  .features summary {
    list-style: none;
    cursor: pointer;
  }
  .features summary::-webkit-details-marker {
    display: none;
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .rows li {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
  }
  .row-box {
    display: flex;
    align-items: stretch;
    gap: 6px;
  }
  /* 한 줄 = 단추 하나: 이름, 그 아래 회색 설명 · 시간 · 진행 */
  .row {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    text-align: start;
    padding: 6px 10px;
    min-height: var(--tap);
    height: auto;
  }
  .row.resume {
    width: 100%;
    margin-bottom: 4px;
    border-color: var(--accent-focus);
  }
  .name {
    font-weight: 600;
  }
  .about {
    color: var(--muted);
    font-size: var(--size-label);
    font-weight: 400;
  }
  /* 보기 단추: 줄 오른쪽 (좁으면 줄 아래로) */
  .chips {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
  }
  .chip {
    min-height: var(--tap);
    padding: 0 10px;
    border-radius: var(--radius-pill);
    font-size: var(--size-label);
  }
  .chip.tag {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line);
    color: var(--muted);
  }
  /* 더 해 보기: 줄 너비 전체를 쓰는 접기 단추 (안으로 들여서) */
  .fold {
    margin-left: 16px;
    min-height: var(--tap);
    text-align: start;
    padding: 0 10px;
    color: var(--accent-text);
    font-size: var(--size-label);
  }
  .rows .off {
    opacity: 0.6;
  }
  .parts {
    margin-left: 16px;
  }
  .foot {
    margin: 12px 0 0;
  }
  .foot .link {
    color: var(--accent-text);
    text-decoration: underline;
  }
  .link.inline {
    border: none;
    background: none;
    padding: 0;
    min-height: 0;
    font: inherit;
  }
</style>
