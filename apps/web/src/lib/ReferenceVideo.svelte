<script lang="ts">
  import { onMount } from "svelte";
  import { t } from "./i18n.svelte";
  import { loadStored, saveStored } from "./persist";
  import { clampFloatBox, cutVideoSources, cutVideoSpot, defaultFloatBox, FLOAT_MIN_WIDTH, nextCutVideoJump, parseFloatBox, PLAIN_SOURCE, referenceVideoTime, type FloatBox, type VideoSpot } from "./referenceVideo";
  import { videoSyncStep } from "./roll";
  import type { CutPlan } from "./referenceCut";

  /**
   * 원곡 영상 떠 있는 창. 원곡을 영상 파일로 불러왔을 때 그 화면을 소리 없이 원곡과 같은 자리로 보여 준다
   * (소리는 엔진이 원곡으로 낸다). 머리줄을 끌어 옮기고 오른쪽 아래 귀퉁이로 크기를 바꾼다.
   * 브라우저가 PiP를 지원하면 [PiP] 단추로 브라우저 밖 항상 위 창으로 뺄 수 있다.
   * 단추는 눌러도 초점을 가져가지 않는다 (탭 템포 T 키가 계속 먹게).
   *
   * 원곡이 원곡 다듬기로 구운 .wav면(cut, 실험실) 영상을 다시 굽지 않고 조각 목록대로 원본 영상의 자리를 옮겨 보인다.
   * 음원 조각·쉬는 구간에서는 "화면 없음". 영상 요소를 둘 두고 다음 이음매의 영상을 1.5초 앞서 그 자리에 준비해 멈칫을 줄인다
   * (PiP 중에는 PiP에 띄운 요소 하나로만 옮긴다)
   */
  interface Props {
    /** 원곡 파일 (영상). cut이 있으면 쓰지 않는다 */
    file?: File | undefined;
    /** 구운 원곡: 조각 목록과 원본 id → 영상 파일 (이 세션에서 고른 것. 없는 원본은 화면 없음) */
    cut?: { readonly plan: CutPlan; readonly files: ReadonlyMap<string, File> } | undefined;
    /** 구운 원곡의 영상 원본을 다시 고른다 (새로 고침 뒤처럼 파일이 없을 때) */
    onpick?: ((files: File[]) => void) | undefined;
    /** 지금 곡 시간(초): 재생 중이면 재생 위치, 멈췄으면 커서 자리 */
    clock: number;
    playing: boolean;
    /** 재생 속도 (느리게 듣기) */
    rate: number;
    /** 원곡 어긋남 (ms, 원곡 줄과 같은 값) */
    offsetMs: number;
    onclose: () => void;
  }

  let { file, cut, onpick, clock, playing, rate, offsetMs, onclose }: Props = $props();

  const BOX_KEY = "mmlce.referenceVideo.box";
  /** 다음 이음매 영상을 이만큼(초) 앞서 준비한다 */
  const PRELOAD = 1.5;
  /** 준비해 둔 요소의 자리가 이만큼(초) 안이면 그 요소로 바꿔 보인다 (아니면 보이는 요소를 옮긴다) */
  const READY_SLACK = 0.5;

  /** 원본 id → 영상 파일 */
  const files = $derived<ReadonlyMap<string, File>>(cut ? cut.files : file ? new Map([[PLAIN_SOURCE, file]]) : new Map());
  /** 영상 원본 가운데 파일이 없는 것 (다시 고르기) */
  const missing = $derived(cut ? cutVideoSources(cut.plan).filter((s) => !cut.files.has(s.id)) : []);
  const title = $derived(cut ? cutVideoSources(cut.plan).map((s) => s.name).join(", ") : (file?.name ?? ""));

  /** 원본 id → 영상 주소 */
  let urls = $state.raw<ReadonlyMap<string, string>>(new Map());
  $effect(() => {
    const made = new Map<string, string>();
    for (const [id, f] of files) made.set(id, URL.createObjectURL(f));
    urls = made;
    noPicture = [false, false];
    return () => {
      for (const u of made.values()) URL.revokeObjectURL(u);
    };
  });

  /** 영상 요소 둘: 지금 보이는 것(active)과 다음 이음매를 준비하는 것 */
  let videoEls = $state<(HTMLVideoElement | undefined)[]>([undefined, undefined]);
  /** 요소마다 띄운 원본 id */
  let slots = $state<(string | undefined)[]>([undefined, undefined]);
  let active = $state(0);
  /** 요소마다 화면이 없는 파일(소리만)인지 */
  let noPicture = $state([false, false]);
  /** 요소가 새 영상을 읽은 횟수 (멈춘 채 원본을 바꿨을 때 다시 맞추게) */
  let loaded = $state(0);
  /** 지금 자리에 띄울 영상이 없음 (음원 조각·쉬는 구간) */
  let blank = $state(false);
  let inPip = $state(false);
  /** PiP에 띄운 요소 */
  let pipIndex = $state<number | undefined>(undefined);
  let pipError = $state("");
  /** 화면 없는 구간에 들어서 PiP를 닫았음 (알림 한 줄) */
  let pipClosedBlank = $state(false);
  const pipSupported = typeof document !== "undefined" && "pictureInPictureEnabled" in document && document.pictureInPictureEnabled;
  let pickInput: HTMLInputElement | undefined = $state();

  let box = $state<FloatBox>({ x: 0, y: 0, width: 320 });

  onMount(() => {
    const saved = loadStored(BOX_KEY, parseFloatBox);
    box = clampFloatBox(saved ?? defaultFloatBox(innerWidth, innerHeight), innerWidth, innerHeight);
    const onResize = () => (box = clampFloatBox(box, innerWidth, innerHeight));
    addEventListener("resize", onResize);
    return () => {
      removeEventListener("resize", onResize);
      // 창을 닫으면 PiP 창도 닫는다 (안 그러면 원곡을 빼도 영상만 떠 있다)
      if (document.pictureInPictureElement && videoEls.includes(document.pictureInPictureElement as HTMLVideoElement)) void document.exitPictureInPicture().catch(() => {});
    };
  });

  /** 구운 원곡 t초(보통 원곡이면 원곡 t초)에 보일 영상 자리 */
  function locate(at: number): VideoSpot | undefined {
    if (!cut) return files.has(PLAIN_SOURCE) ? { source: PLAIN_SOURCE, at } : undefined;
    return cutVideoSpot(cut.plan, at, (id) => urls.has(id));
  }

  /** 원곡 소리와 같은 자리로: 재생 중이면 곡 시간 + 어긋남을 따라가고, 멈췄으면 커서 자리 장면에 멈춘다 */
  $effect(() => {
    void loaded;
    const els = videoEls;
    if (!els[0] || !els[1] || urls.size === 0) return;
    const want = referenceVideoTime(clock, offsetMs);
    const spot = locate(want);
    if (!spot) {
      blank = true;
      for (const el of els) if (el && !el.paused) el.pause();
      // PiP 창은 이 창의 "화면 없음"을 따르지 않고 앞 영상의 마지막 장면을 계속 보이므로 닫는다 (다시 띄우려면 [PiP])
      if (pipIndex !== undefined && document.pictureInPictureElement === els[pipIndex]) {
        pipClosedBlank = true;
        void document.exitPictureInPicture().catch(() => {});
      }
      return;
    }
    blank = false;
    // 보일 요소 고르기: PiP 중이면 그 요소. 아니면 그 원본을 그 자리 가까이 들고 있는 요소, 없으면 보이는 요소(같은 원본) 또는 다른 요소에 읽힌다
    const ready = (i: number) => slots[i] === spot.source && Math.abs(els[i]!.currentTime - spot.at) < READY_SLACK;
    const other = 1 - active;
    const use = pipIndex ?? (ready(active) ? active : ready(other) ? other : slots[active] === spot.source || slots[active] === undefined ? active : other);
    if (slots[use] !== spot.source) slots[use] = spot.source;
    if (active !== use) active = use;
    const el = els[use]!;
    // 보통 원곡은 지금처럼 곡 시간 + 어긋남 (원곡 시작 전이면 videoSyncStep이 첫 장면에 세운다). 구운 원곡은 원본 영상의 그 자리
    const at = cut ? spot.at : want;
    const waiting = cut ? want < 0 : false;
    if (playing && !waiting) {
      if (el.playbackRate !== rate) el.playbackRate = rate;
      const step = videoSyncStep(el.currentTime, at, el.paused);
      if (step.seek !== undefined) el.currentTime = step.seek;
      if (!step.play) {
        if (!el.paused) el.pause();
      } else if (el.paused) void el.play().catch(() => {});
    } else {
      if (!el.paused) el.pause();
      const still = Math.max(0, at);
      if (Math.abs(el.currentTime - still) > 0.05) el.currentTime = still;
    }
    // 보이지 않는 요소는 세워 두고, 다음 이음매에서 건너뛸 영상이 가까우면 그 자리에 준비해 둔다
    if (pipIndex === undefined) {
      const spare = els[1 - use]!;
      if (!spare.paused) spare.pause();
      const jump = cut && playing ? nextCutVideoJump(cut.plan, want, PRELOAD, (id) => urls.has(id)) : undefined;
      if (jump) {
        if (slots[1 - use] !== jump.source) slots[1 - use] = jump.source;
        else if (Math.abs(spare.currentTime - jump.at) > 0.05) spare.currentTime = jump.at;
      }
    }
  });

  // PiP 창이 열리고 닫히는 것 (사용자가 PiP 창의 ✕로 닫아도 알 수 있게)
  $effect(() => {
    const els = videoEls;
    const offs: (() => void)[] = [];
    els.forEach((el, i) => {
      if (!el) return;
      const enter = () => {
        inPip = true;
        pipIndex = i;
      };
      const leave = () => {
        inPip = false;
        pipIndex = undefined;
      };
      el.addEventListener("enterpictureinpicture", enter);
      el.addEventListener("leavepictureinpicture", leave);
      offs.push(() => {
        el.removeEventListener("enterpictureinpicture", enter);
        el.removeEventListener("leavepictureinpicture", leave);
      });
    });
    return () => offs.forEach((f) => f());
  });

  function onMeta(i: number) {
    const el = videoEls[i];
    if (el) noPicture[i] = el.videoWidth === 0;
    loaded += 1;
  }

  /** PiP 창의 재생 단추로 곡이 멈춘 사이 영상만 돌면 다시 세운다 (곡과 어긋나지 않게). 준비 중인 요소도 돌지 않게 */
  function onPlay(i: number) {
    if (!playing || i !== active || blank) videoEls[i]?.pause();
  }

  async function togglePip() {
    const el = videoEls[active];
    if (!el) return;
    pipError = "";
    try {
      if (document.pictureInPictureElement && videoEls.includes(document.pictureInPictureElement as HTMLVideoElement)) await document.exitPictureInPicture();
      else {
        pipClosedBlank = false;
        await el.requestPictureInPicture();
      }
    } catch (e) {
      pipError = t("ui.referenceVideoPipFailed");
      console.error(e);
    }
  }

  function onPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const picked = [...(input.files ?? [])];
    input.value = "";
    if (picked.length > 0) onpick?.(picked);
  }

  // 끌어 옮기기·크기 바꾸기
  let drag: { id: number; kind: "move" | "size"; x: number; y: number; from: FloatBox } | undefined;
  function startDrag(e: PointerEvent, kind: "move" | "size") {
    if (e.button !== 0) return;
    // 단추를 누르면 끌지 않는다
    if (kind === "move" && (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, kind, x: e.clientX, y: e.clientY, from: { ...box } };
  }
  function moveDrag(e: PointerEvent) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const next = d.kind === "move" ? { ...d.from, x: d.from.x + dx, y: d.from.y + dy } : { ...d.from, width: Math.max(FLOAT_MIN_WIDTH, d.from.width + dx) };
    box = clampFloatBox(next, innerWidth, innerHeight);
  }
  function endDrag(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = undefined;
    saveStored(BOX_KEY, JSON.stringify(box));
  }

  const shownNoPicture = $derived(!blank && noPicture[active]);
