<script lang="ts" module>
  /** 다음 음까지 늘이기 범위: 고른 음 / 지금 트랙 전체 / 모든 트랙 / 반복 구간(고른 마디) */
  export type LegatoScope = "picked" | "track" | "song" | "bars";
</script>

<script lang="ts">
  import { t } from "./i18n.svelte";
  import { loadStored, saveStored } from "./persist";

  /**
   * 실험실 다음 음까지 늘이기 범위 고르기 (1.1.0-beta.7): 고른 음 / 지금 트랙 전체 / 모든 트랙 / 반복 구간(고른 마디, 모든 트랙).
   * 늘이는 약속은 범위와 상관없이 같다: 같은 트랙 다음 음 시작까지만. 범위마다 늘일 수를 미리 센다 (곡은 바꾸지 않는다)
   */
  interface Props {
    /** 범위마다 늘일 소리 수. 쓸 수 없는 범위면 undefined */
    count: (scope: LegatoScope) => number | undefined;
    onapply: (scope: LegatoScope) => void;
    onclose: () => void;
  }
  let { count, onapply, onclose }: Props = $props();

  const KEY = "mmlce.legato.scope";
  const SCOPES: readonly LegatoScope[] = ["picked", "track", "song", "bars"];
  const LABEL = { picked: "ui.legatoScopePicked", track: "ui.legatoScopeTrack", song: "ui.legatoScopeSong", bars: "ui.legatoScopeBars" } as const;
  const counts = $derived(Object.fromEntries(SCOPES.map((s) => [s, count(s)])) as Record<LegatoScope, number | undefined>);
  const first = SCOPES.find((s) => count(s) !== undefined) ?? "track";
  let scope = $state<LegatoScope>(loadStored(KEY, (raw) => (SCOPES.includes(raw as LegatoScope) && count(raw as LegatoScope) !== undefined ? (raw as LegatoScope) : first)));
  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
  });

  function apply() {
    if (!counts[scope]) return;
    saveStored(KEY, scope);
    onapply(scope);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.labLegato")}</h2>
  <p class="muted">{t("ui.legatoScopeIntro")}</p>
  <fieldset>
    <legend>{t("ui.legatoScope")}</legend>
    {#each SCOPES as s (s)}
      <label>
        <input type="radio" name="legato-scope" value={s} bind:group={scope} disabled={counts[s] === undefined} />
        {t(LABEL[s])}
        <span class="muted">{counts[s] === undefined ? t("ui.legatoScopeNone") : t("ui.legatoScopeCount", { n: counts[s] })}</span>
      </label>
    {/each}
  </fieldset>
  <footer>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!counts[scope]} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</dialog>

<style>
  fieldset {
    display: grid;
    gap: 0.3rem;
    margin: 0.6rem 0;
  }
</style>
