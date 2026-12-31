<script lang="ts">
  import { t } from "./i18n.svelte";

  /** 악보 제목 복사 버튼 (MML로 내보내기, 악보책 나누기). 누르면 복사한 제목을 옆에 잠깐 보인다 */
  interface Props {
    /** 복사할 제목 (pasteTitle). 비었으면 곡 제목이 없다고 알린다 */
    title: string;
    /** 버튼을 구분할 이름: "악보2 · 첫째 연주자", "1권 악보2" */
    name: string;
    /** 줄 오른쪽 끝에 붙인다. 알림은 버튼 왼쪽(좁으면 아래)에 나와 버튼이 움직이지 않는다 */
    end?: boolean;
  }
  let { title, name, end = false }: Props = $props();

  let note = $state<{ readonly title: string; readonly text: string; readonly bad: boolean } | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(timer));
  async function copy() {
    const sent = title;
    clearTimeout(timer);
    if (!sent) {
      note = { title: sent, text: t("ui.titleNone"), bad: true };
      return;
    }
    try {
      await navigator.clipboard.writeText(sent);
      note = { title: sent, text: t("ui.titleCopied", { title: sent }), bad: false };
      timer = setTimeout(() => (note = undefined), 4000);
    } catch {
      note = { title: sent, text: t("ui.titleCopyFailed"), bad: true };
    }
  }
</script>

<div class:end>
  <button class="small" title={title ? t("ui.titleCopyHelp", { title }) : t("ui.titleNone")} aria-label={t("ui.titleCopyOf", { name })} onclick={copy}>{t("ui.titleCopy")}</button>
  {#if note && note.title === title}<span class={note.bad ? "msg-error" : "muted"} role="status">{note.text}</span>{/if}
</div>

<style>
  div {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
  }
  .end {
    flex: 1 1 0;
    flex-flow: row-reverse wrap;
    min-width: 7em;
  }
  button {
    flex: none;
  }
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
