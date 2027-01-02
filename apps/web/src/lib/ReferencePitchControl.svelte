<script lang="ts">
  import { t } from "./i18n.svelte";
  import { clampPitch, type ReferencePitch } from "./referencePitch";
  import { signed } from "./referenceSaved";

  /** 원곡 음높이 조절 (실험실 keepPitch): 반음 단계 버튼과 센트. stacked면 폰·아이패드의 "듣기와 보기" 판에 두 줄로 놓는다 */
  interface Props {
    pitch: ReferencePitch;
    onpitch: (pitch: ReferencePitch) => void;
    disabled?: boolean;
    stacked?: boolean;
  }
  let { pitch, onpitch, disabled = false, stacked = false }: Props = $props();
  const set = (semitones: number, cents: number) => onpitch(clampPitch(semitones, cents));
</script>

{#snippet step(sign: string, label: string, run: () => void)}
  <button class="small" {disabled} title={label} aria-label={label} onclick={run}>{sign}</button>
{/snippet}

<div class="pitch" class:stacked role="group" aria-label={t("ui.referencePitch")} title={t("ui.referencePitchHelp")}>
  <span class="row">
    <span class="name">{t("ui.referencePitch")}</span>
    <span class="steps">
      {@render step("−", t("ui.referencePitchDown"), () => set(pitch.semitones - 1, pitch.cents))}
      <output>{t("ui.referenceSemitones", { n: signed(pitch.semitones) })}</output>
      {@render step("+", t("ui.referencePitchUp"), () => set(pitch.semitones + 1, pitch.cents))}
    </span>
  </span>
  {#if stacked}
    <!-- 숫자 칸 대신 버튼: 터치 기기에서 글자판이 올라오면 판이 닫힌다 -->
    <span class="row">
      <span class="name">{t("ui.referenceCents")}</span>
      <span class="steps">
        {@render step("−", t("ui.referenceCentsDown"), () => set(pitch.semitones, pitch.cents - 5))}
        <output>{signed(pitch.cents)}</output>
        {@render step("+", t("ui.referenceCentsUp"), () => set(pitch.semitones, pitch.cents + 5))}
      </span>
    </span>
  {:else}
    <label>
      <input
        type="number"
        min="-50"
        max="50"
        step="1"
        value={pitch.cents}
        {disabled}
        onchange={(e) => {
          const next = clampPitch(pitch.semitones, Number(e.currentTarget.value));
          e.currentTarget.value = String(next.cents);
          onpitch(next);
        }}
      />
      {t("ui.referenceCents")}
    </label>
  {/if}
</div>

<style>
  .pitch,
  .row,
  .steps {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .steps {
    gap: 2px;
  }
  output {
    min-width: 4.2em;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  input {
    width: 4.2em;
  }
  .stacked {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
  }
  .stacked .row {
    display: flex;
    justify-content: space-between;
  }
</style>
