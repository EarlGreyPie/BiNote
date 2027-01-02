<script lang="ts">
  /** 물음 창 하나 (ask.svelte.ts). 다른 창 위에도 뜨도록 모달로 연다. 한 번에 하나만 보이고, 답하면 다음 물음이 뜬다 */
  import { onMount } from "svelte";
  import { settle, type Asking } from "./ask.svelte";
  import { t } from "./i18n.svelte";

  let { item }: { item: Asking } = $props();

  let dialog: HTMLDialogElement;
  let other = $state<HTMLButtonElement | undefined>(undefined);
  let main = $state<HTMLButtonElement | undefined>(undefined);
  let input = $state<HTMLInputElement | undefined>(undefined);
  // svelte-ignore state_referenced_locally
  let value = $state(item.kind === "text" ? item.options.initial : "");
  let problem = $state("");
  let skip = $state(false);
  /** 이미 답했는지 (단추와 창 닫힘이 겹쳐 두 번 답하지 않게) */
  let done = false;

  // 한 번만 연다. $effect로 두면 다음 물음이 줄에 설 때마다 다시 돌아, 막 닫힌(close 이벤트를 기다리는) 물음이 도로 열린다
  onMount(() => {
    dialog.showModal();
    if (item.kind === "text") {
      input?.focus();
      input?.select();
    } else (item.options.danger ? other : main)?.focus();
  });

  function close() {
    done = true;
    dialog.close();
  }
  function reply(yes: boolean) {
    if (done || item.kind !== "ask") return;
    const { answer, options } = item;
    if (yes && skip) options.onskip?.();
    close();
    settle(item);
    answer(yes);
  }
  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (done || item.kind !== "text") return;
    const text = value.trim();
    problem = item.options.check?.(text) ?? "";
    if (problem) {
      input?.focus();
      return;
    }
    const answer = item.answer;
    close();
    settle(item);
    answer(text);
  }
  /** Esc, 또는 창이 다른 까닭으로 닫혔을 때: 답하지 않은 것으로 본다 */
  function onclose() {
    if (done) return;
    done = true;
    // 치우고 나면 item은 다음 물음(없으면 undefined)을 가리키므로 먼저 잡아 둔다
    const { answer } = item;
    settle(item);
    answer(undefined);
  }
  /** 이 창을 닫는 Esc가 뒤에 띄워 둔 창까지 닫지 않게 */
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") e.stopPropagation();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="ask" role={item.kind === "ask" ? "alertdialog" : "dialog"} aria-labelledby="ask-title" aria-describedby={item.kind === "ask" && item.options.body ? "ask-body" : undefined} {onclose} {onkeydown}>
  <h2 id="ask-title">{item.options.title}</h2>
  {#if item.kind === "ask"}
    {#if item.options.body}<p id="ask-body">{item.options.body}</p>{/if}
    {#if item.options.onskip}<label class="skip"><input type="checkbox" bind:checked={skip} /><span>{t("ui.askSkip")}</span></label>{/if}
    <footer>
      <button bind:this={other} onclick={() => reply(false)}>{item.options.other ?? t("ui.cancel")}</button>
      <button bind:this={main} class="primary" class:danger={item.options.danger} onclick={() => reply(true)}>{item.options.action}</button>
    </footer>
  {:else}
    <form onsubmit={submit} novalidate>
      <label>
        <span>{item.options.label}</span>
        <input
          bind:this={input}
          bind:value
          type="text"
          inputmode={item.options.numeric ? "numeric" : undefined}
          autocomplete="off"
          aria-invalid={problem !== ""}
          aria-describedby={problem ? "ask-problem" : undefined}
          oninput={() => (problem = "")}
        />
      </label>
      {#if problem}<p id="ask-problem" class="msg-error" role="alert">{problem}</p>{/if}
      <footer>
        <button type="button" onclick={() => dialog.close()}>{t("ui.cancel")}</button>
        <button class="primary">{item.options.action}</button>
      </footer>
    </form>
  {/if}
</dialog>

<style>
  .ask {
    width: min(400px, calc(100vw - 32px));
  }
  h2 {
    margin: 0;
    overflow-wrap: anywhere;
    word-break: keep-all;
  }
  p {
    margin: 8px 0 0;
    max-height: 50vh;
    overflow: auto;
    white-space: pre-line;
    overflow-wrap: anywhere;
    word-break: keep-all;
    color: var(--text-secondary);
  }
  label {
    display: grid;
    gap: 4px;
    margin-top: 12px;
    font-size: var(--size-label);
    color: var(--text-secondary);
  }
  label.skip {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  input:not([type="checkbox"]) {
    width: 100%;
    font-size: var(--size-body);
    color: var(--text-primary);
  }
  input[aria-invalid="true"] {
    border-color: var(--state-error);
  }
  .msg-error {
    margin-top: 4px;
    font-size: var(--size-label);
  }
  footer {
    margin-top: 16px;
  }
</style>
