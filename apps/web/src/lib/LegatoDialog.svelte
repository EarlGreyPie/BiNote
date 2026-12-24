<script lang="ts">
  import type { LegatoResult } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { legatoAcross, LEGATO_GAP_KEY, LEGATO_GAPS, LEGATO_SCOPE_KEY, LEGATO_SCOPES, LEGATO_SPLIT_MIN, parseLegatoGap, type LegatoGap, type LegatoMade, type LegatoScope } from "./legatoOptions";
  import { loadStored, saveStored } from "./persist";
  import ToolTarget from "./ToolTarget.svelte";

  /**
   * 다음 음까지 늘이기 창: 범위(고른 음 / 지금 트랙 전체 / 모든 트랙 / 반복 구간)와 메울 틈(16분음표까지 / 8분음표까지 / 모두)을 고른다.
   * 고를 때마다 이은 음 수와 쉼표로 남긴 곳 수를 다시 세고, 원래 / 이은 뒤를 들려준다 (곡은 바꾸지 않는다).
   * 다시 고치기면 만들 때 고른 음에 묶여 범위 칸이 없다
   */
  interface Props {
    /** 이 범위와 틈으로 늘인 결과. 쓸 수 없는 범위면 undefined */
    plan: (scope: LegatoScope, gap: LegatoGap) => LegatoResult | undefined;
    /** 다시 고치기: 만들 때 고른 것 */
    initial?: LegatoMade | undefined;
    /** 다른 창에서 넘겨받은 범위. 쓸 수 없으면 기억한 범위 */
    from?: LegatoScope | undefined;
    title?: string | undefined;
    /** 다시 고치기: 창 위쪽에 적을 대상 */
    target?: readonly string[] | undefined;
    onrestore?: (() => void) | undefined;
    /** 듣기: after면 이은 뒤, 아니면 원래. 구간은 둘이 같다 */
    onlisten: (scope: LegatoScope, result: LegatoResult, after: boolean) => void;
    onapply: (scope: LegatoScope, gap: LegatoGap) => void;
    onclose: () => void;
  }
  let { plan, initial, from, title, target = [], onrestore, onlisten, onapply, onclose }: Props = $props();

  const SCOPE_LABEL = { picked: "ui.legatoScopePicked", track: "ui.legatoScopeTrack", song: "ui.legatoScopeSong", bars: "ui.legatoScopeBars" } as const;
  const GAP_LABEL = { "16": "ui.legatoGap16", "8": "ui.legatoGap8", all: "ui.legatoGapAll" } as const;

  // svelte-ignore state_referenced_locally
  let gap = $state<LegatoGap>(initial?.gap ?? loadStored(LEGATO_GAP_KEY, parseLegatoGap));
  const results = $derived(Object.fromEntries((initial ? [initial.scope] : LEGATO_SCOPES).map((s) => [s, plan(s, gap)])) as Partial<Record<LegatoScope, LegatoResult>>);
  // 저장한 범위를 지금 쓸 수 없으면 쓸 수 있는 첫 범위
  // svelte-ignore state_referenced_locally
  let scope = $state<LegatoScope>(
    initial?.scope ??
      (from && results[from] ? from : undefined) ??
      loadStored(LEGATO_SCOPE_KEY, (raw) => (results[raw as LegatoScope] ? (raw as LegatoScope) : (LEGATO_SCOPES.find((s) => results[s]) ?? "track"))),
  );
  const result = $derived(results[scope]);
  const ok = $derived(!!result && result.made > 0);
  const s = $derived(result?.skipped);
  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
  });

  /** 메울 틈은 고르는 대로 기억한다 (단축키가 마지막에 고른 값을 쓴다). 다시 고치기의 값은 그 기록의 것이라 기억하지 않는다 */
  function setGap(next: LegatoGap) {
    gap = next;
    if (!initial) saveStored(LEGATO_GAP_KEY, next);
  }
  function apply() {
    if (!ok) return;
    if (!initial) saveStored(LEGATO_SCOPE_KEY, scope);
    onapply(scope, gap);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{title ?? t("ui.labLegato")}</h2>
  <ToolTarget lines={target} />
  <p class="muted">{t("ui.legatoScopeIntro")}</p>
  <div class="grid">
    {#if !initial}
      <span>{t("ui.legatoScope")}</span>
      <div class="col" role="radiogroup" aria-label={t("ui.legatoScope")}>
        {#each LEGATO_SCOPES as sc (sc)}
          <label class="pick">
            <input type="radio" name="legato-scope" value={sc} bind:group={scope} disabled={!results[sc]} />
            <span>{t(SCOPE_LABEL[sc])} <span class="muted">{results[sc] ? t("ui.legatoScopeCount", { n: results[sc].made }) : t("ui.legatoScopeNone")}</span></span>
          </label>
        {/each}
      </div>
    {/if}
    <span>{t("ui.legatoGap")}</span>
    <div class="row" role="radiogroup" aria-label={t("ui.legatoGap")}>
      {#each LEGATO_GAPS as g (g)}
        <label class="pick"><input type="radio" name="legato-gap" checked={gap === g} onchange={() => setGap(g)} /> <span>{t(GAP_LABEL[g])}</span></label>
      {/each}
    </div>
  </div>
  <p class="muted">{t(legatoAcross(scope) ? "ui.legatoAcrossHelp" : "ui.legatoEachHelp")}</p>
  {#if result && s}
    <p class:warn={!ok} data-legato-result>{ok ? t("ui.legatoMade", { n: result.made }) : t("ui.legatoNone")} · {t("ui.legatoLeft", { n: s.gap })}</p>
    {#if s.last + s.touching + s.unwritable + s.locked > 0}
      <p class="muted">{t("ui.legatoSkipped", { last: s.last, touching: s.touching, unwritable: s.unwritable, locked: s.locked })}</p>
    {/if}
    {#if result.split >= LEGATO_SPLIT_MIN}<p class="muted" data-legato-split>{t("ui.legatoSplitHint")}</p>{/if}
  {/if}
  <div class="row">
    <button class="small" disabled={!ok} onclick={() => result && onlisten(scope, result, false)}>{t("ui.offgridListenBefore")}</button>
    <button class="small" disabled={!ok} onclick={() => result && onlisten(scope, result, true)}>{t("ui.legatoListenAfter")}</button>
  </div>
  <footer class="actions">
    <span class="spacer"></span>
    {#if onrestore}
      <button
        title={t("ui.madeRestoreHelp")}
        onclick={() => {
          onrestore?.();
          dialog.close();
        }}>{t("ui.madeRestoreButton")}</button
      >
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!ok} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .grid {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: baseline;
    gap: 10px 14px;
    margin: 10px 0;
  }
  .col {
    display: grid;
    gap: 4px;
  }
  .pick {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: var(--ctl-h);
  }
  /* 둥근 버튼이 줄 높이만큼 길쭉해지지 않게 (누르는 자리는 줄 전체) */
  .pick input {
    min-height: 0;
  }
  .grid .row {
    margin: 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    margin: 8px 0;
  }
  .spacer {
    flex: 1;
  }
  p {
    margin: 4px 0;
  }
  .muted {
    color: var(--muted);
  }
  .warn {
    color: var(--danger);
  }
</style>
