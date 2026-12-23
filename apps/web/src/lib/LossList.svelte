<script lang="ts">
  import { barBeatAt, type LossItem, type Rat, type TimeSigEvent } from "@mmlce/core";
  import type { MessageKey } from "@mmlce/i18n";
  import { t } from "./i18n.svelte";

  /**
   * 공통 손실 목록 (1.1, 외부 점검 F01): 내보내기·가져오기에서 잃거나 바꾼 것을 한 줄씩. ongo가 있으면 자리 단추를 눌러 그리로 간다
   * (가져오기 창처럼 아직 곡이 없으면 글만)
   */
  interface Props {
    title: string;
    items: readonly LossItem[];
    timeSig: readonly TimeSigEvent[];
    ongo?: ((at: Rat) => void) | undefined;
  }

  let { title, items, timeSig, ongo }: Props = $props();

  /** 줄마다 처음 보이는 자리 단추 수 */
  const SHOWN = 8;
  let open = $state<ReadonlySet<string>>(new Set());
  const place = (at: Rat) => {
    const p = barBeatAt(timeSig, at);
    return t("ui.checkPlace", { bar: p.bar, beat: p.beat });
  };
</script>

{#if items.length > 0}
  <div class="losses">
    <strong>{title}</strong>
    <ul>
      {#each items as item (item.kind)}
        {@const shown = open.has(item.kind) ? item.at : item.at.slice(0, SHOWN)}
        <li>
          {t(`loss.${item.kind}` as MessageKey, { count: item.count })}
          {#if ongo}
            {#each shown as at, i (i)}<button class="small link" onclick={() => ongo(at)}>{place(at)}</button>{/each}
            {#if item.at.length > shown.length}
              <button class="small link" onclick={() => (open = new Set([...open, item.kind]))}>{t("ui.lossMore", { count: item.at.length - shown.length })}</button>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .losses ul {
    margin: 0.2rem 0 0;
    padding-left: 1.2rem;
  }
  .losses li button {
    margin-left: 0.3rem;
  }
</style>
