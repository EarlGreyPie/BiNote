<script lang="ts" module>
  import type { TopicStatus } from "./guide/engine";
  /** 기능 따라 하기 목록 한 줄 */
  export interface GuideTopicRow {
    readonly id: string;
    readonly title: string;
    readonly about: string;
    readonly minutes: number;
    readonly status: TopicStatus;
    /** 골라서 하는 "더 해 보기" 조각 */
    readonly parts: readonly { readonly id: string; readonly title: string }[];
  }
</script>

<script lang="ts">
  import { EXAMPLES, type ExampleId } from "./examples";
  import { i18n, t } from "./i18n.svelte";
  import { quickGuideUrl } from "./links";

  /**
   * "처음이라면" 카드 (실험실 "예제 곡"): 세 걸음(음 넣기·듣기·게임에 넣기)과 예제 곡 목록.
   * 첫 화면에서는 카드로 두고(닫으면 이 브라우저에서 다시 안 보임), ? 메뉴로 열면 같은 내용을 창으로 띄운다.
   * 화면 자리가 아니라 명령·메뉴 이름으로 가리킨다 (배치가 바뀌어도 글이 낡지 않게)
   */
  interface Props {
    /** 창으로 띄울지 (? 메뉴로 열었을 때) */
    dialog?: boolean;
    onexample: (id: ExampleId) => void;
    /** 기능 따라 하기 주제 (없으면 묶음을 숨긴다) */
    topics?: readonly GuideTopicRow[];
    /** 예제 곡 따라 하기 주제 (id = 예제 id). 있으면 예제 줄에 "따라 하기"를 단다 */
    examples?: readonly GuideTopicRow[];
    /** 주제(조각)를 연다 */
    /** view: 예제 따라 하기를 그 보기로 연다 (기타 예제를 피아노 롤로 하고 싶을 때) */
    onguide?: (topic: string, part?: string, view?: "roll" | "tab") => void;
    onclose: () => void;
  }

  let { dialog = false, onexample, topics = [], examples = [], onguide, onclose }: Props = $props();
  /** 못 하는 주제는 숨기지 않고 흐리게 목록 끝에 */
  /** 기능 주제 차례 (소리 준비 → 게임에 넣기 → MIDI 건반 → MIDI 파일 → 명령 찾기). 목록에 없는 주제는 뒤에 */
  const ORDER = ["sound", "game", "midi", "midiFile", "finder"];
  const rank = (id: string) => (ORDER.indexOf(id) + ORDER.length + 1) % (ORDER.length + 1);
  const sorted = $derived([...topics].sort((a, b) => rank(a.id) - rank(b.id)));
  const rows = $derived([...sorted.filter((r) => r.status.kind !== "unavailable"), ...sorted.filter((r) => r.status.kind === "unavailable")]);
  let unfolded = $state<string | undefined>();

  let box = $state<HTMLDialogElement>();
  $effect(() => {
    if (dialog) box?.showModal();
  });

  function pick(id: ExampleId) {
    if (dialog) box?.close();
    onexample(id);
  }
  function guideOpen(topic: string, part?: string, view?: "roll" | "tab") {
    if (dialog) box?.close();
    onguide?.(topic, part, view);
  }
  /** 예제를 묶는 보기: 피아노롤은 모든 예제, 타브는 기타 예제만 */
  const VIEWS = [
    { view: "roll", label: "ui.pianoRoll" },
    { view: "tab", label: "ui.tabView" },
  ] as const;
  /** 줄 오른쪽 회색 글: 걸리는 시간 · 진행 */
  const metaText = (row: GuideTopicRow) => t("guide.minutes", { n: row.minutes }) + (statusText(row.status) ? ` · ${statusText(row.status)}` : "");
  const statusText = (s: TopicStatus) =>
    s.kind === "new" ? "" : s.kind === "doing" ? t("guide.statusDoing", { at: s.at, of: s.of }) : s.kind === "done" ? t("guide.statusDone") : t(s.why);
</script>

