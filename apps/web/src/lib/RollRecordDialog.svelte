<script lang="ts" module>
  import type { RecordSize } from "./rollRecord";

  /** 녹화 창에서 고른 것 */
  export interface RollRecordSettings {
    /** 반복 구간만 / 곡 전체 */
    readonly range: "loop" | "song";
    readonly size: RecordSize["id"];
    /** 원곡 소리 넣기 */
    readonly reference: boolean;
  }

  /** 녹화 진행 (App이 넣어 준다) */
  export type RollRecordPhase =
    | { readonly kind: "setup" }
    | { readonly kind: "starting" }
    | { readonly kind: "recording"; readonly progress: number; readonly bytes: number }
    | { readonly kind: "done"; readonly name: string; readonly bytes: number; readonly note?: string | undefined; readonly saving: boolean };
</script>

<script lang="ts">
  import { t } from "./i18n.svelte";
  import { loadStored, saveStored } from "./persist";
  import { RECORD_SIZES, recordBytes, recordSize } from "./rollRecord";

  /**
   * 실험실 "롤 녹화" 창: 지금 보는 피아노롤(또는 타브) 영역만 재생하면서 영상 파일로 찍는다.
   * 녹화 중에는 이 창이 모달로 떠 있어 곡을 바꾸는 입력이 막힌다. 다 찍으면 저장 단추로 저장한다 (저장 창은 누른 직후에만 뜬다)
   */
  interface Props {
    /** 지금 보기: 롤이면 배경 영상을 함께 찍고, 타브면 화면 그림을 옮긴다 */
    view: "roll" | "tab";
    /** 반복 구간이 있으면 그 마디 글 ("12-24마디"). 없으면 곡 전체만 */
    loopText: string | undefined;
    /** 녹화 길이(초, 꼬리 포함): 반복 구간 / 곡 전체 */
    loopSeconds: number | undefined;
    songSeconds: number;
    hasReference: boolean;
    /** 원곡 소리 넣기 처음 값 (지금 들리는 대로: 원곡 음량이 0이 아니면 켬) */
    referenceOn: boolean;
    hasVideo: boolean;
    phase: RollRecordPhase;
    /** 시작한다. 시작하지 못했으면 그 까닭 */
    onstart: (settings: RollRecordSettings) => void;
    /** 녹화 중 멈춤: 그때까지를 남긴다 */
    onstop: () => void;
    onsave: () => void;
    /** 창을 닫는다 (녹화 중이면 그만두고 버린다) */
    onclose: () => void;
    error?: string | undefined;
  }

  let { view, loopText, loopSeconds, songSeconds, hasReference, referenceOn, hasVideo, phase, onstart, onstop, onsave, onclose, error }: Props = $props();

  const SIZE_KEY = "mmlce.rollRecord.size";
  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let range = $state<"loop" | "song">(loopText ? "loop" : "song");
  let size = $state<RecordSize["id"]>(loadStored(SIZE_KEY, (raw) => (RECORD_SIZES.some((s) => s.id === raw) ? (raw as RecordSize["id"]) : "720p")));
  // svelte-ignore state_referenced_locally
  let reference = $state(hasReference && referenceOn);
  $effect(() => {
    dialog.showModal();
  });

  const seconds = $derived(range === "loop" && loopSeconds !== undefined ? loopSeconds : songSeconds);
  const estimate = $derived(recordBytes(seconds, recordSize(size), view === "roll" && hasVideo));
  const busy = $derived(phase.kind === "starting" || phase.kind === "recording");

  function mb(bytes: number): string {
    return (bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0);
  }
  function clock(s: number): string {
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  }

  function start() {
    saveStored(SIZE_KEY, size);
    onstart({ range, size, reference: hasReference && reference });
  }

  function cancel(e: Event) {
    // Esc: 녹화 중이면 그만두고, 아니면 닫는다 (어느 쪽이든 App이 정리한다)
    e.preventDefault();
    onclose();
  }
</script>

