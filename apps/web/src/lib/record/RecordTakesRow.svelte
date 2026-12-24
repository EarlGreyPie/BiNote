<script lang="ts">
  import type { Song } from "@mmlce/core";
  import BarMenu from "../BarMenu.svelte";
  import { t } from "../i18n.svelte";
  import { barLabel } from "./barLabel";
  import { takeSummary } from "./summary";
  import { BASE, isPicked, pickWhole, type RecordTake, type RecordTakeGroup, type TakeDeps } from "./takes";

  /**
   * 녹음 줄 둘째 줄: 같은 구간을 여러 번 친 녹음 가운데 하나를 선택한다. 세 보기가 같이 쓴다.
   * MIDI 건반이 없어도 이미 있는 녹음은 선택할 수 있다 (다시 치기만 건반이 있어야 한다)
   */
  interface Props {
    group: RecordTakeGroup;
    /** 녹음한 뒤 구간을 손으로 고쳤다: 어느 번호도 고른 것이 아니다 */
    edited: boolean;
    song: Song;
    deps: TakeDeps;
    grids: readonly number[];
    /** 녹음 중 (고르지 못한다) */
    busy: boolean;
    connected: boolean;
    /** 다시 치기의 키 */
    again: string | undefined;
    onagain: () => void;
    onchoose: (id: string) => void;
    /** 번호에 마우스를 올렸다·뗐다 */
    onhover: (id: string | undefined) => void;
    onremove: (id: string) => void;
    onbars: () => void;
    ongrid: (n: number) => void;
    ondone: () => void;
  }
  let { group, edited, song, deps, grids, busy, connected, again, onagain, onchoose, onhover, onremove, onbars, ongrid, ondone }: Props = $props();

  const keep = (e: Event) => e.preventDefault();
  const gridLabel = (n: number) => (n % 3 === 0 ? t("ui.midiRecordGridTuplet", { n: (n / 3) * 2 }) : t("ui.midiRecordGridNote", { n }));
  /** 녹음할 트랙 이름 (곡에서 지금 자리) */
  const tracks = $derived(
    group.trackIds
      .flatMap((id) => {
        const k = song.tracks.findIndex((tr) => tr.id === id);
        return k < 0 ? [] : [song.tracks[k]!.name || String(k + 1)];
      })
      .join(", "),
  );
  const abouts = $derived(new Map(group.takes.map((take) => [take.id, takeSummary(song, group, pickWhole(group, take.id), take, deps)])));
  function help(take: RecordTake): string {
    const about = abouts.get(take.id)!;
    return [t("ui.recordTakeNotes", { n: about.notes }), ...(about.dropped > 0 ? [t("ui.recordTakeDropped", { n: about.dropped })] : []), ...(take.partial ? [t("ui.recordTakePartial")] : []), t("ui.recordTakeMenuHint")].join(" · ");
  }

  let menu = $state.raw<{ x: number; y: number; take: RecordTake } | undefined>(undefined);
  /** 길게 누르기 (터치·펜): 메뉴를 열고, 이어 오는 누르기로 고르지 않는다 */
  let press: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  function down(e: PointerEvent, take: RecordTake) {
    e.preventDefault();
    held = false;
    if (e.pointerType === "mouse" || busy) return;
    onhover(take.id);
    const { clientX: x, clientY: y } = e;
    press = setTimeout(() => {
      held = true;
      menu = { x, y, take };
    }, 500);
  }
  function up(e: PointerEvent) {
    clearTimeout(press);
    if (e.pointerType !== "mouse") onhover(undefined);
  }
  $effect(() => () => {
    clearTimeout(press);
    onhover(undefined);
  });
</script>

<div class="video-bar takes" role="group" aria-label={t("ui.labRecordTakes")}>
  <strong>{barLabel(song.timeSig, group.range)}</strong>
  <span class="muted">{tracks}</span>
  <span class="numbers">
    <button
      class="small"
      class:on={!edited && isPicked(group, group.pick, BASE)}
      aria-pressed={!edited && isPicked(group, group.pick, BASE)}
      disabled={busy}
      title={t("ui.recordTakesBaseHelp")}
      onpointerdown={keep}
      onpointerenter={() => onhover(BASE)}
      onpointerleave={() => onhover(undefined)}
      onclick={() => onchoose(BASE)}>{t("ui.recordTakesBase")}</button>
    {#each group.takes as take (take.id)}
      {@const picked = !edited && isPicked(group, group.pick, take.id)}
      <button
        class="small"
        class:on={picked}
        class:part={!edited && !picked && group.pick.includes(take.id)}
        aria-pressed={picked}
        aria-label={t("ui.recordTakeName", { n: take.n })}
        disabled={busy}
        title={help(take)}
        onpointerdown={(e) => down(e, take)}
        onpointerup={up}
        onpointercancel={up}
        onpointerenter={() => onhover(take.id)}
        onpointerleave={() => {
          clearTimeout(press);
          onhover(undefined);
        }}
        oncontextmenu={(e) => {
          e.preventDefault();
          if (!busy) menu = { x: e.clientX, y: e.clientY, take };
        }}
        onclick={() => {
          if (!held) onchoose(take.id);
          held = false;
        }}>{take.n}{#if abouts.get(take.id)!.dropped > 0}<span class="lost" aria-hidden="true">•</span>{/if}</button>
    {/each}
  </span>
  {#if edited}<span class="muted" title={t("ui.recordTakesEditedHelp")}>{t("ui.recordTakesEdited")}</span>{/if}
  <button class="small" disabled={busy || !connected} title={t("ui.recordTakesAgainHelp") + (again ? ` (${again})` : "")} onpointerdown={keep} onclick={onagain}>↻ {t("ui.recordTakesAgain")}</button>
  {#if group.bars.length > 1}
    <button class="small" disabled={busy} title={t("ui.recordTakesByBarHelp")} onpointerdown={keep} onclick={onbars}>{t("ui.recordTakesByBar")}…</button>
  {/if}
  <label title={t("ui.recordTakesGridHelp")}>
    {t("ui.midiRecordGrid")}
    <select
      value={group.options.grid}
      disabled={busy}
      onchange={(e) => {
        const next = Number(e.currentTarget.value);
        // 고친 구간이라 묻고 그만두면 고른 값이 그대로 남지 않게 되돌려 둔다
        e.currentTarget.value = String(group.options.grid);
        e.currentTarget.blur();
        ongrid(next);
      }}>
      {#each grids as n (n)}<option value={n}>{gridLabel(n)}</option>{/each}
    </select>
  </label>
  <button class="small" disabled={busy} title={t("ui.recordTakesCloseHelp")} onpointerdown={keep} onclick={ondone}>{t("ui.recordTakesClose")}</button>
</div>
{#if menu}
  {@const at = menu}
  <BarMenu x={at.x} y={at.y} title={t("ui.recordTakeName", { n: at.take.n })} items={[{ label: t("ui.recordTakeDelete"), run: () => onremove(at.take.id) }]} onclose={() => (menu = undefined)} />
{/if}

<style>
  .numbers {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .numbers button {
    min-width: 2.2em;
    touch-action: manipulation;
    -webkit-touch-callout: none;
    user-select: none;
  }
  .numbers .on {
    font-weight: 600;
  }
  /* 몇 마디에서만 고른 녹음 */
  .numbers .part {
    border-color: var(--accent);
  }
  .lost {
    color: var(--danger);
    margin-left: 2px;
  }
</style>
