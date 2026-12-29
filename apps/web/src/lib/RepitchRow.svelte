<script lang="ts">
  import { t } from "./i18n.svelte";

  /** 피아노롤·타브의 "높이만 다시 넣기" 안내 줄 (오선보는 머리줄에 보인다) */
  interface Props {
    view: "roll" | "tab";
    place: { readonly at: number; readonly of: number } | undefined;
    note: string;
    onmove: (dir: 1 | -1) => void;
    onclose: () => void;
  }
  let { view, place, note, onmove, onclose }: Props = $props();
  const keep = (e: Event) => e.preventDefault();
</script>

<div class="video-bar repitch-row" role="status">
  <strong>{t("ui.staffRepitch")}</strong>
  {#if place}<b class="place">{t("ui.repitchPlace", { at: place.at, of: place.of })}</b>{/if}
  <span class="move">
    <button class="small" aria-label={t("ui.repitchPrev")} title={t("ui.repitchPrev")} onpointerdown={keep} onclick={() => onmove(-1)}>←</button>
    <button class="small" aria-label={t("ui.repitchNext")} title={t("ui.repitchNext")} onpointerdown={keep} onclick={() => onmove(1)}>→</button>
  </span>
  <span class="hint">{t(view === "roll" ? "ui.repitchHintRoll" : "ui.repitchHintTab")}</span>
  {#if note}<span>{note}</span>{/if}
  <button class="small" onpointerdown={keep} onclick={onclose}>{t("ui.repitchEnd")}</button>
</div>

<style>
  .repitch-row {
    border-radius: var(--radius-inner);
    background: color-mix(in srgb, var(--warn) 16%, var(--panel));
  }
  .place {
    font-variant-numeric: tabular-nums;
  }
  .move {
    display: inline-flex;
    gap: 4px;
  }
  @media (max-width: 599px) {
    .hint {
      display: none;
    }
  }
</style>
