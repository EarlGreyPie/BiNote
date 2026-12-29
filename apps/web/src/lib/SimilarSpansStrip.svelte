<script lang="ts">
  import { t } from "./i18n.svelte";

  /** 비슷한 구간 찾기와 악구 보관함: 편집 화면 위 한 줄. 어느 곳을 보는지, 지금 / 옮긴 모습, 표시의 뜻. 세 보기에서 같은 줄이다 */
  interface Props {
    /** 패널 이름 */
    label: string;
    text: string;
    after?: boolean;
    /** 옮긴 모습을 계산하는 중 */
    waiting?: boolean;
    volumes?: boolean;
    /** 없으면 지금 / 옮긴 모습 바꾸기를 두지 않는다 */
    onafter?: (on: boolean) => void;
  }
  let { label, text, after = false, waiting = false, volumes = false, onafter }: Props = $props();
</script>

<div class="spans-strip" role="group" aria-label={label}>
  <span class="place">{text}</span>
  <span class="keys">
    {#if after}
      <span><i class="changed"></i>{t(waiting ? "ui.spansCounting" : "ui.spansChanged")}</span>
    {:else}
      <span><i class="incoming"></i>{t("ui.spansIncoming")}</span>
      <span><i class="removed"></i>{t("ui.spansRemoved")}</span>
      <span><i class="length"></i>{t("ui.spansLengthKey")}</span>
      {#if volumes}<span><i class="volume"></i>{t("ui.spansVolumeKey")}</span>{/if}
    {/if}
  </span>
  {#if onafter}<span class="seg">
    <button class="small" class:on={!after} aria-pressed={!after} onclick={() => onafter(false)}>{t("ui.spansNow")}</button>
    <button class="small" class:on={after} aria-pressed={after} title={t("ui.spansAfterHelp")} onclick={() => onafter(true)}>{t("ui.spansAfter")}</button>
  </span>{/if}
</div>

<style>
  .spans-strip {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 12px;
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-bottom: 0;
    background: var(--panel);
    font-size: var(--size-label);
  }
  .place {
    font-weight: 600;
  }
  .keys {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
  }
  @media (max-width: 640px) {
    .keys {
      order: 3;
      flex-basis: 100%;
    }
    .seg {
      margin-left: auto;
    }
  }
  .keys span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  i {
    display: inline-block;
    width: 18px;
    height: 10px;
    box-sizing: border-box;
  }
  .incoming {
    border: 1.5px dashed var(--state-live);
  }
  .removed {
    border: 1px solid var(--danger);
    background: repeating-linear-gradient(135deg, var(--danger) 0 1.5px, transparent 1.5px 4px);
  }
  .length {
    height: 3px;
    background: var(--state-stale);
  }
  .volume {
    border: 1.5px dashed var(--state-stale);
  }
  .changed {
    border: 2px solid var(--state-live);
  }
</style>
