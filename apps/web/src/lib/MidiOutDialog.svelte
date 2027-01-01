<script lang="ts" module>
  /** 외부로 보내는 트랙 묶음 한 줄: 같은 악보에서 같은 채널로 보내는 트랙끼리 */
  export interface MidiOutRow {
    readonly key: string;
    readonly name: string;
    readonly color: string;
    /** 채널이 모자라면 없음 */
    readonly channel: number | undefined;
    readonly percussion: boolean;
    readonly program: number | undefined;
    readonly clash: boolean;
  }
</script>

<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import { onMount } from "svelte";
  import { gmText } from "./gmNames";
  import { i18n, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { guideUrl } from "./links";
  import { MIDI_BEND_RANGES, MIDI_OFFSET_MAX, midiOut } from "./midiOut.svelte";
  import Switch from "./Switch.svelte";

  /**
   * MIDI 출력 창 (실험실 midiOut, 1.1.5): 연결, 채널 나누기, 박자 맞추기, 외부로 보내는 트랙.
   * 어느 트랙을 보낼지는 악기와 소리 창에서 정한다. 세 보기에서 같은 창이다
   */
  interface Props {
    rows: readonly MidiOutRow[];
    /** 채널이 모자라 게임 악기 소리로 들리는 첫 악보 이름 */
    overflow: string | undefined;
    gameLike: boolean;
    /** 맞춰 보기를 시작한다. 소리를 켜지 못하면 false */
    onsync: () => Promise<boolean>;
    onsyncstop: () => void;
    onpanic: () => void;
    onclose: () => void;
  }
  let { rows, overflow, gameLike, onsync, onsyncstop, onpanic, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let how = $state(false);
  let details = $state(false);
  let syncing = $state(false);

  const ready = $derived(midiOut.state === "ready");
  const channels = $derived(new Set(rows.flatMap((r) => (r.channel === undefined ? [] : [r.channel]))).size);
  const mac = /Mac/.test(navigator.platform ?? "");
  const win = /Win/.test(navigator.platform ?? "");
  const problem = $derived(
    midiOut.state === "unsupported" ? t("ui.midiOutUnsupported")
    : midiOut.state === "denied" ? t("ui.midiOutDenied")
    : midiOut.state === "none" ? t("ui.midiOutNone")
    : midiOut.state === "lost" ? t("ui.midiOutMissing", { port: midiOut.prefs.port ?? "" })
    : undefined,
  );

  onMount(() => {
    dialog.showModal();
    return stopSync;
  });
  // 장치가 빠지면 맞춰 보기도 멈춘다
  $effect(() => {
    if (!ready) stopSync();
  });

  function stopSync() {
    if (!syncing) return;
    syncing = false;
    onsyncstop();
  }
  async function toggleSync() {
    if (syncing) return stopSync();
    syncing = true;
    if (!(await onsync())) syncing = false;
  }
</script>

<dialog bind:this={dialog} class="midi-out" aria-labelledby="midi-out-title" {onclose}>
<DialogFrame>
{#snippet head()}
  <header>
    {#if how}<button type="button" class="icon" title={t("ui.menuBack")} aria-label={t("ui.menuBack")} onclick={() => (how = false)}><Icon name="chevron-left" /></button>{/if}
    <h2 id="midi-out-title">{how ? t("ui.midiOutHow") : t("ui.midiOut")}</h2>
    {#if !how}<span class="badge">{t("ui.labBadge")}</span>{/if}
    <button type="button" class="icon close" title={t("ui.close")} aria-label={t("ui.close")} onclick={() => dialog.close()}><Icon name="x" /></button>
  </header>
{/snippet}
  {#if how}
    <section class="how">
      <h3>{t("ui.midiOutHowSynth")}</h3>
      <p>{t("ui.midiOutHowSynthBody")}</p>
      <h3>{t("ui.midiOutHowVst")}</h3>
      <ol>
        <li>{t(mac ? "ui.midiOutHowPortMac" : win ? "ui.midiOutHowPortWin" : "ui.midiOutHowPort")}</li>
        <li>{t("ui.midiOutHowHost")}</li>
        <li>{t("ui.midiOutHowPick")}</li>
      </ol>
      {#if win}<p>{t("ui.midiOutHowPairWin")}</p>{/if}
      <p class="muted">{t("ui.midiOutHowLoop")}</p>
      <p class="muted">{t("ui.midiOutHowUnplug")}</p>
    </section>
  {:else}
    <div class="line">
      <label class="use"><Switch label={t("ui.midiOutUse")} checked={midiOut.prefs.on && midiOut.state !== "off" && midiOut.state !== "unsupported"} disabled={midiOut.state === "unsupported" || midiOut.state === "connecting"} onchange={(on) => (on ? void midiOut.connect() : midiOut.disconnect())} /><span>{t("ui.midiOutUse")}</span></label>
      {#if ready}<span class="state ok"><i></i>{t("ui.midiOutConnected")}</span>{:else if midiOut.state === "connecting"}<span class="state">{t("ui.midiOutConnecting")}</span>{/if}
    </div>
    {#if problem}<p class={midiOut.state === "denied" ? "msg-error" : "msg-warn"} role="status">{problem}</p>{/if}
    {#if gameLike && rows.length > 0}<p class="msg-info" role="status">{t("ui.listenVoiceGameLikeHelp")}</p>{/if}
    <label class="field">
      <span>{t("ui.midiOutPort")}</span>
      <select disabled={midiOut.ports.length === 0} value={midiOut.prefs.port ?? ""} onchange={(e) => midiOut.choose(e.currentTarget.value)}>
        {#if midiOut.prefs.port === undefined}<option value="">{t("ui.midiOutNoPort")}</option>
        {:else if !midiOut.ports.includes(midiOut.prefs.port)}<option value={midiOut.prefs.port}>{midiOut.prefs.port} ({t("ui.midiOutOffShort")})</option>{/if}
        {#each midiOut.ports as port (port)}<option value={port}>{port}</option>{/each}
      </select>
    </label>
    <div class="field" role="group" aria-label={t("ui.midiOutSplit")}>
      <span>{t("ui.midiOutSplit")}</span>
      <div class="seg">
        <button type="button" class:on={midiOut.prefs.split === "score"} aria-pressed={midiOut.prefs.split === "score"} onclick={() => midiOut.save({ split: "score" })}>{t("ui.midiOutSplitScore")}</button>
        <button type="button" class:on={midiOut.prefs.split === "track"} aria-pressed={midiOut.prefs.split === "track"} onclick={() => midiOut.save({ split: "track" })}>{t("ui.midiOutSplitTrack")}</button>
      </div>
    </div>
    <p class="muted">{t("ui.midiOutSplitHelp")}</p>

    <section>
      <h3>{t("ui.midiOutSync")} <small>{t("ui.midiOutSyncWhen")}</small></h3>
      <div class="sync">
        <span>{t("ui.midiOutEarly")}</span>
        <input type="range" min={-MIDI_OFFSET_MAX} max={MIDI_OFFSET_MAX} step="1" disabled={!ready} aria-label={t("ui.midiOutSync")} value={midiOut.offset} oninput={(e) => midiOut.setOffset(e.currentTarget.valueAsNumber)} />
        <span>{t("ui.midiOutLate")}</span>
        <input type="number" min={-MIDI_OFFSET_MAX} max={MIDI_OFFSET_MAX} step="1" disabled={!ready} aria-label={t("ui.midiOutSyncMs")} value={midiOut.offset} onchange={(e) => { midiOut.setOffset(e.currentTarget.valueAsNumber); e.currentTarget.value = String(midiOut.offset); }} />
        <span>ms</span>
      </div>
      <button type="button" disabled={!ready} aria-pressed={syncing} onclick={() => void toggleSync()}>{syncing ? t("ui.midiOutSyncStop") : t("ui.midiOutSyncTry")}</button>
      <p class="muted">{t("ui.midiOutSyncHelp")}</p>
    </section>

    <section>
      <h3>{t("ui.midiOutTracks")} {#if rows.length > 0}<small>{t("ui.midiOutTracksCount", { count: channels })}</small>{/if}</h3>
      {#if overflow}<p class="msg-warn" role="status">{t("ui.midiOutOverflow", { score: overflow })}</p>{/if}
      {#if rows.length === 0}
        <p class="muted">{t("ui.midiOutTracksNone")}</p>
      {:else}
        <ul>
          {#each rows as r (r.key)}
            <li>
              <span class="dot" style:background={r.color}></span><span class="name">{r.name}</span>
              <span class="muted to">{r.channel === undefined ? t("ui.listenVoiceGame") : `${t("ui.midiOutChannelN", { n: r.channel })}${r.program !== undefined ? ` · ${gmText(r.program)}` : r.percussion ? ` · ${t("ui.midiOutDrums")}` : ""}`}</span>
              {#if r.clash}<span class="clash msg-warn msg-row">{t("ui.midiOutClash")}</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="fold">
      <button type="button" class="fold-head" aria-expanded={details} onclick={() => (details = !details)}>
        <Icon name={details ? "chevron-down" : "chevron-right"} size={14} /><span>{t("ui.midiOutMore")}</span>
        <span class="muted now">{midiOut.prefs.restrike ? t("ui.midiOutRestrike") : t("ui.midiOutBendN", { n: midiOut.prefs.bendRange })}</span>
      </button>
      {#if details}
        <div class="more">
          <label class="field">
            <span>{t("ui.midiOutBend")}</span>
            <select disabled={midiOut.prefs.restrike} value={String(midiOut.prefs.bendRange)} onchange={(e) => midiOut.save({ bendRange: Number(e.currentTarget.value) })}>
              {#each MIDI_BEND_RANGES as n (n)}<option value={String(n)}>{t("ui.midiOutSemis", { n })}</option>{/each}
            </select>
          </label>
          <label class="use"><input type="checkbox" checked={midiOut.prefs.restrike} onchange={(e) => midiOut.save({ restrike: e.currentTarget.checked })} /><span>{t("ui.midiOutRestrike")}</span></label>
          <p class="muted">{t("ui.midiOutBendHelp")}</p>
        </div>
      {/if}
    </section>
    <p class="muted">{t("ui.midiOutFiles")}</p>
  {/if}
{#snippet foot()}
  {#if how}
      <button type="button" onclick={() => window.open(guideUrl(i18n.locale), "_blank", "noopener")}>{t("ui.midiOutHowGuide")}</button>
  {:else}
      <button type="button" class="away" disabled={!ready} title={t("ui.midiOutPanicHelp")} onclick={onpanic}>{t("ui.midiOutPanic")}</button>
      <button type="button" onclick={() => (stopSync(), (how = true))}>{t("ui.midiOutHowOpen")}</button>
  {/if}
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(480px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
    padding-inline: 0;
  }
  h2,
  h3,
  p {
    margin: 0;
  }
  h3 {
    font-size: var(--size-label);
    font-weight: 600;
  }
  h3 small {
    font-weight: 400;
    color: var(--muted);
  }
  p {
    font-size: var(--size-label);
    overflow-wrap: anywhere;
    word-break: keep-all;
  }
  .close {
    margin-left: auto;
  }
  .badge,
  .state {
    padding: 0 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    background: var(--bg-raised);
    color: var(--muted);
    font-size: var(--size-caption);
    white-space: nowrap;
  }
  .state.ok {
    color: var(--text);
  }
  .state i {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 4px;
    border-radius: 50%;
    background: var(--state-live);
  }
  .line,
  .use,
  .sync {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .line {
    justify-content: space-between;
    min-height: 32px;
  }
  .field {
    display: grid;
    grid-template-columns: 7em minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    margin: 8px 0;
  }
  .field > span {
    font-size: var(--size-label);
    color: var(--muted);
  }
  .field select {
    min-width: 0;
    width: 100%;
    min-height: var(--ctl-h);
  }
  .seg {
    justify-self: start;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 12px 0;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  section > button:not(.fold-head) {
    align-self: flex-start;
  }
  .sync {
    font-size: var(--size-label);
    color: var(--muted);
  }
  .sync span {
    flex: none;
  }
  .sync input[type="range"] {
    flex: 1 1 60px;
    min-width: 0;
  }
  .sync input[type="number"] {
    flex: none;
    width: 5em;
  }
  p:is(.msg-error, .msg-warn, .msg-info) {
    margin: 8px 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
  }
  li {
    font-size: var(--size-label);
  }
  ul li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
    padding: 6px 10px;
  }
  ul li + li {
    border-top: 1px solid var(--line-faint);
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .to {
    margin-left: auto;
  }
  .clash {
    flex-basis: 100%;
  }
  .fold {
    gap: 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
    overflow: hidden;
  }
  .fold-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    padding: 4px 10px;
    border: none;
    border-radius: 0;
    background: transparent;
    font-weight: 400;
    text-align: left;
  }
  .now {
    margin-left: auto;
    font-size: var(--size-label);
  }
  .more {
    padding: 4px 10px 10px;
    border-top: 1px solid var(--line-faint);
  }
  .more p {
    margin-top: 8px;
  }
  .how {
    margin-top: 0;
    padding-top: 0;
    border-top: none;
  }
  .how ol {
    margin: 0;
    padding-left: 1.5em;
  }
  .away {
    margin-right: auto;
  }
  @media (max-width: 599px) {
    dialog {
      width: 100vw;
      max-width: 100vw;
      margin: auto 0 0;
      padding-bottom: max(16px, env(safe-area-inset-bottom));
    }
  }
</style>
