<script lang="ts">
  import { t } from "./i18n.svelte";
  import type { StemExport } from "./stemExport.svelte";

  /** 아래쪽 일 줄의 트랙별 WAV 몫: 진행과 취소, 다 만든 파일 저장, 소리가 잘렸을 때 함께 줄여 다시 저장 */
  interface Props {
    stems: StemExport;
    /** 다 만들었지만 아직 저장하지 않은 파일이 있는지 */
    ready: boolean;
    saving: boolean;
    /** 다른 WAV를 만드는 중 */
    blocked: boolean;
    onsave: () => void;
    ondiscard: () => void;
    onlower: () => void;
  }

  let { stems, ready, saving, blocked, onsave, ondiscard, onlower }: Props = $props();

  const SHOWN = 3;
  const list = (names: readonly string[]) =>
    names.length <= SHOWN ? names.join(", ") : t("ui.stemClippedMore", { list: names.slice(0, SHOWN).join(", "), count: names.length - SHOWN });
</script>

{#if stems.progress}
  {@const p = stems.progress}
  {@const percent = Math.round(p.fraction * 100)}
  <div class="job">
    <span>{t("ui.stemProgress", { done: Math.min(p.done + 1, p.total), total: p.total, percent })}</span>
    <span class="job-bar"><span style:width="{percent}%"></span></span>
    <button class="small" onclick={() => stems.cancel()}>{t("ui.cancel")}</button>
  </div>
{:else}
  {#if ready}
    <div class="job">
      <span>{t("ui.stemReady")}</span>
      <button class="small" disabled={saving} onclick={onsave}>{t("ui.wavSave")}…</button>
      <button class="small" disabled={saving} onclick={ondiscard}>{t("ui.wavDiscard")}</button>
    </div>
  {/if}
  {#if stems.clipped}
    <div class="clipped" role="alert">
      <p class="msg-warn">{t("ui.stemClipped", { list: list(stems.clipped.names) })}</p>
      {#if stems.clipped.mixed}<p class="msg-warn">{t("ui.stemMixed")}</p>{/if}
      <div class="buttons">
        <button class="small" disabled={blocked || saving} title={blocked ? t("ui.stemBusy") : undefined} onclick={onlower}>{t("ui.stemLowerAll")}</button>
        <button class="small" onclick={() => stems.dismiss()}>{t("ui.close")}</button>
      </div>
    </div>
  {/if}
{/if}

<style>
  .clipped {
    font-size: var(--size-label);
  }
  p {
    margin: 0 0 6px;
    overflow-wrap: anywhere;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
</style>
