<script lang="ts">
  import type { Song } from "@mmlce/core";
  import { onMount, type Snippet } from "svelte";
  import { floatWindow } from "./floatWindow";
  import { t } from "./i18n.svelte";
  import { SONG_SCOPE, scopeGroup, scoreScope, type PaneScope } from "./paneScope";
  import type { ScoreGroup } from "./scores";
  import type { VolumeStepper } from "./trackVolumeStep";
  import VolumeScopeRows from "./VolumeScopeRows.svelte";

  /**
   * 곡·악보 MML 볼륨(v) 창 (1.1.5): 옆 칸이 없는 폰과, 옆 칸을 닫고 쓰는 화면에서 살펴보기 칸의 볼륨 줄을 그대로 보인다.
   * 폰에서는 아래에서 올라온다. 들으며 맞추도록 뒤의 화면을 막지 않는다 (dialog로 열면 오선보가 키를 받지 않아 div로 둔다)
   */
  interface Props {
    song: Song;
    groups: readonly ScoreGroup[];
    scope: PaneScope;
    colors: ReadonlyMap<string, string>;
    trackName: (trackId: string) => string;
    volumeStep: VolumeStepper;
    onscope: (scope: PaneScope) => void;
    onpicktrack: (trackId: string) => void;
    onbulk: () => void;
    onclose: () => void;
    /** v 끝값에 닿았다는 알림. 폰에서는 이 창이 상태줄 위 알림을 가리므로 창 안에도 보인다 */
    notice?: string | undefined;
    /** 선택한 마디 묶음 (BarSelection). 고른 악보(없으면 곡 전체)를 받는다 */
    bars?: Snippet<[ScoreGroup | undefined]> | undefined;
  }

  let { song, groups, scope, colors, trackName, volumeStep, onscope, onpicktrack, onbulk, onclose, notice, bars }: Props = $props();

  /** 보던 악보가 없어지면 곡 전체로 */
  const group = $derived(scopeGroup(groups, scope));
  let panel: HTMLDivElement;

  onMount(() => {
    const on = panel.querySelector<HTMLElement>("[aria-pressed=true]");
    on?.focus({ preventScroll: true });
    on?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
</script>

<div class="sheet" role="dialog" tabindex="-1" aria-label={t("ui.volumeSheet")} bind:this={panel} use:floatWindow={{ id: "volumeSheet", close: () => onclose() }}>
  <header>
    <!-- 알림은 제목 자리에 보인다: 줄이 늘면 누르던 −/+ 버튼이 움직인다 -->
    {#if notice}<span class="notice msg-warn" role="status">{notice}</span>{:else}<strong>{t("ui.volumeSheet")}</strong>{/if}
    <span class="grow"></span>
    <button class="small" onclick={onclose} aria-label={t("ui.close")}>✕</button>
  </header>
  <div class="picks" role="group" aria-label={t("ui.volumeSheetScope")}>
    <button aria-pressed={!group} class:on={!group} onclick={() => onscope(SONG_SCOPE)}>{t("ui.scopeSong")}</button>
    {#each groups as g (g.number)}
      <button
        aria-pressed={g === group}
        class:on={g === group}
        onclick={() => {
          const next = scoreScope(groups, g.number);
          if (next) onscope(next);
        }}>{t("ui.scoreN", { n: g.number })}</button
      >
    {/each}
  </div>
  <div class="body">
    {#if bars}<div class="bars">{@render bars(group)}</div>{/if}
    <VolumeScopeRows {song} {groups} {group} {colors} {trackName} {volumeStep} {onscope} {onpicktrack} {onbulk} />
  </div>
</div>

<style>
  .sheet {
    position: fixed;
    inset: auto 16px 40px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    box-sizing: border-box;
    width: min(420px, calc(100vw - 32px));
    max-height: min(60vh, calc(100vh - 80px));
    padding: 0 var(--space-4) var(--space-3);
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    font-size: var(--size-body);
  }
  @media (max-width: 599px) {
    .sheet {
      inset: auto 0 0 0;
      margin: 0;
      width: auto;
      border-width: 1px 0 0;
      border-radius: var(--radius-control) var(--radius-control) 0 0;
      padding-bottom: calc(var(--space-3) + env(safe-area-inset-bottom, 0px));
    }
  }
  header {
    display: flex;
    flex: none;
    align-items: center;
    flex-wrap: nowrap;
    gap: var(--space-2);
    /* 알림 세 줄이 들어가는 높이를 늘 잡아 둔다 */
    min-height: 64px;
    padding-top: var(--space-2);
  }
  .notice {
    min-width: 0;
    margin: 0;
    padding-block: 2px;
    font-size: var(--size-label);
    line-height: 1.3;
  }
  .grow {
    flex: 1;
  }
  .picks {
    display: flex;
    flex: none;
    gap: var(--space-2);
    overflow-x: auto;
  }
  .picks button {
    flex: none;
  }
  .picks .on {
    background: var(--accent-soft);
    border-color: var(--accent-focus);
  }
  .bars {
    margin-bottom: var(--space-2);
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--line);
  }
  .body {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
  }
</style>
