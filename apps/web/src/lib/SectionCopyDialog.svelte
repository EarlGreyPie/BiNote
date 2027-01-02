<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import { t } from "./i18n.svelte";
  import { parseSectionBars, SECTION_COPY_MAX_TIMES, type SectionCopyOptions } from "./sectionCopy";

  /**
   * 구간 복제 창 (실험실 → 고르기·고치기 ▸, beta.6). 마디 구간을 모든 트랙·템포·박자째 한 번 더(1-8번) 끼워 넣고 뒤를 민다.
   * 미리 보기는 곡을 바꾸지 않는다 (앱이 계산해 넘긴다). 글자 수는 한도를 넘어도 막지 않고 알린다
   */
  export interface SectionCopyPreview {
    readonly ok: boolean;
    /** 못 할 때 까닭 (번역된 글) */
    readonly problem?: string;
    readonly incoming?: number;
    readonly pushed?: number;
    readonly split?: number;
    readonly made?: number;
    readonly meterDiffers?: boolean;
    /** 트랙마다 복제 뒤 글자 수와 한도 */
    readonly chars?: readonly { readonly id: string; readonly name: string; readonly before: number; readonly after: number; readonly limit: number }[];
  }

  interface Props {
    /** 처음 구간 (반복 구간이 걸친 마디, 없으면 커서 마디) */
    fromBar: number;
    toBar: number;
    /** 곡 마지막 마디 번호 (넣을 자리 처음 값) */
    lastBar: number;
    hasMarkers: boolean;
    preview: (o: SectionCopyOptions) => SectionCopyPreview;
    onapply: (o: SectionCopyOptions) => void;
    onclose: () => void;
  }

  let { fromBar, toBar, lastBar, hasMarkers, preview, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });

  // svelte-ignore state_referenced_locally
  let barsText = $state(fromBar === toBar ? String(fromBar) : `${fromBar}-${toBar}`);
  let where = $state<"after" | "before">("after");
  // svelte-ignore state_referenced_locally
  let beforeBar = $state(fromBar);
  let times = $state(1);
  let markers = $state(true);

  const bars = $derived(parseSectionBars(barsText));
  const options = $derived<SectionCopyOptions | undefined>(
    bars && Number.isInteger(beforeBar) && beforeBar >= 1
      ? { fromBar: bars[0], toBar: bars[1], place: where === "after" ? "after" : beforeBar, times, markers: markers && hasMarkers }
      : undefined,
  );
  const plan = $derived(options ? preview(options) : undefined);
  const over = $derived(plan?.chars?.filter((c) => c.after > c.limit) ?? []);

  function apply() {
    if (!options || !plan?.ok) return;
    onapply(options);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose} aria-label={t("ui.sectionCopy")}>
<DialogFrame>
{#snippet head()}
  <h3>{t("ui.sectionCopy")}</h3>
{/snippet}
  <div class="stack">
  <p class="muted small">{t("ui.sectionCopyIntro")}</p>
  <div class="grid">
    <label for="sc-bars">{t("ui.sectionCopyBars")}</label>
    <input id="sc-bars" type="text" bind:value={barsText} placeholder="12-16" aria-invalid={!bars} />
    <span>{t("ui.sectionCopyWhere")}</span>
    <div class="row">
      <label><input type="radio" bind:group={where} value="after" /> {t("ui.sectionCopyAfter")}</label>
      <label><input type="radio" bind:group={where} value="before" /> {t("ui.sectionCopyBefore")}</label>
      <input class="num" type="number" min="1" max={lastBar + 1} bind:value={beforeBar} disabled={where !== "before"} aria-label={t("ui.sectionCopyBeforeBar")} />
    </div>
    <label for="sc-times">{t("ui.sectionCopyTimes")}</label>
    <select id="sc-times" bind:value={times}>
      {#each Array.from({ length: SECTION_COPY_MAX_TIMES }, (_, k) => k + 1) as n (n)}<option value={n}>{n}</option>{/each}
    </select>
    {#if hasMarkers}
      <span></span>
      <label><input type="checkbox" bind:checked={markers} /> {t("ui.sectionCopyMarkers")}</label>
    {/if}
  </div>
  <div class="preview" role="status">
    {#if !bars}
      <p class="msg-error small">{t("ui.sectionCopyBadBars")}</p>
    {:else if plan && !plan.ok}
      <p class="msg-error small">{plan.problem}</p>
    {:else if plan}
      <p class="small">{t("ui.sectionCopyStats", { notes: plan.incoming ?? 0, pushed: plan.pushed ?? 0 })}</p>
      {#if (plan.split ?? 0) > 0 || (plan.made ?? 0) > 0}
        <p class="muted small">{t("ui.sectionCopySplit", { split: plan.split ?? 0, made: plan.made ?? 0 })}</p>
      {/if}
      {#if plan.meterDiffers}<p class="muted small">{t("ui.sectionCopyMeter")}</p>{/if}
      {#if plan.chars && plan.chars.length > 0}
        <table class="small">
          <thead><tr><th>{t("ui.sectionCopyTrack")}</th><th>{t("ui.sectionCopyChars")}</th></tr></thead>
          <tbody>
            {#each plan.chars as c (c.id)}
              <tr class:over={c.after > c.limit}><td>{c.name}</td><td>{c.before} → {c.after} / {c.limit}</td></tr>
            {/each}
          </tbody>
        </table>
        {#if over.length > 0}<p class="msg-warn small">{t("ui.sectionCopyOver", { n: over.length })}</p>{/if}
      {/if}
    {/if}
  </div>
  </div>
{#snippet foot()}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!plan?.ok} onclick={apply}>{t("ui.sectionCopyApply")}</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(480px, calc(100vw - 32px));
    max-height: calc(100vh - 48px);
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  h3,
  p {
    margin: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px 12px;
    align-items: center;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .num {
    width: 5em;
  }
  .preview {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-height: 2.5em;
  }
  table {
    border-collapse: collapse;
    width: 100%;
  }
  th,
  td {
    text-align: left;
    padding: 2px 6px;
    border-bottom: 1px solid var(--line);
  }
  tr.over td {
    color: var(--danger);
  }
</style>
