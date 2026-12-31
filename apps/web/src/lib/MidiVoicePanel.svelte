<script lang="ts">
  import { MIDI_DRUM_CHANNEL } from "@mmlce/audio/browser";
  import { gmText } from "./gmNames";
  import { t } from "./i18n.svelte";
  import Switch from "./Switch.svelte";
  import { withMidi, type MidiOutVoice, type MidiVoiceField } from "./listenVoice";

  /** 악기와 소리 창의 외부 MIDI 칸 (실험실 midiOut): 채널, 음색 번호, 뱅크, 소리 시험 */
  let { field, value }: { field: MidiVoiceField; value: MidiOutVoice } = $props();

  const channelText = (n: number) => (n === MIDI_DRUM_CHANNEL ? `${n} (${t("ui.midiOutDrums")})` : String(n));
  const number = (raw: string) => (raw === "" ? undefined : Number(raw));
  function bank(which: "bankMsb" | "bankLsb", e: Event & { currentTarget: HTMLInputElement }) {
    const v = e.currentTarget.valueAsNumber;
    const next = withMidi(value, { [which]: Number.isFinite(v) ? Math.max(0, Math.min(127, Math.round(v))) : undefined });
    field.onchange(next);
    e.currentTarget.value = String(next[which] ?? "");
  }
</script>

{#if field.unsupported}
  <p class="msg-warn" role="status">{t("ui.midiVoiceUnsupported")}</p>
{:else}
  {#if field.gameLike}<p class="msg-info" role="status">{t("ui.listenVoiceGameLikeHelp")}</p>{/if}
  {#if field.ready}
    <div class="row">
      <span>{t("ui.midiOutPort")}</span>
      <span class="port"><i></i><b title={field.port}>{field.port}</b><button type="button" onclick={field.onsettings}>{t("ui.midiOut")}…</button></span>
    </div>
  {:else}
    <p class="msg-warn" role="status">{t("ui.midiVoiceOff")}</p>
    <button type="button" class="primary connect" onclick={field.onsettings}>{t("ui.midiVoiceConnect")}…</button>
  {/if}
  {#if field.overflow}<p class="msg-warn" role="status">{t("ui.midiVoiceOverflow")}</p>{/if}
  <label class="row">
    <span>{t("ui.midiVoiceChannel")}</span>
    <select value={String(value.channel ?? "")} onchange={(e) => field.onchange(withMidi(value, { channel: number(e.currentTarget.value) }))}>
      <option value="">{value.channel === undefined && field.channel !== undefined ? t("ui.midiVoiceAutoNow", { n: field.channel }) : t("ui.midiVoiceAuto")}</option>
      {#each Array.from({ length: 16 }, (_, i) => i + 1) as n (n)}<option value={String(n)}>{channelText(n)}</option>{/each}
    </select>
  </label>
  <label class="row">
    <span>{t("ui.midiVoiceProgram")}</span>
    <select value={String(value.program ?? "")} onchange={(e) => field.onchange(withMidi(value, { program: number(e.currentTarget.value) }))}>
      <option value="">{t("ui.midiVoiceProgramNone")}</option>
      {#each Array.from({ length: 128 }, (_, i) => i) as n (n)}<option value={String(n)}>{field.percussion ? String(n + 1).padStart(3, "0") : gmText(n)}</option>{/each}
    </select>
  </label>
  <div class="row" role="group" aria-label={t("ui.midiVoiceBank")}>
    <span>{t("ui.midiVoiceBank")}</span>
    <span class="bank">
      <input type="number" min="0" max="127" aria-label={t("ui.midiVoiceBankMsb")} placeholder={t("ui.midiVoiceBankMsb")} value={value.bankMsb ?? ""} onchange={(e) => bank("bankMsb", e)} />
      <input type="number" min="0" max="127" aria-label={t("ui.midiVoiceBankLsb")} placeholder={t("ui.midiVoiceBankLsb")} value={value.bankLsb ?? ""} onchange={(e) => bank("bankLsb", e)} />
    </span>
  </div>
  <p class="muted">{t("ui.midiVoiceProgramHelp")}</p>
  {#if field.oneSound}
    <label class="written"><Switch label={t("ui.midiVoiceAsWritten")} checked={value.asWritten === true} onchange={(on) => field.onchange(withMidi(value, { asWritten: on || undefined }))} /><span>{t("ui.midiVoiceAsWritten")}</span></label>
    <p class="muted">{t(value.asWritten ? "ui.midiVoiceAsWrittenOn" : "ui.midiVoiceAsWrittenOff")}</p>
  {/if}
  <div class="test"><button type="button" disabled={!field.ready || field.channel === undefined} onclick={field.ontest}>{t("ui.midiVoiceTest")}</button><span>{t(field.percussion ? "ui.midiVoiceTestDrum" : "ui.midiVoiceTestHelp")}</span></div>
  <p class="muted">{t(field.score ? "ui.midiVoiceHelpScore" : "ui.midiVoiceHelp")}</p>
{/if}

<style>
  p {
    margin: 0;
    font-size: var(--size-label);
  }
  .connect {
    align-self: flex-start;
  }
  .row {
    display: grid;
    grid-template-columns: 5.5em minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    font-size: var(--size-label);
  }
  .row > span:first-child {
    color: var(--muted);
  }
  select {
    min-width: 0;
    width: 100%;
    min-height: var(--ctl-h);
  }
  .written {
    font-size: var(--size-label);
  }
  .port,
  .bank,
  .written,
  .test {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .port i {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--state-live);
  }
  .port b {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 400;
  }
  .port button {
    flex: none;
  }
  .bank input {
    flex: 1 1 0;
    min-width: 0;
    min-height: var(--ctl-h);
  }
  .test span {
    font-size: var(--size-label);
    color: var(--muted);
  }
</style>
