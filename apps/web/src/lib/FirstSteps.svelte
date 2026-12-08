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
  const rows = $derived([...topics.filter((r) => r.status.kind !== "unavailable"), ...topics.filter((r) => r.status.kind === "unavailable")]);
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
  <ul class="examples">
    {#each EXAMPLES as ex (ex.id)}
      {@const lesson = examples.find((r) => r.id === ex.id)}
      <li>
        <button data-guide="firstSteps.example.{ex.id}" onclick={() => pick(ex.id)}>{t(ex.title)}</button>
        <span class="muted">{t(ex.about)}</span>
        {#if lesson && onguide}
          <button class="link" data-guide="guide.topic.{ex.id}" onclick={() => guideOpen(ex.id)}>
            {t("guide.exampleFollow")}{lesson.status.kind === "done" ? " ✓" : ""}
          </button>
          {#if ex.view === "tab"}
            <!-- 기타 곡도 피아노 롤로 찍는 사람이 있으니 같은 걸음을 피아노 롤에서도 할 수 있다 -->
            <button class="link" data-guide="guide.topic.{ex.id}.roll" onclick={() => guideOpen(ex.id, undefined, "roll")}>{t("guide.exampleFollowRoll")}</button>
          {/if}
          <span class="muted">{t("guide.minutes", { n: lesson.minutes })}{statusText(lesson.status) ? ` · ${statusText(lesson.status)}` : ""}</span>
        {/if}
      </li>
    {/each}
  </ul>
  {#if rows.length > 0 && onguide}
    <h3>{t("guide.listTitle")}</h3>
    <ul class="examples topics">
      {#each rows as row (row.id)}
        {@const off = row.status.kind === "unavailable"}
        <li class:off>
          <button data-guide="guide.topic.{row.id}" disabled={off} onclick={() => guideOpen(row.id)}>
            {row.title}{row.status.kind === "done" ? " ✓" : ""}
          </button>
          <span class="muted">{row.about} · {t("guide.minutes", { n: row.minutes })}{statusText(row.status) ? ` · ${statusText(row.status)}` : ""}</span>
          {#if row.parts.length > 0 && !off}
            <button class="link" onclick={() => (unfolded = unfolded === row.id ? undefined : row.id)} aria-expanded={unfolded === row.id}>{t("guide.moreParts")}</button>
            {#if unfolded === row.id}
              <span class="parts">
                {#each row.parts as p (p.id)}<button class="small" onclick={() => guideOpen(row.id, p.id)}>{p.title}</button>{/each}
              </span>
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
  .examples {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .examples li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .topics .off {
    opacity: 0.6;
  }
  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    width: 100%;
  }
  .foot {
    margin: 12px 0 0;
  }
  .foot .link {
    color: var(--accent);
    text-decoration: underline;
  }
</style>
