<script lang="ts" module>
  import type { RecordMarks, RecordSize } from "./rollRecord";
  import type { SceneLook } from "./recordScene";

  /** 실험실 녹화 꾸미기 칸에 보일 것 (App이 넣어 준다). 실험실이 꺼져 있으면 undefined라 칸이 없다 */
  export interface RollRecordScene {
    readonly look: SceneLook;
    /** 고른 이미지의 파일 이름 */
    readonly image: string | undefined;
    /** 곡에 이름만 남고 이 기기에 이미지가 없을 때 그 이름 */
    readonly missing: string | undefined;
    /** 이미지를 준비하는 중 */
    readonly busy: boolean;
    /** 이미지 줄 아래 한 줄 (받지 못한 까닭, 기억하지 못함) */
    readonly note: string | undefined;
  }

  /** 녹화 창에서 고른 것 */
  export interface RollRecordSettings {
    /** 반복 구간만 / 고른 마디 / 곡 전체 */
    readonly range: "loop" | "bars" | "song";
    /** 고른 마디 [첫, 끝] (range가 "bars"일 때 쓴다). 거꾸로 적으면 녹화 쪽이 바꿔 읽는다 */
    readonly bars: readonly [number, number];
    /** 앞에 1초 여유 두기 */
    readonly lead: boolean;
    readonly size: RecordSize["id"];
    /** 원곡 소리 넣기 */
    readonly reference: boolean;
    /** 작업 메모·템포 등 표시 (피아노롤만) */
    readonly marks: RecordMarks;
  }

  /** 녹화 진행 (App이 넣어 준다) */
  export type RollRecordPhase =
    | { readonly kind: "setup" }
    | { readonly kind: "starting" }
    | { readonly kind: "recording"; readonly progress: number; readonly bytes: number }
    | { readonly kind: "done"; readonly name: string; readonly bytes: number; readonly note?: string | undefined; readonly saving: boolean };
</script>

