<script lang="ts">
  import { canWriteExactly, limitOf, optimizeMml, trackLimits } from "@mmlce/mml";
  import { cmp, GATE_PERCENTS, planGate, toFloat, volumeStepMax, type GameProfile, type GateResult, type Note, type Rat, type Song } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import { lengthLabel } from "./Toolbar.svelte";
  import { lengthsFor, noteLengthOf } from "./roll";
  import { GATE_KEY, GATE_LENGTHS, parseGateChoice, type GateChoice, type GateFixedLength } from "./gateOptions";
  import { loadStored, parseJson, saveStored } from "./persist";

  /**
   * 실험실 짧게 끊기 창: 고른 음을 원래보다 짧게 쓰고 남은 자리를 쉼표로 둔다 (뮤트·게이트 흉내).
   * 고르기를 바꿀 때마다 결과를 다시 계산해 바뀌는 음 수, 트랙별 글자 수 전후, 미리 보기를 보여 주고 원래 / 결과를 들려준다
   */
  interface Props {
    song: Song;
    picked: readonly Note[];
    profile: GameProfile;
    locked: ReadonlySet<string>;
    /** 다시 고치기: 만들 때 고른 것 (없으면 이 브라우저에 기억해 둔 값) */
    initial?: GateChoice | undefined;
    /** 창 제목 (다시 고치기) */
    title?: string | undefined;
    /** 다시 고치기: 창을 닫고 원래 음으로 되돌린다 (있으면 "원래대로" 버튼) */
    onrestore?: (() => void) | undefined;
    /** 듣기: 결과(없으면 원래)를 고른 음 구간만 */
    onlisten: (result: GateResult | undefined) => void;
    onapply: (result: GateResult, choice: GateChoice) => void;
    onclose: () => void;
  }

  let { song, picked, profile, locked, initial, title, onrestore, onlisten, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let choice = $state<GateChoice>(initial ?? loadStored(GATE_KEY, (raw) => parseGateChoice(parseJson(raw))));
  function set(change: Partial<GateChoice>) {
    choice = { ...choice, ...change };
    saveStored(GATE_KEY, JSON.stringify(choice));
  }
  $effect(() => {
    dialog.showModal();
  });

  /** 게임이 받는 길이만 */
  const lengths = $derived(lengthsFor<GateFixedLength>(profile.length, GATE_LENGTHS));
  const fixed = $derived(lengths.includes(choice.fixed) ? choice.fixed : (lengths[0] ?? "32"));
  const canWrite = (r: Rat) => canWriteExactly(r, profile.length);
  const stepMax = $derived(volumeStepMax(profile));

  const result = $derived(
    planGate(
      song,
      picked,
      {
        length: choice.mode === "fixed" ? { kind: "fixed", value: noteLengthOf(fixed, 1) } : { kind: "ratio", percent: choice.percent },
        scope: choice.scope,
        ...(choice.ghost ? { ghostSteps: choice.ghostSteps } : {}),
        locked,
        canWrite,
      },
      profile,
    ),
  );

  // 글자 수: 바뀐 트랙 글을 적용 전후로 출력해 잰 값 (최적화 출력 기준)
  // 한도는 그 트랙이 붙는 게임 자리의 한도 (자리마다 한도가 다른 게임이 있다)
  const limits = $derived(trackLimits(song, profile));
  const chars = $derived(
    result.changes.flatMap((c) => {
      const track = song.tracks.find((tr) => tr.id === c.trackId);
      if (!track) return [];
      const before = optimizeMml(track.notes, { lengths: profile.length }).text.length;
      const after = optimizeMml(c.notes, { lengths: profile.length }).text.length;
      const limit = limitOf(limits, track.id, profile);
      return [{ name: track.name, before, after, limit, over: after > limit }];
    }),
  );

  // 미리 보기: 고른 음 구간의 원래 음(흐리게)과 결과 음(바뀐 음은 강조)
  const W = 400;
  const H = 110;
  const preview = $derived.by(() => {
    if (result.changes.length === 0 || picked.length === 0) return undefined;
    const from = toFloat(picked.reduce<Rat>((m, n) => (cmp(n.start, m) < 0 ? n.start : m), picked[0]!.start));
    const to = Math.max(...picked.map((n) => toFloat(n.start) + toFloat(n.dur)));
    const on = new Set(result.ids);
    const inside = (n: Note) => toFloat(n.start) < to && toFloat(n.start) + toFloat(n.dur) > from;
    const after = result.changes.flatMap((c) => c.notes).filter(inside);
    const ids = new Set(result.changes.map((c) => c.trackId));
    const before = song.tracks.filter((tr) => ids.has(tr.id)).flatMap((tr) => tr.notes.filter(inside));
    if (after.length === 0) return undefined;
    const all = [...before, ...after];
    const lo = Math.min(...all.map((n) => n.pitch)) - 1;
    const hi = Math.max(...all.map((n) => n.pitch)) + 1;
    const x = (at: number) => ((Math.max(from, Math.min(to, at)) - from) / Math.max(1e-9, to - from)) * W;
    const row = H / (hi - lo + 1);
    const box = (n: Note, kind: "old" | "on" | "plain") => ({
      x: x(toFloat(n.start)),
      w: Math.max(1, x(toFloat(n.start) + toFloat(n.dur)) - x(toFloat(n.start)) - 1),
      y: (hi - n.pitch) * row,
      h: Math.max(2, row - 1),
      kind,
    });
    return [...before.map((n) => box(n, "old")), ...after.map((n) => box(n, on.has(n.id) ? "on" : "plain"))];
  });

  const ok = $derived(result.made > 0);
  function apply() {
    if (!ok) return;
    onapply(result, { ...choice, fixed });
    dialog.close();
  }
  const s = $derived(result.skipped);
  const steps = (raw: string) => Math.min(stepMax, Math.max(1, Math.round(Number(raw) || 1)));
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{title ?? t("ui.labGate")}</h2>
  <p class="muted">{t("ui.gateIntro")}</p>
  <div class="grid">
    <span>{t("ui.gateLength")}</span>
    <span class="row">
      <label>
        <input type="radio" name="gate-mode" checked={choice.mode === "ratio"} onchange={() => set({ mode: "ratio" })} />
        {t("ui.gateRatio")}
      </label>
      <select value={choice.percent} disabled={choice.mode !== "ratio"} onchange={(e) => set({ percent: Number(e.currentTarget.value) })}>
        {#each GATE_PERCENTS as p (p)}<option value={p}>{p}%</option>{/each}
      </select>
      <label>
        <input type="radio" name="gate-mode" checked={choice.mode === "fixed"} onchange={() => set({ mode: "fixed" })} />
        {t("ui.gateFixed")}
      </label>
      <select value={fixed} disabled={choice.mode !== "fixed"} onchange={(e) => set({ fixed: e.currentTarget.value as GateFixedLength })}>
        {#each lengths as l (l)}<option value={l}>{lengthLabel(l)}</option>{/each}
      </select>
    </span>
    <span>{t("ui.gateScope")}</span>
    <span class="row">
      <label><input type="radio" name="gate-scope" checked={choice.scope === "all"} onchange={() => set({ scope: "all" })} /> {t("ui.gateScopeAll")}</label>
      <label title={t("ui.gateScopePhraseEndHelp")}><input type="radio" name="gate-scope" checked={choice.scope === "phraseEnd"} onchange={() => set({ scope: "phraseEnd" })} /> {t("ui.gateScopePhraseEnd")}</label>
    </span>
    <span>{t("ui.gateVolume")}</span>
    <span class="row">
      <label><input type="radio" name="gate-vol" checked={!choice.ghost} onchange={() => set({ ghost: false })} /> {t("ui.gateVolumeSame")}</label>
      <label title={t("ui.labGhostHelp")}><input type="radio" name="gate-vol" checked={choice.ghost} onchange={() => set({ ghost: true })} /> {t("ui.gateVolumeGhost")}</label>
      {#if choice.ghost}
        <label>{t("ui.gateGhostSteps")} <input class="num" type="number" min="1" max={stepMax} value={choice.ghostSteps} onchange={(e) => set({ ghostSteps: steps(e.currentTarget.value) })} /></label>
      {/if}
    </span>
  </div>
  <svg class="preview" viewBox="0 0 {W} {H}" role="img" aria-label={t("ui.arpPreview")}>
    {#if preview}
      {#each preview as r, i (i)}<rect x={r.x} y={r.y} width={r.w} height={r.h} rx="1.5" class={r.kind} />{/each}
    {/if}
  </svg>
  {#if result.made > 0}
    <p class="muted">{t("ui.gateMade", { n: result.made })}</p>
    {#each chars as c (c.name)}
      <p class="muted" class:warn={c.over}>{t("ui.gateChars", { name: c.name, before: c.before, after: c.after })}{#if c.over}{` · ${t("ui.slideCharsOver", { limit: c.limit })}`}{/if}</p>
    {/each}
  {:else}
    <p class="warn">{t("ui.gateNone")}</p>
  {/if}
  {#if s.short + s.unwritable + s.locked + s.inner > 0}
    <p class="muted">{t("ui.gateSkipped", { short: s.short, unwritable: s.unwritable, locked: s.locked, inner: s.inner })}</p>
  {/if}
  <div class="row">
    <button class="small" onclick={() => onlisten(undefined)}>{t("ui.offgridListenBefore")}</button>
    <button class="small" disabled={!ok} onclick={() => onlisten(result)}>{t("ui.gateListenAfter")}</button>
  </div>
  <footer>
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
    width: min(520px, calc(100vw - 32px));
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px 16px;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.4);
  }
  h2 {
    margin: 0 0 8px;
    font-size: 1.05rem;
  }
  .grid {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px 12px;
  }
  .row,
  footer {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
    margin: 8px 0;
  }
  .num {
    width: 3.5em;
  }
  .preview {
    display: block;
    width: 100%;
    height: 110px;
    margin-top: 8px;
    border: 1px solid var(--line);
    border-radius: 4px;
  }
  .preview rect.old {
    fill: none;
    stroke: var(--muted);
    stroke-dasharray: 2 2;
  }
  .preview rect.plain {
    fill: var(--muted);
  }
  .preview rect.on {
    fill: var(--accent);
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