<dialog bind:this={dialog} class:live={busy} oncancel={cancel} aria-labelledby="roll-record-title">
  <h2 id="roll-record-title">{t("ui.rollRecord")}</h2>
  {#if phase.kind === "setup"}
    <p class="muted">{t(view === "roll" ? "ui.rollRecordIntroRoll" : "ui.rollRecordIntroTab")}</p>
    <fieldset>
      <legend>{t("ui.rollRecordRange")}</legend>
      <label><input type="radio" bind:group={range} value="loop" disabled={!loopText} /> {loopText ? t("ui.rollRecordLoop", { bars: loopText }) : t("ui.rollRecordLoopNone")}</label>
      <label><input type="radio" bind:group={range} value="song" /> {t("ui.rollRecordSong")}</label>
    </fieldset>
    <label class="row">
      {t("ui.rollRecordSize")}
      <select bind:value={size}>
        {#each RECORD_SIZES as s (s.id)}
          <option value={s.id}>{s.width}x{s.height} {t(s.width > s.height ? "ui.rollRecordWide" : "ui.rollRecordTall")}</option>
        {/each}
      </select>
    </label>
    <label class="row" title={hasReference ? "" : t("ui.rollRecordNoReference")}>
      <input type="checkbox" bind:checked={reference} disabled={!hasReference} />
      {t("ui.rollRecordReference")}
    </label>
    {#if view === "roll" && hasVideo}<p class="muted small">{t("ui.rollRecordVideoNote")}</p>{/if}
    {#if view === "tab"}<p class="muted small">{t("ui.rollRecordTabNote")}</p>{/if}
    <p class="muted small">{t("ui.rollRecordEstimate", { time: clock(seconds), mb: mb(estimate) })}</p>
    <p class="muted small">{t("ui.rollRecordWait")}</p>
    <p class="muted small">{t("ui.rollRecordRights")}</p>
  {:else if phase.kind === "starting"}
    <p>{t("ui.rollRecordStarting")}</p>
  {:else if phase.kind === "recording"}
    <p>{t("ui.rollRecordRecording", { percent: Math.floor(phase.progress * 100), mb: mb(phase.bytes) })}</p>
    <progress max="1" value={phase.progress}></progress>
    <p class="muted small">{t("ui.rollRecordKeepTab")}</p>
    <p class="muted small">{t("ui.rollRecordAhead")}</p>
  {:else}
    <p>{t("ui.rollRecordDone", { name: phase.name, mb: mb(phase.bytes) })}</p>
    {#if phase.note}<p class="muted small">{phase.note}</p>{/if}
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="actions">
    {#if phase.kind === "setup"}
      <button onclick={onclose}>{t("ui.cancel")}</button>
      <button class="primary" onclick={start}>{t("ui.rollRecordStart")}</button>
    {:else if busy}
      <button onclick={onclose}>{t("ui.rollRecordDiscard")}</button>
      <button class="primary" onclick={onstop} disabled={phase.kind !== "recording"}>{t("ui.rollRecordStop")}</button>
    {:else}
      <button onclick={onclose}>{t("ui.close")}</button>
      <button class="primary" onclick={onsave} disabled={phase.kind === "done" && phase.saving}>{t("ui.rollRecordSave")}</button>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(420px, calc(100vw - 32px));
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px 16px;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.4);
  }
  /* 녹화 중에는 창을 아래 구석으로 비켜 두고 바탕을 어둡게 하지 않는다 (찍히는 롤을 보면서 기다리게). 입력은 계속 막힌다 */
  dialog.live {
    margin: auto 16px 16px auto;
  }
  dialog.live::backdrop {
    background: transparent;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 1.05rem;
  }
  fieldset {
    border: none;
    padding: 0;
    margin: 8px 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  legend {
    padding: 0;
    margin-bottom: 2px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 6px 0;
  }
  .small {
    font-size: 0.85rem;
    margin: 4px 0;
  }
  progress {
    width: 100%;
  }
  .error {
    color: var(--danger);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }
</style>
