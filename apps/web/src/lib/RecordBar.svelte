<script lang="ts">
  import { t } from "./i18n.svelte";

  /**
   * MIDI 건반 녹음 줄. 커서가 있는 마디부터 한 마디 예비박 뒤 곡을 재생하며 친 건반을 모으고,
   * 치는 동안 들어갈 모양을 롤·타브에 보이다가, 멈추면 그대로 넣는다 (실행 취소 한 번).
   * 녹음할 트랙은 고른 트랙이 든 악보 안에서 고른다 (화음은 높은 음부터 이 트랙 순서로).
   * 버튼은 눌렀을 때 초점을 가져가지 않는다 (Space로 재생·정지가 계속 먹게)
   */
  interface Props {
    /** 녹음 중이면 모은 음 수 */
    recording: number | undefined;
    /** 반복 녹음 중이면 몇 번째 바퀴인지 */
    lap?: number | undefined;
    /** 반복 구간만 녹음할 때 (실험실): 구간 이름, 반복 녹음, 구간 소리 끄기. modeFixed: 이미 있는 묶음의 방식을 따른다 */
    punch?: { readonly bars: string; readonly loop: boolean; readonly onloop: (on: boolean) => void; readonly mute: boolean; readonly onmute: (on: boolean) => void; readonly modeFixed: boolean } | undefined;
    /** 녹음을 시작할 수 있는지 (곡·고른 트랙. 사운드팩은 없어도 된다) */
    canRecord: boolean;
    /** 사운드팩이 없어 곡 소리 없이 메트로놈만 들린다 */
    silent: boolean;
    /** MIDI 건반이 연결됐는지 */
    connected: boolean;
    /** 격자 (온음표의 1/n) */
    grid: number;
    grids: readonly number[];
    ongrid: (n: number) => void;
    /** 재생 속도 (speeds의 번호). 느리게 쳐도 원래 빠르기의 자리에 들어간다 */
    speed: number;
    speeds: readonly number[];
    onspeed: (n: number) => void;
    metronome: boolean;
    onmetronome: (on: boolean) => void;
    /** 고른 트랙이 든 악보의 트랙들: 녹음할 트랙인지(armed), 잠겼는지 */
    targets: readonly { id: string; label: string; armed: boolean; locked: boolean }[];
    ontarget: (trackId: string) => void;
    /** 녹음할 트랙이 모자라면 트랙을 더할지. canAdd: 더할 수 있는 악보인지 (연주자의 마지막 악보, 한도가 남음) */
    addTracks: boolean;
    canAdd: boolean;
    onaddtracks: (on: boolean) => void;
    /** 화음이 악보 한도를 넘칠 때: 가운데 음부터 빼기 / 다음 악보로 넘기기 */
    overflow: "middle" | "spill";
    onoverflow: (overflow: "middle" | "spill") => void;
    /** 덧녹음 / 바꿔 녹음 (친 마디의 녹음할 트랙 음을 비우고 넣기) */
    mode: "overdub" | "replace";
    onmode: (mode: "overdub" | "replace") => void;
    /** 서스테인 페달: 꼬리부터 줄이기 / 끝까지 살리기 / 무시 */
    pedal: "trim" | "keep" | "ignore";
    onpedal: (pedal: "trim" | "keep" | "ignore") => void;
    /** 지금 앱이 보는 페달 상태 (밟았으면 표시한다. 밟지 않았는데 켜져 있으면 방향이 반대인 페달) */
    pedalDown: boolean;
    /** 페달 방향 뒤집기 */
    pedalInvert: boolean;
    onpedalinvert: (invert: boolean) => void;
    /** 마지막 녹음 결과 */
    result: string;
    onrecord: () => void;
    onstop: () => void;
    onconnect: () => void;
    onclose: () => void;
  }

  let { recording, lap, punch, canRecord, silent, connected, grid, grids, ongrid, speed, speeds, onspeed, metronome, onmetronome, targets, ontarget, addTracks, canAdd, onaddtracks, overflow, onoverflow, mode, onmode, pedal, onpedal, pedalDown, pedalInvert, onpedalinvert, result, onrecord, onstop, onconnect, onclose }: Props = $props();

  const gridLabel = (n: number) => (n % 3 === 0 ? t("ui.midiRecordGridTuplet", { n: (n / 3) * 2 }) : t("ui.midiRecordGridNote", { n }));
  const keep = (e: Event) => e.preventDefault();
