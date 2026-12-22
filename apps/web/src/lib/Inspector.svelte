<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import VoiceOptions from "./VoiceOptions.svelte";
  import { applyVoicePick, showVoiceOptions, type ListenVoiceField } from "./listenVoice";
  import { cmp, eq, INSTRUMENTS, type Note, type TimeSigEvent, type Track } from "@mmlce/core";
  import { BASIC_SOUND_LABEL } from "./basicSound";
  import { instrumentName, t } from "./i18n.svelte";
  import InlineName from "./InlineName.svelte";
  import { common, lengthText, pitchText } from "./noteInfo";
  import LooseMark from "./LooseMark.svelte";
  import { barBeatCell } from "./shellLayout";

  /**
   * 새 배치(newLayout)의 오른쪽 살펴보기 칸: 고른 트랙과 고른 음.
   * 새 편집 길을 만들지 않는다. 이름·악기·사운드팩은 편집기 머리와 같은 트랙 조작을, 세기 v는 도구 줄 "고른 음 v"와
   * 같은 함수를 부른다 (손을 뗄 때 한 번, 되돌리기 한 칸). 잠긴 트랙이면 고치는 줄은 모두 막는다
   */
  interface Props {
    track: Track | undefined;
    /** "악보1 · 2" */
    place: string;
    color: string | undefined;
    instrument: string;
    instrumentLabel: string | undefined;
    pack: string | undefined;
    packLabels: readonly string[];
    polyphony: { song: number; tracks: number };
    chars: { count: number; limit: number } | undefined;
    /** 글자 수를 센 트랙 (게임 밖 길이가 있으면 옆에 표시) */
    charsTrack?: string | undefined;
    checkCount: number;
    checkLevel: "error" | "warning" | "info" | undefined;
    locked: boolean;
    /** 세기 손잡이를 쓸 수 없을 때 */
    volumeLocked?: boolean;
    notes: readonly Note[];
    /** 고른 소리 v의 [가장 작은 값, 가장 큰 값] (& 사슬 첫 음, 여러 트랙 고르기 포함). 없으면 notes에서 센다 */
    volumeRange?: readonly [number, number] | undefined;
    timeSig: readonly TimeSigEvent[];
    division: number;
    volumeMin: number;
    volumeMax: number;
    onrename: (name: string) => void;
    oninstrument: (canonical: string) => void;
    onpack: (pack: string | undefined) => void;
    /** 실험실 듣기 소리 칸 (실험실이 꺼져 있으면 없음) */
    voice?: ListenVoiceField | undefined;
    onchecks: () => void;
    onvolume: (vol: number) => void;
    /** −/+ : 고른 음마다 ±by (차이를 지킨다, 도구 줄 "고른 음 v" −/+ 와 같은 길) */
    onvolumestep?: ((by: number) => void) | undefined;
  }

  let { track, place, color, instrument, instrumentLabel, pack, packLabels, polyphony, chars, charsTrack, checkCount, checkLevel, locked, volumeLocked = false, notes, volumeRange, timeSig, division, volumeMin, volumeMax, onrename, oninstrument, onpack, voice, onchecks, onvolume, onvolumestep }: Props = $props();

  const CURRENT = "@current";
  const AUTO = "";
  const current = $derived(instrumentLabel !== undefined && instrumentLabel !== instrumentName(instrument) ? instrumentLabel : undefined);
  const packMissing = $derived(pack !== undefined && !packLabels.includes(pack));
  const showPack = $derived(packLabels.length > 1 || packMissing);
  const over = $derived(!!chars && chars.count > chars.limit);

  const first = $derived(notes.reduce<Note | undefined>((m, n) => (!m || cmp(n.start, m.start) < 0 ? n : m), undefined));
  const pitch = $derived(common(notes, (n) => n.pitch));
  const dur = $derived(common(notes, (n) => n.dur, eq));
  const vol = $derived(common(notes, (n) => n.vol));
  const samePlace = $derived(common(notes, (n) => n.start, eq));
  /** 끄는 동안 보이는 값 (손을 떼면 곡에 넣는다) */
  let dragVol = $state<number | undefined>(undefined);
  $effect(() => {
    void notes;
    dragVol = undefined;
  });
  const shownVol = $derived(dragVol ?? vol);
  /** 섞였을 때 보이는 글: "v7-v9" (범위를 모르면 "여러 값") */
  const mixedVol = $derived(volumeRange && volumeRange[0] !== volumeRange[1] ? `v${volumeRange[0]}-v${volumeRange[1]}` : t("ui.inspectorMixed"));
