<script lang="ts">
  import { t } from "./i18n.svelte";
  import { PenProbeLog } from "./penProbe";

  /**
   * 펜 신호 확인 칸 (설정 → 실험실): 네모 칸에 펜·손가락을 대거나 띄우면 들어온 신호를 글로 보여 주고 [복사]로 가져간다.
   * 곡과 앱 동작은 바꾸지 않는다. 아이패드 손글씨 입력(Scribble)이 잡지 않게 글 칸(input·textarea)을 두지 않는다
   */
  let log = $state(new PenProbeLog());
  /** 새 신호가 들어올 때마다 1씩 (글 다시 그리기) */
  let tick = $state(0);
  let start: number | undefined;
  let copyState = $state<"idle" | "copied" | "failed">("idle");
  let copied = $state("");

  /** 화면에 보일 마지막 줄 수 */
  const SHOWN = 14;

  function now(e: Event): number {
    start ??= e.timeStamp;
    return e.timeStamp - start;
  }

  function onPointer(e: PointerEvent) {
    // 칸 안에서는 스크롤·글자 고르기·길게 누르기 메뉴가 신호를 가져가지 않게 한다
    if (e.type === "pointerdown") e.preventDefault();
    log.add({
      type: e.type,
      pointerType: e.pointerType || "?",
      pointerId: e.pointerId,
      isPrimary: e.isPrimary,
      button: e.button,
      buttons: e.buttons,
      pressure: e.pressure,
      tiltX: e.tiltX ?? 0,
      tiltY: e.tiltY ?? 0,
      twist: e.twist ?? 0,
      width: e.width ?? 0,
      height: e.height ?? 0,
      t: now(e),
    });
    tick++;
  }

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    log.addContextMenu(now(e));
    tick++;
  }

  function head(): string[] {
    const mq = (q: string) => (typeof matchMedia === "function" && matchMedia(q).matches ? "yes" : "no");
    return [
      "# BiNote pen probe",
      `version ${__MMLCE_BUILD__.version} (${__MMLCE_BUILD__.build})`,
      `ua ${navigator.userAgent}`,
      `maxTouchPoints ${navigator.maxTouchPoints}`,
      `hover:hover ${mq("(hover: hover)")}, any-hover ${mq("(any-hover: hover)")}, pointer:fine ${mq("(pointer: fine)")}, any-pointer:fine ${mq("(any-pointer: fine)")}`,
    ];
  }

  async function copy() {
    copied = log.report(head());
    try {
      await navigator.clipboard.writeText(copied);
      copyState = "copied";
    } catch {
      copyState = "failed";
    }
  }

  function clear() {
    log = new PenProbeLog();
    start = undefined;
    copyState = "idle";
    tick++;
  }

  const shown = $derived.by(() => {
    void tick;
    return [...log.summary(), "", ...log.lines.slice(-SHOWN).map(PenProbeLog.format)].join("\n");
  });
</script>

<div
  class="pad"
  role="application"
  aria-label={t("ui.penProbePad")}
  data-testid="pen-probe-pad"
  onpointerdown={onPointer}
  onpointermove={onPointer}
  onpointerup={onPointer}
  onpointercancel={onPointer}
  onpointerenter={onPointer}
  onpointerleave={onPointer}
  oncontextmenu={onContextMenu}
>
  {#if tick === 0}<span class="muted">{t("ui.penProbeHint")}</span>{/if}
</div>
<div class="row">
  <button onclick={copy}>{t("ui.penProbeCopy")}</button>
  <button onclick={clear}>{t("ui.penProbeClear")}</button>
  {#if copyState === "copied"}<span class="muted" role="status">{t("ui.diagCopied")}</span>{/if}
  {#if copyState === "failed"}<span class="muted" role="status">{t("ui.penProbeCopyFailed")}</span>{/if}
</div>
<pre class="out" data-testid="pen-probe-out">{copyState === "failed" ? copied : shown}</pre>

<style>
  .pad {
    height: 180px;
    margin: 4px 0;
    border: 1px dashed var(--line);
    border-radius: var(--radius-inner);
    background: var(--bg);
    display: grid;
    place-items: center;
    text-align: center;
    padding: 8px;
    font-size: var(--size-label);
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: var(--size-label);
  }
  .out {
    margin: 6px 0 0;
    max-height: 220px;
    overflow: auto;
    font: var(--size-caption)/1.4 "D2Coding", monospace;
    white-space: pre-wrap;
    word-break: break-all;
    -webkit-user-select: text;
    user-select: text;
  }
</style>
