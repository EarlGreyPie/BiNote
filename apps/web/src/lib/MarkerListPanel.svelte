<script lang="ts">
  import BookTurnSelect from "./BookTurnSelect.svelte";
  import ListPanel from "@mmlce/ui/ListPanel.svelte";
  import ListRow from "@mmlce/ui/ListRow.svelte";
  import { barBeatAt, barsOfRange, cmp, positionToSeconds, structureMarkers, toFloat, type Marker, type Rat, type Song } from "@mmlce/core";
  import { floatWindow } from "./floatWindow";
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";

  /**
   * 마커 목록 창 (실험실 → 고르기·고치기 ▸, beta.6). 템포 목록처럼 띄운 채로 곡을 보며 쓴다 (오른쪽 아래, 모달 아님).
   * 구조 마커만 보인다 (작업 메모는 메모 목록이 맡는다). 목록은 늘 지금 곡에서 다시 만든다.
   * 줄을 누르면 그 자리로, 줄 끝 버튼으로 줄 아래 칸을 펼쳐(한 번에 한 줄) "여기부터 다음 마커 앞까지"를 반복 구간으로 잡거나, 구간 복제 창을 열거나, 마커를 지운다 (실행 취소 한 칸)
   */
  interface Props {
    song: Song;
    /** 커서·재생선 자리 (온음표 단위). 그 자리를 지난 마지막 마커 줄을 표시한다 */
    now: number | undefined;
    onseek: (at: Rat) => void;
    /** [from, to) 를 반복 구간으로 */
    onloop: (from: Rat, to: Rat) => void;
    /** 마디 [첫, 끝]으로 구간 복제 창 열기 */
    oncopy: (fromBar: number, toBar: number) => void;
    /** 구간 순서 바꾸기 창 열기 (실험실을 껐으면 없다) */
    onorder?: (() => void) | undefined;
    /** 실험실 cutMarker: 이 마커에서 악보책 나누기를 켜고 끈다 (없으면 버튼도 없다) */
    oncut?: ((marker: Marker, on: boolean) => void) | undefined;
    /** 나눌 자리 마커가 넘어가는 방법을 바꾼다 (펼친 칸, 나눌 자리에만) */
    onpause?: ((marker: Marker, pause: boolean) => void) | undefined;
    /** 마커를 지운다. 나눌 자리 마커면 그 마커로 정한 나누기도 함께 지워진다 */
    onremove: (marker: Marker) => void;
    /** 곡 끝 (마지막 마커 구간의 끝) */
    songEnd: Rat;
    onclose: () => void;
  }

  let { song, now, onseek, onloop, oncopy, onorder, oncut, onpause, onremove, songEnd, onclose }: Props = $props();

  const panelId = $props.id();
  /** 아래 칸을 펼친 마커 (한 번에 하나) */
  let opened = $state<string | undefined>();

  const rows = $derived(
    structureMarkers(song.markers)
      .slice()
      .sort((a, b) => cmp(a.at, b.at)),
  );
  /** 마커 k 구간의 끝: 다음 마커 자리(표시 마커는 구간을 나누지 않는다), 없으면 곡 끝 */
  const spanEnd = (k: number): Rat => rows.find((m, i) => i > k && !m.check)?.at ?? songEnd;
  const hereIndex = $derived.by(() => {
    if (now === undefined) return -1;
    let found = -1;
    rows.forEach((m, k) => {
      if (toFloat(m.at) <= now + 1e-9) found = k;
    });
    return found;
  });

  const where = (at: Rat) => {
    const w = barBeatAt(song.timeSig, at);
    return `${w.bar}:${w.beat}`;
  };
  const clock = (at: Rat) => {
    const s = positionToSeconds(song.tempo, at);
    const m = Math.floor(s / 60);
    return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
  };
  /** 마커 구간이 걸친 마디 [첫, 끝] (끝 자리가 마디선이면 그 앞 마디까지) */
  function bars(m: Marker, k: number): readonly [number, number] | undefined {
    const end = spanEnd(k);
    if (cmp(end, m.at) <= 0) return undefined;
    // 끝이 마디 가운데면 그 마디까지 넣는다 (barsOfRange가 마디선일 때만 앞 마디로 줄인다)
    return barsOfRange(song.timeSig, m.at, end);
  }

  let panel: HTMLDialogElement;