</script>

<div class="inspector">
  <section aria-label={t("ui.inspectorTrack")}>
    <h3>{t("ui.inspectorTrack")}</h3>
    {#if track}
      <div class="row">
        <span class="name-cell">{t("ui.inspectorName")}</span>
        <span class="value track-name" style:--track-color={color}>
          <span class="dot"></span>
          <span class="muted">{place}</span>
          {#if locked}<span class="ellipsis">{track.name}</span>{:else}<InlineName value={track.name} title={t("ui.renameHelp")} {onrename} trackId={track.id} />{/if}
        </span>
      </div>
      <label class="row">
        <span class="name-cell">{t("ui.instrument")}</span>
        <select
          class="value"
          disabled={locked}
          value={current !== undefined ? CURRENT : instrument}
          onchange={(e) => {
            const raw = e.currentTarget.value;
            // 듣기 소리 항목이면 게임 악기는 그대로 두고 듣기 소리만 바꾼다
            if (applyVoicePick(raw, voice)) e.currentTarget.value = current !== undefined ? CURRENT : instrument;
            else if (raw !== CURRENT) oninstrument(raw);
          }}
        >
          {#if current !== undefined}<option value={CURRENT}>{current}</option>
          {:else if !INSTRUMENTS.some((i) => i.id === instrument)}<option value={instrument}>{instrumentName(instrument)}</option>{/if}
          {#each INSTRUMENTS as inst (inst.id)}<option value={inst.id}>{instrumentName(inst.id)}</option>{/each}
          {#if showVoiceOptions(voice)}<VoiceOptions field={voice} />{/if}
        </select>
      </label>
      {#if showPack}
        <label class="row">
          <span class="name-cell">{t("ui.trackPack")}</span>
          <select class="value" disabled={locked} value={pack ?? AUTO} onchange={(e) => onpack(e.currentTarget.value === AUTO ? undefined : e.currentTarget.value)}>
            <option value={AUTO}>{t("ui.trackPackAuto")}</option>
            {#if packMissing && pack !== undefined}<option value={pack}>{pack} {t("ui.trackPackMissing")}</option>{/if}
            {#each packLabels as label (label)}<option value={label}>{label === BASIC_SOUND_LABEL ? t("ui.basicSoundName") : label}</option>{/each}
          </select>
        </label>
      {/if}
      <div class="row" title={t("ui.polyphonyHelp")}>
        <span class="name-cell">{t("ui.inspectorPoly")}</span>
        <span class="value digits">{t("ui.inspectorPolyValue", { song: polyphony.song, tracks: polyphony.tracks })}</span>
      </div>
      {#if chars}
        <div class="row" title={t("ui.exportCharsHelp")}>
          <span class="name-cell">{t("ui.inspectorChars")}</span>
          <span class="value digits" class:over>{chars.count} / {chars.limit}<LooseMark trackId={charsTrack} /></span>
        </div>
      {/if}
      {#if checkCount > 0}
        <div class="row">
          <span class="name-cell">{t("ui.inspectorChecks")}</span>
          <span class="value"><button class="pill {checkLevel ?? 'info'}" title={t("ui.statusChecksHelp")} onclick={onchecks}>{t("ui.statusChecks", { count: checkCount })}</button></span>
        </div>
      {/if}
      {#if locked}<p class="muted note">{t("ui.inspectorLocked")}</p>{/if}
    {/if}
  </section>

  <!-- 고른 음이 없으면 이 자리에 곡 요약이 온다 (InspectorSong) -->
  {#if notes.length > 0}
  <section aria-label={t("ui.inspectorNotes")}>
    <h3>{t("ui.inspectorNotes")}{#if notes.length > 1}<span class="muted count">{t("ui.inspectorNoteCount", { count: notes.length })}</span>{/if}</h3>
    {#if notes.length === 0 || !first}
      <p class="muted note">{t("ui.inspectorNoNotes")}</p>
    {:else}
      <div class="row">
        <span class="name-cell">{t("ui.inspectorPitch")}</span>
        <span class="value digits">{pitch === null ? t("ui.inspectorMixed") : pitchText(pitch)}</span>
      </div>
      <div class="row" title={t("ui.numBarBeatHelp")}>
        <span class="name-cell">{t("ui.inspectorPlace")}</span>
        <span class="value digits">{samePlace === null ? `${barBeatCell(timeSig, first.start, division)} …` : barBeatCell(timeSig, samePlace, division)}</span>
      </div>
      <div class="row">
        <span class="name-cell">{t("ui.inspectorLength")}</span>
        <span class="value digits">{dur === null ? t("ui.inspectorMixed") : lengthText(dur)}</span>
      </div>
      <label class="row">
        <span class="name-cell">{t("ui.inspectorVolume")}</span>
        <span class="value vol">
          <input
            type="range" use:rangeFill
            min={volumeMin}
            max={volumeMax}
            step="1"
            disabled={locked || volumeLocked}
            value={shownVol ?? Math.round((volumeMin + volumeMax) / 2)}
            aria-label={t("ui.inspectorVolume")}
            oninput={(e) => (dragVol = Number(e.currentTarget.value))}
            onchange={(e) => {
              const v = Number(e.currentTarget.value);
              dragVol = undefined;
              if (v !== vol) onvolume(v);
            }}
          />
          <span class="digits vnum">{shownVol === null ? mixedVol : `v${shownVol}`}</span>
          {#if onvolumestep}
            <span class="vstep">
              <button class="small" disabled={locked || volumeLocked} aria-label="v −" title={t("ui.volumeStepHelp")} onclick={(e) => (e.preventDefault(), onvolumestep(-1))}>−</button>
              <button class="small" disabled={locked || volumeLocked} aria-label="v +" title={t("ui.volumeStepHelp")} onclick={(e) => (e.preventDefault(), onvolumestep(1))}>+</button>
            </span>
          {/if}
        </span>
      </label>
    {/if}
  </section>
  {/if}
</div>

<style>
  .inspector {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-4);
    font-size: var(--size-body);
  }
  h3 {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    margin: 0 0 var(--space-2);
    font-size: var(--size-label);
    font-weight: 600;
    color: var(--text-secondary);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--row-dense);
  }
  /* 이름은 칸 폭의 45%까지, 넘치면 말줄임 (값은 오른쪽) */
  .name-cell {
    flex: 0 1 auto;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-secondary);
  }
  .value {
    flex: 1;
    min-width: 0;
    display: inline-flex;
    justify-content: flex-end;
    align-items: center;
    gap: var(--space-2);
    text-align: right;
  }
  select.value {
    max-width: 60%;
  }
  .digits {
    font-variant-numeric: tabular-nums;
  }
  .over {
    color: var(--danger);
    font-weight: 600;
  }
  .track-name {
    overflow: hidden;
  }
  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--track-color);
    flex: none;
  }
  .vstep {
    display: inline-flex;
    gap: 2px;
  }
  .vol input {
    flex: 1;
    min-width: 0;
  }
  .vnum {
    min-width: 3.5em;
  }
  .pill {
    min-height: 0;
    padding: 1px var(--space-3);
    border-radius: var(--radius-pill);
    font-weight: 600;
  }
  .pill.error {
    background: var(--danger);
    border-color: var(--danger);
    color: var(--panel);
  }
  .pill.warning {
    border-color: color-mix(in srgb, var(--ev-marker) 80%, var(--panel));
    background: color-mix(in srgb, var(--ev-marker) 26%, var(--panel));
  }
  .note {
    margin: 0;
  }
  .count {
    font-weight: 400;
  }
</style>