</script>

<div class="ref-video" style:left="{box.x}px" style:top="{box.y}px" style:width="{box.width}px" role="dialog" aria-label={t("ui.referenceVideo")}>
  <div class="head" onpointerdown={(e) => startDrag(e, "move")} onpointermove={moveDrag} onpointerup={endDrag} onpointercancel={endDrag} role="toolbar" tabindex="-1">
    <span class="title" {title}>{t("ui.referenceVideo")}</span>
    {#if pipSupported && !shownNoPicture && !(blank && !inPip)}
      <button class="small" class:on={inPip} title={t("ui.referenceVideoPipHelp")} onpointerdown={(e) => e.preventDefault()} onclick={togglePip}>PiP</button>
    {/if}
    <button class="small" aria-label={t("ui.close")} title={t("ui.close")} onpointerdown={(e) => e.preventDefault()} onclick={onclose}>✕</button>
  </div>
  {#if missing.length > 0}
    <!-- 구운 원곡의 영상 원본은 이 세션에 없으면 다시 골라야 한다 (.wav 안에는 이름만 적혀 있다) -->
    <p class="note">
      {t("ui.referenceVideoCutMissing", { names: missing.map((s) => s.name).join(", ") })}
      <button class="small" onpointerdown={(e) => e.preventDefault()} onclick={() => pickInput?.click()}>{t("ui.referenceVideoCutPick")}</button>
    </p>
    <input bind:this={pickInput} type="file" accept="video/*,.mp4,.m4v,.mov,.webm,.mkv" multiple hidden onchange={onPicked} />
  {/if}
  {#if blank && files.size > 0}
    <p class="note">{t("ui.referenceVideoCutBlank")}</p>
  {:else if shownNoPicture}
    <p class="note">{t("ui.referenceVideoNoPicture")}</p>
  {:else if inPip}
    <p class="note">{t("ui.referenceVideoInPip")}</p>
  {/if}
  {#if pipError}<p class="note">{pipError}</p>{/if}
  {#if pipClosedBlank && !inPip}<p class="note">{t("ui.referenceVideoCutPipClosed")}</p>{/if}
  <!-- 소리는 엔진이 원곡으로 내므로 영상은 늘 소리 없이. 조작 단추 없이 원곡 줄·탭 템포로만 움직인다 -->
  {#each [0, 1] as i (i)}
    <video
      bind:this={videoEls[i]}
      class:hidden={i !== active || blank || noPicture[i] || inPip}
      class:spare={i !== active && !(inPip && pipIndex === i)}
      src={slots[i] ? urls.get(slots[i]) : undefined}
      muted
      playsinline
      preload="auto"
      disablepictureinpicture={!pipSupported}
      tabindex="-1"
      onloadedmetadata={() => onMeta(i)}
      onplay={() => onPlay(i)}
    ></video>
  {/each}
  <div class="size" onpointerdown={(e) => startDrag(e, "size")} onpointermove={moveDrag} onpointerup={endDrag} onpointercancel={endDrag} role="separator" aria-label={t("ui.referenceVideoResize")} tabindex="-1"></div>
</div>

<style>
  .ref-video {
    position: fixed;
    z-index: 40;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
    overflow: hidden;
    font-size: var(--size-body);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px 4px 10px;
    cursor: move;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  video {
    display: block;
    width: 100%;
    background: #000;
    pointer-events: none;
  }
  /* PiP 중에도 영상 요소는 문서에 남아 있어야 한다 (지우면 PiP 창이 닫힌다). 화면에서만 접는다 */
  video.hidden {
    height: 1px;
    opacity: 0;
  }
  /* 다음 이음매를 준비하는 요소는 자리도 차지하지 않는다 */
  video.spare {
    position: absolute;
    width: 1px;
  }
  .note {
    margin: 0;
    padding: 6px 10px;
    color: var(--muted);
  }
  .size {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 18px;
    height: 18px;
    cursor: nwse-resize;
    touch-action: none;
    background: linear-gradient(135deg, transparent 50%, var(--muted) 50%, var(--muted) 58%, transparent 58%, transparent 70%, var(--muted) 70%, var(--muted) 78%, transparent 78%);
  }
</style>