<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import { closeGuard } from "./closeGuard";
  import DialogFrame from "./DialogFrame.svelte";
  import { t } from "./i18n.svelte";
  import { loadStored, saveStored } from "./persist";
  import { parseRecordMarks, RECORD_EVENTS, RECORD_LEAD, recordBytes, recordSize, recordSizesFor, touchRecordTrial, TOUCH_RECORD_MAX_SECONDS, type RecordEvents } from "./rollRecord";
  import { BACKDROP_TYPES, DIM_MAX, SCENE_BLURS, SCENE_FOCUSES, SCENE_PLACES, SCENE_VIZ, SCENE_VIZ_COLORS, VIZ_OPACITY_MIN, type SceneBlur, type SceneFocus, type ScenePlace, type SceneViz, type SceneVizColor } from "./recordScene";
  import { VIZ_STRENGTHS, type VizStrength } from "./visualizer/visualizer";
  import SettingGroup from "./SettingGroup.svelte";
  import SettingRow from "./SettingRow.svelte";
  import Switch from "./Switch.svelte";

  /**
   * "롤 녹화" 창: 지금 보는 피아노롤(또는 타브) 영역만 재생하면서 영상 파일로 찍는다.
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
    /** 마디 고르기 칸의 범위: 첫 마디 번호(못갖춘마디면 0)와 곡 끝 마디. 빈 곡이면 undefined */
    bars: { readonly min: number; readonly max: number } | undefined;
    /** 마디 칸 처음 값 */
    barsStart: readonly [number, number];
    /** 고른 마디로 찍을 길이(초, 꼬리 포함)와 실제로 찍을 마디 (곡 끝 마디로 낮춘 뒤). 찍을 수 없으면 undefined */
    barsSeconds: (first: number, last: number) => { readonly seconds: number; readonly bars: readonly [number, number] } | undefined;
    /** 마디 글 ("12-24마디") */
    barsText: (from: number, to: number) => string;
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
    /** 녹화 꾸미기. 없으면 칸이 없다 */
    scene?: RollRecordScene | undefined;
    onscenelook?: (look: SceneLook) => void;
    onscenepick?: (file: File) => void;
    onsceneclear?: () => void;
    /** 미리 보기 한 장을 그린다 (고른 크기의 비율로) */
    preview?: (canvas: HTMLCanvasElement, size: RecordSize["id"], marks: RecordMarks) => void;
    /** 화면에 화음 이름 줄을 켜 두었는지 (켰을 때만 넣기를 묻는다) */
    hasChords?: boolean;
  }

  let { view, loopText, loopSeconds, songSeconds, bars, barsStart, barsSeconds, barsText, hasReference, referenceOn, hasVideo, phase, onstart, onstop, onsave, onclose, error, scene, onscenelook, onscenepick, onsceneclear, preview, hasChords = false }: Props = $props();

  const SIZE_KEY = "mmlce.rollRecord.size";
  const LEAD_KEY = "mmlce.rollRecord.lead";
  const MARKS_KEY = "mmlce.rollRecord.marks";
  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let range = $state<"loop" | "bars" | "song">(loopText ? "loop" : "song");
  // 마디 칸 (숫자 칸이 비면 null)
  // svelte-ignore state_referenced_locally
  let firstBar = $state<number | null>(barsStart[0]);
  // svelte-ignore state_referenced_locally
  let lastBar = $state<number | null>(barsStart[1]);
  /** 앞에 1초 여유 두기 (처음 값 끔, 이 브라우저에 기억) */
  let lead = $state(loadStored(LEAD_KEY, (raw) => raw === "1"));
  /** 아이패드·아이폰 시험 녹화 (720p까지, 10분까지) */
  const trial = touchRecordTrial();
  const sizes = recordSizesFor(trial);
  let size = $state<RecordSize["id"]>(loadStored(SIZE_KEY, (raw) => (sizes.some((s) => s.id === raw) ? (raw as RecordSize["id"]) : "720p")));
  // svelte-ignore state_referenced_locally
  let reference = $state(hasReference && referenceOn);
  /** 작업 메모 넣기 · 템포 등 표시 (이 브라우저에 기억) */
  const storedMarks = loadStored(MARKS_KEY, parseRecordMarks);
  let memos = $state(storedMarks.memos);
  let events = $state<RecordEvents>(storedMarks.events);
  let chords = $state(storedMarks.chords);
  const EVENTS_TEXT = { lines: "ui.rollRecordEventsLines", row: "ui.rollRecordEventsRow", off: "ui.rollRecordEventsOff" } as const;
  $effect(() => {
    dialog.showModal();
  });

  /** 마디 칸에 적은 두 값 (정수가 아니면 undefined) */
  const typedBars = $derived<readonly [number, number] | undefined>(
    typeof firstBar === "number" && typeof lastBar === "number" && Number.isSafeInteger(firstBar) && Number.isSafeInteger(lastBar) ? [firstBar, lastBar] : undefined,
  );
  /** 고른 마디로 찍을 것 (곡 끝 마디로 낮춘 뒤) */
  const picked = $derived(typedBars ? barsSeconds(typedBars[0], typedBars[1]) : undefined);
  /** 마디 고르기로 찍을 수 없는 까닭 (없으면 찍을 수 있다) */
  const barsProblem = $derived.by(() => {
    if (range !== "bars" || !bars) return undefined;
    if (!typedBars) return t("ui.rollRecordBarsNeed");
    if (!picked) return t("ui.rollRecordBarsPastEnd", { last: bars.max });
    return undefined;
  });
  /** 적은 마디와 실제로 찍을 마디가 다르면(곡 끝 마디로 낮춤, 거꾸로 적음) 실제 마디 글 */
  const barsNote = $derived(
    range === "bars" && picked && typedBars && (picked.bars[0] !== typedBars[0] || picked.bars[1] !== typedBars[1]) ? barsText(picked.bars[0], picked.bars[1]) : undefined,
  );
  const baseSeconds = $derived(range === "loop" && loopSeconds !== undefined ? loopSeconds : range === "bars" ? (picked?.seconds ?? 0) : songSeconds);
  const seconds = $derived(baseSeconds + (lead ? RECORD_LEAD : 0));
  /** 배경 이미지를 실제로 쓰는지 (피아노롤, 배경 영상 없음, 고른 이미지 있음) */
  const sceneImageOn = $derived(view === "roll" && !hasVideo && !!scene?.image);
  const estimate = $derived(recordBytes(seconds, recordSize(size), view === "roll" && (hasVideo || sceneImageOn)));

  let picker = $state<HTMLInputElement>();
  let previewCanvas = $state<HTMLCanvasElement>();
  // 미리 보기: 손잡이·이미지·크기가 바뀔 때만 다시 그린다 (늘 도는 움직임은 없다)
  $effect(() => {
    const c = previewCanvas;
    if (!c || !preview || !scene || !previewOn) return;
    void scene.look;
    void scene.image;
    void hasVideo;
    preview(c, size, { memos, events, chords });
  });

  const BLUR_TEXT = { off: "ui.sceneBlurOff", soft: "ui.sceneBlurSoft", strong: "ui.sceneBlurStrong" } as const;
  const FOCUS_TEXT = { top: "ui.sceneFocusTop", center: "ui.sceneFocusCenter", bottom: "ui.sceneFocusBottom" } as const;
  const VIZ_TEXT = {
    off: "ui.sceneVizOff",
    ribbon: "ui.vizRibbon",
    ribbonClear: "ui.vizRibbonClear",
    bars: "ui.vizBars",
    mirrorBars: "ui.vizMirrorBars",
    waveform: "ui.vizWaveform",
    lightBand: "ui.vizLightBand",
  } as const;
  const PLACE_TEXT = { band: "ui.scenePlaceBand", wide: "ui.scenePlaceWide", center: "ui.scenePlaceCenter" } as const;
  const COLOR_TEXT = { accent: "ui.sceneColorAccent", gray: "ui.sceneColorGray", white: "ui.sceneColorWhite" } as const;
  const STRENGTH_TEXT = { subtle: "ui.vizSubtle", strong: "ui.vizStrong" } as const;
  /** 미리 보기를 보일지: 피아노롤에서 이미지나 시각화를 쓸 때 */
  const previewOn = $derived(view === "roll" && !!scene && (sceneImageOn || scene.look.viz !== "off"));

  function setLook(change: Partial<SceneLook>) {
    if (scene) onscenelook?.({ ...scene.look, ...change });
  }

  function filePicked(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file) onscenepick?.(file);
  }
  const busy = $derived(phase.kind === "starting" || phase.kind === "recording");

  function mb(bytes: number): string {
    return (bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0);
  }
  function clock(s: number): string {
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  }

  function start() {
    if (barsProblem) return;
    saveStored(SIZE_KEY, size);
    saveStored(LEAD_KEY, lead ? "1" : "0");
    const marks = { memos, events, chords };
    saveStored(MARKS_KEY, JSON.stringify(marks));
    onstart({ range, bars: typedBars ?? barsStart, lead, size, reference: hasReference && reference, marks });
  }

  // 닫기: 녹화 중이면 그만두고, 아니면 닫는다 (어느 쪽이든 App이 정리한다). 다 찍은 영상은 저장하면 창이 저절로 닫히므로, 그전에는 늘 저장하지 않은 것이다
  const guard = closeGuard({
    dialog: () => dialog,
    unsaved: () => (phase.kind === "done" ? { title: t("ui.askCutUnsaved"), body: t("ui.askRecordUnsavedBody"), action: t("ui.askCutUnsavedAction"), danger: true } : undefined),
    onclose: () => onclose(),
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class:live={busy} oncancel={guard.oncancel} onclose={guard.onclose} onkeydown={guard.onkeydown} aria-labelledby="roll-record-title">
<DialogFrame>
{#snippet head()}
  <h2 id="roll-record-title">{t("ui.rollRecord")}</h2>
{/snippet}
  {#if phase.kind === "setup"}
    <p class="muted">{t(view === "roll" ? "ui.rollRecordIntroRoll" : "ui.rollRecordIntroTab")}</p>
    <fieldset>
      <legend>{t("ui.rollRecordRange")}</legend>
      <label><input type="radio" bind:group={range} value="loop" disabled={!loopText} /> {loopText ? t("ui.rollRecordLoop", { bars: loopText }) : t("ui.rollRecordLoopNone")}</label>
      {#if bars}
        <div class="bars">
          <label><input type="radio" bind:group={range} value="bars" /> {t("ui.rollRecordPickBars")}</label>
          <span class="bar-fields">
            <input
              type="number"
              aria-label={t("ui.rollRecordFirstBar")}
              min={bars.min}
              max={bars.max}
              step="1"
              bind:value={firstBar}
              onfocus={() => (range = "bars")}
            />
            {t("ui.rollRecordBarFrom")}
            <input type="number" aria-label={t("ui.rollRecordLastBar")} min={bars.min} max={bars.max} step="1" bind:value={lastBar} onfocus={() => (range = "bars")} />
            {t("ui.rollRecordBarTo")}
          </span>
        </div>
        {#if barsNote}<p class="muted small indent">{t("ui.rollRecordBarsActual", { bars: barsNote })}</p>{/if}
      {/if}
      <label><input type="radio" bind:group={range} value="song" /> {t("ui.rollRecordSong")}</label>
    </fieldset>
    <label class="row">
      <input type="checkbox" bind:checked={lead} />
      {t("ui.rollRecordLead")}
    </label>
    <label class="row">
      {t("ui.rollRecordSize")}
      <select bind:value={size}>
        {#each sizes as s (s.id)}
          <option value={s.id}>{s.width}x{s.height} {t(s.width > s.height ? "ui.rollRecordWide" : "ui.rollRecordTall")}</option>
        {/each}
      </select>
    </label>
    {#if trial}<p class="muted small">{t("ui.rollRecordTouchTrial", { minutes: TOUCH_RECORD_MAX_SECONDS / 60 })}</p>{/if}
    <label class="row" title={hasReference ? "" : t("ui.rollRecordNoReference")}>
      <input type="checkbox" bind:checked={reference} disabled={!hasReference} />
      {t("ui.rollRecordReference")}
    </label>
    {#if view === "roll"}
      <label class="row">
        <input type="checkbox" bind:checked={memos} />
        {t("ui.rollRecordMemos")}
      </label>
      {#if hasChords}
        <label class="row">
          <input type="checkbox" bind:checked={chords} />
          {t("ui.rollRecordChords")}
        </label>
      {/if}
      <label class="row">
        {t("ui.rollRecordEvents")}
        <select bind:value={events}>
          {#each RECORD_EVENTS as e (e)}<option value={e}>{t(EVENTS_TEXT[e])}</option>{/each}
        </select>
      </label>
    {/if}
    {#if view === "roll" && hasVideo}<p class="muted small">{t("ui.rollRecordVideoNote")}</p>{/if}
    {#if scene}
      <SettingGroup title={t("ui.sceneTitle")}>
        {#if view !== "roll"}
          <p class="muted small">{t("ui.sceneTabNote")}</p>
        {:else}
          <SettingRow label={t("ui.sceneImage")} help={t("ui.sceneImageHelp")}>
            <span class="file" class:muted={hasVideo}>{scene.busy ? t("ui.sceneLoading") : (scene.image ?? (scene.missing ? t("ui.sceneMissing", { name: scene.missing }) : t("ui.sceneNoImage")))}</span>
            <button onclick={() => picker?.click()} disabled={scene.busy}>{t("ui.scenePick")}</button>
            {#if scene.image}<button onclick={() => onsceneclear?.()} disabled={scene.busy}>{t("ui.sceneRemove")}</button>{/if}
            <input bind:this={picker} type="file" accept={BACKDROP_TYPES.join(",")} hidden onchange={filePicked} />
            {#snippet below()}
              {#if hasVideo}<p class="muted small">{t("ui.sceneVideoWins")}</p>{/if}
              {#if scene.note}<p class="muted small" role="status">{scene.note}</p>{/if}
            {/snippet}
          </SettingRow>
          <SettingRow label={t("ui.sceneDim")} for="scene-dim">
            <input id="scene-dim" type="range" use:rangeFill min="0" max={DIM_MAX * 100} step="5" value={Math.round(scene.look.dim * 100)} oninput={(e) => setLook({ dim: Number(e.currentTarget.value) / 100 })} />
            <span class="pct">{Math.round(scene.look.dim * 100)}%</span>
          </SettingRow>
          <SettingRow label={t("ui.sceneBlur")} for="scene-blur">
            <select id="scene-blur" value={scene.look.blur} onchange={(e) => setLook({ blur: e.currentTarget.value as SceneBlur })}>
              {#each SCENE_BLURS as b (b)}<option value={b}>{t(BLUR_TEXT[b])}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.sceneFocus")} for="scene-focus" help={t("ui.sceneFocusHelp")}>
            <select id="scene-focus" value={scene.look.focus} onchange={(e) => setLook({ focus: e.currentTarget.value as SceneFocus })}>
              {#each SCENE_FOCUSES as f (f)}<option value={f}>{t(FOCUS_TEXT[f])}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.sceneZoom")} for="scene-zoom" help={t("ui.sceneZoomHelp")}>
            <Switch id="scene-zoom" checked={scene.look.zoom} onchange={(on) => setLook({ zoom: on })} />
          </SettingRow>
          <SettingRow label={t("ui.sceneViz")} for="scene-viz" help={t("ui.sceneVizHelp")}>
            <select id="scene-viz" value={scene.look.viz} onchange={(e) => setLook({ viz: e.currentTarget.value as SceneViz })}>
              {#each SCENE_VIZ as v (v)}<option value={v}>{t(VIZ_TEXT[v])}</option>{/each}
            </select>
          </SettingRow>
          {#if scene.look.viz !== "off"}
            <SettingRow label={t("ui.scenePlace")} for="scene-place" help={t("ui.scenePlaceHelp")}>
              <select id="scene-place" value={scene.look.viz === "ribbon" ? scene.look.vizPlace : "band"} disabled={scene.look.viz !== "ribbon"} onchange={(e) => setLook({ vizPlace: e.currentTarget.value as ScenePlace })}>
                {#each SCENE_PLACES as v (v)}<option value={v}>{t(PLACE_TEXT[v])}</option>{/each}
              </select>
            </SettingRow>
            <SettingRow label={t("ui.sceneColor")} for="scene-color">
              <select id="scene-color" value={scene.look.vizColor} onchange={(e) => setLook({ vizColor: e.currentTarget.value as SceneVizColor })}>
                {#each SCENE_VIZ_COLORS as c (c)}<option value={c}>{t(COLOR_TEXT[c])}</option>{/each}
              </select>
            </SettingRow>
            <SettingRow label={t("ui.sceneOpacity")} for="scene-opacity">
              <input
                id="scene-opacity"
                type="range" use:rangeFill
                min={VIZ_OPACITY_MIN * 100}
                max="100"
                step="5"
                value={Math.round(scene.look.vizOpacity * 100)}
                oninput={(e) => setLook({ vizOpacity: Number(e.currentTarget.value) / 100 })}
              />
              <span class="pct">{Math.round(scene.look.vizOpacity * 100)}%</span>
            </SettingRow>
            <SettingRow label={t("ui.sceneStrength")} for="scene-strength">
              <select id="scene-strength" value={scene.look.vizStrength} onchange={(e) => setLook({ vizStrength: e.currentTarget.value as VizStrength })}>
                {#each VIZ_STRENGTHS as v (v)}<option value={v}>{t(STRENGTH_TEXT[v])}</option>{/each}
              </select>
            </SettingRow>
          {/if}
          <SettingRow label={t("ui.sceneOnRoll")} for="scene-on-roll" help={t("ui.sceneOnRollHelp")}>
            <Switch id="scene-on-roll" checked={scene.look.onRoll} onchange={(on) => setLook({ onRoll: on })} />
          </SettingRow>
          {#if preview && previewOn}
            <canvas class="preview" bind:this={previewCanvas} aria-label={t("ui.scenePreview")}></canvas>
          {/if}
          <p class="muted small">{t("ui.scenePrivacy")}</p>
        {/if}
      </SettingGroup>
    {/if}
    {#if view === "tab"}<p class="muted small">{t("ui.rollRecordTabNote")}</p>{/if}
    {#if barsProblem}<p class="msg-error small" role="alert">{barsProblem}</p>{:else}<p class="muted small">{t("ui.rollRecordEstimate", { time: clock(seconds), mb: mb(estimate) })}</p>{/if}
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
  {#if error}<p class="msg-error" role="alert">{error}</p>{/if}
{#snippet foot()}
    {#if phase.kind === "setup"}
      <button onclick={() => void guard.request()}>{t("ui.cancel")}</button>
      <button class="primary" onclick={start} disabled={!!scene?.busy || !!barsProblem}>{t("ui.rollRecordStart")}</button>
    {:else if busy}
      <button onclick={() => void guard.request()}>{t("ui.rollRecordDiscard")}</button>
      <button class="primary" onclick={onstop} disabled={phase.kind !== "recording"}>{t("ui.rollRecordStop")}</button>
    {:else}
      <button onclick={() => void guard.request()}>{t("ui.close")}</button>
      <button class="primary" onclick={onsave} disabled={phase.kind === "done" && phase.saving}>{t("ui.rollRecordSave")}</button>
    {/if}
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(460px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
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
    font-size: var(--size-label);
    margin: 4px 0;
  }
  .bars {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .bar-fields {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .bar-fields input {
    width: 4.5em;
  }
  .indent {
    margin-left: 1.6em;
  }
  progress {
    width: 100%;
  }
  .file {
    max-width: 12em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pct {
    min-width: 3em;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .preview {
    display: block;
    margin: 8px auto;
    max-width: 100%;
    border-radius: var(--radius-inner);
    border: 1px solid var(--line);
  }
</style>
