<script lang="ts">
  import { t } from "./i18n.svelte";
  import { voiceTip } from "./voiceHover.svelte";

  /** 연주 누락음 표시 위의 풍선. 세 보기가 같이 쓴다 (voiceMarks.ts) */
  const tip = $derived(voiceTip.now);
  let width = $state(0);
  let height = $state(0);
  const pos = $derived(
    tip && {
      left: Math.max(4, Math.min(tip.x + 8, innerWidth - width - 4)),
      top: tip.y - height - 10 >= 4 ? tip.y - height - 10 : tip.y + 18,
    },
  );
  const close = () => (voiceTip.now = undefined);
</script>

<svelte:window onpointerdowncapture={close} onwheelcapture={close} onkeydowncapture={close} onblur={close} />

{#if tip && pos}
  <div class="voice-tip" role="tooltip" bind:offsetWidth={width} bind:offsetHeight={height} style:left="{pos.left}px" style:top="{pos.top}px">
    {#if tip.mark.level}<div>{t(tip.mark.level === "drop" ? "ui.voiceTipDrop" : "ui.voiceTipNear", { n: tip.mark.sounds, limit: tip.mark.limit })}</div>{/if}
    {#if tip.mark.remove}<div>{t("ui.voiceTipRemove")}</div>{:else if tip.mark.end !== undefined}<div>{t("ui.voiceTipCut")}</div>{/if}
  </div>
{/if}

<style>
  .voice-tip {
    position: fixed;
    z-index: 60;
    max-width: min(320px, calc(100vw - 8px));
    padding: 5px 9px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
    font-size: var(--size-label);
    pointer-events: none;
  }
</style>
