<script lang="ts">
  import type { ScriptorNotice } from "./basicScriptor";
  import { i18n, t } from "./i18n.svelte";
  import { pickText } from "./scriptorOptions";

  /** 받아 적기를 마친 Basic Scriptor가 남긴 알림 (MIDI 가져오기 창 위쪽). 심한 것부터 5줄까지 보이고 나머지는 접어 둔다 */
  let { notices }: { notices: readonly ScriptorNotice[] } = $props();

  const SHOWN = 5;
  const shown = $derived(notices.filter((n) => n.level !== "info").slice(0, SHOWN));
  const rest = $derived(notices.filter((n) => !shown.includes(n)));
</script>

<section class="notices" data-testid="scriptor-notices" aria-label={t("ui.scriptorNotices")}>
  <strong>{t("ui.scriptorNotices")}</strong>
  {#if shown.length > 0}
    <ul>
      {#each shown as n (n)}<li class:degraded={n.level === "degraded"}>{pickText(i18n.locale, n.text)}</li>{/each}
    </ul>
  {/if}
  {#if rest.length > 0}
    <details>
      <summary>{t("ui.scriptorNoticesMore", { count: rest.length })}</summary>
      <ul>
        {#each rest as n (n)}<li>{pickText(i18n.locale, n.text)}</li>{/each}
      </ul>
    </details>
  {/if}
</section>

<style>
  .notices {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 8px 10px;
    margin: 8px 0;
  }
  ul {
    margin: 4px 0 0;
    padding-left: 1.2em;
  }
  .degraded {
    color: var(--danger);
    font-weight: 600;
  }
  details {
    margin-top: 4px;
  }
</style>
