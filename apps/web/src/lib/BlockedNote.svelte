<script lang="ts">
  import { barBeatAt, type Song } from "@mmlce/core";
  import type { BlockedTrack, UnwritableSpot } from "@mmlce/mml";
  import { t } from "./i18n.svelte";

  /** 게임 길이로 쓸 수 없는 조각 때문에 복사를 막았다는 알림: 까닭, 첫 자리, [그 자리 보기]. MML로 내보내기 창과 악보책 칸이 함께 쓴다 */
  interface Props {
    song: Song;
    blocked: readonly BlockedTrack[];
    /** 게임이 읽는 가장 짧은 음길이 숫자 (GameProfile.length.max) */
    max: number;
    ongo: (trackId: string, spot: UnwritableSpot) => void;
    /** 게임 밖 길이 창에서 고치고 이어서 내보내기 (단추를 다른 곳에 두면 없음) */
    onfix?: (() => void) | undefined;
  }
  let { song, blocked, max, ongo, onfix }: Props = $props();

  const first = $derived(blocked[0]);
  const spot = $derived(first?.spots[0]);
  const count = $derived(blocked.reduce((n, b) => n + b.spots.length, 0));
  const where = $derived.by(() => {
    if (!first || !spot) return "";
    const { bar, beat } = barBeatAt(song.timeSig, spot.at);
    const track = song.tracks.find((tr) => tr.id === first.trackId)?.name ?? "";
    return t(spot.kind === "r" ? "ui.outputBlockedRest" : "ui.outputBlockedNote", {
      track,
      bar,
      beat: Number.isInteger(beat) ? beat : beat.toFixed(2),
      length: `${spot.len.n}/${spot.len.d}`,
    });
  });
</script>

{#if first && spot}
  <div class="blocked msg-error" role="alert">
    <p>{t("ui.outputBlocked", { count, max })}</p>
    <p>
      <button class="small" onclick={() => ongo(first.trackId, spot)}>{t("ui.unwritableGo")}</button>
      {where}
    </p>
    {#if onfix}<p><button class="primary" onclick={onfix}>{t("ui.looseFixThen", { count })}</button></p>{/if}
  </div>
{/if}

<style>
  .blocked {
    margin-block: var(--space-2);
  }
  .blocked p {
    margin: 4px 0;
  }
</style>
