<script lang="ts">
  import type { GameChecks } from "@mmlce/mml";
  import { gameKind, gameName } from "./gameLook";
  import { gameCheckLines } from "./gameCheckText";
  import { t } from "./i18n.svelte";

  /**
   * 게임을 바꾼 순간의 안내 줄. 이름표만 바뀌었고 음과 악기는 그대로임을 알리고, 이 게임에서 확인할 것을 센다.
   * 세 보기 모두 도구 줄 아래 같은 자리에 보인다. 세는 계산은 gameChecks (@mmlce/mml)
   */
  interface Props {
    /** 바꾼 게임 (프로필 id) */
    to: string;
    checks: GameChecks;
    /** 좁은 화면: 확인할 것을 접어 두고 눌러서 편다 */
    compact?: boolean;
    /** 이 게임용으로 옮기기 창을 연다. 없으면 버튼을 두지 않는다 */
    onmove?: (() => void) | undefined;
    onclose: () => void;
  }
  let { to, checks, compact = false, onmove, onclose }: Props = $props();
  const game = $derived(gameName(gameKind(to)));
  const lines = $derived(gameCheckLines(checks, game));
</script>

<div class="game-notice" role="status">
  <div class="msg-warn msg-plain text">
    <strong>{t("ui.gameNoticeTitle", { game })}</strong>
    <span>{t("ui.gameNoticeBody")}</span>
    {#if compact}
      <details>
        <summary>{t("ui.gameNoticeCount", { count: lines.length })}</summary>
        <ul>{#each lines as line (line)}<li>{line}</li>{/each}</ul>
      </details>
    {:else}
      <ul class="wide" aria-label={t("ui.gameNoticeCount", { count: lines.length })}>{#each lines as line (line)}<li>{line}</li>{/each}</ul>
    {/if}
  </div>
  <div class="buttons">
    {#if onmove}<button class="small" onclick={onmove}>{t("ui.gameMoveTo", { game })}…</button>{/if}
    <button class="small" onclick={onclose}>{t("ui.close")}</button>
  </div>
</div>

<style>
  /* 안내 띠 (공통 표준 5.2절, 5.3절): 경고 상자의 배경과 테두리, 토스트와 같은 모서리와 안쪽 여백(테두리 1 포함) */
  .game-notice {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--space-2) var(--space-4);
    margin: var(--space-2) var(--space-3);
    padding: calc(var(--toast-padding-y) - 1px) calc(var(--toast-padding-x) - 1px);
    border: 1px solid var(--state-stale-line);
    border-radius: var(--radius-card);
    background: var(--state-stale-soft);
    font-size: var(--size-body);
    word-break: keep-all;
  }
  .text {
    flex: 1 1 20rem;
    min-width: 0;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  ul {
    margin: var(--space-1) 0 0;
    padding: 0 0 0 1.2em;
  }
  /* 넓은 화면은 한 줄에 이어 적는다 */
  ul.wide {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-4);
    padding: 0;
    list-style: none;
  }
  .wide li + li::before {
    content: "·";
    margin-right: var(--space-4);
  }
  summary {
    cursor: pointer;
  }
</style>
