<script lang="ts" module>
  import type { OctaveOptions, VoiceFixOptions, VoiceShiftOptions } from "@mmlce/mml";

  /** 고치기 계획에서 고르는 것 (잠근 트랙과 실제 악기는 부르는 쪽이 넣는다) */
  export type VoiceFixChoice = Omit<VoiceFixOptions, "locked" | "canonicalOf"> & { readonly near: boolean };
  /** 주선율 먼저 시작에서 고르는 것 */
  export type VoiceShiftChoice = Omit<VoiceShiftOptions, "locked" | "canonicalOf">;
  export interface VoiceShiftPick {
    readonly plan: VoiceShiftPlan;
    readonly choice: VoiceShiftChoice;
  }
  /** 한 옥타브 옮기기를 세고 옮길 때 함께 쓰는 것 (잠근 트랙과 실제 악기는 부르는 쪽이 넣는다) */
  export type OctavePick = Pick<OctaveOptions, "within" | "melody">;
  /** 고치는 정도: 0 표시만(마커), 1 넘친 자리만, 2 한 자리 비우기 */
  export type VoiceFixStep = 0 | 1 | 2;
</script>

<script lang="ts">
  import { barBeatAt, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { barSpans, basisKey, guessMelody, octaveShifts, scopeTest, voiceSpot, type OctaveShift, type VoiceFixPlan, type VoiceFixWay, type VoiceNote, type VoicePlace, type VoiceShiftPlan, type VoiceShiftUnit, type VoiceSpotChoice } from "@mmlce/mml";
  import type { MessageKey } from "@mmlce/i18n";
  import { untrack } from "svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import { pitchText } from "./noteInfo";
  import BarTargetRow, { barTarget, initialBarMode, type BarMode } from "./BarTargetRow.svelte";
  import PlanFaults from "./PlanFaults.svelte";
  import LinePicker from "./LinePicker.svelte";
  import VoiceFixMore from "./VoiceFixMore.svelte";
  import VoiceShiftSection from "./VoiceShiftSection.svelte";
  import { moreOptions, VOICE_FIX_MORE } from "./voiceFixOptions";
  import type { VoiceEdits } from "./voiceMarks";

  /**
   * 연주 누락음 고치기 창. 게임에서 소리가 넘쳐 음이 빠질 자리를 보이고, 고른 정도와 방식에 따라 그 자리에 마커만 넣거나 반주 음을 줄이고 뺀다
   * (자리는 @mmlce/mml voice-limit.ts, 고치는 순서는 voice-fix.ts 한 곳). 한 옥타브 옮기기는 세어 보이기만 하고 사용자가 정한다. 모두 또는 자리 하나씩 고치고, 고칠 때마다 실행 취소 한 칸이다.
   * 기준은 실측 전(pending voiceLimit)이라 그 안내를 함께 보인다. 곡을 볼 수 있게 화면을 막지 않는 창으로 띄운다.
   * 계획은 글자 수까지 세어 큰 곡에서 0.3초쯤 걸리므로, 곡이 바뀐 뒤 잠깐 쉬었을 때 센다
   */
  interface Props {
    song: Song;
    profile: GameProfile;
    /** 지금 곡의 자리 (곡 검사와 같은 계산) */
    places: readonly VoicePlace[];
    /** 잠근 트랙 (바뀌면 다시 센다) */
    locked: ReadonlySet<string>;
    /** 곡 검사와 같은 실제 악기 */
    canonicalOf: NonNullable<OctaveOptions["canonicalOf"]>;
    colors?: ReadonlyMap<string, string> | undefined;
    /** 반복 구간이 걸친 마디, 마디선에 안 맞는 반복 구간 표시와 그 구간 */
    loopBars?: readonly [number, number] | undefined;
    loopRange?: string | undefined;
    loopSpan?: readonly [Rat, Rat] | undefined;
    plan: (song: Song, choice: VoiceFixChoice) => VoiceFixPlan;
    ongo: (place: VoicePlace) => void;
    /** 자리 앞뒤를 게임에서 나는 대로 듣기 */
    onlisten: (target: Song, place: VoicePlace) => void;
    /** 고치기. mark면 남은 자리에 마커를 함께 넣고, shift가 있으면 고친 곡에서 주선율도 민다. 적용했으면 true */
    onapply: (plan: VoiceFixPlan, choice: VoiceFixChoice, mark: boolean, shift?: VoiceShiftPick) => boolean;
    /** 주선율 먼저 시작 (틱밀기) 계획과 그것만 적용 */
    shift: (song: Song, choice: VoiceShiftChoice) => VoiceShiftPlan;
    onshift: (shift: VoiceShiftPick) => boolean;
    /** 트랙 하나를 옥타브만큼 옮긴 곡 (들어 보기) */
    octave: (song: Song, shift: OctaveShift, options: OctavePick) => Song;
    onoctave: (shift: OctaveShift, options: OctavePick) => boolean;
    /** 뺄 음과 끝을 줄일 음을 세 보기에 보인다 (창이 닫히면 undefined) */
    onpreview: (edits: VoiceEdits | undefined) => void;
    /** 자리마다 마커를 넣는다 (음은 그대로). 전에 넣은 표시 마커는 바꾼다. 빈 목록이면 지운다 */
    onmark: (places: readonly VoicePlace[]) => void;
    onclose: () => void;
  }

  let { song, profile, places, locked, canonicalOf, colors, loopBars, loopRange, loopSpan, plan, ongo, onlisten, onapply, shift, onshift, octave, onoctave, onpreview, onmark, onclose }: Props = $props();

  const PLAN_DELAY_MS = 200;
  const SHOWN = 40;
  /** 한 옥타브 옮기기는 많이 줄어드는 트랙부터 이만큼만 */
  const OCTAVES = 3;
  const STEPS = [0, 1, 2] as const;
  const WAYS = ["less", "safe"] as const;
  const SPOTS = ["support", "leave", "other"] as const;
  let step = $state<VoiceFixStep>(1);
  let way = $state<VoiceFixWay>("less");
  const near = $derived(step === 2);
  /** 표시만 할 때 아슬아슬한 자리에도 마커를 넣는다 */
  let markNear = $state(true);
  let showAll = $state(false);

  // 고치고 나면 겹친 음이 줄어 짐작이 달라지므로, 창을 열 때 한 번 짐작하고 그 뒤로는 고른 것을 지킨다
  const guess = () => new Set([guessMelody(song, profile, { canonicalOf })].filter((id) => id !== undefined));
  let melody = $state.raw<ReadonlySet<string>>(guess());
  let more = $state.raw(VOICE_FIX_MORE);
  // 다른 곡을 열면 다시 짐작한다
  $effect(() => {
    const here = new Set(song.tracks.map((tr) => tr.id));
    if (melody.size > 0 && ![...melody].some((id) => here.has(id))) {
      melody = guess();
      more = { ...more, support: new Set() };
    }
  });
  let distribute = $state(false);
  let markLeft = $state(true);
  /** 보강 선율을 빼야 하는 자리에서 따로 고른 것 (voiceSpot이 열쇠) */
  let spots = $state.raw<ReadonlyMap<string, VoiceSpotChoice>>(new Map());

  // 창을 열 때의 반복 구간으로 처음 칸을 고른다
  // svelte-ignore state_referenced_locally
  let barMode = $state<BarMode>(initialBarMode(loopBars, loopRange));
  let barText = $state("");
  /** 고른 마디 구간. 곡 전체면 undefined, 적은 마디를 읽을 수 없으면 null */
  const spans = $derived.by((): readonly (readonly [Rat, Rat])[] | undefined | null => {
    const target = barTarget(barMode, barText);
    if (!target) return null;
    if (target.kind === "all") return undefined;
    if (target.kind === "loop") return loopSpan ? [loopSpan] : null;
    if (target.kind === "loopBars") return loopBars ? barSpans(song, [loopBars]) : null;
    return barSpans(song, target.bars);
  });
  const scope = $derived(spans ? { spans } : undefined);
  const within = $derived(scopeTest(scope));

  /** 고른 것. 범위는 함수라 견줄 수 없으므로 따로(scope) 견준다 */
  const picks = $derived({ near, way, melody, ...moreOptions(more), distribute, spots });
  const choice = $derived<VoiceFixChoice>({ ...picks, ...(within ? { within } : {}) });

  /**
   * 이 창에서 늦게 도는 계산은 모두 이 열쇠로 "지금 것인가"를 본다. 곡, 게임 규칙, 잠금, 사운드팩에 따라 달라지는 실제 악기, 범위, 고른 것 가운데
   * 하나라도 바뀌면 다른 글이 되어, 전에 센 계획은 쓰지 않고 다시 센다. 계산마다 견줄 것을 따로 적지 않는다
   */
  const keyOf = (of: Song, picked: object) => basisKey({ song: of, profile, canonicalOf, locked, scope, choice: picked });
  let planned = $state.raw<{ readonly key: string; readonly plan: VoiceFixPlan } | undefined>(undefined);
  const fixKey = $derived(step === 0 || spans === null ? undefined : keyOf(song, picks));
  $effect(() => {
    const key = fixKey;
    if (key === undefined) return;
    const now = untrack(() => ({ song, choice }));
    const timer = setTimeout(() => (planned = { key, plan: plan(now.song, now.choice) }), PLAN_DELAY_MS);
    return () => clearTimeout(timer);
  });
  /** 지금 곡과 지금 고른 것으로 센 계획 (세는 중이면 없음) */
  const current = $derived(fixKey !== undefined && planned?.key === fixKey ? planned.plan : undefined);
  const changed = $derived(current ? current.removed.length + current.cut.length : 0);

  // 주선율 먼저 시작: 고친 뒤의 곡에서 센다 (표시만이면 지금 곡에서). 마디를 정했으면 트랙 전체는 밀 수 없다
  let shiftOn = $state(false);
  let shiftUnit = $state<VoiceShiftUnit>("phrase");
  const shiftBase = $derived(spans === null ? undefined : step === 0 ? song : current?.after);
  const shiftPicks = $derived({ unit: within ? ("phrase" as const) : shiftUnit, melody, support: more.support, near });
  let shifting = $state.raw<{ readonly key: string; readonly pick: VoiceShiftPick } | undefined>(undefined);
  const shiftKey = $derived(shiftOn && shiftBase && melody.size > 0 ? keyOf(shiftBase, shiftPicks) : undefined);
  $effect(() => {
    const key = shiftKey;
    if (key === undefined) return;
    const { base, choice } = untrack((): { base: Song; choice: VoiceShiftChoice } => ({ base: shiftBase!, choice: { ...shiftPicks, ...(within ? { within } : {}) } }));
    const timer = setTimeout(() => (shifting = { key, pick: { plan: shift(base, choice), choice } }), PLAN_DELAY_MS);
    return () => clearTimeout(timer);
  });
  const moved = $derived(shiftKey !== undefined && shifting?.key === shiftKey ? shifting.pick : undefined);
  const movedCount = $derived(moved?.plan.shifts.reduce((n, s) => n + s.noteIds.length, 0) ?? 0);
  /** 주선율 먼저 시작을 켰는데 아직 세는 중이면 고치기 버튼을 누를 수 없다 (빼고 고치지 않게) */
  const shiftPending = $derived(shiftOn && melody.size > 0 && !moved);

  const edits = $derived<VoiceEdits | undefined>(
    changed + movedCount > 0
      ? {
          remove: new Set(current?.removed.flatMap((n) => n.noteIds)),
          cut: new Map(current?.cut.flatMap((c) => c.noteIds.map((id) => [id, c.end.n / c.end.d] as const))),
          early: new Map(moved?.plan.shifts.flatMap((s) => s.heads.map((id) => [id, s.ms] as const))),
        }
      : undefined,
  );
  $effect(() => {
    onpreview(edits);
  });
  $effect(() => () => onpreview(undefined));

  /** 트랙을 한 옥타브 옮기면 줄어드는 것. 트랙마다 다시 세므로 펼쳤을 때만 센다 (고르는 것이 바뀌어도 곡과 주선율, 범위가 그대로면 다시 세지 않는다) */
  let octaveOpen = $state(false);
  let octaves = $state.raw<{ readonly key: string; readonly list: readonly OctaveShift[] } | undefined>(undefined);
  const octavePick = $derived<OctavePick>({ melody, ...(within ? { within } : {}) });
  const octaveKey = $derived(octaveOpen && spans !== null && places.length > 0 ? keyOf(song, { melody }) : undefined);
  $effect(() => {
    const key = octaveKey;
    if (key === undefined) return;
    const now = untrack(() => ({ song, profile, options: { ...octavePick, canonicalOf, locked } }));
    const timer = setTimeout(() => (octaves = { key, list: octaveShifts(now.song, now.profile, now.options) }), PLAN_DELAY_MS * 2);
    return () => clearTimeout(timer);
  });
  const shifts = $derived(octaveKey !== undefined && octaves?.key === octaveKey ? octaves.list.slice(0, OCTAVES) : undefined);

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.show();
  });

  const names = $derived(new Map(song.tracks.map((tr) => [tr.id, tr.name])));
  const noteText = (n: VoiceNote) => `${names.get(n.trackId) ?? ""} ${pitchText(n.pitch)} v${n.vol}`;
  const listText = (notes: readonly VoiceNote[]) => notes.map(noteText).join(", ");

  const dropCount = $derived(places.filter((p) => p.level === "drop").length);
  /** 고른 정도와 방식, 범위가 다루는 자리 */
  const targets = $derived(
    spans === null ? [] : (current?.targets ?? places.filter((p) => (p.level === "drop" || near || (step === 0 && markNear)) && (!within || within("", p.at)))),
  );
  const marked = $derived(song.markers.filter((m) => m.check).length);
  const markCount = $derived(new Set(targets.map((p) => `${p.at.n}/${p.at.d}`)).size);
  const rows = $derived(
    targets.map((p) => {
      const { bar, beat } = barBeatAt(song.timeSig, p.at);
      // 이 자리의 뺄 음: 자리를 차지한 음과 빠질 음 가운데 계획이 빼는 음
      const here = new Set([...p.held, ...p.notes].map((n) => n.noteId));
      const spot = voiceSpot(p);
      const remove = current?.removed.filter((n) => here.has(n.noteId) || n.spot === spot) ?? [];
      const cut = current?.cut.filter((n) => here.has(n.noteId) || n.spot === spot) ?? [];
      // 보강 선율을 빼야 풀리는 자리(또는 이미 따로 고른 자리)에서는 무엇을 할지 고른다
      const asked = remove.find((n) => n.why === "support")?.spot ?? (spots.has(spot) ? spot : undefined);
      return { place: p, remove, cut, asked, where: t("ui.checkPlace", { bar, beat: Number.isInteger(beat) ? beat : beat.toFixed(2) }) };
    }),
  );

  /** 직접 고치는 방법 */
  const HAND = ["ui.voiceWhyHandPair", "ui.voiceWhyHandEnd", "ui.voiceWhyHandDrop", "ui.voiceWhyHandMove"] as const;
  const SKIPS = ["locked", "made", "limit"] as const;
  const skippedText = $derived(
    current
      ? SKIPS.filter((k) => current.skipped[k] > 0)
          .map((k) => t(`ui.songFixSkip_${k}` as MessageKey, { n: current.skipped[k] }))
          .join(" · ")
      : "",
  );
  const left = $derived(current?.open.length ?? 0);
  const KINDS = ["pair", "chord", "support", "bass"] as const;
  const countText = $derived(
    current
      ? [
          ...(current.cut.length > 0 ? [t("ui.voiceFixCount_cut", { n: current.cut.length })] : []),
          ...KINDS.flatMap((why) => {
            const n = current.removed.filter((x) => x.why === why).length;
            return n > 0 ? [t(`ui.voiceFixCount_${why}` as MessageKey, { n })] : [];
          }),
        ].join(" · ")
      : "",
  );

  const onlyOf = (p: VoicePlace): VoiceFixChoice => ({ ...choice, only: new Set([p.key]) });
  function fixOne(p: VoicePlace) {
    const one = onlyOf(p);
    onapply(plan(song, one), one, false);
  }
  function setSpot(spot: string, what: (typeof SPOTS)[number]) {
    const next = new Map(spots);
    if (what === "support") next.delete(spot);
    else next.set(spot, what);
    spots = next;
  }
  function listenOctave(shift: OctaveShift, moved: boolean) {
    const first = places.find((p) => p.level === "drop" && (!within || within("", p.at))) ?? places[0];
    if (first) onlisten(moved ? octave(song, shift, octavePick) : song, first);
  }
  function moveOctave(shift: OctaveShift) {
    // 옮긴 트랙은 주선율과 높이가 달라져 겹친 음으로 잡히지 않는다. 보강 선율로 골라 둬야 계속 마지막에 뺀다
    if (onoctave(shift, octavePick)) more = { ...more, support: new Set([...more.support, shift.trackId]) };
  }
  const companyText = (shift: OctaveShift) => shift.company.map((c) => t("ui.voiceOctaveCompanyItem", { name: names.get(c.trackId) ?? "", n: c.notes })).join(", ");
  const lines = $derived(song.tracks.map((tr) => ({ id: tr.id, name: tr.name, color: tr.color })));
  const excludedFrom = (picked: ReadonlySet<string>) => new Set(song.tracks.filter((tr) => !picked.has(tr.id)).map((tr) => tr.id));
  const pickedFrom = (excluded: ReadonlySet<string>) => new Set(song.tracks.filter((tr) => !excluded.has(tr.id)).map((tr) => tr.id));
  function listen(p: VoicePlace, fixed: boolean) {
    onlisten(fixed ? plan(song, onlyOf(p)).after : song, p);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      dialog.close();
    }
  }
  const seconds = (ms: number) => Number((ms / 1000).toFixed(2));
  const rule = $derived(profile.voiceLimit);
  const numbers = $derived({ voices: rule?.voices ?? 0, hold: seconds(rule?.holdMs ?? 0), clear: seconds(rule?.clearMs ?? 0), left: rule ? rule.voices - rule.spare : 0 });
  const pendingHelp = $derived(t("ui.fastRunPendingHelp", numbers));
