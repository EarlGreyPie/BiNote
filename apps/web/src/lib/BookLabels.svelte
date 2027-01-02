<script lang="ts">
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { lostText, waitText, type BookMark } from "./splitView";

  /**
   * 악보책 자르는 자리의 이름표: "2권"과, 앞 권의 코드에서 소리가 빠지면 "소리 잘림 0.40초", 소리 지키기로 넘어가면 "1.0초 쉼". 피아노롤·타브·오선보가 같은 것을 겹쳐 쓴다.
   * 올리면 구간이 무엇인지 설명이 나오고, 누르면 악보책 나누기 칸이 그 자리로 열린다.
   * 빗금 구간 자체는 눌림을 받지 않아 그 안의 음을 그대로 고칠 수 있다
   */
  interface Props {
    /** place: 이름표를 붙일 자리(CSS). 자르는 선 바로 앞에 끝을 맞춘다. room: 앞 이름표까지 남은 길이(px), 좁으면 권 이름만 */
    spots: readonly { readonly mark: BookMark; readonly place: string; readonly room: number }[];
    onopen?: ((mark: BookMark) => void) | undefined;
  }
  let { spots, onopen }: Props = $props();

  /** "2권 소리 잘림 0.40초"가 들어가는 길이(px). 영어와 큰 글자도 넘지 않게 넉넉히 */
  const ROOM = 170;
  const hint = (b: BookMark) =>
    b.wait !== undefined ? `${t("ui.bookPauseHint", { n: b.book - 1, seconds: waitText(b.wait) })}\n${t("ui.bookOpen")}` : b.trimFrom === b.at ? t("ui.bookOpen") : `${b.clean ? t("ui.bookZoneClean", { n: b.book - 1 }) : t("ui.bookZoneLost", { n: b.book - 1 })}\n${t("ui.bookOpen")}`;
</script>

{#each spots as s (s.mark.book)}
  <button
    type="button"
    class="book-label"
    class:fixed={s.mark.fixed}
    tabindex="-1"
    style={s.place}
    title={hint(s.mark)}
    onpointerdown={(e) => e.stopPropagation()}
    onclick={(e) => (e.stopPropagation(), onopen?.(s.mark))}
    ondblclick={(e) => e.stopPropagation()}
  >{#if s.mark.gone > 0 && s.room >= ROOM}<span class="lost">{t("ui.bookLost", { seconds: lostText(s.mark.gone) })}</span>{:else if s.mark.wait !== undefined && s.room >= ROOM}<span class="wait"><Icon name="pause" size={10} />{t("ui.bookPause", { seconds: waitText(s.mark.wait) })}</span>{/if}<span class="name">{t("ui.splitPart", { n: s.mark.book })}</span></button>
{/each}

<style>
  .book-label {
    position: absolute;
    z-index: 3;
    display: inline-flex;
    min-width: 0;
    min-height: 0;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    font-size: var(--size-caption);
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
    pointer-events: auto;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .name {
    padding: 0 3px;
    background: var(--text);
    color: var(--bg);
  }
  .fixed .name {
    background: var(--accent-fill);
    color: var(--on-accent);
  }
  .lost {
    padding: 0 4px;
    background: var(--panel);
    color: var(--danger);
    box-shadow: inset 0 0 0 1px var(--danger);
  }
  .wait {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 0 4px;
    background: var(--panel);
    color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  /* 손가락으로 누를 자리를 조금 넓힌다 */
  :global([data-density="roomy"]) .book-label::after {
    content: "";
    position: absolute;
    inset: -4px -2px -6px;
  }
</style>
