<script lang="ts">
  import BarMenu from "./BarMenu.svelte";
  import { chordMenu, chordPick, chordTip, setChordRow } from "./chordRow.svelte";
  import type { ChordLabel } from "./chordRow";
  import { t } from "./i18n.svelte";

  /** 화음 이름 줄의 풍선(화음 음)과 작은 메뉴. 세 보기가 같이 쓴다 (chordRow.svelte.ts) */
  interface Props {
    /** 화음 반주 넣기 창 열기 (쓸 수 없으면 undefined) */
    onaccomp?: (() => void) | undefined;
    /** 화음 바꾸기 창 열기. 누른 이름이 없으면 재생 위치에서 (쓸 수 없으면 undefined) */
    onreharm?: ((label: ChordLabel | undefined, x: number, y: number) => void) | undefined;
    /** 롤 녹화 중처럼 줄을 끌 수 없을 때 */
    locked?: boolean;
  }
  let { onaccomp, onreharm, locked = false }: Props = $props();

  const tip = $derived(chordTip.now);
  const menu = $derived(chordMenu.now);
  let width = $state(0);
  let height = $state(0);
  /** 이름 위쪽에 띄운다. 자리가 없으면 아래로 */
  const pos = $derived(
    tip && {
      left: Math.max(4, Math.min(tip.x + 8, innerWidth - width - 4)),
      top: tip.y - height - 10 >= 4 ? tip.y - height - 10 : tip.y + 18,
    },
  );
  const items = $derived([
    ...(menu?.hint && onaccomp ? [{ label: `${t("ui.labAccomp")}…`, title: t("ui.labAccompHelp"), run: onaccomp }] : []),
    ...(menu && !menu.hint && onreharm ? [{ label: `${t("ui.labReharm")}…`, title: t("ui.labReharmHelp"), run: () => onreharm(menu.label, menu.x, menu.y) }] : []),
    ...(locked ? [] : [{ label: t("ui.chordRowHide"), run: () => setChordRow("on", false) }]),
  ]);
  const close = () => (chordTip.now = undefined);
</script>

<svelte:window onpointerdowncapture={close} onwheelcapture={close} onkeydowncapture={close} onblur={close} />

{#if tip && pos}
  <div class="chord-tip" role="tooltip" bind:offsetWidth={width} bind:offsetHeight={height} style:left="{pos.left}px" style:top="{pos.top}px">
    <span><strong>{tip.label.text}</strong> {tip.label.tones.join(" ")}</span>
    {#if tip.label.was !== undefined}<span class="muted">{t("ui.reharmTipWas", { chord: tip.label.was })}</span>
    {:else if tip.label.made}<span class="muted">{t("ui.chordRowMade")}</span>{/if}
    {#if tip.label.weak}<span class="muted">{tip.label.other ? t("ui.chordRowWeakOther", { chord: tip.label.other }) : t("ui.chordRowWeak")}</span>{/if}
    {#if chordPick.run}<span class="muted">{t("ui.reharmTip")}</span>{/if}
  </div>
{/if}
{#if menu && (items.length > 0 || menu.hint)}
  {#key menu}
    <BarMenu x={menu.x} y={menu.y} title={menu.hint ? t("ui.chordRowSparse") : t("ui.labChordRow")} {items} onclose={() => (chordMenu.now = undefined)} />
  {/key}
{/if}

<style>
  .chord-tip {
    position: fixed;
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 5px 9px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
    font-size: var(--size-label);
    white-space: nowrap;
    pointer-events: none;
  }
  .muted {
    color: var(--muted);
  }
</style>
