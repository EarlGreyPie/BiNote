<script lang="ts" module>
  // 메뉴 항목 모양은 메뉴 자리표(menuLayout.ts)와 같이 둔다 (시험에서 불러 쓰도록 .ts에)
  import { subDisabled, type MenuAction, type MenuItem, type MenuSeparator, type MenuSub } from "./menuLayout";
  export { subDisabled, type MenuAction, type MenuItem, type MenuSeparator, type MenuSub };
</script>

<script lang="ts">
  import { tick, type Snippet } from "svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import { portal } from "./portal";
  import { coarsePointer } from "./mmlPad.svelte";
  import { menuTips, tipOf } from "./menuTip.svelte";
  import { hoverBar, joinBar, moveBar, type BarMenu } from "./menuBar";
  import { flyoutPlace, nextRow, subMenuMode } from "./menuNav";
  import { t } from "./i18n.svelte";

  /** 위쪽 메뉴 하나 (파일·편집·곡·보기). 누르면 펼치고, 바깥을 누르거나 Esc면 닫는다 */
  interface Props {
    /** 단추 글자. 아이콘만 쓰는 메뉴(⋯)는 비워 둔다 */
    label?: string;
    icon?: IconName;
    /** 아이콘 메뉴의 툴팁·접근성 이름 */
    title?: string;
    /** 펼침 방향: 단추 왼쪽 끝에 맞출지 오른쪽 끝에 맞출지 */
    align?: "left" | "right";
    items: readonly MenuItem[];
    /**
     * 접힌 위 메뉴(좁은 위 띠, A13): 맨 위 메뉴 여럿을 한 단추에 담는다. 판은 먼저 메뉴 이름 목록을 보이고,
     * 하나를 누르면 같은 판이 그 메뉴로 바뀐다(그 안의 하위 메뉴는 그대로 열린다). items는 이름 목록 아래에 붙는다
     */
    tops?: readonly { label: string; items: readonly MenuItem[]; extra?: Snippet | undefined; guide?: string }[];
    /** 판 맨 아래에 붙이는 내용 (재생 선택 판의 템포 표시·전체 음량 등) */
    extra?: Snippet | undefined;
    /** 글자 옆에 펼침 화살표를 둔다 (메뉴처럼 보이지 않는 자리) */
    caret?: boolean;
    /** 짚어 주기 이름표 (메뉴 단추) */
    guide?: string;
    /** 상단 메뉴 줄의 메뉴: 줄의 다른 메뉴가 열려 있으면 마우스를 올리거나 ←→로 넘어온다 */
    bar?: boolean;
  }

  let { label = "", icon, title, align = "left", items, tops, extra, caret = false, guide, bar = false }: Props = $props();
  /** 접힌 위 메뉴에서 연 맨 위 메뉴 (tops 안 자리) */
  let topIndex = $state<number | undefined>(undefined);
  /** 지금 판에 보이는 항목 (접힌 위 메뉴면 고른 맨 위 메뉴의 항목) */
  const shown = $derived(tops && topIndex !== undefined ? (tops[topIndex]?.items ?? items) : items);
  let open = $state(false);
  let root: HTMLDivElement;
  let button: HTMLButtonElement;
  /** 펼친 판. 앱 맨 바깥으로 옮겨 띄우므로 root 안에 없다 */
  let panel = $state<HTMLDivElement | undefined>(undefined);
  /** 옆에 펼친 하위 판 (flyout일 때만) */
  let subPanel = $state<HTMLDivElement | undefined>(undefined);
  /** 펼친 판의 화면 위치. 위 띠·도구줄은 가로 스크롤(overflow)이라 absolute면 잘리므로 fixed로 띄우고 칸 밖으로 옮긴다 */
  let pos = $state({ top: 0, left: 0, right: 0, maxHeight: 400 });
  /** 연 하위 메뉴: items 안 자리와 여는 방식 */
  let sub = $state<{ index: number; mode: "flyout" | "drill" } | undefined>(undefined);
  /** 옆 펼침 판 자리. measuring이면 너비를 재는 중이라 숨겨 둔다 */
  let subPos = $state<{ top: number; left?: number; right?: number; maxHeight: number; measuring?: boolean }>({ top: 0, maxHeight: 400 });

  const openSub = $derived.by(() => {
    const it = sub ? shown[sub.index] : undefined;
    return it && "items" in it ? it : undefined;
  });

  function place() {
    const r = button.getBoundingClientRect();
    pos = {
      top: r.bottom + 4,
      left: Math.max(4, r.left),
      right: Math.max(4, innerWidth - r.right),
      maxHeight: Math.max(120, innerHeight - r.bottom - 12),
    };
  }

  /** 옆 메뉴에서 마우스를 올려 연 채로 아직 누르지 않았는지 */
  let hovered = false;
  let self: BarMenu | undefined;
  $effect(() => {
    if (!bar) return;
    self = { button, opened: () => open, show: showFromBar, hide: close };
    return joinBar(self);
  });
  function showFromBar(how: "pointer" | "keyboard") {
    place();
    open = true;
    hovered = how === "pointer";
    button.focus({ preventScroll: true });
    void keepInside();
    if (how === "keyboard") void tick().then(() => focusRow(panel, 1));
  }
  function onbuttonenter(e: PointerEvent) {
    if (self && isHover(e)) hoverBar(self);
  }

  function close() {
    open = false;
    hovered = false;
    sub = undefined;
    topIndex = undefined;
  }

  /** 접힌 위 메뉴: 맨 위 메뉴 하나를 같은 판에 펼친다 (키보드로 열었으면 첫 줄로) */
  async function showTop(index: number, focus: boolean) {
    sub = undefined;
    topIndex = index;
    await tick();
    focusRow(panel, 1, focus ? 0 : -1);
  }

  /** 접힌 위 메뉴: 이름 목록으로 돌아가 그 메뉴 줄로 초점을 돌린다 */
  async function hideTop() {
    const index = topIndex;
    sub = undefined;
    topIndex = undefined;
    await tick();
    if (index !== undefined) panel?.querySelector<HTMLButtonElement>(`[data-top="${index}"]`)?.focus();
  }

  function toggle(e: MouseEvent) {
    // 올려서 막 열린 메뉴를 이어서 눌러도 닫지 않는다 (누르려던 것은 여는 것이다)
    if (open && hovered && e.detail > 0) {
      hovered = false;
      return;
    }
    if (open) return close();
    // 사파리는 누른 단추에 초점을 두지 않는다: 두지 않으면 ←→가 메뉴가 아니라 곡에 닿는다
    if (bar) button.focus({ preventScroll: true });
    place();
    open = true;
    void keepInside();
  }

  /** 왼쪽 맞춤 판이 화면 오른쪽 밖으로 나가지 않게 (가로로 굴러가는 띠 끝의 단추 등). 판을 그린 뒤 너비를 재서 당긴다 */
  async function keepInside() {
    if (align === "right") return;
    await tick();
    const w = panel?.offsetWidth ?? 0;
    if (w > 0 && pos.left + w > innerWidth - 4) pos = { ...pos, left: Math.max(4, innerWidth - w - 4) };
  }

  function inside(node: Node): boolean {
    return root.contains(node) || !!panel?.contains(node) || !!subPanel?.contains(node);
  }

  function onwindowpointerdown(e: PointerEvent) {
    if (open && !inside(e.target as Node)) close();
  }

  /**
   * 단추를 담은 칸(위 띠·도구줄 등)이 스크롤되거나 창 크기가 바뀌면 단추와 판이 어긋나므로 닫는다.
   * 재생 중 편집기·롤이 따라 스크롤하는 것처럼 상관없는 칸의 스크롤로는 닫지 않는다
   */
  function onwindowscroll(e: Event) {
    const target = e.target;
    if (!open || !(target instanceof Node) || inside(target)) return;
    if (target === document || target.contains(root)) close();
  }

  /** 판 안에서 고를 수 있는 줄 단추들 */
  function rowsOf(el: HTMLElement | undefined): HTMLButtonElement[] {
    return el ? Array.from(el.querySelectorAll<HTMLButtonElement>("button[role=menuitem]")) : [];
  }

  function focusRow(el: HTMLElement | undefined, dir: 1 | -1, from = -1) {
    const rows = rowsOf(el);
    const i = nextRow(rows.map((b) => ({ disabled: b.disabled })), from, dir);
    rows[i]?.focus();
  }

  /**
   * 하위 메뉴 열기. 키보드로 열었으면 첫 줄로 초점을 옮긴다.
   * hover: 마우스나 떠 있는 펜(애플펜슬 호버·S펜 에어 뷰)으로 열었으면 터치 기기여도 옆에 펼친다
   */
  async function showSub(index: number, row: HTMLElement, focus: boolean, hover = false) {
    const it = shown[index];
    if (!it || !("items" in it) || subDisabled(it)) return;
    let mode = subMenuMode(coarsePointer && !hover, innerWidth, panel?.getBoundingClientRect().width ?? 220);
    if (mode === "flyout") {
      // 먼저 숨긴 채 띄워 실제 너비를 재고, 부모 판 좌우 어느 쪽에도 안 들어가면 같은 판을 바꾼다
      const r = row.getBoundingClientRect();
      const top = Math.max(4, r.top - 5);
      const maxHeight = Math.max(160, innerHeight - top - 12);
      subPos = { top: Math.min(top, Math.max(4, innerHeight - maxHeight - 8)), maxHeight, left: 0, measuring: true };
      sub = { index, mode };
      await tick();
      if (sub?.index !== index || !subPanel || !panel) return;
      const p = panel.getBoundingClientRect();
      const side = flyoutPlace(p.left, p.right, subPanel.getBoundingClientRect().width, innerWidth);
      if (side) subPos = { top: subPos.top, maxHeight: subPos.maxHeight, ...side };
      else if (hover) {
        // 올려 두기만으로는 판을 바꾸지 않는다 (바뀐 자리를 잘못 누르지 않게). 누르면 같은 판에서 연다
        sub = undefined;
        return;
      } else mode = "drill";
    }
    sub = { index, mode };
    await tick();
    if (sub?.index !== index) return;
    // 같은 판이 바뀌면 누르던 부모 줄이 사라지므로, 어떻게 열었든 초점을 판 안에 둔다(Esc·← 가 계속 듣게).
    // 키보드로 열었으면 첫 하위 줄, 누르거나 올려서 열었으면 ‹ 뒤로 줄
    if (mode === "drill") focusRow(panel, 1, focus ? 0 : -1);
    else if (focus) focusRow(subPanel, 1);
  }

  /** 하위 메뉴 닫고 부모 줄로 초점을 돌린다 */
  async function hideSub() {
    const index = sub?.index;
    sub = undefined;
    await tick();
    if (index !== undefined) panel?.querySelector<HTMLButtonElement>(`[data-row="${index}"]`)?.focus();
  }

  function onbuttonkeydown(e: KeyboardEvent) {
    if (e.key !== "ArrowDown") return;
    e.preventDefault();
    if (!open) {
      place();
      open = true;
    }
    void tick().then(() => focusRow(panel, 1));
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      if (sub) void hideSub();
      else if (topIndex !== undefined) void hideTop();
      else {
        close();
        button.focus();
      }
      return;
    }
    if (!open) return;
    // 판 아래 덧붙인 내용(전체 음량 슬라이더 등)은 화살표를 제 몫으로 쓴다 (줄 옮기기·뒤로 가기로 가로채지 않는다)
    if (e.target instanceof HTMLElement && e.target.closest(".extra")) return;
    const el = e.currentTarget as HTMLElement;
    const active = document.activeElement as HTMLElement | null;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const rows = rowsOf(el);
      focusRow(el, e.key === "ArrowDown" ? 1 : -1, rows.indexOf(active as HTMLButtonElement));
    } else if (e.key === "ArrowRight" && active?.dataset.top !== undefined) {
      e.preventDefault();
      void showTop(Number(active.dataset.top), true);
    } else if (e.key === "ArrowRight" && active?.dataset.sub !== undefined) {
      e.preventDefault();
      void showSub(Number(active.dataset.row), active, true);
    } else if (e.key === "ArrowLeft" && sub && (el === subPanel || sub.mode === "drill")) {
      e.preventDefault();
      void hideSub();
    } else if (e.key === "ArrowLeft" && !sub && topIndex !== undefined) {
      e.preventDefault();
      void hideTop();
    } else if (self && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !(sub && (el === subPanel || sub.mode === "drill")) && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      moveBar(self, e.key === "ArrowRight" ? 1 : -1);
    }
  }

  function choose(item: MenuAction) {
    if (item.disabled) return;
    close();
    item.run();
  }

  /** 누르면 연다. 올려 두어 이미 옆에 펼친 하위 판은 그대로 둔다(누르자마자 닫히지 않게) */
  function onsubclick(index: number, e: MouseEvent) {
    const keyboard = e.detail === 0;
    if (sub?.index === index && sub.mode === "flyout") {
      if (keyboard) void tick().then(() => focusRow(subPanel, 1));
      return;
    }
    void showSub(index, e.currentTarget as HTMLElement, keyboard);
  }

  /** 마우스나 떠 있는 펜인지 (손가락과 화면에 닿은 펜은 아니다) */
  const isHover = (e: PointerEvent) => e.pointerType === "mouse" || (e.pointerType === "pen" && e.buttons === 0);

  /**
   * 마우스나 떠 있는 펜으로 옆 펼침 메뉴를 쓸 때는 올려 두기만 해도 하위 판이 바뀐다(누르는 것도 된다).
   * 손가락·화면에 닿은 펜은 누를 때만 연다
   */
  function onrowenter(index: number, e: PointerEvent) {
    if (!isHover(e) || sub?.mode === "drill") return;
    // 좁은 화면이라 옆에 펼칠 자리가 없으면 올려 두기로는 판을 바꾸지 않는다 (누를 때만)
    if (subMenuMode(false, innerWidth, panel?.getBoundingClientRect().width ?? 220) === "drill") return;
    const it = shown[index];
    if (it && "items" in it) {
      if (sub?.index !== index) void showSub(index, e.currentTarget as HTMLElement, false, true);
    } else if (sub) sub = undefined;
  }
