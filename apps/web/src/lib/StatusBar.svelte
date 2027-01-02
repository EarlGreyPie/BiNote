<script lang="ts" module>
  /** 상태줄 위로 펼쳐지는 패널 */
  export type StatusPanel = "checks" | "help" | "sound" | "drive";
</script>

<script lang="ts">
  import { flushSync, untrack, type Snippet } from "svelte";
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { levelIcon } from "./levelClass";
  import LooseMark from "./LooseMark.svelte";
  import { looseView } from "./looseView.svelte";
  import { offPenMode, penInputOn, penMode } from "./penMode.svelte";

  /** 맨 아래 상태줄: 고른 트랙 · 동시발음 · 글자 수 · 검사 · 사운드팩 · 도움말. 패널은 줄 위로 펼친다 */
  interface Props {
    /** "악보1 · 1 멜로디" (없으면 "-") */
    track: string;
    /** "동시발음 3 · 곡 최대 7 / 트랙 7" */
    polyphony: string;
    chars: { count: number; limit: number } | undefined;
    /** 글자 수를 센 트랙 (게임 밖 길이가 있으면 옆에 표시) */
    charsTrack?: string | undefined;
    /** MML 편집기 글 커서 자리 "마디:박" (편집기에서 커서를 옮긴 뒤에만) */
    textCursor?: string | undefined;
    /** 타브에서 칠 수 없는 음 수 (0이면 숨김) */
    unplayable: number;
    /** 칠 수 없는 음 단추를 눌렀다: 다음 칠 수 없는 음으로 */
    onunplayable?: () => void;
    /** 연주 시각이 있는 음 수 (실험실 beatGrid, 0이면 숨김). 세 보기 모두 같은 글 */
    played?: number;
    checkCount: number;
    /** 곡 검사 중 가장 무거운 단계. 검사 단추 색을 정한다 (오류: 빨간 바탕, 주의: 노란 바탕, 알림: 테두리만) */
    checkLevel?: "error" | "warning" | "info" | undefined;
    packCount: number;
    /** 기본 소리를 올렸는지 (게임 소리와 다름을 상태줄에도 보인다) */
    basicOn?: boolean;
    /** 트랙별 볼륨이 소리를 바꾸고 있으면 그 배지 글 (게임 소리와 다름). 누르면 트랙별 볼륨 패널 */
    listen?: string | undefined;
    onlisten?: (() => void) | undefined;
    /** 듣기 소리를 쓰는 트랙이 있으면 그 배지 글 (게임 소리와 다름). 누르면 onlisten과 같은 곳 (게임처럼 듣기 단추가 있는 곳) */
    voice?: string | undefined;
    /** 외부 MIDI로 보내는 트랙이 있으면 그 표시 (실험실 midiOut). alert: 장치가 연결되지 않아 게임 악기 소리로 들린다 */
    midi?: { readonly text: string; readonly alert: boolean } | undefined;
    onmidi?: (() => void) | undefined;
    instrumentCount: number;
    /** 잠깐 보여 주는 한 줄 (글자 수 줄이기 결과 등) */
    flash: string;
    /** 자동 보존이 안 되고 있으면 그 안내 (마우스를 올리면 보인다). 없으면 배지를 숨긴다 */
    unsaved?: string | undefined;
    /** "보존 안 됨" 옆 [다시 시도]·[.mme로 저장] */
    onretrysave?: (() => void) | undefined;
    onsaveproject?: (() => void) | undefined;
    panel: StatusPanel | undefined;
    onpanel: (panel: StatusPanel | undefined) => void;
    onpacks: () => void;
    /** 소리가 하나도 없을 때 알약을 누르면 펼치는 두 줄 (기본 소리 받기 / 사운드팩 더하기). 없으면 설정 창(onpacks) */
    sound?: Snippet | undefined;
    /** 기본 소리를 받는 중이면 알약에 그 글을 보인다 */
    soundBusy?: string | undefined;
    messages?: Snippet | undefined;
    /** 피아노롤에서 고른 음 정보 (고른 음이 있을 때만) */
    /** 고른 범위 글 ("고른 음 124개 · 지금 트랙" 등, lib/selectScope.ts). 고른 음이 없으면 없음 */
    scope?: string | undefined;
    selection?: Snippet | undefined;
    checks?: Snippet | undefined;
    help?: Snippet | undefined;
    /** 드라이브 자동 이어 쓰기 상태 글 (이어진 곡이 아니면 없음). alert: 할 일이 있다 */
    drive?: { readonly text: string; readonly alert: boolean } | undefined;
    drivePanel?: Snippet | undefined;
  }

  let { track, polyphony, chars, charsTrack, textCursor, unplayable, onunplayable, played = 0, checkCount, checkLevel, packCount, basicOn = false, listen, onlisten, voice, midi, onmidi, instrumentCount, flash, unsaved, onretrysave, onsaveproject, panel, onpanel, onpacks, sound, soundBusy, messages, scope, selection, checks, help, drive, drivePanel }: Props = $props();

  const over = $derived(!!chars && chars.count > chars.limit);

  /** 알림 한 줄이 상태줄에서 잘리는지. 잘리면 상태줄 위에 따로 한 줄로 보인다 */
  let flashEl = $state<HTMLElement | undefined>(undefined);
  let flashLifted = $state(false);
  let footer: HTMLElement;
  /** 상태줄 위 패널 높이. 토스트가 패널의 버튼을 가리지 않게 그 위에 뜬다 (ToastHost) */
  let panelsHeight = $state(0);
  $effect(() => {
    document.documentElement.style.setProperty("--status-panels-h", `${panelsHeight}px`);
  });
  $effect(() => {
    void flash;
    // 새 알림마다 먼저 상태줄 안에 놓아 보고 잰다 (화면에 그리기 전이라 깜박이지 않는다)
    untrack(() => {
      flashLifted = false;
      flushSync();
      if (!flashEl) return;
      flashLifted = flashEl.scrollWidth > flashEl.clientWidth + 1 || footer.scrollWidth > footer.clientWidth + 1;
    });
  });

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && panel) {
      onpanel(undefined);
      e.stopPropagation();
    }
  }

  function toggle(p: StatusPanel) {
    onpanel(panel === p ? undefined : p);
  }
