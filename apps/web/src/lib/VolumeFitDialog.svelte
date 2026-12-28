<script lang="ts">
  import type { GameProfile, Song } from "@mmlce/core";
  import { quietestVolume } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { SUGGEST_DB, type BarLoudness } from "./loudnessCompare";
  import { fitVolumes, type VolumeFit, type VolumeFitScope } from "./volumeFit";

  /** 원곡에 볼륨 맞추기 확인 창 (원곡 대조 셈여림 창의 모두 맞추기…). 넣기 전에 바뀌는 양을 보이고 한 번에 넣는다 */
  interface Props {
    song: Song;
    profile: Pick<GameProfile, "volume" | "volumeCurve">;
    /** 원곡 대조 창이 견준 칸들 (반복 구간만 보는 중이면 그 안) */
    cells: readonly BarLoudness[];
    halves: boolean;
    /** 템포 흔들림 자동 맞추기를 꺼서 엉뚱한 자리와 견주는 중이면 가장 크게 벌어진 양 (초) */
    drift: number | undefined;
    /** 넣었으면 true (취소하면 창을 열어 둔다) */
    onapply: (fit: VolumeFit) => Promise<boolean>;
    onclose: () => void;
  }

  let { song, profile, cells, halves, drift, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let scope = $state<VolumeFitScope>("all");
  /** 뺀 트랙 (처음에는 모든 트랙을 맞춘다: 원곡 대조가 모든 트랙을 함께 센다) */
  let off = $state<ReadonlySet<string>>(new Set());
  const fit = $derived(fitVolumes(song.tracks, cells, profile, scope, new Set(song.tracks.map((tr) => tr.id).filter((id) => !off.has(id)))));
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

  $effect(() => {
    dialog.showModal();
  });

  function toggle(id: string, on: boolean) {
    const next = new Set(off);
    if (on) next.delete(id);
    else next.add(id);
    off = next;
  }
  async function apply() {
    if (fit.changes.length > 0 && (await onapply(fit))) dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.volumeFit")}</h2>
  <p class="muted">{t("ui.volumeFitIntro")}</p>
  <fieldset>
    <legend>{t("ui.volumeFitWhich")}</legend>
    <label><input type="radio" name="volume-fit-scope" value="all" bind:group={scope} /> {t("ui.volumeFitEvery")}</label>
    <label><input type="radio" name="volume-fit-scope" value="big" bind:group={scope} /> {t("ui.volumeFitBig", { db: SUGGEST_DB })}</label>
  </fieldset>
  {#if song.tracks.length > 1}
    <fieldset class="tracks">
      <legend>{t("ui.volumeFitTracks")}</legend>
      {#each song.tracks as tr (tr.id)}
        <label><input type="checkbox" checked={!off.has(tr.id)} onchange={(e) => toggle(tr.id, e.currentTarget.checked)} /> {tr.name}</label>
      {/each}
    </fieldset>
  {/if}
  {#if fit.notes > 0}
    <p>{t("ui.volumeFitSummary", { cells: fit.cells, notes: fit.notes, from: signed(fit.by[0]), to: signed(fit.by[1]) })}</p>
    {#if fit.clamped > 0}<p class="muted">{t("ui.volumeFitClamped", { n: fit.clamped, min: quietestVolume(profile), max: profile.volume.max })}</p>{/if}
  {:else}
    <p class="muted">{t("ui.volumeFitNone")}</p>
  {/if}
  {#if halves}<p class="muted">{t("ui.volumeFitHalves")}</p>{/if}
  {#if drift !== undefined}<p class="warn">{t("ui.volumeFitDrift", { seconds: drift.toFixed(1) })}</p>{/if}
  <div class="actions">
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={fit.changes.length === 0} onclick={apply}>{t("ui.eventApply")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(420px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  p {
    margin: 8px 0 0;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin: 10px 0 0;
    padding: 0;
    border: none;
  }
  legend {
    padding: 0;
    margin-bottom: 4px;
    color: var(--muted);
  }
  .tracks {
    max-height: 140px;
    overflow: auto;
  }
  .tracks label {
    overflow-wrap: anywhere;
  }
  .warn {
    color: var(--warn);
  }
  .spacer {
    flex: 1;
  }
</style>
