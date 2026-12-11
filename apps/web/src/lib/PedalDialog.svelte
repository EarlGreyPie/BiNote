<script lang="ts" module>
  import { rat, type PedalKeep, type PedalRelease, type Rat } from "@mmlce/core";

  /** 페달 넣기 범위: 고른 음 / 고른 마디(반복 구간) / 이 트랙 / 곡 전체 */
  export type PedalScope = "picked" | "bars" | "track" | "song";
  export interface PedalChoice {
    readonly scope: PedalScope;
    readonly release: PedalRelease;
    readonly keep: PedalKeep;
  }
  /** 범위 하나의 음과 페달 구간 [밟음, 뗌) */
  export interface PedalTarget {
    readonly notes: readonly import("@mmlce/core").Note[];
    readonly range: readonly [Rat, Rat];
  }
  export const PEDAL_SCOPES: readonly PedalScope[] = ["picked", "bars", "track", "song"];
  export const PEDAL_RELEASES: readonly PedalRelease[] = ["bar", "half", "end", "string"];
  export const PEDAL_KEEPS: readonly PedalKeep[] = ["lowest", "outer", "all"];

  /** 저장한 값 → 고르기 (모르는 값은 처음 값). 타브는 떼는 자리 처음 값이 "같은 줄을 다시 칠 때까지" */
  export function parsePedalChoice(raw: unknown, tab: boolean): PedalChoice {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T) => (list.includes(v as T) ? (v as T) : fallback);
    return {
      scope: pick(o["scope"], PEDAL_SCOPES, "picked"),
      release: pick(o["release"], PEDAL_RELEASES, tab ? "string" : "bar"),
      keep: pick(o["keep"], PEDAL_KEEPS, tab ? "all" : "lowest"),
    };
  }

  /** 만든 기록(tool "pedal")의 options: 고른 것, 끈 트랙, 구간 [밟음, 뗌)을 "n/d" 글로 */
  export interface PedalMade {
    readonly choice: PedalChoice;
    readonly excluded: readonly string[];
    readonly range: readonly [Rat, Rat] | undefined;
    readonly tab: boolean;
  }
  const ratOf = (v: unknown): Rat | undefined => {
    if (typeof v !== "string") return undefined;
    const m = /^(-?\d+)\/(\d+)$/.exec(v);
    return m && Number(m[2]) > 0 ? rat(Number(m[1]), Number(m[2])) : undefined;
  };
  export function parsePedalMade(raw: unknown): PedalMade {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const tab = o["tab"] === true;
    const excluded = Array.isArray(o["excluded"]) ? o["excluded"].filter((x): x is string => typeof x === "string") : [];
    const r = Array.isArray(o["range"]) ? o["range"].map(ratOf) : [];
    const range = r.length === 2 && r[0] && r[1] ? ([r[0], r[1]] as const) : undefined;
    return { choice: parsePedalChoice(o["choice"], tab), excluded, range, tab };
  }
</script>