</script>

<svelte:window {onkeydown} />

<footer class="statusbar" bind:this={footer}>
  <div class="status-panels" bind:offsetHeight={panelsHeight}>
    {#if messages}<div class="status-panel messages">{@render messages()}</div>{/if}
    {#if panel === "checks" && checks}<div class="status-panel checks-panel">{@render checks()}</div>{/if}
    {#if panel === "sound" && sound}<div class="status-panel sound-panel">{@render sound()}</div>{/if}
    {#if panel === "drive" && drive && drivePanel}<div class="status-panel sound-panel drive-panel">{@render drivePanel()}</div>{/if}
    {#if panel === "help" && help}<div class="status-panel help-panel">{@render help()}</div>{/if}
    {#if flash && flashLifted}<div class="status-panel flash-line" role="status">{flash}</div>{/if}
  </div>
  <span class="item track"><span class="muted">{t("ui.statusTrack")}</span> {track || "-"}</span>
  <span class="item poly" title={t("ui.polyphonyHelp")}>{polyphony}</span>
  {#if chars}
    <span class="item chars" data-guide="status.chars" title={t("ui.statusCharsHelp")}>
      <span class:pill={over}>{t("ui.statusChars", { count: chars.count, limit: chars.limit })}</span><LooseMark trackId={charsTrack} />
    </span>
  {/if}
  {#if textCursor}<span class="item" title={t("ui.statusTextCursorHelp")}>{t("ui.statusTextCursor", { at: textCursor })}</span>{/if}
  {#if scope}<span class="item scope" data-scope>{scope}</span>{/if}
  {#if selection}{@render selection()}{/if}
  {#if unplayable > 0}<button class="status-btn unplayable" title={t("ui.statusUnplayableHelp")} onclick={() => onunplayable?.()}>{t("ui.statusUnplayable", { count: unplayable })}</button>{/if}
  {#if played > 0}<span class="item" title={t("ui.statusPlayedHelp")} data-testid="status-played">{t("ui.statusPlayed", { count: played })}</span>{/if}
  {#if flash && !flashLifted}<span class="item muted" bind:this={flashEl}>{flash}</span>{/if}
  {#if unsaved}
    <span class="item unsaved" role="alert">
      <span class="pill" title={unsaved}><Icon name="circle-alert" size={14} />{t("ui.autosaveFailed")}</span>
      {#if onretrysave}<button class="status-btn" title={unsaved} onclick={onretrysave}>{t("ui.autosaveRetry")}</button>{/if}
      {#if onsaveproject}<button class="status-btn" onclick={onsaveproject}>{t("ui.autosaveSaveProject")}</button>{/if}
    </span>
  {/if}
  <span class="spacer"></span>
  {#if penInputOn() && penMode.on}
    <!-- 펜 모드(실험실 펜 입력): 눌러 풀면 손가락이 다시 편집한다. 펜을 다시 대면 다시 켜진다 -->
    <button class="status-btn on" title={t("ui.penModeOffHelp")} onclick={offPenMode}>{t("ui.penMode")}</button>
  {/if}
  {#if looseView.total > 0}
    <button class="status-btn loose" title={t("ui.looseLengthHelp")} onclick={() => looseView.open()}>
      <Icon name="alert-triangle" size={14} />{t("ui.looseChip", { count: looseView.total })}
    </button>
  {/if}
  {#if checkCount > 0}
    <button class="status-btn checks {checkLevel ?? 'info'}" data-guide="status.checks" class:on={panel === "checks"} title={t("ui.statusChecksHelp")} onclick={() => toggle("checks")}>
      <Icon name={levelIcon(checkLevel ?? "info")} size={14} />{t("ui.statusChecks", { count: checkCount })}
    </button>
  {/if}
  {#if drive}
    <button class="status-btn drive" class:alert={drive.alert} class:on={panel === "drive"} aria-haspopup="true" aria-expanded={panel === "drive"} aria-label={drive.text} title={t("ui.driveStateHelp")} onclick={() => toggle("drive")}>
      <Icon name={drive.alert ? "circle-alert" : "cloud"} size={14} /><span>{drive.text}</span>
    </button>
  {/if}
  {#if listen}
    <button class="status-btn" title={t("ui.listenMixBadgeHelp")} onclick={() => onlisten?.()}>{listen}</button>
  {/if}
  {#if midi}
    <!-- 외부로 보내는 트랙이 있을 때 (실험실 midiOut). 누르면 MIDI 출력 창 -->
    <button class="status-btn midi" class:alert={midi.alert} title={t("ui.midiOutBadgeHelp")} onclick={() => onmidi?.()}>{#if midi.alert}<Icon name="alert-triangle" size={14} />{/if}<span>{midi.text}</span></button>
  {/if}
  {#if voice}
    <button class="status-btn" title={t("ui.listenVoiceBadgeHelp")} onclick={() => onlisten?.()}>{voice}</button>
  {/if}
  {#if packCount === 0 && !basicOn}
    <!--
      소리가 없는 것은 고장이 아니라 아직 하지 않은 준비라 붉은 글 대신 강조 옅은 알약 (설계_창배치_새로짜기 15-2).
      누르면 기본 소리 받기 / 사운드팩 더하기 두 줄을 상태줄 위로 펼친다
    -->
    <button
      class="status-btn sound-pill"
      data-guide="status.sound"
      class:on={panel === "sound"}
      aria-haspopup="true"
      aria-expanded={panel === "sound"}
      title={t("ui.statusNoPackHelp")}
      onclick={() => (sound ? toggle("sound") : onpacks())}
    >
      <Icon name="volume" size={14} />{soundBusy ?? t("ui.statusNoPack")}
    </button>
  {:else}
    <button class="status-btn" data-guide="status.sound" title={basicOn ? t("ui.statusBasicHelp") : ""} onclick={onpacks}>
      {packCount === 0 ? t("ui.statusBasic", { instruments: instrumentCount }) : t("ui.statusPacks", { count: packCount, instruments: instrumentCount })}{packCount > 0 && basicOn ? ` ${t("ui.statusBasicPlus")}` : ""}
    </button>
  {/if}
  <button class="status-btn" class:on={panel === "help"} onclick={() => toggle("help")}>
    <Icon name="help" size={14} />{t("ui.help")}
  </button>
</footer>
