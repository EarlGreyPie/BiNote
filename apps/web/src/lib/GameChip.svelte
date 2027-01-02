<script lang="ts">
  import Menu, { type MenuItem } from "./Menu.svelte";
  import { gameKind, gameName, gameShort } from "./gameLook";
  import { t } from "./i18n.svelte";

  /** 편집 화면의 게임 표시: 열린 곡의 게임을 늘 보이고, 누르면 게임 메뉴가 열린다. 자리가 좁아 짧은 이름을 쓰고 정식 이름은 풍선과 화면 읽기에 둔다 */
  interface Props {
    profileId: string;
    items: readonly MenuItem[];
    /** 게임을 바꾼 뒤 확인할 것이 남아 있으면 테두리를 진하게 */
    marked?: boolean;
  }
  let { profileId, items, marked = false }: Props = $props();
  const kind = $derived(gameKind(profileId));

  let el: HTMLSpanElement;
  /** 게임이 바뀐 순간 테두리를 한 번 번쩍인다. 움직임 줄이기면 시간이 0에 가까워 보이지 않고, 진한 테두리(marked)만 남는다 */
  let flashing = $state(false);
  let before: string | undefined;
  $effect(() => {
    const now = kind;
    if (before !== undefined && before !== now) {
      flashing = false;
      void el.offsetWidth;
      flashing = true;
    }
    before = now;
  });
</script>

<span class="game-chip" class:marked class:flashing data-game={kind} bind:this={el} onanimationend={() => (flashing = false)}>
  <Menu label={gameShort(kind)} caret title={t("ui.gameChip", { game: gameName(kind) })} {items} guide="game.chip" />
</span>

<style>
  .game-chip {
    display: inline-flex;
    flex: none;
    border-radius: var(--radius-pill);
  }
  .game-chip :global(.menu-button) {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: 0;
    height: 24px;
    padding: 0 var(--space-2) 0 var(--space-3);
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    background: var(--game-soft);
    color: var(--game-text);
    font-size: var(--size-label);
    font-weight: 600;
    white-space: nowrap;
  }
  /* 터치: 보이는 높이는 두고 누르는 자리만 넓힌다 */
  :global([data-density="roomy"]) .game-chip :global(.menu-button) {
    position: relative;
    height: 28px;
  }
  :global([data-density="roomy"]) .game-chip :global(.menu-button)::before {
    content: "";
    position: absolute;
    inset: -8px -4px;
  }
  .game-chip :global(.menu-button:is(:hover, .on)),
  .game-chip.marked :global(.menu-button) {
    border-color: var(--game-focus);
  }
  .game-chip.flashing {
    animation: game-flash var(--motion-slow) var(--motion-easing);
  }
  @keyframes game-flash {
    from {
      box-shadow: 0 0 0 4px var(--game-focus);
    }
    to {
      box-shadow: 0 0 0 0 transparent;
    }
  }
</style>
