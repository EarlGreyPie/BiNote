<script lang="ts">
  import { t } from "./i18n.svelte";
  import { CUSTOM_TUNING, TUNINGS, type TuningChoice, type TuningName } from "./tunings";

  /** 카포 0~24 (파일에 적을 수 있는 범위와 같다) */
  const CAPOS = Array.from({ length: 25 }, (_, c) => c);

  /**
   * 튜닝·카포 창: 도구 줄 튜닝 칩(또는 좁을 때 ⋯ 메뉴)이 연다. 새 편집 길을 만들지 않고 도구 줄이 쓰던
   * ontuning / oncapo / oncustomtuning / onretune을 그대로 부른다. 고르면 바로 적용하고 창은 열려 있다
   */
  interface Props {
    tuningName: TuningChoice;
    /** 직접 입력 튜닝의 줄임 표기 (지금 튜닝이 직접 입력일 때) */
    customLabel?: string | undefined;
    capo: number;
    ontuning: (name: TuningName) => void;
    oncustomtuning?: (() => void) | undefined;
    oncapo: (capo: number) => void;
    onretune?: (() => void) | undefined;
    onclose: () => void;
  }

  let { tuningName, customLabel, capo, ontuning, oncustomtuning, oncapo, onretune, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  /** 다른 창(직접 입력·튜닝 변경)을 열 때는 이 창을 먼저 닫는다 (모달이 겹치지 않게) */
  function then(open: (() => void) | undefined) {
    dialog.close();
    open?.();
  }
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="tuning-capo-title" class="tuning-capo">
  <h2 id="tuning-capo-title">{t("ui.tuningCapoTitle")}</h2>
  <p class="muted">{t("ui.tuningHelp")}</p>
  <div class="rows">
    <label for="tuning-capo-tuning">{t("ui.tuning")}</label>
    <span class="row">
      <select
        id="tuning-capo-tuning"
        value={tuningName}
        onchange={(e) => {
          const v = e.currentTarget.value;
          if (v !== CUSTOM_TUNING) return ontuning(v as TuningName);
          e.currentTarget.value = tuningName;
          then(oncustomtuning);
        }}
      >
        {#each Object.entries(TUNINGS) as [name, info] (name)}<option value={name}>{t(info.key)}</option>{/each}
        {#if tuningName === CUSTOM_TUNING}
          <option value={CUSTOM_TUNING}>{t("ui.tuningCustomNamed", { names: customLabel ?? "" })}</option>
        {:else if oncustomtuning}
          <option value={CUSTOM_TUNING}>{t("ui.tuningCustomMenu")}</option>
        {/if}
      </select>
      {#if tuningName === CUSTOM_TUNING && oncustomtuning}
        <button title={t("ui.tuningCustomHelp")} onclick={() => then(oncustomtuning)}>{t("ui.tuningCustomEdit")}…</button>
      {/if}
    </span>
    <label for="tuning-capo-capo">{t("ui.capo")}</label>
    <span class="row">
      <select id="tuning-capo-capo" value={capo} onchange={(e) => oncapo(Number(e.currentTarget.value))}>
        {#each CAPOS as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </span>
  </div>
  <footer class="actions">
    {#if onretune}
      <button title={`${t("ui.retune")}: ${t("ui.retuneHelp")}`} onclick={() => then(onretune)}>{t("ui.retuneButton")}…</button>
    {/if}
    <span class="spacer"></span>
    <button class="primary" onclick={() => dialog.close()}>{t("ui.close")}</button>
  </footer>
</dialog>

<style>
  .rows {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin-block: var(--space-3);
  }
  .row {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
  }
</style>