<script lang="ts">
  import { limitOf, optimizeMml, trackLimits } from "@mmlce/mml";
  import { planPedal, type GameProfile, type PedalResult, type Song } from "@mmlce/core";
  import { t } from "./i18n.svelte";
  import LinePicker from "./LinePicker.svelte";
  import { loadStored, parseJson, saveStored } from "./persist";

  /**
   * 실험실 페달 넣기 (타브에서는 울리게 두기, let ring): 이미 있는 음에 나중에 서스테인을 건다 (악상기호 설계 4.8·7.1).
   * 범위·떼는 자리·늘일 음·트랙을 고를 때마다 결과를 다시 계산해 늘일 음 수, 옮길 음 수, 트랙별 글자 수 전후를 보여 준다.
   * 만든 기록(tool "pedal")으로 넣어 원래대로 되돌리기·다시 고치기가 된다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    locked: ReadonlySet<string>;
    /** 범위마다 음과 구간. 쓸 수 없는 범위는 undefined */
    targets: Readonly<Record<PedalScope, PedalTarget | undefined>>;
    /** 타브 보기에서 열었는지 (이름 "울리게 두기", 떼는 자리 처음 값 "같은 줄") */
    tab?: boolean | undefined;
    /** 다시 고치기: 만들 때 고른 것 */
    initial?: PedalChoice | undefined;
    initialExcluded?: readonly string[] | undefined;
    title?: string | undefined;
    onrestore?: (() => void) | undefined;
    colors?: ReadonlyMap<string, string> | undefined;
    /** 이 음이 거의 들리지 않게 되는 자리 (sampleDecay). 모르면 undefined */
    fadeEnd: (trackId: string, pitch: number, start: Rat) => Rat | undefined;
    canWrite: (dur: Rat) => boolean;
    /** 타브 화면이 음에 놓은 줄 (줄 모드 판정용) */
    strings?: ReadonlyMap<string, number> | undefined;
    onapply: (result: PedalResult, choice: PedalChoice, excluded: readonly string[], range: readonly [Rat, Rat]) => void;
    onclose: () => void;
  }
  let { song, profile, locked, targets, tab = false, initial, initialExcluded, title, onrestore, colors, fadeEnd, canWrite, strings, onapply, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  const KEY = tab ? "mmlce.pedal.tab" : "mmlce.pedal";
  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  const stored = initial ?? loadStored(KEY, (raw) => parsePedalChoice(parseJson(raw), tab));
  // 저장한 범위를 지금 쓸 수 없으면 쓸 수 있는 첫 범위
  // svelte-ignore state_referenced_locally
  let choice = $state<PedalChoice>(targets[stored.scope] ? stored : { ...stored, scope: PEDAL_SCOPES.find((s) => targets[s]) ?? "picked" });
  // svelte-ignore state_referenced_locally
  let excluded = $state<ReadonlySet<string>>(new Set(initialExcluded ?? []));
  function set(change: Partial<PedalChoice>) {
    choice = { ...choice, ...change };
    if (!initial) saveStored(KEY, JSON.stringify(choice));
  }
  $effect(() => {
    dialog.showModal();
  });

  const target = $derived(targets[choice.scope]);
  /** 범위에 음이 있는 트랙 (둘 이상이면 고르기 줄을 보인다) */
  const lines = $derived.by(() => {
    const ids = new Set(target?.notes.map((n) => n.id));
    return song.tracks.filter((tr) => tr.notes.some((n) => ids.has(n.id)));
  });
  const result = $derived(
    target
      ? planPedal(song, target.notes, { release: choice.release, keep: choice.keep, range: target.range, excluded, locked, canWrite, fadeEnd, strings })
      : undefined,
  );

  const limits = $derived(trackLimits(song, profile));
  const chars = $derived(
    (result?.changes ?? []).flatMap((c) => {
      const track = song.tracks.find((tr) => tr.id === c.trackId);
      if (!track) return [];
      const before = optimizeMml(track.notes, { lengths: profile.length }).text.length;
      const after = optimizeMml(c.notes, { lengths: profile.length }).text.length;
      const limit = limitOf(limits, track.id, profile);
      return [{ name: track.name, before, after, limit, over: after > limit }];
    }),
  );

  const ok = $derived(!!result && result.made > 0);
  function apply() {
    if (!result || !target || !ok) return;
    onapply(result, choice, [...excluded], target.range);
    dialog.close();
  }
  const s = $derived(result?.skipped);
  const SCOPE_LABEL = { picked: "ui.pedalScopePicked", bars: "ui.pedalScopeBars", track: "ui.pedalScopeTrack", song: "ui.pedalScopeSong" } as const;
  const RELEASE_LABEL = { bar: "ui.pedalReleaseBar", half: "ui.pedalReleaseHalf", end: "ui.pedalReleaseEnd", string: "ui.pedalReleaseString" } as const;
  const KEEP_LABEL = { lowest: "ui.pedalKeepLowest", outer: "ui.pedalKeepOuter", all: "ui.pedalKeepAll" } as const;
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{title ?? t(tab ? "ui.labLetRing" : "ui.labPedal")}</h2>
  <p class="muted">{t(tab ? "ui.letRingIntro" : "ui.pedalIntro")}</p>
  <div class="grid">
    <span>{t("ui.pedalScope")}</span>
    <span class="row">
      {#each PEDAL_SCOPES as sc (sc)}
        <label><input type="radio" name="pedal-scope" checked={choice.scope === sc} disabled={!targets[sc]} onchange={() => set({ scope: sc })} /> {t(SCOPE_LABEL[sc])}</label>
      {/each}
    </span>
    <span>{t("ui.pedalRelease")}</span>
    <span class="row">
      <select value={choice.release} onchange={(e) => set({ release: e.currentTarget.value as PedalRelease })}>
        {#each PEDAL_RELEASES as r (r)}<option value={r}>{t(RELEASE_LABEL[r])}</option>{/each}
      </select>
    </span>
    <span>{t("ui.pedalKeep")}</span>
    <span class="row">
      {#each PEDAL_KEEPS as k (k)}
        <label><input type="radio" name="pedal-keep" checked={choice.keep === k} onchange={() => set({ keep: k })} /> {t(KEEP_LABEL[k])}</label>
      {/each}
    </span>
  </div>
  {#if lines.length > 1}
    <LinePicker tracks={lines} {excluded} {colors} label={t("ui.pedalLines")} help={t("ui.pedalLinesHelp")} onchange={(next) => (excluded = next)} />
  {/if}
  {#if result && result.made > 0}
    <p class="muted">{t("ui.pedalMade", { n: result.made, moved: result.moved, partial: result.partial })}</p>
    {#each chars as c (c.name)}
      <p class="muted" class:warn={c.over}>{t("ui.gateChars", { name: c.name, before: c.before, after: c.after })}{#if c.over}{` · ${t("ui.slideCharsOver", { limit: c.limit })}`}{/if}</p>
    {/each}
  {:else}
    <p class="warn">{t("ui.pedalNone")}</p>
  {/if}
  {#if s && s.faded > 0}<p class="muted">{t("ui.pedalFaded", { n: s.faded })}</p>{/if}
  {#if s && s.long + s.unwritable + s.locked > 0}
    <p class="muted">{t("ui.pedalSkipped", { long: s.long, unwritable: s.unwritable, locked: s.locked })}</p>
  {/if}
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
    width: min(560px, calc(100vw - 32px));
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
