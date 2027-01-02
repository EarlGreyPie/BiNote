<script lang="ts">
  import { toFloat, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { floatWindow } from "./floatWindow";
  import { t } from "./i18n.svelte";
  import { compareLoudness, SUGGEST_DB, type BarLoudness, type ReferencePower } from "./loudnessCompare";
  import { loadStored, parseJson, saveStored } from "./persist";
  import { alignKey, alignTempo, songFeatures, type AlignFeatures } from "./tempoAlign";
  import { followRow, TABLE_FOLLOW_HOLD_MS } from "./tabFollow";
  import { firstDriftBars } from "./tempoFit";
  import { tempoGapText } from "./tempoGap";
  import { clock } from "./time";
  import VolumeFitDialog from "./VolumeFitDialog.svelte";
  import { volumeStep, type VolumeFit } from "./volumeFit";

  /**
   * 원곡 대조 셈여림 (보기만): 마디마다 원곡과 지금 곡의 크기를 같은 폭으로 맞춰 견주고,
   * 원곡을 따라가려면 몇 dB·몇 v가 모자라거나 남는지 보여 준다. 곡은 바꾸지 않는다.
   * 제안이 있는 칸의 고치기 단추는 볼륨 일괄 조정을 그 칸(마디·반 마디)만·±제안으로 골라 연다 (onfix, 고치기는 그 창에서).
   * 크게 보기(가운데, 전체를 한눈에)와 작은 패널(떠 있어 띄운 채로 편집, 머리줄을 끌어 옮기고 접기) 두 모양이 있다.
   * 둘 다 모달이 아니라 곡을 고치면 바로 다시 센다.
   * 템포 자동 맞추기를 켜면(기본) 원곡 템포가 흔들려도 마디마다 원곡의 같은 자리를 찾아 읽고, 마디마다 원곡이 얼마나 늦거나 빠른지도 보여 준다
   */
  interface Props {
    song: Song;
    profile: Pick<GameProfile, "volume" | "volumeCurve">;
    power: ReferencePower;
    /** 원곡 크로마·온셋 (템포 자동 맞추기). 없으면 시작 자리만 맞춘다 */
    align: AlignFeatures | undefined;
    /** 원곡 어긋남(ms). 원곡 시각 = 곡 시각 + offsetMs */
    offsetMs: number;
    /** 반복 구간 (온음표 단위). 있으면 그 안만 세는 칸이 생긴다 */
    loop: readonly [number, number] | undefined;
    /** 재생선(재생 중)이나 커서 자리 (온음표 단위). 그 마디를 표시한다 */
    now: number | undefined;
    /** 재생 중이면 표가 재생 줄을 따라 내려간다 */
    playing?: boolean;
    onseek: (at: Rat) => void;
    /** 이 칸 [start, end)만 v를 ±suggest 하도록 볼륨 일괄 조정을 연다. label은 칸 이름 (12, 12½), baseVol은 제안의 기준 v */
    onfix?: (cell: { start: Rat; end: Rat; label: string }, suggest: number, baseVol: number) => void;
    /** 실험실 원곡에 볼륨 맞추기: 표 위에 모두 맞추기 단추가 생긴다. 넣었으면 true */
    onfitall?: ((fit: VolumeFit) => Promise<boolean>) | undefined;
    /** 실험실 원곡에 템포 맞추기: 템포 차이가 큰 마디가 있으면 안내 옆에 단추가 생긴다. 그 마디부터(반복 구간만 보는 중이면 그 안의 마지막 마디까지) 고른 채로 연다 */
    onfittempo?: ((from: number, to: number | undefined) => void) | undefined;
    onclose: () => void;
  }

  let { song, profile, power, align, offsetMs, loop, now, playing = false, onseek, onfix, onfitall, onfittempo, onclose }: Props = $props();

  const PREFS_KEY = "mmlce.loudnessPanel";
  interface Prefs {
    /** big: 가운데 크게, panel: 작게 띄워 두기 */
    readonly mode: "big" | "panel";
    readonly collapsed: boolean;
    readonly onlyBig: boolean;
    /** 템포 자동 맞추기 (기본 켬) */
    readonly autoTempo: boolean;
    /** 반 마디로 나눠 보기 (기본 끔) */
    readonly halves: boolean;
    /** 끌어 옮긴 자리 (px). 없으면 오른쪽 아래 */
    readonly at?: { readonly left: number; readonly top: number };
  }
  function parsePrefs(raw: unknown): Prefs {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const at = o.at as Record<string, unknown> | undefined;
    const ok = at && Number.isFinite(at.left) && Number.isFinite(at.top);
    return { mode: o.mode === "panel" ? "panel" : "big", collapsed: o.collapsed === true, onlyBig: o.onlyBig !== false, autoTempo: o.autoTempo !== false, halves: o.halves === true, ...(ok ? { at: { left: at.left as number, top: at.top as number } } : {}) };
  }
  let prefs = $state<Prefs>(loadStored(PREFS_KEY, (raw) => parsePrefs(parseJson(raw))));
  function setPrefs(change: Partial<Prefs>) {
    prefs = { ...prefs, ...change };
    saveStored(PREFS_KEY, JSON.stringify(prefs));
  }

  let panel: HTMLDialogElement;
  let inLoop = $state(false);

  // 곡 모양은 템포·음 높이·자리가 바뀔 때만 다시 만든다 (v만 고치면 맞춤도 그대로)
  let featureCache: { key: string; features: AlignFeatures } | undefined;
  const songFeat = $derived.by(() => {
    const key = alignKey(song);
    if (featureCache?.key !== key) featureCache = { key, features: songFeatures(song) };
    return featureCache.features;
  });
  const alignment = $derived(prefs.autoTempo && align ? alignTempo(songFeat, align, offsetMs / 1000) : undefined);
  const result = $derived(compareLoudness(song, power, offsetMs / 1000, profile, inLoop && loop ? loop : undefined, alignment?.warp, prefs.halves));
  /** 한 마디를 몇 칸으로 보는지 (반 마디로 나눠 보면 2) */
  const per = $derived(prefs.halves ? 2 : 1);
  /** 칸 번호: 마디마다 per칸씩, 뒤 반은 한 칸 뒤 (목록 열쇠·그래프 가로 자리) */
  const slot = (b: BarLoudness) => b.bar * per + (b.half === 2 ? 1 : 0);
  /** 칸 이름: 마디 번호, 뒤 반은 ½을 붙인다 (12½ = 12마디 뒤 반) */
  const label = (b: BarLoudness) => (b.half === 2 ? `${b.bar}½` : `${b.bar}`);
  /** 다음 칸과의 어긋남 차이 = 원곡이 이 칸을 얼마나 더 길게(+) 치는지 (초). 다음 칸이 이어지지 않으면 없음 */
  const longer = $derived.by(() => {
    const out = new Map<number, number>();
    result.bars.forEach((b, i) => {
      const next = result.bars[i + 1];
      if (next && slot(next) === slot(b) + 1) out.set(slot(b), next.drift - b.drift);
    });
    return out;
  });
  const maxDrift = $derived(Math.max(0.5, ...result.bars.map((b) => Math.abs(b.drift))));
  const driftY = (s: number) => D / 2 - (s / maxDrift) * (D / 2 - 3);
  const rows = $derived(prefs.onlyBig ? result.bars.filter((b) => Math.abs(b.diff) >= SUGGEST_DB) : result.bars);
  /** 재생선·커서가 있는 칸 (뺀 칸이면 없음) */
  const nowBar = $derived.by(() => {
    if (now === undefined) return undefined;
    const b = result.bars.find((b) => toFloat(b.start) <= now + 1e-9 && now < toFloat(b.end) - 1e-9);
    return b ? slot(b) : undefined;
  });

  // 재생 중에는 표가 재생 줄을 따라 내려간다. 지금 칸이 표에 없으면(큰 차이만 보기) 지나온 마지막 줄을 따른다.
  // 손으로 굴리면 잠시 쉬어 다른 줄을 읽을 수 있게 한다
  let tableBox = $state<HTMLDivElement>();
  const followIndex = $derived.by(() => {
    if (!playing || now === undefined) return -1;
    const next = rows.findIndex((b) => toFloat(b.start) > now + 1e-9);
    return next < 0 ? rows.length - 1 : Math.max(0, next - 1);
  });
  let followedTop = -1;
  let holdUntil = 0;
  $effect(() => {
    if (playing) holdUntil = 0;
  });
  $effect(() => {
    if (followIndex < 0 || !tableBox) return;
    const row = tableBox.querySelectorAll<HTMLElement>("tbody tr")[followIndex];
    const head = tableBox.querySelector<HTMLElement>("thead");
    if (!row || performance.now() < holdUntil) return;
    const top = row.getBoundingClientRect().top - tableBox.getBoundingClientRect().top - tableBox.clientTop + tableBox.scrollTop;
    const next = followRow(top, top + row.offsetHeight, tableBox.scrollTop, tableBox.clientHeight, head?.offsetHeight ?? 0);
    if (next === undefined) return;
    tableBox.scrollTop = next;
    followedTop = tableBox.scrollTop;
  });
  function tableScrolled() {
    if (playing && tableBox && Math.abs(tableBox.scrollTop - followedTop) > 1) holdUntil = performance.now() + TABLE_FOLLOW_HOLD_MS;
  }

  /** 템포 차이가 이만큼(초) 넘는 마디가 있으면 어디서부터인지 알린다 (맞은 곡에서 나는 헛값은 0.15초까지였다) */
  const GAP_SECONDS = 0.3;
  const far = $derived.by(() => {
    if (!alignment) return undefined;
    const most = Math.max(0, ...result.bars.map((b) => Math.abs(b.drift)));
    const bars = most > GAP_SECONDS ? firstDriftBars(result.bars) : undefined;
    return bars && { from: bars[0], to: inLoop && loop ? bars[1] : undefined, most };
  });

  // 모두 맞추기 창
  let fitAll = $state.raw<{ readonly drift: number | undefined } | undefined>(undefined);
  const canFitAll = $derived(!!onfitall && result.bars.some((b) => volumeStep(b, profile, "all") !== 0));
  /** 템포 흔들림 자동 맞추기를 껐는데 이만큼(초) 넘게 벌어져 있으면 엉뚱한 자리와 견주는 것이라 알린다 */
  const FAR_SECONDS = 0.5;
  function openFitAll() {
    const found = alignment || !align ? undefined : alignTempo(songFeat, align, offsetMs / 1000);
    const most = found ? Math.max(0, ...result.bars.map((b) => Math.abs(found.warp(b.seconds) - b.seconds - offsetMs / 1000))) : 0;
    fitAll = { drift: most > FAR_SECONDS ? most : undefined };
  }

  // 그래프: 가로는 마디 번호, 위는 원곡(목표)·지금 두 줄, 아래는 차이 막대
  const W = 600;
  const H = $derived(prefs.mode === "big" ? 120 : 80);
  const D = $derived(prefs.mode === "big" ? 70 : 50);
  const first = $derived(result.bars[0]?.bar ?? 1);
  const last = $derived(result.bars.at(-1)?.bar ?? 1);
  /** 그래프 가로 칸 수와 칸 번호 → 가로 자리 */
  const slots = $derived((last - first + 1) * per);
  const x = (s: number) => (slots === 1 ? W / 2 : ((s - first * per + 0.5) / slots) * W);
  const step = $derived(W / Math.max(1, slots));
  const range = $derived.by(() => {
    const all = result.bars.flatMap((b) => [b.current, b.target]);
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    return hi - lo < 1 ? [lo - 1, hi + 1] : [lo, hi];
  });
  const y = (db: number) => H - 4 - ((db - range[0]!) / (range[1]! - range[0]!)) * (H - 8);
  const line = (pick: (b: BarLoudness) => number) => result.bars.map((b) => `${x(slot(b)).toFixed(1)},${y(pick(b)).toFixed(1)}`).join(" ");
  const maxDiff = $derived(Math.max(SUGGEST_DB * 2, ...result.bars.map((b) => Math.abs(b.diff))));
  const barH = (d: number) => (Math.abs(d) / maxDiff) * (D / 2 - 2);

  /** 부호 붙인 dB (반올림해서 0이면 ±0.0, −0.0으로 보이지 않게) */
  function signed(n: number, digits = 1): string {
    const text = Math.abs(n).toFixed(digits);
    return (Number(text) === 0 ? "±" : n > 0 ? "+" : "−") + text;
  }
  const corr = (r: number | undefined) => (r === undefined ? "—" : r.toFixed(2));
  /** 이만큼(초) 넘게 원곡이 이 마디를 길거나 짧게 치면 템포를 고칠 곳으로 표시한다 */
  const JUMP_SECONDS = 0.15;
  function driftTip(b: BarLoudness): string {
    const d = longer.get(slot(b));
    if (d === undefined || Math.abs(d) < JUMP_SECONDS) return t("ui.loudnessDriftTip", { bar: label(b), gap: tempoGapText(b.drift, t) });
    return t(d > 0 ? "ui.loudnessDriftSlower" : "ui.loudnessDriftFaster", { bar: label(b), seconds: Math.abs(d).toFixed(2) });
  }
  function suggestText(b: BarLoudness): string {
    if (b.suggest === undefined) return "";
    if (b.suggest === 0) return t("ui.loudnessAtEdge", { vol: b.baseVol });
    return `v${b.baseVol} → v${b.baseVol + b.suggest} (${b.suggest > 0 ? "+" : "−"}${Math.abs(b.suggest)})`;
  }
  /** 이 칸만 제안대로 고치는 볼륨 일괄 조정을 연다 */
  function fix(b: BarLoudness) {
    if (!onfix || !b.suggest) return;
    onfix({ start: b.start, end: b.end, label: label(b) }, b.suggest, b.baseVol);
  }
  /** 그 마디로 커서를 옮긴다 (패널은 그대로 둔다) */
  function go(b: BarLoudness) {
    onseek(b.start);
  }

  // 머리줄 끌어 옮기기. 화면 밖으로 나가지 않게 막는다
  let drag: { dx: number; dy: number; id: number } | undefined;
  function clampAt(left: number, top: number): { left: number; top: number } {
    const r = panel.getBoundingClientRect();
    return { left: Math.max(0, Math.min(window.innerWidth - r.width, left)), top: Math.max(0, Math.min(window.innerHeight - 40, top)) };
  }
  function dragStart(e: PointerEvent) {
    if (prefs.mode !== "panel" || (e.target as HTMLElement).closest("button")) return;
    const r = panel.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function dragMove(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    prefs = { ...prefs, at: clampAt(e.clientX - drag.dx, e.clientY - drag.dy) };
  }
  function dragEnd(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    drag = undefined;
    setPrefs({});
  }
  // 창 크기가 바뀌어 옮긴 자리가 화면 밖이 되면 안으로 들인다
  $effect(() => {
    const fit = () => {
      if (prefs.at) prefs = { ...prefs, at: clampAt(prefs.at.left, prefs.at.top) };
    };
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  });
</script>

<dialog
  bind:this={panel}
  use:floatWindow={{ id: "loudness" }}
  class="panel"
  class:big={prefs.mode === "big"}
  class:moved={prefs.mode === "panel" && !!prefs.at}
  style={prefs.mode === "panel" && prefs.at ? `left: ${prefs.at.left}px; top: ${prefs.at.top}px;` : ""}
  aria-label={t("ui.labLoudness")}
  {onclose}
>
  <header role="group" onpointerdown={dragStart} onpointermove={dragMove} onpointerup={dragEnd} onpointercancel={dragEnd} title={prefs.mode === "panel" ? t("ui.loudnessDrag") : undefined}>
    <h2>{t("ui.labLoudness")}</h2>
    {#if result.bars.length >= 3}
      <span class="muted small">{t("ui.loudnessCorrShort", { bar: corr(result.corrBar), four: corr(result.corr4) })}</span>
    {/if}
    <span class="spacer"></span>
    {#if prefs.mode === "big"}
      <button title={t("ui.loudnessToPanelHelp")} onclick={() => setPrefs({ mode: "panel" })}>{t("ui.loudnessToPanel")}</button>
    {:else}
      <button class="icon" title={t("ui.loudnessToBig")} aria-label={t("ui.loudnessToBig")} onclick={() => setPrefs({ mode: "big", collapsed: false })}>⤢</button>
    {/if}
    {#if prefs.mode === "panel"}<button class="icon" title={prefs.collapsed ? t("ui.loudnessExpand") : t("ui.loudnessCollapse")} aria-label={prefs.collapsed ? t("ui.loudnessExpand") : t("ui.loudnessCollapse")} onclick={() => setPrefs({ collapsed: !prefs.collapsed })}>{prefs.collapsed ? "▴" : "▾"}</button>{/if}
    <button class="icon" title={t("ui.close")} aria-label={t("ui.close")} onclick={() => panel.close()}>✕</button>
  </header>
  {#if prefs.mode === "big"}<p class="muted small">{t(alignment ? "ui.loudnessTempoAutoNote" : "ui.loudnessTempoNote")}</p>{/if}
  {#snippet autoTempoRow()}
      <div class="row small">
        <label title={t("ui.loudnessAutoTempoHelp")}><input type="checkbox" checked={prefs.autoTempo} disabled={!align} onchange={(e) => setPrefs({ autoTempo: e.currentTarget.checked })} /> {t("ui.loudnessAutoTempo")}</label>
        {#if alignment}
          <span class="muted" title={t("ui.loudnessMatchHelp")}>{t("ui.loudnessMatch", { plain: alignment.plainScore.toFixed(2), aligned: alignment.alignedScore.toFixed(2) })}</span>
        {:else if prefs.autoTempo && align}
          <span class="msg-error">{t("ui.loudnessAutoFailed")}</span>
        {/if}
      </div>
  {/snippet}
  {#if result.bars.length < 3}
    <p class="msg-warn">{t("ui.loudnessTooFew")}</p>
    <!-- 자동 맞추기 때문에 비교 마디가 모자라졌을 수 있으니 끌 수 있게 남긴다 -->
    {@render autoTempoRow()}
  {:else}
    <svg class="graph diff" viewBox="0 0 {W} {D}" preserveAspectRatio="none" role="img" aria-label={t("ui.loudnessDiff")}>
      <line class="zero" x1="0" x2={W} y1={D / 2} y2={D / 2} />
      {#if nowBar !== undefined}<rect class="now" x={x(nowBar) - step / 2} width={step} y="0" height={D} />{/if}
      {#each result.bars as b (slot(b))}
        <rect
          class:up={b.diff > 0}
          class:down={b.diff < 0}
          class:small={Math.abs(b.diff) < SUGGEST_DB}
          x={x(slot(b)) - Math.max(1, step * 0.35)}
          width={Math.max(2, step * 0.7)}
          y={b.diff > 0 ? D / 2 - barH(b.diff) : D / 2}
          height={Math.max(0.5, barH(b.diff))}
          role="button"
          tabindex="-1"
          onclick={() => go(b)}
          onkeydown={() => {}}
        >
          <title>{t("ui.loudnessBarTip", { bar: label(b), diff: signed(b.diff) })}</title>
        </rect>
      {/each}
    </svg>
    {#if prefs.mode === "big" || !prefs.collapsed}
      <div class="legend small">
        <span><i class="swatch target"></i>{t("ui.loudnessTarget")}</span>
        <span><i class="swatch current"></i>{t("ui.loudnessCurrent")}</span>
        <span class="muted">{t("ui.loudnessBars", { from: first, to: last })}</span>
      </div>
      <svg class="graph" viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label={t("ui.labLoudness")}>
        {#if nowBar !== undefined}<rect class="now" x={x(nowBar) - step / 2} width={step} y="0" height={H} />{/if}
        <polyline class="target" points={line((b) => b.target)} />
        <polyline class="current" points={line((b) => b.current)} />
      </svg>
      <div class="row small">
        <label><input type="checkbox" checked={prefs.onlyBig} onchange={(e) => setPrefs({ onlyBig: e.currentTarget.checked })} /> {t("ui.loudnessOnlyBig", { db: SUGGEST_DB })}</label>
        {#if loop}
          <label><input type="checkbox" bind:checked={inLoop} /> {t("ui.loudnessInLoop")}</label>
        {/if}
        <label title={t("ui.loudnessHalvesHelp")}><input type="checkbox" checked={prefs.halves} onchange={(e) => setPrefs({ halves: e.currentTarget.checked })} /> {t("ui.loudnessHalves")}</label>
        <span class="muted">{t("ui.loudnessOffset", { ms: Math.round(offsetMs) })}</span>
      </div>
      {@render autoTempoRow()}
      {#if far}
        <div class="row small">
          <span class="msg-warn">{t("ui.loudnessFar", { bar: far.from, seconds: far.most.toFixed(2) })}</span>
          {#if onfittempo}<button onclick={() => onfittempo(far.from, far.to)}>{t("ui.tempoFit")}…</button>{/if}
        </div>
      {/if}
      {#if alignment}
        <div class="legend small">
          <span title={t("ui.loudnessDriftHelp")}><i class="swatch drift"></i>{t("ui.loudnessDrift")}</span>
          <span class="muted">{t("ui.loudnessDriftMax", { seconds: maxDrift.toFixed(2) })}</span>
        </div>
        <svg class="graph diff" viewBox="0 0 {W} {D}" preserveAspectRatio="none" role="img" aria-label={t("ui.loudnessDrift")}>
          <line class="zero" x1="0" x2={W} y1={D / 2} y2={D / 2} />
          {#if nowBar !== undefined}<rect class="now" x={x(nowBar) - step / 2} width={step} y="0" height={D} />{/if}
          <polyline class="drift" points={result.bars.map((b) => `${x(slot(b)).toFixed(1)},${driftY(b.drift).toFixed(1)}`).join(" ")} />
          {#each result.bars as b (slot(b))}
            {#if Math.abs(longer.get(slot(b)) ?? 0) >= JUMP_SECONDS}
              <circle class="jump" cx={x(slot(b))} cy={driftY(b.drift)} r="3" role="button" tabindex="-1" onclick={() => go(b)} onkeydown={() => {}}>
                <title>{driftTip(b)}</title>
              </circle>
            {/if}
          {/each}
        </svg>
      {/if}
      {#if onfitall}
        <div class="row">
          <button disabled={!canFitAll} title={canFitAll ? t("ui.volumeFitIntro") : t("ui.volumeFitNone")} onclick={openFitAll}>{t("ui.volumeFitAll")}</button>
        </div>
      {/if}
      <div class="table" bind:this={tableBox} onscroll={tableScrolled}>
        <table>
          <thead>
            <tr>
              <th>{t("ui.loudnessColBar")}</th>
              <th>{t("ui.loudnessColTime")}</th>
              {#if alignment}<th title={t("ui.loudnessDriftHelp")}>{t("ui.loudnessColDrift")}</th>{/if}
              <th>{t("ui.loudnessColDiff")}</th>
              <th>{t("ui.loudnessColSuggest")}</th>
            </tr>
          </thead>
          <tbody>
            {#each rows as b (slot(b))}
              <tr class:now={slot(b) === nowBar}>
                <td><button class="link" title={t("ui.loudnessGo")} onclick={() => go(b)}>{label(b)}</button></td>
                <td>{clock(Math.max(0, b.refSeconds))}</td>
                {#if alignment}<td class:jump={Math.abs(longer.get(slot(b)) ?? 0) >= JUMP_SECONDS} title={driftTip(b)}>{tempoGapText(b.drift, t)}</td>{/if}
                <td class:up={b.diff >= SUGGEST_DB} class:down={b.diff <= -SUGGEST_DB}>{signed(b.diff)} dB</td>
                <td class="suggest">
                  {suggestText(b)}
                  {#if onfix && b.suggest}
                    <button class="fix" title={t("ui.loudnessFixHelp", { bar: label(b), by: `${b.suggest > 0 ? "+" : "−"}${Math.abs(b.suggest)}` })} onclick={() => fix(b)}>{t("ui.loudnessFix")}</button>
                  {/if}
                </td>
              </tr>
            {:else}
              <tr><td colspan={alignment ? 5 : 4} class="muted">{t("ui.loudnessNoBig")}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="small muted">
        {t(prefs.halves ? "ui.loudnessSummaryHalves" : "ui.loudnessSummary", { bars: result.bars.length, bar: corr(result.corrBar), four: corr(result.corr4) })}
        {#if result.skipped > 0}{t(prefs.halves ? "ui.loudnessSkippedHalves" : "ui.loudnessSkipped", { count: result.skipped })}{/if}
      </p>
      <details class="small muted" open={prefs.mode === "big"}>
        <summary>{t("ui.loudnessAbout")}</summary>
        <p>{t("ui.loudnessIntro")}</p>
        <p>{t("ui.loudnessHow")}</p>
        {#if prefs.halves}<p>{t("ui.loudnessHalvesHow")}</p>{/if}
      </details>
    {/if}
  {/if}
</dialog>
{#if fitAll && onfitall}
  <VolumeFitDialog {song} {profile} cells={result.bars} halves={prefs.halves} drift={fitAll.drift} onapply={onfitall} onclose={() => (fitAll = undefined)} />
{/if}

<style>
  .panel {
    position: fixed;
    inset: auto 16px 40px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    width: min(460px, calc(100vw - 32px));
    max-height: calc(100dvh - 80px);
    overflow: auto;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    padding: 0 12px 10px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.3);
  }
  .panel.moved {
    inset: auto;
    margin: 0;
  }
  .panel.big {
    inset: 0;
    margin: auto;
    width: min(640px, calc(100vw - 32px));
    height: fit-content;
    max-height: calc(100dvh - 32px);
  }
  .panel.big header {
    cursor: default;
  }
  .panel.big .graph {
    height: 120px;
  }
  .panel.big .graph.diff {
    height: 70px;
  }
  .panel.big .table {
    max-height: 240px;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0 6px;
    background: var(--panel);
    cursor: move;
    touch-action: none;
    user-select: none;
  }
  h2 {
    margin: 0;
  }
  header > * {
    flex-shrink: 0;
  }
  header h2,
  header > .muted {
    white-space: nowrap;
  }
  header > .muted {
    flex-shrink: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .icon {
    min-width: 28px;
    padding: 2px 6px;
    cursor: pointer;
  }
  p {
    margin: 6px 0;
  }
  details p {
    margin: 4px 0;
  }
  summary {
    cursor: pointer;
  }
  .row,
  .legend {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
    margin: 6px 0;
  }
  .swatch {
    display: inline-block;
    width: 14px;
    height: 3px;
    margin-right: 4px;
    vertical-align: middle;
  }
  .swatch.target {
    background: var(--accent);
  }
  .swatch.current {
    background: var(--muted);
  }
  .swatch.drift {
    background: var(--text);
  }
  polyline.drift {
    stroke: var(--text);
    stroke-width: 1.5;
  }
  circle.jump {
    fill: var(--danger);
    cursor: pointer;
  }
  td.jump {
    color: var(--danger);
    font-weight: 600;
  }
  .graph {
    display: block;
    width: 100%;
    height: 80px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    background: var(--bg);
  }
  .graph.diff {
    height: 50px;
  }
  polyline {
    fill: none;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  polyline.target {
    stroke: var(--accent);
  }
  polyline.current {
    stroke: var(--muted);
  }
  .zero {
    stroke: var(--line);
    vector-effect: non-scaling-stroke;
  }
  rect {
    cursor: pointer;
  }
  rect.now {
    fill: var(--text);
    opacity: 0.12;
    pointer-events: none;
  }
  rect.up {
    fill: var(--accent);
  }
  rect.down {
    fill: var(--danger);
  }
  rect.small {
    opacity: 0.35;
  }
  .table {
    max-height: 180px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: var(--size-body);
  }
  th,
  td {
    padding: 2px 8px;
    text-align: left;
    border-bottom: 1px solid var(--line);
  }
  th {
    position: sticky;
    top: 0;
    background: var(--panel);
  }
  tr.now td {
    background: var(--accent-soft);
  }
  td.up {
    color: var(--accent-text);
  }
  td.down {
    color: var(--danger);
  }
  td.suggest {
    white-space: nowrap;
  }
  .fix {
    margin-left: 6px;
    padding: 0 6px;
    font-size: var(--size-caption);
    cursor: pointer;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--accent-text);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  .spacer {
    flex: 1;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: var(--size-label);
  }
</style>