</script>

<svelte:window onpointerdown={onwindowpointerdown} onresize={close} />
<svelte:document onscrollcapture={onwindowscroll} />

{#snippet action(item: MenuAction, row?: number)}
  <button
    role="menuitem"
    class="menu-item"
    disabled={item.disabled}
    {...tipOf(item.title)}
    data-row={row}
    data-guide={item.guide}
    onclick={() => choose(item)}
    onpointerenter={row === undefined ? undefined : (e) => onrowenter(row, e)}
  >
    <span class="check">{item.checked ? "✓" : ""}</span>
    <span class="label">{item.label}{#if item.note}<small class="note">{item.note}</small>{/if}</span>
    {#if item.hint}<span class="hint">{item.hint}</span>{/if}
  </button>
{/snippet}

{#snippet list(rows: readonly MenuItem[], top: boolean)}
  {#each rows as item, i (i)}
    {#if "separator" in item}
      <hr />
    {:else if "items" in item}
      <button
        role="menuitem"
        class="menu-item"
        class:open={sub?.index === i}
        aria-haspopup="menu"
        aria-expanded={sub?.index === i}
        disabled={subDisabled(item)}
        {...tipOf(item.title)}
        data-row={i}
        data-sub=""
        data-guide={item.guide}
        onclick={(e) => onsubclick(i, e)}
        onpointerenter={(e) => onrowenter(i, e)}
      >
        <span class="check"></span>
        <span class="label">{item.label}</span>
        <span class="arrow" aria-hidden="true">▸</span>
      </button>
    {:else}
      {@render action(item, top ? i : undefined)}
    {/if}
  {/each}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="menu" bind:this={root} {onkeydown}>
  <button
    class="menu-button"
    class:icon={!!icon && !label}
    class:on={open}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={title ?? label}
    title={title}
    bind:this={button}
    data-guide={guide}
    onclick={toggle}
    onpointerenter={bar ? onbuttonenter : undefined}
    onkeydown={onbuttonkeydown}
  >
    {#if icon}<Icon name={icon} />{/if}{label}{#if caret}<Icon name="chevron-down" size={12} />{/if}
  </button>
  {#if open}
    <div
      class="menu-panel"
      role="menu"
      tabindex="-1"
      bind:this={panel}
      use:portal
      use:menuTips
      {onkeydown}
      style:top="{pos.top}px"
      style:left={align === "right" ? "auto" : `${pos.left}px`}
      style:right={align === "right" ? `${pos.right}px` : "auto"}
      style:max-height="{pos.maxHeight}px"
    >
      {#if openSub && sub?.mode === "drill"}
        <!-- 터치·좁은 화면: 같은 판이 하위 목록으로 바뀌고, 맨 위 줄로 돌아간다 -->
        <button role="menuitem" class="menu-item back" onclick={() => void hideSub()}>
          <span class="check">‹</span>
          <span class="label">{openSub.label}</span>
          <span class="hint">{t("ui.menuBack")}</span>
        </button>
        <hr />
        {#each openSub.items as item, i (i)}
          {#if "separator" in item}<hr />{:else}{@render action(item)}{/if}
        {/each}
      {:else if tops && topIndex !== undefined}
        <!-- 접힌 위 메뉴: 고른 맨 위 메뉴. 맨 위 줄로 이름 목록에 돌아간다 -->
        <button role="menuitem" class="menu-item back" onclick={() => void hideTop()}>
          <span class="check">‹</span>
          <span class="label">{tops[topIndex]?.label}</span>
          <span class="hint">{t("ui.menuBack")}</span>
        </button>
        <hr />
        {@render list(shown, true)}
        {@const topExtra = tops[topIndex]?.extra}
        {#if topExtra}
          <hr />
          <div class="extra">{@render topExtra()}</div>
        {/if}
      {:else}
        {#if tops}
          {#each tops as top, i (i)}
            <button role="menuitem" class="menu-item" aria-haspopup="menu" data-top={i} data-guide={top.guide} onclick={(e) => void showTop(i, e.detail === 0)}>
              <span class="check"></span>
              <span class="label">{top.label}</span>
              <span class="arrow" aria-hidden="true">▸</span>
            </button>
          {/each}
          {#if items.length > 0}<hr />{/if}
        {/if}
        {@render list(items, true)}
        {#if extra}
          {#if items.length > 0 || tops}<hr />{/if}
          <div class="extra">{@render extra()}</div>
        {/if}
      {/if}
    </div>
    {#if openSub && sub?.mode === "flyout"}
      <div
        class="menu-panel"
        role="menu"
        tabindex="-1"
        aria-label={openSub.label}
        bind:this={subPanel}
        use:portal
        use:menuTips
        {onkeydown}
        style:top="{subPos.top}px"
        style:left={subPos.left === undefined ? "auto" : `${subPos.left}px`}
        style:right={subPos.right === undefined ? "auto" : `${subPos.right}px`}
        style:max-height="{subPos.maxHeight}px"
        style:visibility={subPos.measuring ? "hidden" : undefined}
      >
        {#each openSub.items as item, i (i)}
          {#if "separator" in item}<hr />{:else}{@render action(item)}{/if}
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .menu {
    position: relative;
    display: inline-block;
  }
  .menu-panel {
    position: fixed;
    z-index: 50;
    overflow-y: auto;
    /* 공통 UI 규격 메뉴: 안 여백 4, 모서리 8, 줄 모서리 6, 최소 폭 180(바이노트는 단축키 글이 있어 220), 그림자 2단 */
    min-width: max(var(--menu-min-width), 220px);
    padding: var(--menu-padding);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: var(--elevation-2);
  }
  .extra {
    padding: var(--space-2) var(--space-4);
  }
  .menu-item {
    display: flex;
    width: 100%;
    gap: 8px;
    align-items: center;
    min-height: var(--menu-row);
    padding: var(--space-2) var(--space-4);
    border: none;
    background: none;
    text-align: left;
    border-radius: var(--radius-inner);
  }
  .menu-item:hover:not(:disabled) {
    background: var(--bg-hover);
  }
  .menu-item:disabled {
    opacity: var(--disabled-opacity);
  }
  .check {
    width: 1em;
    color: var(--accent-text);
  }
  .label {
    flex: 1;
  }
  .note {
    display: block;
    max-width: 24em;
    color: var(--text-secondary);
    font-size: var(--size-caption);
  }
  .hint {
    color: var(--text-tertiary);
    font-size: var(--size-caption);
  }
  .menu-item:is(:hover, :focus-visible) .hint {
    color: var(--text-secondary);
  }
  .arrow {
    color: var(--muted);
  }
  .menu-item.open {
    background: var(--bg-hover);
  }
  .menu-item.back .label {
    font-weight: 600;
  }
  hr {
    border: none;
    border-top: 1px solid var(--line);
    margin: var(--menu-separator-margin) var(--space-1);
  }
</style>
