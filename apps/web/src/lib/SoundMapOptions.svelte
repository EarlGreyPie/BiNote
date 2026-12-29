<script lang="ts">
  import { t } from "./i18n.svelte";
  import { rangeFill } from "@mmlce/ui/rangeFill";

  /** 소리 지도의 진하기와 읽는 법 한 줄 (원곡 줄의 ⋯, 폰·아이패드는 듣기와 보기 안) */
  let { opacity, onopacity }: { opacity: number; onopacity: (v: number) => void } = $props();
</script>

<div class="options">
  <label>
    {t("ui.soundMapOpacity")}
    <input type="range" use:rangeFill min="0.1" max="1" step="0.05" value={opacity} oninput={(e) => onopacity(Number(e.currentTarget.value))} />
  </label>
  <p>{t("ui.soundMapHarmonics")}</p>
</div>

<style>
  .options {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: 20em;
  }
  label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-4);
  }
  p {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--size-caption);
  }
</style>
