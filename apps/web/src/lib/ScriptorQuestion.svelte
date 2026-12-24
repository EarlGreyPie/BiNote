<script lang="ts">
  import { onMount } from "svelte";
  import { SEPARATOR_QUESTION, type ScriptorQuestion } from "./basicScriptor";
  import { i18n, t } from "./i18n.svelte";
  import { pickText } from "./scriptorOptions";

  /** 작업이 멈춰 묻는 것 (악기 분리 첫 사용 안내). Basic Scriptor가 준 글을 줄이지 않고 보이고, 대신 동의하지 않는다 */
  interface Props {
    question: ScriptorQuestion;
    /** 악기 분리를 "켜기"로 보낸 작업: 거절하면 나누지 않고 계속하는 것이 아니라 실패로 끝난다 */
    required: boolean;
    sending: boolean;
    onanswer: (accept: boolean) => void;
  }

  let { question, required, sending, onanswer }: Props = $props();

  let agreed = $state(false);
  // 고급 설정을 펼쳐 두면 물음이 창 아래로 밀려 보이지 않는다. 몇 분 기다린 끝에 나오는 것이라 놓치지 않게 보이는 곳으로 옮긴다
  let section: HTMLElement;
  onMount(() => section.scrollIntoView({ block: "nearest" }));
  const text = $derived(pickText(i18n.locale, question.text));
  const separator = $derived(question.kind === SEPARATOR_QUESTION);
</script>

<section bind:this={section} class="question" data-testid="scriptor-question" aria-labelledby="scriptor-question-title">
  <strong id="scriptor-question-title" role="status">{t(separator ? "ui.scriptorAskSeparator" : "ui.scriptorAsk")}</strong>
  {#if text}
    <!-- 긴 글을 키보드로도 굴려 읽게 초점을 받는다 -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="text" tabindex="0" role="region" aria-labelledby="scriptor-question-title">{text}</div>
    {#if question.consent}
      <label><input type="checkbox" bind:checked={agreed} disabled={sending} /> {t("ui.scriptorAgree")}</label>
    {/if}
    <div class="row">
      <button class="primary" disabled={sending || (question.consent && !agreed)} onclick={() => onanswer(true)}>{t(question.consent ? "ui.scriptorAgreeGo" : "ui.scriptorGo")}</button>
      <button disabled={sending} onclick={() => onanswer(false)}>{t(!separator ? "ui.scriptorDecline" : required ? "ui.scriptorDeclineStop" : "ui.scriptorDeclineSeparator")}</button>
    </div>
    {#if separator}<p class="muted">{t(required ? "ui.scriptorAskTimeoutStop" : "ui.scriptorAskTimeout")}</p>{/if}
  {:else}
    <p class="muted">{t("ui.scriptorAskThere")}</p>
  {/if}
</section>

<style>
  .question {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 10px;
    margin-top: 10px;
  }
  .text {
    white-space: pre-line;
    overflow-wrap: anywhere;
    max-height: 220px;
    overflow-y: auto;
    margin: 6px 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
  p {
    margin: 6px 0 0;
    font-size: var(--size-label);
  }
</style>
