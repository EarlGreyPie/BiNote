<!--
  명령 찾기 (공통 UI 규격 2판 "명령 찾기"): 가운데 위쪽(화면 높이 20%)에 뜨는 판 + 찾기 칸 36 + 목록 줄 32, 폭 560, 모서리 16.
  쓰는 쪽이 {#if}로 붙였다 떼면 된다: 붙으면 모달로 열리고 찾기 칸에 초점이 간다. 닫히면(Esc·바깥 누르기·Ctrl+K) onclose.
  키보드: ↑↓ 줄 옮기기, PageUp/PageDown 여러 줄, Enter 실행. 초점은 늘 찾기 칸에 두고 고른 줄은 aria-activedescendant로 알린다.
  손가락·마우스: 줄을 누르면 실행. 흐린 줄(쓸 수 없음)은 실행하지 않는다.
  실행은 누른 그 이벤트 안에서 바로 부른다 (파일 고르기 창처럼 사용자 동작이 있어야 열리는 것도 열리게).
  @mmlce/ui · MIT (packages/ui/LICENSE)
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { searchCommands, type CommandEntry } from "./commandSearch";

  interface Props {
    entries: readonly CommandEntry[];
    /** 찾기 칸 빈 글 */
    placeholder: string;
    /** 판의 접근성 이름 */
    label: string;
    /** 맞는 명령이 없을 때 글 */
    empty: string;
    /** 자리(메뉴 경로) 사이 표시 */
    separator?: string;
    /** 명령을 고르면. 쓰는 쪽이 판을 닫고 entry.run()을 부른다 */
    onrun: (entry: CommandEntry) => void;
    onclose: () => void;
    /** 찾는 글이 바뀔 때 (쓰는 쪽이 따라 하기 안내에 쓴다) */
    onquery?: (query: string) => void;
    /** 짚어 주기 이름표 머리 (주면 찾기 칸에 data-guide="머리.query", 목록에 "머리.list") */
    guide?: string;
  }

  let { entries, placeholder, label, empty, separator = " › ", onrun, onclose, onquery, guide }: Props = $props();

  let dialog: HTMLDialogElement;
  let input: HTMLInputElement;
  let list = $state<HTMLDivElement | undefined>(undefined);
  let query = $state("");
  let active = $state(0);
  /** 판을 열기 전에 초점이 있던 곳 (닫을 때 되돌린다) */
  let before: Element | null = null;
  const uid = `ui-cmd-${Math.random().toString(36).slice(2, 8)}`;

  const shown = $derived(searchCommands(entries, query));
  $effect(() => onquery?.(query));

  /** 쓸 수 있는 첫 줄 (없으면 0) */
  function firstEnabled(rows: readonly CommandEntry[]): number {
    const i = rows.findIndex((e) => !e.disabled);
    return i < 0 ? 0 : i;
  }

  // 친 글이 바뀌면 맨 위 쓸 수 있는 줄을 고른다
  $effect(() => {
    void query;
    active = firstEnabled(shown);
  });
  // 고른 줄이 목록 판 안에 보이게. 친 글이 바뀌어 고른 줄 자리가 그대로(맨 위 0)여도 목록이 바뀌었으면 다시 맞춘다
  // (끌어 내려 둔 목록에서 글을 바꾸면 고른 첫 줄이 화면 밖에 있는 채로 Enter가 먹지 않게)
  $effect(() => {
    void shown;
    const el = list?.querySelector(`#${uid}-${active}`);
    el?.scrollIntoView?.({ block: "nearest" });
  });

  onMount(() => {
    before = document.activeElement;
    dialog.showModal();
    input.focus();
  });
  onDestroy(() => {
    // 실행한 명령이 다른 창에 초점을 옮겼으면 그대로 둔다
    const now = document.activeElement;
    if ((!now || now === document.body || dialog?.contains(now)) && before instanceof HTMLElement && before.isConnected) before.focus();
  });

  function move(by: number) {
    if (shown.length === 0) return;
    active = Math.max(0, Math.min(shown.length - 1, active + by));
  }

  function runAt(i: number) {
    const entry = shown[i];
    if (!entry || entry.disabled) return;
    onrun(entry);
  }

  function keydown(e: KeyboardEvent) {
    if (e.isComposing || e.keyCode === 229) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyK") {
      e.preventDefault();
      onclose();
      return;
    }
    switch (e.key) {
      case "Escape":
        // 찾기 칸(type=search)은 Esc를 글 지우기로 먼저 써서 창이 안 닫히므로 바로 닫는다
        e.preventDefault();
        onclose();
        break;
      case "ArrowDown":
        e.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "PageDown":
        e.preventDefault();
        move(8);
        break;
      case "PageUp":
        e.preventDefault();
        move(-8);
        break;
      case "Enter":
        e.preventDefault();
        runAt(active);
        break;
    }
  }

  /** 가림막(판 바깥)을 누르면 닫는다 */
  function backdrop(e: MouseEvent) {
    if (e.target === dialog) onclose();
  }

  function onrowclick(i: number) {
    active = i;
    runAt(i);
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog
  bind:this={dialog}
  class="ui-command-palette"
  aria-label={label}
  oncancel={(e) => {
    e.preventDefault();
    onclose();
  }}
  onclick={backdrop}
>
  <div class="box">
    <input
      bind:this={input}
      bind:value={query}
      class="field"
      type="search"
      role="combobox"
      aria-expanded="true"
      aria-controls="{uid}-list"
      aria-activedescendant={shown.length > 0 ? `${uid}-${active}` : undefined}
      aria-autocomplete="list"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="go"
      {placeholder}
      onkeydown={keydown}
      data-guide={guide ? `${guide}.query` : undefined}
    />
    <div class="list" id="{uid}-list" role="listbox" aria-label={label} bind:this={list} data-guide={guide ? `${guide}.list` : undefined}>
      {#each shown as entry, i (entry.id)}
        <div
          id="{uid}-{i}"
          class="row"
          class:active={i === active}
          class:disabled={entry.disabled}
          role="option"
          tabindex="-1"
          aria-selected={i === active}
          aria-disabled={entry.disabled || undefined}
          title={entry.title}
          onmousedown={(e) => e.preventDefault()}
          onclick={() => onrowclick(i)}
        >
          <span class="check" aria-hidden="true">{entry.checked ? "✓" : ""}</span>
          <span class="name">
            <span class="main">{entry.label}</span>
            {#if entry.path.length > 0 || (entry.disabled && entry.reason)}
              <span class="sub">{entry.path.join(separator)}{#if entry.disabled && entry.reason}{entry.path.length > 0 ? " · " : ""}{entry.reason}{/if}</span>
            {/if}
          </span>
          {#if entry.hint}<kbd class="hint">{entry.hint}</kbd>{/if}
        </div>
      {:else}
        <p class="empty">{empty}</p>
      {/each}
    </div>
  </div>
</dialog>

<style>
  .ui-command-palette {
    width: min(var(--command-palette-width), calc(100vw - 2 * var(--space-5)));
    max-width: none;
    margin: calc(var(--command-palette-top-percent) * 1dvh) auto auto;
    padding: 0;
    border-radius: var(--radius-panel);
    box-shadow: var(--elevation-3);
    overflow: hidden;
  }
  .box {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - var(--command-palette-top-percent) * 1dvh - 2 * var(--space-5));
  }
  .field {
    flex: none;
    height: var(--command-palette-input-height);
    margin: var(--space-4);
    padding: 0 var(--space-4);
    border: 1px solid var(--line-control);
    border-radius: var(--radius-control);
    background: var(--bg-canvas);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--body-size);
  }
  .field:focus-visible {
    outline: var(--focus-ring-width) solid var(--accent-focus);
    outline-offset: 0;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0 var(--space-3) var(--space-3);
    border-top: 1px solid var(--line-faint);
    padding-top: var(--space-3);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--command-palette-row);
    padding: var(--space-1) var(--space-4) var(--space-1) var(--space-2);
    border-radius: var(--radius-inner);
    color: var(--text-primary);
    font-size: var(--body-size);
    line-height: 1.3;
    cursor: default;
    user-select: none;
  }
  .row:hover {
    background: var(--bg-hover);
  }
  .row.active {
    background: var(--accent-soft);
  }
  .row.disabled {
    opacity: var(--disabled-opacity);
  }
  .check {
    flex: none;
    width: 1em;
    text-align: center;
    color: var(--accent-text);
  }
  .name {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .main,
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font: var(--type-caption);
    color: var(--text-secondary);
  }
  .hint {
    flex: none;
    font: inherit;
    font-size: var(--size-caption);
    font-variant-numeric: tabular-nums;
    color: var(--text-tertiary);
  }
  .row:hover .hint,
  .row.active .hint {
    color: var(--text-secondary);
  }
  .empty {
    margin: var(--space-4);
    color: var(--text-secondary);
  }
</style>