</script>

<div class="video-bar record-bar" class:recording={recording !== undefined}>
  <strong class="title">{t("ui.labMidiRecord")}</strong>
  {#if !connected}
    <span class="muted">{t("ui.midiRecordNotConnected")}</span>
    <button class="small primary" data-guide="record.connect" onpointerdown={keep} onclick={onconnect}>{t("ui.midiKeysConnect")}</button>
  {:else if recording !== undefined}
    <span class="rec">● {lap === undefined ? t("ui.midiRecordCount", { n: recording }) : t("ui.recordTakesLap", { lap, n: recording })}</span>
    <button class="small primary" data-guide="record.stop" onpointerdown={keep} onclick={onstop}>{t("ui.midiRecordStop")}</button>
  {:else}
    <span class="muted">{punch ? t("ui.recordTakesPunch", { bars: punch.bars }) : t("ui.midiRecordHint")}</span>
    {#if silent}<span class="muted">{t("ui.midiRecordSilent")}</span>{/if}
    <button class="small primary" data-guide="record.start" disabled={!canRecord} onpointerdown={keep} onclick={onrecord}>● {t("ui.midiRecordStart")}</button>
  {/if}
  <span class="targets" data-guide="record.targets" title={t("ui.midiRecordTracksHelp")}>
    {t("ui.midiRecordTracks")}
    {#each targets as target (target.id)}
      <button
        class="small arm"
        class:on={target.armed}
        aria-pressed={target.armed}
        disabled={recording !== undefined || target.locked}
        title={target.locked ? t("ui.midiRecordTrackLocked") : undefined}
        onpointerdown={keep}
        onclick={() => ontarget(target.id)}>{target.label}</button>
    {/each}
  </span>
  <label data-guide="record.addTracks" title={canAdd ? t("ui.midiRecordAddTracksHelp") : t("ui.midiRecordCannotAdd")}>
    <input type="checkbox" checked={addTracks && canAdd} disabled={recording !== undefined || !canAdd || (overflow === "spill" && !punch)} onchange={(e) => {
        onaddtracks(e.currentTarget.checked);
        e.currentTarget.blur();
      }} />
    {t("ui.midiRecordAddTracks")}
  </label>
  <label data-guide="record.overflow" title={punch ? t("ui.recordTakesNoSpill") : t("ui.midiRecordOverflowHelp")}>
    {t("ui.midiRecordOverflow")}
    <select value={punch ? "middle" : overflow} disabled={recording !== undefined || !!punch} onchange={(e) => {
        onoverflow(e.currentTarget.value === "spill" ? "spill" : "middle");
        e.currentTarget.blur();
      }}>
      <option value="middle">{t("ui.midiRecordOverflowMiddle")}</option>
      <option value="spill">{t("ui.midiRecordOverflowSpill")}</option>
    </select>
  </label>
  {#if punch}
    <label title={t("ui.recordTakesLoopHelp")}>
      <input type="checkbox" checked={punch.loop} disabled={recording !== undefined} onchange={(e) => {
          punch.onloop(e.currentTarget.checked);
          e.currentTarget.blur();
        }} />
      {t("ui.recordTakesLoop")}
    </label>
    <label title={t("ui.recordTakesMuteHelp")}>
      <input type="checkbox" checked={punch.mute && mode === "replace"} disabled={recording !== undefined || mode !== "replace"} onchange={(e) => {
          punch.onmute(e.currentTarget.checked);
          e.currentTarget.blur();
        }} />
      {t("ui.recordTakesMute")}
    </label>
  {/if}
  <label data-guide="record.mode" title={punch?.modeFixed ? t("ui.recordTakesModeFixed") : t("ui.midiRecordModeHelp")}>
    {t("ui.midiRecordMode")}
    <select value={mode} aria-describedby="record-mode-about" disabled={recording !== undefined || punch?.modeFixed} onchange={(e) => {
        onmode(e.currentTarget.value === "replace" ? "replace" : "overdub");
        e.currentTarget.blur();
      }}>
      <option value="overdub">{t("ui.midiRecordOverdub")}</option>
      <option value="replace">{t("ui.midiRecordReplace")}</option>
    </select>
  </label>
  <!-- 태블릿은 마우스 설명을 볼 수 없어 고른 방식의 뜻을 늘 보인다 -->
  <span class="muted" id="record-mode-about">{t(mode === "replace" ? "ui.midiRecordReplaceAbout" : "ui.midiRecordOverdubAbout")}</span>
  <label data-guide="record.pedal" title={t("ui.midiRecordPedalHelp")}>
    {t("ui.midiRecordPedal")}
    <select value={pedal} disabled={recording !== undefined} onchange={(e) => {
        const v = e.currentTarget.value;
        onpedal(v === "keep" || v === "ignore" ? v : "trim");
        e.currentTarget.blur();
      }}>
      <option value="trim">{t("ui.midiRecordPedalTrim")}</option>
      <option value="keep">{t("ui.midiRecordPedalKeep")}</option>
      <option value="ignore">{t("ui.midiRecordPedalIgnore")}</option>
    </select>
  </label>
  {#if connected}
    <span class="pedal" data-guide="record.pedalState" class:on={pedalDown} title={t("ui.midiRecordPedalStateHelp")}>{pedalDown ? t("ui.midiRecordPedalDown") : t("ui.midiRecordPedalUp")}</span>
  {/if}
  <label data-guide="record.pedalInvert" title={t("ui.midiRecordPedalInvertHelp")}>
    <input type="checkbox" checked={pedalInvert} disabled={recording !== undefined} onchange={(e) => {
        onpedalinvert(e.currentTarget.checked);
        e.currentTarget.blur();
      }} />
    {t("ui.midiRecordPedalInvert")}
  </label>
  <label data-guide="record.grid" title={t("ui.midiRecordGridHelp")}>
    {t("ui.midiRecordGrid")}
    <select value={grid} disabled={recording !== undefined} onchange={(e) => {
        ongrid(Number(e.currentTarget.value));
        e.currentTarget.blur();
      }}>
      {#each grids as n (n)}<option value={n}>{gridLabel(n)}</option>{/each}
    </select>
  </label>
  <label data-guide="record.speed" title={t("ui.midiRecordSpeedHelp")}>
    {t("ui.tapSpeed")}
    <select value={speed} disabled={recording !== undefined} onchange={(e) => {
        onspeed(Number(e.currentTarget.value));
        e.currentTarget.blur();
      }}>
      {#each speeds as rate, n (n)}<option value={n}>{Math.round(rate * 100)}%</option>{/each}
    </select>
  </label>
  <label>
    <input type="checkbox" checked={metronome} disabled={recording !== undefined} onchange={(e) => {
        onmetronome(e.currentTarget.checked);
        e.currentTarget.blur();
      }} />
    {t("ui.midiRecordMetronome")}
  </label>
  {#if result}<span class="muted" data-guide="record.result">{result}</span>{/if}
  <button class="small close" onclick={onclose}>{t("ui.close")}</button>
</div>

<style>
  .targets {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  /* 녹음할 트랙: 켜면 녹음 색 */
  .arm.on {
    border-color: var(--danger);
    color: var(--danger);
    font-weight: 600;
  }
  /* 페달 상태: 밟으면 강조 */
  .pedal {
    color: var(--muted);
    font-size: var(--size-label);
  }
  .pedal.on {
    color: var(--accent-text);
    font-weight: 600;
  }
  .rec {
    color: var(--danger);
    font-variant-numeric: tabular-nums;
  }
  /* 폰: 닫기를 제목 옆으로 올리고 녹음하는 동안 설명을 접어, 아래 악보 자리를 남긴다 */
  @media (max-width: 599px) {
    .title {
      flex: 1 1 70%;
      order: -2;
    }
    .close {
      order: -1;
    }
    .recording #record-mode-about {
      display: none;
    }
  }
</style>
