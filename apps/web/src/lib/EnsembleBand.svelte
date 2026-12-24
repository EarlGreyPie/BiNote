<script lang="ts">
  import type { ComponentProps } from "svelte";
  import EnsembleCard from "./EnsembleCard.svelte";
  import { ensembleLine } from "./ensembleText";
  import { instrumentName, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";

  /** MML로 내보내기 창 위의 접는 합주 안내. 혼자 치는 곡과 작은 화면에서는 접힌 한 줄로 시작한다 (편 상태는 기억하지 않는다) */
  interface Props extends Omit<ComponentProps<typeof EnsembleCard>, "brief"> {
    /** 공유 창 열기 (이 창을 닫는다) */
    onshare: () => void;
  }
  let { onshare, ...props }: Props = $props();
  // svelte-ignore state_referenced_locally
  let open = $state(props.summary.people + props.summary.props > 1 && !window.matchMedia("(max-width: 599px), (max-height: 559px)").matches);
</script>

<section class="band" aria-label={t("ui.labEnsemble")}>
  <div class="head">
    <button class="fold" aria-expanded={open} onclick={() => (open = !open)}>
      <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
      <strong>{t("ui.labEnsemble")}</strong>
      {#if !open && props.summary.seats.length > 0}<span class="line">{ensembleLine(props.summary, { say: t, instrument: instrumentName }, false)}</span>{/if}
    </button>
    <button class="small" title={t("ui.shareHelp")} onclick={onshare}>{t("ui.share")}…</button>
  </div>
  {#if open}<EnsembleCard {...props} brief />{/if}
</section>

<style>
  .band {
    margin: var(--space-3) 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .head .small {
    flex: none;
  }
  .fold {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: var(--space-2);
    height: auto;
    min-height: var(--ctl-h);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
    white-space: normal;
    cursor: pointer;
  }
  .line {
    min-width: 0;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
</style>
