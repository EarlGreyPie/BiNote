<script lang="ts">
  import { trackInstrument, type Song } from "@mmlce/core";
  import { audibleTrackIds } from "@mmlce/audio/browser";
  import type { StemTrackInfo } from "./engine";
  import { instrumentLabel, t } from "./i18n.svelte";
  import { referenceCutLimits } from "./referenceCutLimits";
  import { saveTarget, savesToFolder } from "./saveTarget.svelte";
  import type { ScoreGroup } from "./scores";
  import { stemFileBytes, stemTooBig } from "./stemLimits";
  import { canStem, planStems, stemSeconds, type StemLabels, type StemUnit } from "./stemPlan";

  /** 트랙별 WAV로 저장 (실험실 stemWav, 설계_트랙별_WAV_저장.md 3-2). 세 보기에서 같은 창이고 곡은 바꾸지 않는다 */
  interface Props {
    song: Song;
    groups: readonly ScoreGroup[];
    activeTrackId: string | undefined;
    info: ReadonlyMap<string, StemTrackInfo>;
    labels: StemLabels;
    /** 시작했으면 true (창을 닫는다). 폴더를 고르지 않고 닫았으면 false */
    /** 시작했으면 true, 폴더를 고르지 않았으면 false, 폴더를 쓸 수 없고 압축 파일로는 너무 크면 "folder" */
    onsave: (units: readonly StemUnit[], loudest: boolean, zipFits: boolean) => Promise<boolean | "folder">;
    onclose: () => void;
  }

  let { song, groups, activeTrackId, info, labels, onsave, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const able = $derived(song.tracks.filter((tr) => canStem(song, tr.id, info)).map((tr) => tr.id));
  // svelte-ignore state_referenced_locally
  let picked = $state.raw<ReadonlySet<string>>(new Set(song.tracks.filter((tr) => canStem(song, tr.id, info)).map((tr) => tr.id)));
  let by = $state<"track" | "score">("track");
  let mix = $state(false);
  let loudest = $state(false);
  let starting = $state(false);
  let folderFailed = $state(false);
  const limits = referenceCutLimits();

  const chosen = $derived(new Set(able.filter((id) => picked.has(id))));
  const units = $derived(planStems(song, groups, { picked: chosen, by, mix }, labels));
  const files = $derived(planStems(song, groups, { picked: chosen, by, mix: false }, labels).length);
  const seconds = $derived(stemSeconds(chosen, info));
  const folder = $derived(savesToFolder() && units.length > 1);
  const tooBig = $derived(stemTooBig(seconds, units.length, folder, limits));
  /** 폴더를 쓸 수 없을 때 압축 파일 하나로 대신 저장할 수 있는 크기인지 */
  const zipFits = $derived(stemTooBig(seconds, units.length, false, limits) === undefined);
  const voiced = $derived([...chosen].some((id) => info.get(id)?.voiced));
  const basic = $derived([...chosen].some((id) => info.get(id)?.basic));
  const mb = (bytes: number) => Math.max(1, Math.round(bytes / (1024 * 1024)));
  const length = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

  $effect(() => {
    dialog.showModal();
  });

  function toggle(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    picked = next;
  }
  const pickOnly = (ids: readonly string[]) => (picked = new Set(ids));

  async function save() {
    if (starting) return;
    starting = true;
    try {
      const started = await onsave(units, loudest, zipFits);
      folderFailed = started === "folder";
      if (started === true) dialog.close();
    } finally {
      starting = false;
    }
  }
</script>

<dialog bind:this={dialog} {onclose} class="stem-dialog">
  <h2>{t("ui.labStemWav")}</h2>
  <p class="muted">{t("ui.labStemWavHelp")}</p>

  <div class="head">
    <h3>{t("ui.stemTracks")}</h3>
    <button class="small" onclick={() => pickOnly(able)}>{t("ui.selectAll")}</button>
    <button class="small" onclick={() => pickOnly(audibleTrackIds(song))}>{t("ui.stemPickHeard")}</button>
    <button class="small" disabled={!activeTrackId} onclick={() => pickOnly(groups.find((g) => activeTrackId !== undefined && g.trackIds.includes(activeTrackId))?.trackIds ?? [])}>{t("ui.stemPickScore")}</button>
  </div>
  <div class="tracks">
    {#each groups as g (g.number)}
      {@const player = song.players.find((p) => p.id === g.playerId)}
      <fieldset>
        <legend>{t("ui.scoreN", { n: g.number })}{player ? ` · ${player.name}` : ""}</legend>
        {#each g.trackIds as id (id)}
          {@const at = song.tracks.findIndex((tr) => tr.id === id)}
          {@const track = song.tracks[at]}
          {#if track}
            {@const ok = able.includes(id)}
            <label class:off={!ok}>
              <input type="checkbox" checked={ok && picked.has(id)} disabled={!ok} onchange={(e) => toggle(id, e.currentTarget.checked)} />
              <span class="no">{String(at + 1).padStart(2, "0")}</span>
              <span class="name">{track.name} <span class="muted">· {instrumentLabel(trackInstrument(song, track))}</span></span>
              {#if track.notes.length === 0}
                <span class="muted">{t("ui.stemEmpty")}</span>
              {:else if !ok}
                <span class="muted" title={t("ui.stemNoSoundHelp")}>{t("ui.stemNoSound")}</span>
              {:else}
                <span class="time">{length(info.get(id)?.seconds ?? 0)}</span>
              {/if}
            </label>
          {/if}
        {/each}
      </fieldset>
    {/each}
  </div>

  <div class="by" role="radiogroup" aria-label={t("ui.stemBy")}>
    <span>{t("ui.stemBy")}</span>
    <label><input type="radio" name="stem-by" value="track" bind:group={by} /> {t("ui.stemByTrack")}</label>
    <label><input type="radio" name="stem-by" value="score" bind:group={by} /> {t("ui.stemByScore")}</label>
  </div>
  <label><input type="checkbox" checked={mix && files > 1} disabled={files < 2} onchange={(e) => (mix = e.currentTarget.checked)} /> {t("ui.stemMix")}</label>
  {#if mix && files > 1}<p class="muted note">{t("ui.stemMixHelp")}</p>{/if}
  <label><input type="checkbox" bind:checked={loudest} /> {t("ui.stemLoudest")}</label>
  {#if loudest}<p class="muted note">{t("ui.stemLoudestHelp")}</p>{/if}

  {#if units.length === 0}
    <p class="muted">{t("ui.stemNone")}</p>
  {:else}
    <p class="summary">{t("ui.stemSummary", { count: units.length, length: length(seconds), size: mb(stemFileBytes(seconds) * units.length) })}</p>
    {#if tooBig === "bytes"}
      <p class="warn" role="alert">{t("ui.stemTooBig", { limit: mb(limits.sourceBytes) })}</p>
    {:else if tooBig === "seconds"}
      <p class="warn" role="alert">{t("ui.stemTooLong", { minutes: Math.floor(limits.resultSeconds / 60) })}</p>
    {:else if folderFailed && !zipFits}
      <p class="warn" role="alert">{t("ui.stemWriteFailed")} {t("ui.stemTooBig", { limit: mb(limits.sourceBytes) })}</p>
    {:else if units.length > 1}
      <p class="muted">{t(!folder ? "ui.stemWhereZip" : saveTarget.mode === "folder" && saveTarget.folder ? "ui.stemWhereFolder" : "ui.stemWherePick")}</p>
    {/if}
    {#if voiced}<p class="muted">{t("ui.stemVoiced")}</p>{/if}
    {#if basic}<p class="muted">{t("ui.stemBasic")}</p>{/if}
  {/if}

  <div class="actions">
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={units.length === 0 || tooBig !== undefined || starting} onclick={save}>{t("ui.wavSave")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
  }
  h2 {
    margin: 0 0 4px;
  }
  h3 {
    margin: 0;
    margin-right: auto;
    font-size: var(--size-body);
  }
  p {
    margin: 6px 0;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
  }
  .small {
    padding: 2px 8px;
  }
  .tracks {
    max-height: 40dvh;
    overflow: auto;
    margin: 4px 0 10px;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    margin: 6px 0;
    padding: 4px 8px;
    min-width: 0;
  }
  label {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 2px 0;
  }
  label.off {
    opacity: 0.6;
  }
  .no,
  .time {
    font-variant-numeric: tabular-nums;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .by {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    align-items: center;
  }
  .note {
    margin: 0 0 4px 24px;
    font-size: var(--size-label);
  }
  .summary {
    font-variant-numeric: tabular-nums;
  }
  .warn {
    color: var(--danger);
  }
</style>
