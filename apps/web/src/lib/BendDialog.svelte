<script lang="ts">
  import { cmp, planBends, toFloat, type BendResult, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
  import { canWriteExactly, limitOf, optimizeMml, trackLimits, widestLimit } from "@mmlce/mml";
  import { t } from "./i18n.svelte";
  import { lengthLabel } from "./Toolbar.svelte";
  import { lengthsFor } from "./roll";
  import { BEND_HOLDS, BEND_KEY, BEND_STEPS, bendPlanOptions, parseBendChoice, type BendChoice, type BendHoldLength, type BendStepLength } from "./bendOptions";
  import { excludedOf, pickedTracks, pickedWithout } from "./pickLines";
  import LinePicker from "./LinePicker.svelte";
  import { loadStored, parseJson, saveStored } from "./persist";

  /**
   * 실험실 벤딩 창 (실험실 메뉴, 피아노롤·타브): 고른 음을 반음 걸음의 & 사슬로 바꿔 기타 벤딩(초킹)을 흉내 낸다.
   * 모양(올리기·올렸다 내리기·미리 올려 내리기)·폭·빠르기를 고르고, 고르기를 바꿀 때마다 결과를 다시 계산해 미리 보여 준다.
   * 고른 음이 여러 트랙(화음)이면 줄마다 자기 트랙에서 벤딩하고, 줄을 체크로 뺄 수 있다
   */
  interface Props {
    song: Song;
    picked: readonly Note[];
    profile: GameProfile;
    /** 트랙이 실제로 소리 내는 악기 (음역 접기·샘플 길이·음색 경계) */
    instrumentOf: (trackId: string) => string | undefined;
    /** 타브에서 열면 음이 보이는 줄 (새 음도 그 줄에) */
    stringOf?: (note: Note) => number | undefined;
    locked: ReadonlySet<string>;
    colors?: ReadonlyMap<string, string> | undefined;
    /** 다시 고치기: 만들 때 고른 것 (없으면 이 브라우저에 기억해 둔 값) */
    initial?: BendChoice | undefined;
    initialExcluded?: readonly string[] | undefined;
    title?: string | undefined;
    onrestore?: (() => void) | undefined;
    onapply: (result: BendResult, choice: BendChoice, excluded: readonly string[]) => void;
    onclose: () => void;
  }

  let { song, picked, profile, instrumentOf, stringOf, locked, colors, initial, initialExcluded, title, onrestore, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  // 통째로만 바꾼다($state.raw): 이 값이 만든 기록에 그대로 실려 곡 안으로 들어가므로 Proxy가 아니어야 한다
  let choice = $state.raw<BendChoice>(initial ?? loadStored(BEND_KEY, (raw) => parseBendChoice(parseJson(raw))));
  function set(change: Partial<BendChoice>) {
    choice = { ...choice, ...change };
    saveStored(BEND_KEY, JSON.stringify(choice));
  }
  $effect(() => {
    dialog.showModal();
  });

  const lines = $derived(pickedTracks(song, picked));
  // svelte-ignore state_referenced_locally
  let excluded = $state<ReadonlySet<string>>(new Set(initialExcluded ?? []));
  const bending = $derived(pickedWithout(song, picked, excluded));
  /** 게임이 받는 길이만 */
  const steps = $derived(lengthsFor<BendStepLength>(profile.length, BEND_STEPS));
  const holds = $derived(lengthsFor<BendHoldLength>(profile.length, BEND_HOLDS));
  const step = $derived(steps.includes(choice.step) ? choice.step : (steps[0] ?? "32"));
  const canWrite = (r: Rat) => canWriteExactly(r, profile.length);

  const result = $derived.by(() => {
    const used = new Set(song.tracks.flatMap((tr) => tr.notes.map((n) => n.id)));
    let k = 0;
    const newId = (trackId: string) => {
      let id: string;
      do id = `${trackId}.bd${++k}`;
      while (used.has(id));
      used.add(id);
      return id;
    };
    return planBends(song, bending, { ...bendPlanOptions({ ...choice, step }), instrumentOf, locked, canWrite, ...(stringOf ? { stringOf } : {}) }, profile, newId);
  });

  // 글자 수: 바뀐 트랙마다 글을 적용 전후로 출력해 잰 차이 (최적화 출력 기준). 가장 많이 는 트랙을 보인다
  const chars = $derived.by(() => {
    let delta: number | undefined;
    let overLimit: number | undefined;
    const limits = trackLimits(song, profile);
    for (const c of result.changes) {
      const track = song.tracks.find((tr) => tr.id === c.trackId);
      if (!track) continue;
      const before = optimizeMml(track.notes, { lengths: profile.length }).text.length;
      const after = optimizeMml(c.notes, { lengths: profile.length }).text.length;
      delta = Math.max(delta ?? -Infinity, after - before);
      if (after > limitOf(limits, c.trackId, profile)) overLimit ??= limitOf(limits, c.trackId, profile);
    }
    return delta === undefined ? undefined : { delta, over: overLimit !== undefined, limit: overLimit ?? widestLimit(profile) };
  });

  // 미리 보기: 고른 음 구간의 결과 음. 만든 사슬은 강조, 음색이 튀는 자리는 세로 점선
  const W = 400;
  const H = 110;
  const preview = $derived.by(() => {
    if (result.changes.length === 0 || bending.length === 0) return undefined;
    const chain = new Set(result.chain);
    const zone = new Set(result.zoneAt);
    const all = result.changes.flatMap((c) => c.notes);
    const from = bending.reduce<Rat>((m, n) => (cmp(n.start, m) < 0 ? n.start : m), bending[0]!.start);
    const to = Math.max(...bending.map((n) => toFloat(n.start) + toFloat(n.dur)));
    const notes = all.filter((n) => toFloat(n.start) < to && toFloat(n.start) + toFloat(n.dur) > toFloat(from));
    if (notes.length === 0) return undefined;
    const lo = Math.min(...notes.map((n) => n.pitch)) - 1;
    const hi = Math.max(...notes.map((n) => n.pitch)) + 1;
    const x = (at: number) => ((at - toFloat(from)) / Math.max(1e-9, to - toFloat(from))) * W;
    const row = H / (hi - lo + 1);
    return {
      rects: notes.map((n) => ({
        x: Math.max(0, x(toFloat(n.start))),
        w: Math.max(1, x(Math.min(to, toFloat(n.start) + toFloat(n.dur))) - Math.max(0, x(toFloat(n.start))) - 1),
        y: (hi - n.pitch) * row,
        h: Math.max(2, row - 1),
        on: chain.has(n.id),
      })),
      zones: notes.filter((n) => zone.has(n.id)).map((n) => x(toFloat(n.start))),
    };
  });

  const ok = $derived(result.made > 0 && result.changes.length > 0);
  function apply() {
    if (!ok) return;
    onapply(result, { ...choice, step }, excludedOf(song, picked, excluded));
    dialog.close();
  }
  const s = $derived(result.skipped);
  const WIDTHS = [
    { n: 1, key: "ui.bendWidthHalf" },
    { n: 2, key: "ui.bendWidthFull" },
    { n: 3, key: "ui.bendWidthOneHalf" },
    { n: 4, key: "ui.bendWidthTwo" },
  ] as const;
  const releases = $derived(choice.shape !== "up");
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{title ?? t("ui.labBend")}</h2>
  <p class="muted">{t("ui.bendIntro")}</p>
  <div class="grid">
    <span>{t("ui.bendShape")}</span>
    <span class="row">
      <label><input type="radio" name="bend-shape" checked={choice.shape === "up"} onchange={() => set({ shape: "up" })} /> {t("ui.bendShapeUp")}</label>
      <label><input type="radio" name="bend-shape" checked={choice.shape === "release"} onchange={() => set({ shape: "release" })} /> {t("ui.bendShapeRelease")}</label>
      <label><input type="radio" name="bend-shape" checked={choice.shape === "prebend"} onchange={() => set({ shape: "prebend" })} /> {t("ui.bendShapePrebend")}</label>
    </span>
    <span>{t("ui.bendWidth")}</span>
    <span class="row">
      {#each WIDTHS as w (w.n)}
        <label><input type="radio" name="bend-width" checked={choice.semitones === w.n} onchange={() => set({ semitones: w.n })} /> {t(w.key)}</label>
      {/each}
    </span>
    <span>{t("ui.bendPicked")}</span>
    <span class="row">
      <label title={t("ui.bendPickedBentHelp")}><input type="radio" name="bend-picked" checked={choice.picked === "bent"} onchange={() => set({ picked: "bent" })} /> {t("ui.bendPickedBent")}</label>
      <label title={t("ui.bendPickedBaseHelp")}><input type="radio" name="bend-picked" checked={choice.picked === "base"} onchange={() => set({ picked: "base" })} /> {t("ui.bendPickedBase")}</label>
    </span>
    <span>{t("ui.bendSpeed")}</span>
    <span class="row">
      <select value={choice.speed} onchange={(e) => set({ speed: e.currentTarget.value as BendChoice["speed"] })}>
        <option value="fast">{t("ui.bendSpeedFast")}</option>
        <option value="normal">{t("ui.bendSpeedNormal")}</option>
        <option value="slow">{t("ui.bendSpeedSlow")}</option>
        <option value="step">{t("ui.bendSpeedStep")}</option>
      </select>
      {#if choice.speed === "step"}
        <select value={step} title={t("ui.slideStep")} onchange={(e) => set({ step: e.currentTarget.value as BendStepLength })}>
          {#each steps as l (l)}<option value={l}>{lengthLabel(l)}</option>{/each}
        </select>
      {/if}
    </span>
    {#if choice.shape !== "prebend"}
      <span>{t("ui.bendStart")}</span>
      <span class="row">
        <label><input type="radio" name="bend-start" checked={!choice.delayed} onchange={() => set({ delayed: false })} /> {t("ui.bendStartNow")}</label>
        <label title={t("ui.bendStartDelayedHelp")}><input type="radio" name="bend-start" checked={choice.delayed} onchange={() => set({ delayed: true })} /> {t("ui.bendStartDelayed")}</label>
        {#if choice.delayed}
          <select value={choice.hold} onchange={(e) => set({ hold: e.currentTarget.value as BendHoldLength })}>
            {#each holds as l (l)}<option value={l}>{lengthLabel(l)}</option>{/each}
          </select>
        {/if}
      </span>
    {/if}
    {#if releases}
      <span>{t("ui.bendReleaseAt")}</span>
      <span class="row">
        <select value={choice.releaseAt} onchange={(e) => set({ releaseAt: e.currentTarget.value as BendChoice["releaseAt"] })}>
          <option value="1/2">{t("ui.bendReleaseHalf")}</option>
          <option value="1/3">{t("ui.bendReleaseThird")}</option>
          <option value="2/3">{t("ui.bendReleaseTwoThirds")}</option>
          <option value="length">{t("ui.bendReleaseLength")}</option>
        </select>
        {#if choice.releaseAt === "length"}
          <select value={choice.releaseLength} onchange={(e) => set({ releaseLength: e.currentTarget.value as BendHoldLength })}>
            {#each holds as l (l)}<option value={l}>{lengthLabel(l)}</option>{/each}
          </select>
        {/if}
      </span>
    {/if}
    <span>{t("ui.bendZones")}</span>
    <span class="row">
      <label><input type="radio" name="bend-zones" checked={choice.zones === "keep"} onchange={() => set({ zones: "keep" })} /> {t("ui.bendZonesKeep")}</label>
      <label><input type="radio" name="bend-zones" checked={choice.zones === "skip"} onchange={() => set({ zones: "skip" })} /> {t("ui.bendZonesSkip")}</label>
    </span>
  </div>
  {#if lines.length > 1}
    <LinePicker tracks={lines} {excluded} {colors} label={t("ui.bendTracks")} help={t("ui.slideTracksHelp")} onchange={(next) => (excluded = next)} />
  {/if}
  <svg class="preview" viewBox="0 0 {W} {H}" role="img" aria-label={t("ui.arpPreview")}>
    {#if preview}
      {#each preview.rects as r, i (i)}<rect x={r.x} y={r.y} width={r.w} height={r.h} rx="1.5" class:on={r.on} />{/each}
      {#each preview.zones as zx, i (i)}<line class="zone" x1={zx} x2={zx} y1="0" y2={H} />{/each}
    {/if}
  </svg>
  {#if result.locked > 0}<p class="warn">{t("ui.slideLocked")}</p>{/if}
  <p class="muted">
    {t("ui.bendMade", { n: result.made })}{#if chars}
      · {t("ui.slideChars", { n: chars.delta })}{/if}{#if result.stepMs}
      · {t("ui.bendStepMs", { ms: Math.round(result.stepMs.min) === Math.round(result.stepMs.max) ? String(Math.round(result.stepMs.min)) : `${Math.round(result.stepMs.min)}-${Math.round(result.stepMs.max)}` })}{/if}
  </p>
  {#if chars?.over}<p class="warn">{t("ui.slideCharsOver", { limit: chars.limit })}</p>{/if}
  {#if s.tied + s.short + s.unsplittable + s.range > 0}
    <p class="muted">{t("ui.bendSkipped", { tied: s.tied, short: s.short, unsplittable: s.unsplittable, range: s.range })}</p>
  {/if}
  {#if s.zone > 0}<p class="muted">{t("ui.bendZoneSkipped", { n: s.zone })}</p>{/if}
  {#if result.zoneCrossings > 0}<p class="warn"><span class="zone-key"></span>{t("ui.slideZoneCrossings", { n: result.zoneCrossings })}</p>{/if}
  {#if result.atFloor > 0}<p class="muted">{t("ui.bendAtFloor", { n: result.atFloor })}</p>{/if}
  {#if result.slow > 0}<p class="muted">{t("ui.bendSlow", { n: result.slow })}</p>{/if}
  {#if result.sampleCut > 0}<p class="warn">{t("ui.slideSampleCut", { n: result.sampleCut })}</p>{/if}
  <footer class="actions">
    <span class="spacer"></span>
    {#if onrestore}
      <button
        title={t("ui.madeRestoreHelp")}
        onclick={() => {
          onrestore?.();
          dialog.close();
        }}>{t("ui.madeRestoreButton")}</button
      >
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!ok} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</dialog>

<style>
  dialog {
    width: min(540px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .grid {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px 12px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
    margin: 4px 0;
  }
  .preview {
    display: block;
    width: 100%;
    height: 110px;
    margin-top: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
  }
  .preview rect {
    fill: var(--muted);
  }
  .preview rect.on {
    fill: var(--accent);
  }
  .preview line.zone {
    stroke: var(--danger);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
  }
  .zone-key {
    display: inline-block;
    width: 0;
    height: 0.9em;
    margin-right: 6px;
    vertical-align: -0.1em;
    border-left: 2px dashed var(--danger);
  }
  .spacer {
    flex: 1;
  }
  .muted {
    color: var(--muted);
    margin: 4px 0;
  }
  .warn {
    color: var(--danger);
    margin: 4px 0;
  }
</style>