</script>

<dialog class="panel" bind:this={panel} use:floatWindow={{ id: "markerList" }} {onclose} aria-label={t("ui.markerList")}>
  <header>
    <strong>{t("ui.markerList")}</strong>
    <span class="muted small">{t("ui.markerListCount", { n: rows.length })}</span>
    <span class="grow"></span>
    {#if onorder}<button class="small" title={t("ui.sectionOrderIntro")} onclick={onorder}>{t("ui.sectionOrderButton")}</button>{/if}
    <button class="small" onclick={() => panel.close()} aria-label={t("ui.close")}>✕</button>
  </header>
  <ListPanel ariaLabel={t("ui.markerList")} empty={rows.length === 0} emptyText={t("ui.markerListEmpty")}>
    {#each rows as m, k (m.id)}
      {@const span = bars(m, k)}
      <ListRow size="regular" selected={k === hereIndex} focusable={k === Math.max(0, hereIndex)} title={m.label} onselect={() => onseek(m.at)}>
        {#snippet lead()}<span class="where">{where(m.at)}</span>{/snippet}
        {m.label || "-"}
        {#snippet trail()}
          <span class="time">{clock(m.at)}</span>
          {#if oncut}<button class="small cut" class:on={m.cut} aria-pressed={m.cut === true} aria-label={t("ui.cutMarkerCheck")} title={t("ui.cutMarkerCheck")} onclick={(e) => (e.stopPropagation(), oncut(m, !m.cut))}><Icon name="scissors" size={14} /></button>{/if}
          <button class="small more" aria-label={t("ui.more")} title={t("ui.more")} aria-expanded={opened === m.id} aria-controls={opened === m.id ? `${panelId}-more` : undefined} onclick={(e) => (e.stopPropagation(), (opened = opened === m.id ? undefined : m.id))}><Icon name={opened === m.id ? "chevron-up" : "chevron-down"} size={14} /></button>
        {/snippet}
      </ListRow>
      {#if opened === m.id}
        <div class="opened" id="{panelId}-more" role="group" aria-label={m.label || where(m.at)}>
          {#if m.cut && onpause}<div class="turn"><BookTurnSelect pause={m.pause === true} onchange={(pause) => onpause(m, pause)} /></div>{/if}
          <button class="small" disabled={!span} title={t("ui.markerListLoopHelp")} onclick={() => onloop(m.at, spanEnd(k))}>{t("ui.markerListLoop")}</button>
          <button class="small" disabled={!span} title={t("ui.markerListCopyHelp")} onclick={() => span && oncopy(span[0], span[1])}>{t("ui.markerListCopy")}</button>
          <button class="small" title={m.cut ? t("ui.markerDeleteCutHelp") : t("ui.markerDelete")} onclick={() => onremove(m)}>{t("ui.markerDelete")}</button>
        </div>
      {/if}
    {/each}
  </ListPanel>
  <p class="muted small">{t("ui.markerListHelp")}</p>
</dialog>

<style>
  .panel {
    position: fixed;
    inset: auto 16px 40px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    width: min(460px, calc(100vw - 32px));
    max-height: min(60vh, calc(100vh - 80px));
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    padding: 0 10px 8px;
    overflow-y: auto;
  }
  .panel:not([open]) {
    display: none;
  }
  header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 0 2px;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: var(--size-label);
  }
  p {
    margin: 0;
  }
  .where {
    display: inline-block;
    min-width: 4.5em;
  }
  .time {
    min-width: 3.5em;
    text-align: right;
  }
  /* 펼친 칸: 버튼을 줄 끝에 맞추고, 좁으면 줄을 바꾼다 */
  .opened {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
    padding: 2px 8px 8px;
  }
  .turn {
    flex: 1 1 100%;
    padding: 2px 0 4px;
  }
  .more {
    display: inline-flex;
    align-items: center;
  }
  button.small {
    min-width: 0;
    padding: 2px 8px;
  }
</style>