{#snippet body()}
  <div class="head">
    <h2>{t("ui.firstStepsTitle")}</h2>
    {#if !dialog}
      <button class="icon close" title={t("ui.firstStepsClose")} aria-label={t("ui.firstStepsClose")} onclick={onclose}>×</button>
    {/if}
  </div>
  <p class="lead">{t("ui.firstStepsLead")}</p>
  <ol>
    <li>{t("ui.firstStepsStep1")}</li>
    <li>{t("ui.firstStepsStep2")}</li>
    <li>{t("ui.firstStepsStep3")}</li>
  </ol>
  <h3>{t("ui.firstStepsExamples")}</h3>
  <!-- 보기(피아노롤·타브)마다 묶는다. 한 줄 = 곡 하나: 누르면 그 보기로 예제를 열고 따라 하기를 시작한다 (따라 하기가 없으면 예제만 연다) -->
  {#each VIEWS as v (v.view)}
    {@const list = EXAMPLES.filter((ex) => v.view === "roll" || ex.view === "tab")}
    <h4>{t(v.label)}</h4>
    <ul class="rows">
      {#each list as ex (ex.id)}
        {@const lesson = onguide ? examples.find((r) => r.id === ex.id) : undefined}
        <li>
          {#if lesson}
            <button class="row" data-guide={v.view === ex.view ? `guide.topic.${ex.id}` : `guide.topic.${ex.id}.${v.view}`} onclick={() => guideOpen(ex.id, undefined, v.view)}>
              <span class="line"><span class="name">{t(ex.title)}{lesson.status.kind === "done" ? " ✓" : ""}</span><span class="meta">{metaText(lesson)}</span></span>
              <span class="about">{t(ex.about)}</span>
            </button>
          {:else}
            <button class="row" data-guide="firstSteps.example.{ex.id}" onclick={() => pick(ex.id)}>
              <span class="line"><span class="name">{t(ex.title)}</span></span>
              <span class="about">{t(ex.about)}</span>
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/each}
  {#if rows.length > 0 && onguide}
    <h3>{t("guide.listTitle")}</h3>
    <ul class="rows">
      {#each rows as row (row.id)}
        {@const off = row.status.kind === "unavailable"}
        <li class:off>
          <button class="row" data-guide="guide.topic.{row.id}" disabled={off} onclick={() => guideOpen(row.id)}>
            <span class="line"><span class="name">{row.title}{row.status.kind === "done" ? " ✓" : ""}</span><span class="meta">{metaText(row)}</span></span>
            <span class="about">{row.about}</span>
          </button>
          {#if row.parts.length > 0 && !off}
            <button class="link more" onclick={() => (unfolded = unfolded === row.id ? undefined : row.id)} aria-expanded={unfolded === row.id}>{t("guide.moreParts").replace(/[:：]\s*$/, "")} {unfolded === row.id ? "▾" : "▸"}</button>
            {#if unfolded === row.id}
              <!-- 더 해 보기 조각도 같은 줄 모양으로 (안으로 들여 한 단계 아래임을 보인다) -->
              <ul class="rows parts">
                {#each row.parts as p (p.id)}
                  <li><button class="row" data-guide="guide.part.{row.id}.{p.id}" onclick={() => guideOpen(row.id, p.id)}><span class="line"><span class="name">{p.title}</span></span></button></li>
                {/each}
              </ul>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <p class="foot">
    <a class="link" href={quickGuideUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.firstStepsQuick")}</a>
    {#if !dialog}<span class="muted"> · {t("ui.firstStepsReopen")}</span>{/if}
  </p>
{/snippet}

{#if dialog}
  <dialog bind:this={box} {onclose} class="first-steps">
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
    width: min(440px, calc(100vw - 32px));
    box-sizing: border-box;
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
    margin: 12px 0 4px;
    font-size: var(--size-body);
  }
  .lead {
    margin: 4px 0 8px;
  }
  ol {
    margin: 0;
    padding-left: 1.4em;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  h4 {
    margin: 8px 0 4px;
    font-size: var(--size-label);
    font-weight: 500;
    color: var(--muted);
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
  /* 한 줄 = 단추 하나: 곡·주제 이름과 시간, 그 아래 회색 설명 */
  .row {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    text-align: start;
    padding: 6px 10px;
    min-height: 0;
    height: auto;
  }
  .line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .name {
    font-weight: 600;
  }
  .meta,
  .about {
    color: var(--muted);
    font-size: var(--size-caption);
    font-weight: 400;
  }
  .meta {
    flex: none;
  }
  /* 더 해 보기: 줄 아래 작은 글자 단추 (상자 없이) */
  .more {
    align-self: flex-start;
    border: none;
    background: none;
    min-height: 0;
    padding: 0 10px;
    color: var(--accent);
    font-size: var(--size-caption);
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
    color: var(--accent);
    text-decoration: underline;
  }
</style>
