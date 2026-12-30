<script lang="ts">
  import type { BarRange, Song } from "@mmlce/core";
  import type { TimeScaleFactor } from "@mmlce/mml";
  import BarTargetRow, { barTarget, type BarMode, type TempoTarget } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";
  import { timeScaleExample, type TimeScaleView } from "./timeScaleView";

  /**
   * 박자 두 배·반으로 바꾸기 창 (실험실 → 템포 ▸): 음 길이와 템포를 함께 두 배나 반으로.
   * 선택을 바꿀 때마다 바꾼 곡을 미리 만들어 숫자를 보이고, 적용은 그 결과를 그대로 넣는다.
   * 구간만 바꾸면 뒤가 밀려서, 반복 구간이 있어도 처음 고른 칸은 모든 마디다
   */
  interface Props {
    song: Song;
    /** 반복 구간이 걸친 마디 [첫, 끝] */
    loopBars?: BarRange | undefined;
    /** 짧아지는 음을 게임 밖 길이로 남길 수 있는지 (실험실 게임 밖 길이) */
    canLoose: boolean;
    /** 게임의 가장 짧은 길이 숫자 (프로필) */
    maxLength: number;
    preview: (factor: TimeScaleFactor, target: TempoTarget) => TimeScaleView;
    /** 바꾼다. 바꾸지 못했으면 그 까닭을 돌려주고 창은 열어 둔다 */
    onapply: (view: TimeScaleView, loose: boolean) => Promise<string | undefined>;
    /** 짧아지는 음을 고르고 그 자리로 */
    onshow: (view: TimeScaleView) => void;
    onclose: () => void;
  }

  let { song, loopBars, canLoose, maxLength, preview, onapply, onshow, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  const FACTORS: readonly TimeScaleFactor[] = ["double", "half"];
  const LABEL = { double: "ui.timeScaleDouble", half: "ui.timeScaleHalf" } as const;
  let factor = $state<TimeScaleFactor>("double");
  let barMode = $state<BarMode>("all");
  let barText = $state("");
  let loose = $state(false);
  let failed = $state("");
  let applying = $state(false);
  let view = $state.raw<TimeScaleView | undefined>(undefined);
  const target = $derived(barTarget(barMode, barText));
  const looseOk = $derived(loose && canLoose);
  const ready = $derived(!!view && !view.blocked && !applying && (view.short.length === 0 || looseOk));
  const onlyRests = $derived(!!view && view.short.length > 0 && view.short.every((s) => s.kind === "r"));

  $effect(() => {
    dialog.showModal();
  });

  // 큰 곡은 계산이 1초쯤 걸린다: "계산 중"을 그린 뒤에 센다. 마디를 적는 동안은 잠깐 기다렸다가 한 번만
  $effect(() => {
    const [f, at] = [factor, target];
    void song;
    view = undefined;
    failed = "";
    if (!at) return;
    let frame = 0;
    const timer = setTimeout(
      () => {
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => (view = preview(f, at)));
        });
      },
      at.kind === "bars" ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  });

  async function apply() {
    if (!ready || !view) return;
    applying = true;
    const why = await onapply(view, looseOk);
    applying = false;
    if (why === undefined) dialog.close();
    else failed = why;
  }
  function show() {
    const v = view;
    if (!v) return;
    dialog.close();
    onshow(v);
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.timeScale")}</h2>
  <p class="muted">{t("ui.timeScaleIntro")}</p>
  <div class="factors">
    {#each FACTORS as f (f)}
      <label>
        <input type="radio" name="time-scale-factor" value={f} bind:group={factor} />
        <span>{t(LABEL[f])}</span>
        <span class="example">{timeScaleExample(song, f, t)}</span>
      </label>
    {/each}
  </div>
  <BarTargetRow name="time-scale-bars" {loopBars} bind:mode={barMode} bind:text={barText} />
  <section class="result" aria-label={t("ui.timeScaleResult")} aria-live="polite">
    <h3>{t("ui.timeScaleResult")}</h3>
    {#if view && !view.blocked}
      <dl>
        {#each view.rows as row (row.label)}
          <dt>{row.label}</dt>
          <dd class:warn={row.warn}>{row.value}</dd>
        {/each}
      </dl>
    {:else if view?.blocked}
      <p class="msg-warn">{view.blocked}</p>
    {:else if target}
      <p class="muted">{t("ui.timeScaleWorking")}</p>
    {/if}
  </section>
  {#if view && view.short.length > 0}
    <div class="short">
      <p class="msg-warn">{t("ui.timeScaleShort", { max: maxLength })}</p>
      <ul>
        {#each view.shortRows as row, k (k)}<li>{row}</li>{/each}
        {#if view.shortMore > 0}<li>{t("ui.timeScaleMore", { n: view.shortMore })}</li>{/if}
      </ul>
      <button onclick={show}>{t(onlyRests ? "ui.timeScaleGoRest" : "ui.timeScaleGo")}</button>
      {#if canLoose}
        <label class="loose"><input type="checkbox" bind:checked={loose} /> {t("ui.timeScaleLoose")}</label>
        {#if loose}<p class="muted">{t("ui.timeScaleLooseHelp")}</p>{/if}
      {/if}
    </div>
  {/if}
  {#if view && !view.blocked}
    {#each view.warnings as line (line)}<p class="msg-warn">{line}</p>{/each}
    {#each view.hints as line (line)}<p class="muted">{line}</p>{/each}
  {/if}
  {#if failed}<p class="msg-error">{failed}</p>{/if}
  <div class="actions">
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!ready} onclick={apply}>{t("ui.askChange")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(460px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  h3 {
    margin: 0 0 6px;
    font-size: inherit;
  }
  .factors {
    display: grid;
    gap: 6px;
    margin: 10px 0 12px;
  }
  .factors label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
  }
  .example {
    color: var(--muted);
  }
  .result {
    min-height: 7.5em;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .result p {
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 4px 12px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd,
  dd.warn {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .short ul {
    margin: 4px 0 8px;
    padding-left: 18px;
    overflow-wrap: anywhere;
  }
  .loose {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
  }
  .warn {
    color: var(--danger);
  }
  .msg-error,
  .msg-warn {
    margin: 8px 0 0;
  }
  .muted {
    margin: 6px 0 0;
  }
  .spacer {
    flex: 1;
  }
</style>