</script>

<dialog bind:this={dialog} {onclose} {onkeydown} aria-labelledby="voice-fix-title">
  <h2 id="voice-fix-title">{t("ui.fastRunFix")} <span class="pending" title={pendingHelp}>{t("ui.pendingTag")}</span></h2>
  {#if !rule || places.length === 0}
    <p>{t("ui.voiceFixNone")}</p>
  {:else}
    <p><strong>{t("ui.voiceFixSummary", { drop: dropCount, near: places.length - dropCount })}</strong></p>
    <p class="muted">{t("ui.voiceWhy", numbers)}</p>
    <details>
      <summary>{t("ui.voiceWhyMore")}</summary>
      <p class="fine">{t("ui.voiceWhyNear", numbers)}</p>
      <p class="fine">{t("ui.voiceWhyHand")}</p>
      <ul class="hand fine">
        {#each HAND as key (key)}<li>{t(key, numbers)}</li>{/each}
      </ul>
      <p class="muted fine">{pendingHelp}</p>
    </details>
    <div class="steps">
      <span id="voice-fix-step">{t("ui.voiceFixStep")}</span>
      <span class="seg" role="group" aria-labelledby="voice-fix-step">
        {#each STEPS as k (k)}
          <button class:on={step === k} aria-pressed={step === k} onclick={() => (step = k)}>{t(`ui.voiceFixStep${k}` as MessageKey)}</button>
        {/each}
      </span>
    </div>
    <p class="muted fine">{t(`ui.voiceFixStep${step}Help` as MessageKey, numbers)}</p>
    {#if step === 0}
      <label class="choice"><input type="checkbox" bind:checked={markNear} /> {t("ui.voiceMarkNear")}</label>
    {:else}
      <div class="steps">
        <span id="voice-fix-way">{t("ui.voiceFixWay")}</span>
        <span class="seg" role="group" aria-labelledby="voice-fix-way">
          {#each WAYS as k (k)}
            <button class:on={way === k} aria-pressed={way === k} disabled={melody.size === 0} onclick={() => (way = k)}>{t(`ui.voiceFixWay_${k}` as MessageKey)}</button>
          {/each}
        </span>
      </div>
      <p class="muted fine">{melody.size === 0 ? t("ui.voiceFixNoMelody") : t(`ui.voiceFixWay_${way}Help` as MessageKey)}</p>
    {/if}
    <div class="result" aria-live="polite">
      {#if step === 0}
        <!-- 표시만: 고친 결과가 없다 -->
      {:else if spans === null}
        <p class="msg-error">{t("ui.songFixBadBars")}</p>
      {:else if !current}
        <p class="muted">{t("ui.voiceFixCounting")}</p>
      {:else}
        <PlanFaults faults={current.faults} />
        {#if countText}<p><strong>{countText}</strong></p>{/if}
        {#if changed > 0}<p>{t("ui.voiceFixPlan", { left, before: current.chars.before.toLocaleString(), after: current.chars.after.toLocaleString() })}</p>{/if}
        {#if changed > 0 && current.evenness}
          {@const e = current.evenness}
          <p class="muted fine" title={t("ui.voiceFixEvenHelp")}>{t("ui.voiceFixEven", { before: e.before.doubled, after: e.after.doubled, from: e.before.switches, to: e.after.switches })}</p>
        {/if}
        {#if current.moved > 0}<p class="muted fine">{t("ui.voiceFixMoved", { n: current.moved })}</p>{/if}
        {#if skippedText}<p class="muted fine">{t("ui.songFixSkipped", { list: skippedText })}</p>{/if}
        {#if left > 0}<p class="muted fine">{t("ui.voiceFixOther")}</p>{/if}
      {/if}
    </div>
    {#if step !== 0 || shiftOn}
      <LinePicker tracks={lines} excluded={excludedFrom(melody)} {colors} label={t("ui.voiceFixMelody")} help={t("ui.voiceFixMelodyHelp")} onchange={(x) => (melody = pickedFrom(x))} />
    {/if}
    <BarTargetRow name="voice-fix-bars" {loopBars} {loopRange} bind:mode={barMode} bind:text={barText} />
    {#if step !== 0}
      <VoiceFixMore tracks={lines} {melody} {colors} {more} onchange={(x) => (more = x)}>
        <label class="choice"><input type="checkbox" bind:checked={distribute} /> {t("ui.voiceFixDistribute")}</label>
      </VoiceFixMore>
    {/if}
    {#if spans !== null}
      <VoiceShiftSection {song} bind:on={shiftOn} bind:unit={() => shiftPicks.unit, (u) => (shiftUnit = u)} ranged={within !== undefined} noMelody={melody.size === 0} plan={moved?.plan} onapply={step === 0 ? () => moved && onshift(moved) : undefined} {ongo} {onlisten} />
      <details bind:open={octaveOpen}>
        <summary>{t("ui.voiceOctave")}</summary>
        <p class="muted fine">{t("ui.voiceOctaveHelp")}</p>
        {#if !shifts || shifts.length === 0}<p class="muted">{t(shifts ? "ui.voiceOctaveNone" : "ui.voiceFixCounting")}</p>{/if}
        <ul class="octaves">
          {#each shifts ?? [] as o (o.trackId)}
            <li>
              <span class="where">{t(o.semitones < 0 ? "ui.voiceOctaveDown" : "ui.voiceOctaveUp", { name: names.get(o.trackId) ?? "" })}</span>
              <span class="line">{t("ui.voiceOctaveCount", { from: o.drops.before, to: o.drops.after, nearFrom: o.near.before, nearTo: o.near.after })}</span>
              {#if o.company.length > 0}<span class="line fine">{t("ui.voiceOctaveCompany", { list: companyText(o) })}</span>{/if}
              {#if o.outside > 0}<span class="line fine">{t("ui.voiceOctaveOutside", { n: o.outside })}</span>{/if}
              {#if o.added > 0}<span class="line fine">{t("ui.voiceOctaveAdded", { n: o.added })}</span>{/if}
              <span class="buttons">
                <span class="listen" role="group" aria-label={t("ui.voiceFixListen")} title={t("ui.voiceFixListenHelp")}>
                  {t("ui.voiceFixListen")}
                  <button class="small" onclick={() => listenOctave(o, false)}>{t("ui.voiceFixBefore")}</button>
                  <button class="small" onclick={() => listenOctave(o, true)}>{t("ui.voiceOctaveAfter")}</button>
                </span>
                <button class="small" onclick={() => moveOctave(o)}>{t("ui.voiceOctaveMove")}</button>
              </span>
            </li>
          {/each}
        </ul>
      </details>
    {/if}
    <ul>
      {#each showAll ? rows : rows.slice(0, SHOWN) as row (row.place.key)}
        {@const p = row.place}
        <li>
          <span class="where">{row.where}</span>
          <span>{instrumentName(p.instrument)} {pitchText(p.zone.low)}–{pitchText(p.zone.high)}</span>
          {#if p.level === "near"}<span class="pending" title={t("ui.voiceFixNearHelp", numbers)}>{t("ui.voiceFixNearTag")}</span>{/if}
          <span class="line">{p.certain ? t(p.level === "drop" ? "ui.voiceFixDrops" : "ui.voiceFixNearDrops", { list: listText(p.notes) }) : t(p.level === "drop" ? "ui.voiceFixOneOf" : "ui.voiceFixNearOneOf", { n: p.count, list: listText(p.notes) })}</span>
          {#if current}
            {#if row.remove.length > 0}<span class="line">{t("ui.voiceFixRemove", { list: listText(row.remove) })}</span>{/if}
            {#if row.cut.length > 0}<span class="line">{t("ui.voiceFixCut", { list: listText(row.cut) })}</span>{/if}
            {#if row.remove.length + row.cut.length === 0}<span class="line muted">{t("ui.voiceFixNoPair")}</span>{/if}
          {/if}
          {#if row.asked}
            {@const spot = row.asked}
            {@const now = spots.get(spot) ?? "support"}
            <span class="buttons" title={t("ui.voiceSpotHelp")}>
              <span>{t("ui.voiceSpot")}</span>
              <span class="seg" role="group" aria-label={t("ui.voiceSpot")}>
                {#each SPOTS as k (k)}
                  <button class="small" class:on={now === k} aria-pressed={now === k} onclick={() => setSpot(spot, k)}>{t(`ui.voiceSpot_${k}` as MessageKey)}</button>
                {/each}
              </span>
            </span>
          {/if}
          <span class="buttons">
            <button class="small" onclick={() => ongo(p)}>{t("ui.offgridGo")}</button>
            <span class="listen" role="group" aria-label={t("ui.voiceFixListen")} title={t("ui.voiceFixListenHelp")}>
              {#if step === 0}
                <button class="small" onclick={() => listen(p, false)}>{t("ui.voiceFixListen")}</button>
              {:else}
                {t("ui.voiceFixListen")}
                <button class="small" onclick={() => listen(p, false)}>{t("ui.voiceFixBefore")}</button>
                <button class="small" disabled={row.remove.length + row.cut.length === 0} onclick={() => listen(p, true)}>{t("ui.voiceFixAfter")}</button>
              {/if}
            </span>
            {#if step !== 0}<button class="small" disabled={row.remove.length + row.cut.length === 0} onclick={() => fixOne(p)}>{t("ui.voiceFixThis")}</button>{/if}
          </span>
        </li>
      {/each}
    </ul>
    {#if rows.length > SHOWN && !showAll}<button class="small" onclick={() => (showAll = true)}>{t("ui.checkMore", { count: rows.length - SHOWN })}</button>{/if}
  {/if}
  <div class="actions">
    {#if marked > 0}<button onclick={() => onmark([])}>{t("ui.voiceMarkClear", { n: marked })}</button>{/if}
    <span class="spacer"></span>
    {#if step !== 0 && left > 0}<label class="choice mark"><input type="checkbox" bind:checked={markLeft} /> {t("ui.voiceFixMarkLeft")}</label>{/if}
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    {#if step === 0}
      <button class="primary" disabled={targets.length === 0} onclick={() => onmark(targets)}>{t("ui.voiceMarkApply", { n: markCount })}</button>
    {:else}
      <button class="primary" disabled={changed + movedCount === 0 || shiftPending || !!current?.faults || !!moved?.plan.faults} onclick={() => current && onapply(current, choice, markLeft && left > 0, movedCount > 0 ? moved : undefined)}>{t("ui.voiceFixApply", { n: changed + movedCount })}</button>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    position: fixed;
    inset: auto 16px 16px auto;
    margin: 0;
    z-index: 50;
    width: min(620px, calc(100vw - 32px));
    max-height: min(70vh, 640px);
    overflow: auto;
  }
  h2 {
    margin: 0 0 6px;
  }
  p {
    margin: 4px 0;
  }
  .fine {
    font-size: var(--size-label);
  }
  .pending {
    margin-left: 6px;
    padding: 0 5px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    font-size: var(--size-label);
    font-weight: normal;
    color: var(--muted);
    cursor: help;
  }
  ul {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    padding: 6px 0;
    border-top: 1px solid var(--line);
  }
  .hand {
    list-style: disc;
    margin: 0;
    padding-left: 1.4em;
  }
  .hand li {
    display: list-item;
    padding: 1px 0;
    border: 0;
  }
  details {
    margin: 4px 0;
  }
  summary {
    cursor: pointer;
  }
  .steps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    margin-top: 8px;
  }
  .where {
    min-width: 7em;
    font-weight: 600;
  }
  .line {
    flex-basis: 100%;
  }
  .buttons,
  .listen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .buttons {
    flex-basis: 100%;
    gap: 4px 12px;
  }
  .spacer {
    flex: 1;
  }
  /* 옵션과 목록이 길어도 고치기 버튼이 늘 보이게 */
  .actions {
    position: sticky;
    bottom: calc(-1 * var(--dialog-pad, 16px));
    padding: 8px 0;
    background: var(--panel);
    flex-wrap: wrap;
  }
  .actions .mark {
    margin: 0;
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 6px 0 0;
  }
</style>
