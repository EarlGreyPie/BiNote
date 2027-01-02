<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import { gainKey, type InstrumentGains, type SoundPackInfo } from "@mmlce/audio/browser";
  import { LOCALES, type Locale } from "@mmlce/i18n";
  import { i18n, instrumentName, LOCALE_LABELS, setLocale, t } from "./i18n.svelte";
  import { guideUrl, REPO_URL } from "./links";
  import { MASTER_MAX } from "./engine";
  import { checkSpace, pwa } from "./pwa.svelte";
  import { formatBytes, freeBytes } from "./storageSpace";
  import { setTabTint, tabTint } from "./tabTint.svelte";
  import { fretPadPrefs, setLengthPadTriplets, setPadAdvanceDir, type PadAdvanceDir } from "./fretPadPrefs.svelte";
  import { setTabEventFont, tabEventPrefs } from "./tabEventPrefs.svelte";
  import { TAB_EVENT_FONT, TAB_EVENT_FONTS } from "./tabEvents";
  import { setLengthPadTuplet, tupletPrefs } from "./tupletPrefs.svelte";
  import { setVolumeLabels, volumeLabels } from "./volumeLabels.svelte";
  import { setTimbreZones, timbreZones } from "./timbreZones.svelte";
  import { chordRowPrefs, setChordRow } from "./chordRow.svelte";
  import type { VolumeLabelMode } from "./volumeLabels";
  import { rollHabit, setRollKeySide, setRollWheel } from "./rollHabit.svelte";
  import { KEY_SIDE_LABEL, ROLL_HABITS, WHEEL_LABEL, type RollHabit } from "./rollHabit";
  import { rollFlow, setRollFlow, type RollFlow } from "./rollFlow.svelte";
  import type { InstrumentPickMode } from "./instrumentPick";
  import { instrumentPickPrefs, setInstrumentPickPrefs } from "./instrumentPickPrefs.svelte";
  import { selectKeys, setSelectKeys } from "./selectKeys.svelte";
  import type { SelectKeysMode } from "./selectKeys";
  import { chordPrefs, setMidiMerge } from "./chordPrefs.svelte";
  import { setSplitSpread, splitPrefs } from "./splitPrefs.svelte";
  import { keySuggestPrefs, setKeySuggest } from "./keySuggestPrefs.svelte";
  import { autoVersionPrefs, setAutoVersion } from "./autoVersionPrefs.svelte";
  import { SNAPSHOT_AUTO_MAX } from "./snapshots";
  import { mmiPrefs, setMmiExportQuick, setMmiImportQuick } from "./mmiPrefs.svelte";
  import { canAskSave, canPickFolder, canShareFiles, pickSaveFolder, saveTarget, setSaveMode, setSaveShare } from "./saveTarget.svelte";
  import { LANE_MAX, LANE_MIN, saveVolumeLane, volumeLane, type LaneState } from "./volumeLane.svelte";
  import PenProbe from "./PenProbe.svelte";
  import { penMode, setPenFingers } from "./penMode.svelte";
  import { scriptorOn } from "./scriptorGate.svelte";
  import { gameChoiceOn, LAB_FEATURES, labs, setButtonNames, setFade, setLabs, setLiveEdit } from "./labs.svelte";

  import type Backup from "./Backup.svelte";
  import { backupDay, backupLast } from "./backup.svelte";
  import SettingsFile, { hasSettingsBackup } from "./SettingsFile.svelte";
  import Icon from "./Icon.svelte";
  import { DEVICE_NAME_MAX, defaultDeviceName, driveAutoPrefs, driveAutoShown, setDeviceName, setDriveAuto } from "./driveAutoPrefs.svelte";
  import SettingGroup from "./SettingGroup.svelte";
  import SettingRow from "./SettingRow.svelte";
  import Switch from "./Switch.svelte";
  import { SETTINGS_HELP, type SettingsHelp } from "./settingsHelp";
  import { setContext } from "svelte";
  import PackBar from "./PackBar.svelte";
  import { basicSoundMB } from "./basicSound";
  import TapSyncDialog from "./TapSyncDialog.svelte";
  import type { TapEngine } from "./tapCalibration";
  import type { MidiKeys } from "./midiKeys.svelte";
  import type { ColorScheme } from "./scores";
  import { UI_SCALES } from "./uiScale";
  import { ACCENTS, CONTROL_LINES, DENSITIES, EDITOR_FONT_SIZES, EDITOR_FONTS, LIGHT_BACKGROUNDS, MABINOGI_ACCENTS, OTHER_TONES, TONE_VIEWS, sharedOtherTone, withOtherTone, type Appearance, type ControlLine, type DensityPref, type EditorFont, type LightBackground, type MabinogiAccentId, type NoteLook, type OtherTone, type Palette, type ThemeMode, type ToneView } from "./appearance";
  import { gameName } from "./gameLook";

  /**
   * 설정 창: 사운드팩 · 재생 · 화면 · 입력 · 화음 · 저장 · 실험실 · 언어 · 단축키. 맨 아래에 판 정보.
   * 칸마다 묶음 상자(SettingGroup)에 줄(SettingRow: 왼쪽 이름 · 오른쪽 조작)을 담고, 설명은 ⓘ로 펼친다
   */
  interface Props {
    packs: readonly SoundPackInfo[];
    /** 이 브라우저에 저장된 사운드팩 이름 */
    stored: ReadonlySet<string>;
    loadingPack: string;
    onremovepack: (id: string) => void;
    onmovepack: (id: string, step: -1 | 1) => void;
    onaddpack: () => void;
    /** 기본 소리 상태와 이 브라우저에 저장했는지 */
    basic: { state: "none" | "getting" | "on" | "off" | "lost" | "failed"; stored: boolean };
    ongetbasic: () => void;
    onbasicon: (on: boolean) => void;
    onremovebasic: () => void;
    masterVolume: number;
    onvolume: (v: number) => void;
    /** 악기별 음량 (dB). 키는 gainKey(팩 이름, 번호) */
    instrumentGains: InstrumentGains;
    ongain: (key: string, db: number) => void;
    syncOffsetMs: number;
    onsync: (ms: number) => void;
    /** 실험실 눌러서 맞추기: 엔진 쪽 (실험실을 켰을 때만 단추가 보인다). 시작 전에 onsyncbegin으로 재생·녹음을 멈춘다 */
    tapEngine: TapEngine;
    onsyncbegin: () => void;
    /** 처음부터 눌러서 맞추기 창을 연다 (출력 바뀜 안내에서 열었을 때) */
    initialTapSync?: boolean;
    /** 오디오 상태 칸: 재서 글로 돌려준다 / 오디오를 다시 만든다 */
    onaudioreport: () => Promise<string>;
    onaudiorebuild: () => Promise<void>;
    lightKeys: boolean;
    onlightkeys: () => void;
    midiKeys: MidiKeys;
    colorScheme: ColorScheme;
    oncolorscheme: (v: ColorScheme) => void;
    appearance: Appearance;
    onappearance: (a: Appearance) => void;
    onkeymap: () => void;
    /** BiNote 정보 창 열기 (업데이트 확인·링크) */
    onabout: () => void;
    /** 보기 메뉴에서 고를 수 있는 MML 편집기 수의 끝과 고를 수 있는 끝(한 악보 트랙 수) */
    editorMax: number;
    editorLimit: number;
    oneditormax: (n: number) => void;
    /** 드라이브 이어 쓰기 백업 모두 지우기 (물어본 뒤) */
    oncleardrivebackups: () => void;
    /** Basic Scriptor 연결 숨기기 (열쇠를 지운다) */
    onhidescriptor: () => void;
    /** 전체 백업. 없으면 버튼을 두지 않는다 */
    backup?: ReturnType<typeof Backup> | undefined;
    /** 설정 내보내기·가져오기 (App에 하나 있다. 저장 칸의 단추가 연다) */
    settingsFile: ReturnType<typeof SettingsFile>;
    /** 처음 열 항목 (사운드팩 없음 표시를 눌러 열었으면 사운드팩) */
    initial?: Section;
    /** 화면 칸의 "다른 트랙 진하기" 묶음으로 바로 내려간다 (보기 ⋯ 메뉴 "모든 보기에 같이…") */
    initialOther?: boolean;
    onclose: () => void;
  }

  type Section = "packs" | "playback" | "display" | "input" | "chords" | "save" | "labs" | "language" | "keys";

  let {
    packs,
    stored,
    loadingPack,
    onremovepack,
    onmovepack,
    onaddpack,
    basic,
    ongetbasic,
    onbasicon,
    onremovebasic,
    masterVolume,
    onvolume,
    instrumentGains,
    ongain,
    syncOffsetMs,
    onsync,
    tapEngine,
    onsyncbegin,
    initialTapSync = false,
    onaudioreport,
    onaudiorebuild,
    oncleardrivebackups,
    onhidescriptor,
    lightKeys,
    onlightkeys,
    midiKeys,
    colorScheme,
    oncolorscheme,
    appearance,
    onappearance,
    onkeymap,
    onabout,
    editorMax,
    editorLimit,
    oneditormax,
    backup,
    settingsFile,
    initial = "packs",
    initialOther = false,
    onclose,
  }: Props = $props();

  /** 다른 트랙 진하기: 보기 하나(view) 또는 세 보기 모두(view 없음, "모두 같이")를 바꾼다 */
  function setOther(tone: OtherTone, view?: ToneView) {
    onappearance({ ...appearance, otherTracks: withOtherTone(appearance.otherTracks, tone, view) });
  }
  const sharedOther = $derived(sharedOtherTone(appearance.otherTracks));
  const VIEW_LABEL: Record<ToneView, "ui.otherTracksRoll" | "ui.otherTracksTab" | "ui.otherTracksStaff"> = { roll: "ui.otherTracksRoll", tab: "ui.otherTracksTab", staff: "ui.otherTracksStaff" };
  /** 미리 보기 음 색: 고른 트랙 하나 + 다른 트랙 둘 */
  const PREVIEW = ["#3b82f6", "#e0892b", "#2fa36b"] as const;
  let otherGroup = $state<HTMLElement | undefined>(undefined);
  $effect(() => {
    if (initialOther && otherGroup) otherGroup.scrollIntoView({ block: "center" });
  });

  /** 설명 펼침: 칸 위 "설명 모두 펼치기"가 줄마다 ⓘ 상태를 한꺼번에 맞춘다 */
  const help = $state<SettingsHelp>({ all: false });
  setContext(SETTINGS_HELP, help);
  /** 설명(ⓘ)이 있는 칸 */
  const HAS_HELP: ReadonlySet<Section> = new Set(["playback", "display", "input", "chords", "save", "labs"]);

  /** 눌러서 맞추기 창 */
  // svelte-ignore state_referenced_locally
  let tapSync = $state(initialTapSync && labs.on);

  /** 오디오 상태 칸에 보여 줄 글 (재기 전에는 빈 글) */
  let audioReport = $state("");
  let measuring = $state(false);
  async function measureAudio() {
    if (measuring) return;
    measuring = true;
    try {
      audioReport = await onaudioreport();
    } finally {
      measuring = false;
    }
  }
  async function rebuildAudio() {
    await onaudiorebuild();
    await measureAudio();
  }

  const NOTE_LOOKS: readonly (keyof NoteLook)[] = ["round", "border", "shade", "names"];
  function setLook(k: keyof NoteLook, on: boolean) {
    onappearance({ ...appearance, note: { ...appearance.note, [k]: on } });
  }

  /** 악기별 음량 범위 (dB) */
  const GAIN_RANGE = 12;
  const dbText = (db: number) => (db > 0 ? `+${db}` : `${db}`) + " dB";
  const basicPackInfo = $derived(packs.find((p) => p.basic));
  const packChanged = (pack: SoundPackInfo) => pack.instruments.filter((i) => instrumentGains[gainKey(pack.label, i.program)]).length;

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let section = $state<Section>(initial);
  $effect(() => {
    dialog.showModal();
  });
  // 사운드팩 칸을 열 때마다 쓰는 공간을 다시 읽는다. 팩을 넣고 빼도 바뀌므로 그때도 읽는다
  $effect(() => {
    void [packs, stored];
    if (section === "packs") void checkSpace();
  });

  /** 분류마다 내용 맨 위부터 보인다. 옆으로 미는 분류 줄(세로 화면)에서는 누른 이름이 다 보이게 한다 */
  let content: HTMLElement;
  function pickSection(s: Section, button: HTMLElement) {
    section = s;
    content.scrollTop = 0;
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  const SECTIONS: readonly Section[] = ["packs", "playback", "display", "input", "chords", "save", "labs", "language", "keys"];
  /** 언어 칸은 글자를 못 읽는 언어로 바뀌어도 찾을 수 있게 영어 "Language"를 늘 같이 적는다 */
  const sectionLabel = (s: Section) =>
    s === "language"
      ? i18n.locale === "en"
        ? t("ui.language")
        : `${t("ui.language")} · Language`
      : t(s === "packs" ? "ui.settingsPacks" : s === "playback" ? "ui.settingsPlayback" : s === "display" ? "ui.settingsDisplay" : s === "input" ? "ui.settingsInput" : s === "chords" ? "ui.settingsChords" : s === "save" ? "ui.settingsSave" : s === "labs" ? "ui.settingsLabs" : "ui.settingsKeys");
</script>

{#snippet swatches<T extends MabinogiAccentId>(choices: readonly { readonly id: T; readonly light: string; readonly dark: string }[], now: string, choose: (id: T) => void)}
  <span class="swatches">
    {#each choices as a (a.id)}
      <button
        class="swatch"
        class:on={now === a.id}
        style:--sw-light={a.light}
        style:--sw-dark={a.dark}
        title={t(`ui.accent.${a.id}`)}
        aria-label={t(`ui.accent.${a.id}`)}
        aria-pressed={now === a.id}
        onclick={() => choose(a.id)}
      ></button>
    {/each}
  </span>
{/snippet}

<dialog bind:this={dialog} {onclose}>
  <div class="head">
    <h2>{t("ui.settings")}</h2>
    <span class="spacer"></span>
    <button class="icon" aria-label={t("ui.close")} title={t("ui.close")} onclick={() => dialog.close()}><Icon name="x" /></button>
  </div>
  <div class="body">
    <nav>
      {#each SECTIONS as s (s)}
        <button class:on={section === s} onclick={(e) => pickSection(s, e.currentTarget)}>{sectionLabel(s)}</button>
      {/each}
    </nav>
    <div class="content" bind:this={content}>
      {#if HAS_HELP.has(section)}
        <div class="tools">
          <button class="link" onclick={() => (help.all = !help.all)}>{t(help.all ? "ui.settingHelpHideAll" : "ui.settingHelpShowAll")}</button>
        </div>
      {/if}
      {#if section === "packs"}
        <div class="packs-list">
          <PackBar packs={packs.filter((p) => !p.basic)} {stored} loading={loadingPack} onremove={onremovepack} onmove={onmovepack} />
        </div>
        <!-- 기본 소리: 목록 맨 아래 고정 줄. 올린 팩이 늘 먼저이고, 팩에 없는 악기만 이 소리로 채운다 -->
        <div class="basic-sound">
          <div class="pack">
            <strong>{t("ui.basicSoundName")}</strong>
            {#if basicPackInfo}<span class="muted">{t("ui.packInstruments", { count: basicPackInfo.instruments.length })}</span>{/if}
            {#if basic.stored}<span class="muted" title={t("ui.packsStoredHelp")}>{t("ui.packsStored")}</span>{/if}
            {#if basic.state === "on" || basic.state === "off"}
              <Switch id="set-basic" checked={basic.state === "on"} onchange={() => onbasicon(basic.state !== "on")} />
              <label for="set-basic">{t("ui.basicSoundUse")}</label>
            {:else}
              <button onclick={ongetbasic} disabled={basic.state === "getting"}>{basic.state === "getting" ? t("ui.basicSoundGetting") : t("ui.basicSoundGet", { mb: basicSoundMB() })}</button>
            {/if}
            {#if basic.stored}<button class="small" onclick={onremovebasic}>{t("ui.basicSoundForget")}</button>{/if}
          </div>
          <p class="muted help">{t("ui.basicSoundNote")}</p>
          <!-- 같은 소리를 파일로 따로 받기 (CC BY 4.0. 다른 프로그램은 지원하지 않는다고 함께 안내). 앱과 같은 사이트의 sounds/라 정식·베타 어디서나 상대 주소로 -->
          <p class="muted help">
            {t("ui.basicSoundFiles")}
            <a href="./sounds/binote-basic.dls" download>{t("ui.basicSoundDls")}</a> ·
            <a href="./sounds/binote-basic.sf3" download>{t("ui.basicSoundSf3")}</a> ·
            <a href="./sounds/LICENSE.txt" target="_blank" rel="noopener">CC BY 4.0</a>
          </p>
          {#if basic.state === "failed"}<p class="msg-error help">{t("ui.basicSoundFailed")}</p>{/if}
        </div>
        <button class="primary" onclick={onaddpack}>{t("ui.addPack")}…</button>
        <p class="muted help">{t("ui.packOrderHelp")}</p>
        <p class="muted help">{t(pwa.storage === "persisted" ? "ui.storagePersisted" : "ui.storageBestEffort")}</p>
        {#if pwa.space}<p class="muted help">{t("ui.storageSpace", { used: formatBytes(pwa.space.usage), free: formatBytes(freeBytes(pwa.space)) })}</p>{/if}
      {:else if section === "playback"}
        <SettingGroup title={t("ui.settingGroupSound")}>
          <SettingRow label={t("ui.masterVolume")} for="set-master">
            <input id="set-master" class="ctl-range" type="range" use:rangeFill min="0" max={MASTER_MAX} step="0.05" value={masterVolume} oninput={(e) => onvolume(Number(e.currentTarget.value))} />
          </SettingRow>
          <SettingRow label={t("ui.syncOffset")} for="set-sync" help={t("ui.syncOffsetHelp")}>
            <input id="set-sync" class="num wide" type="number" step="10" min="-1000" max="1000" value={syncOffsetMs} onchange={(e) => onsync(Number(e.currentTarget.value) || 0)} />
            <span class="muted">ms</span>
            {#if labs.on}<button class="small" onclick={() => (tapSync = true)}>{t("ui.syncTap")}…</button>{/if}
          </SettingRow>
        </SettingGroup>
        <SettingGroup title={t("ui.settingGroupKeyLights")}>
          <SettingRow label={t("ui.lightKeys")} for="set-lightkeys" help={t("ui.lightKeysHelp")}>
            <Switch id="set-lightkeys" checked={lightKeys} onchange={() => onlightkeys()} />
          </SettingRow>
          <SettingRow label={t("ui.selectKeys")} for="set-selectkeys" help={t("ui.selectKeysHelp")}>
            <select id="set-selectkeys" value={selectKeys.mode} onchange={(e) => setSelectKeys(e.currentTarget.value as SelectKeysMode)}>
              <option value="off">{t("ui.selectKeysOff")}</option>
              <option value="press">{t("ui.selectKeysPress")}</option>
              <option value="select">{t("ui.selectKeysSelect")}</option>
            </select>
          </SettingRow>
        </SettingGroup>
        <SettingGroup title={t("ui.instrumentGains")}>
          {#if packs.length === 0}
            <p class="muted help in-box">{t("ui.instrumentGainsNoPack")}</p>
          {:else}
            <p class="muted help in-box">{t("ui.instrumentGainsHelp")}</p>
            {#each packs as pack (pack.id)}
              <details class="gains" open={packs.length === 1}>
                <summary>
                  <span class="pack-name">{pack.basic ? t("ui.basicSoundName") : pack.label}</span>
                  {#if packChanged(pack)}<span class="muted">{t("ui.instrumentGainsChanged", { count: packChanged(pack) })}</span>{/if}
                </summary>
                {#each pack.instruments as ins (ins.program)}
                  {@const key = gainKey(pack.label, ins.program)}
                  {@const db = instrumentGains[key] ?? 0}
                  <div class="gain-row">
                    <span class="gain-name" title={ins.name}>{ins.canonical ? instrumentName(ins.canonical) : ins.name}</span>
                    <input
                      type="range" use:rangeFill
                      min={-GAIN_RANGE}
                      max={GAIN_RANGE}
                      step="1"
                      value={db}
                      aria-label={`${ins.name} ${t("ui.instrumentGains")}`}
                      oninput={(e) => ongain(key, Number(e.currentTarget.value))}
                    />
                    <button class="gain-value" class:changed={db !== 0} title={t("ui.instrumentGainsReset")} disabled={db === 0} onclick={() => ongain(key, 0)}>{dbText(db)}</button>
                  </div>
                {/each}
              </details>
            {/each}
          {/if}
        </SettingGroup>
        <SettingGroup title={t("ui.settingGroupTrouble")}>
          <details class="audio-state">
            <summary>{t("ui.audioState")}</summary>
            <p class="muted help">{t("ui.audioStateHelp")}</p>
            <div class="buttons">
              <button onclick={measureAudio} disabled={measuring}>{t(measuring ? "ui.audioStateMeasuring" : "ui.audioStateMeasure")}</button>
              <button disabled={!audioReport} onclick={() => void navigator.clipboard.writeText(audioReport).catch(() => {})}>{t("ui.audioStateCopy")}</button>
              <button onclick={rebuildAudio}>{t("ui.audioRebuild")}</button>
            </div>
            <p class="muted help">{t("ui.audioRebuildHelp")}</p>
            {#if audioReport}<pre class="audio-report">{audioReport}</pre>{/if}
          </details>
        </SettingGroup>
      {:else if section === "display"}
        <SettingGroup title={t("ui.settingGroupLook")}>
          <SettingRow label={t("ui.uiScale")} for="set-uiscale" help={t("ui.uiScaleHelp")}>
            <select id="set-uiscale" value={appearance.uiScale} onchange={(e) => onappearance({ ...appearance, uiScale: Number(e.currentTarget.value) })}>
              {#each UI_SCALES as pct (pct)}<option value={pct}>{pct}%</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.density")} for="set-density" help={t("ui.densityHelp")}>
            <select id="set-density" value={appearance.density} onchange={(e) => onappearance({ ...appearance, density: e.currentTarget.value as DensityPref })}>
              {#each DENSITIES as d (d)}<option value={d}>{t(`ui.density.${d}`)}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.theme")} for="set-theme">
            <select id="set-theme" value={appearance.theme} onchange={(e) => onappearance({ ...appearance, theme: e.currentTarget.value as ThemeMode })}>
              <option value="system">{t("ui.themeSystem")}</option>
              <option value="light">{t("ui.themeLight")}</option>
              <option value="dark">{t("ui.themeDark")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.palette")} for="set-palette" help={t("ui.paletteHelp")}>
            <select id="set-palette" value={appearance.palette} onchange={(e) => onappearance({ ...appearance, palette: e.currentTarget.value as Palette, palettePicked: true })}>
              <option value="modern">{t("ui.paletteModern")}</option>
              <option value="classic">{t("ui.paletteClassic")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.lightBg")} for="set-lightbg" help={t("ui.lightBgHelp")}>
            <select
              id="set-lightbg"
              value={appearance.lightBackground}
              disabled={appearance.palette !== "modern"}
              onchange={(e) => onappearance({ ...appearance, lightBackground: e.currentTarget.value as LightBackground })}
            >
              {#each LIGHT_BACKGROUNDS as bg (bg)}<option value={bg}>{t(`ui.lightBg.${bg}`)}</option>{/each}
            </select>
          </SettingRow>
          <!-- 게임을 고를 수 있으면 게임마다 한 줄 (강조색을 게임마다 따로 기억한다) -->
          <SettingRow label={gameChoiceOn() ? t("ui.accentOf", { game: gameName("mobile") }) : t("ui.accent")}>
            {@render swatches(ACCENTS, appearance.accent, (accent) => onappearance({ ...appearance, accent }))}
          </SettingRow>
          {#if gameChoiceOn()}
            <SettingRow label={t("ui.accentOf", { game: gameName("mabinogi") })}>
              {@render swatches(MABINOGI_ACCENTS, appearance.accentMabinogi, (accentMabinogi) => onappearance({ ...appearance, accentMabinogi }))}
            </SettingRow>
          {/if}
          <SettingRow label={t("ui.controlLine")} for="set-controlline" help={t("ui.controlLineHelp")}>
            <select id="set-controlline" value={appearance.controlLine} onchange={(e) => onappearance({ ...appearance, controlLine: e.currentTarget.value as ControlLine })}>
              {#each CONTROL_LINES as line (line)}<option value={line}>{t(`ui.controlLine.${line}`)}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.calm")} for="set-calm" help={t("ui.calmHelp")}>
            <Switch id="set-calm" checked={appearance.calm} onchange={(on) => onappearance({ ...appearance, calm: on })} />
          </SettingRow>
          <SettingRow label={t("ui.pickMode")} for="set-instpick" help={t("ui.pickModeHelp")}>
            <select id="set-instpick" value={instrumentPickPrefs.now.mode} onchange={(e) => setInstrumentPickPrefs({ mode: e.currentTarget.value as InstrumentPickMode })}>
              <option value="window">{t("ui.pickMode.window")}</option>
              <option value="list">{t("ui.pickMode.list")}</option>
            </select>
          </SettingRow>
        </SettingGroup>
        <!-- 다른 트랙 진하기 (설계_고른트랙_시인성 6장): "모두 같이" 줄 + 보기마다 한 줄. 모두 같이는 값을 따로 두지 않고 세 줄을 한꺼번에 바꾼다 -->
        <div class="other-group" bind:this={otherGroup}>
          <SettingGroup title={t("ui.otherTracks")}>
            <SettingRow label={t("ui.otherTracksAll")} help={t("ui.otherTracksHelp")}>
              <span class="chips" role="group" aria-label={`${t("ui.otherTracks")}: ${t("ui.otherTracksAll")}`}>
                {#each OTHER_TONES as tone (tone)}
                  <button class="chip" aria-pressed={sharedOther === tone} onclick={() => setOther(tone)}>{t(`ui.otherTracks.${tone}`)}</button>
                {/each}
              </span>
            </SettingRow>
            {#each TONE_VIEWS as view (view)}
              <SettingRow label={t(VIEW_LABEL[view])}>
                <span class="chips" role="group" aria-label={`${t("ui.otherTracks")}: ${t(VIEW_LABEL[view])}`}>
                  {#each OTHER_TONES as tone (tone)}
                    <button class="chip" aria-pressed={appearance.otherTracks[view] === tone} onclick={() => setOther(tone, view)}>{t(`ui.otherTracks.${tone}`)}</button>
                  {/each}
                  <!-- 미리 보기: 지금 이 보기에 걸린 값(app.css 값)으로 그린다. 왼쪽이 고른 트랙 -->
                  <svg class="other-preview {view}" width="66" height="22" viewBox="0 0 66 22" aria-hidden="true">
                    {#each PREVIEW as color, i (i)}
                      {#if view === "roll"}
                        <rect class={i === 0 ? "own" : "other"} x={2 + i * 21} y={6 + (i % 2) * 4} width="19" height="8" rx="2" style:--c={color} />
                      {:else if view === "tab"}
                        <rect class={i === 0 ? "own" : "other"} x={2 + i * 21} y="3" width="17" height="16" rx="2" style:--c={color} />
                        <text class={i === 0 ? "own" : "other"} x={10.5 + i * 21} y="15.5" text-anchor="middle" font-size="11" font-weight={i === 0 && appearance.otherTracks.tab !== "strong" ? 600 : 400}>{i * 2 + 3}</text>
                      {:else}
                        <ellipse class={i === 0 ? "own" : "other"} cx={11 + i * 21} cy={13 - i * 2} rx="5" ry="3.6" transform={`rotate(-20 ${11 + i * 21} ${13 - i * 2})`} style:--c={color} />
                      {/if}
                    {/each}
                  </svg>
                </span>
              </SettingRow>
            {/each}
          </SettingGroup>
        </div>
        <SettingGroup title={t("ui.settingGroupRollTab")}>
          <SettingRow label={t("ui.colorScheme")} for="set-colors" help={t("ui.colorSchemeHelp")}>
            <select id="set-colors" value={colorScheme} onchange={(e) => oncolorscheme(e.currentTarget.value as ColorScheme)}>
              <option value="stored">{t("ui.colorStored")}</option>
              <option value="position">{t("ui.colorByPosition")}</option>
              <option value="score">{t("ui.colorByScore")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.rollFlow")} for="set-rollflow" help={t("ui.rollFlowHelp")}>
            <select id="set-rollflow" value={rollFlow.mode} onchange={(e) => setRollFlow(e.currentTarget.value as RollFlow)}>
              <option value="page">{t("ui.rollFlowPage")}</option>
              <option value="flow">{t("ui.rollFlowFlow")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.rollKeySide")} for="set-rollkeys" help={t("ui.rollKeySideHelp")}>
            <select id="set-rollkeys" value={rollHabit.keys} onchange={(e) => setRollKeySide(e.currentTarget.value as RollHabit)}>
              {#each ROLL_HABITS as h (h)}<option value={h}>{t(KEY_SIDE_LABEL[h])}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.rollWheel")} for="set-rollwheel" help={t("ui.rollWheelHelp")}>
            <select id="set-rollwheel" value={rollHabit.wheel} onchange={(e) => setRollWheel(e.currentTarget.value as RollHabit)}>
              {#each ROLL_HABITS as h (h)}<option value={h}>{t(WHEEL_LABEL[h])}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.noteLook")}>
            <span class="chips" role="group" aria-label={t("ui.noteLook")}>
              {#each NOTE_LOOKS as k (k)}
                <button class="chip" aria-pressed={appearance.note[k]} onclick={() => setLook(k, !appearance.note[k])}>{t(`ui.noteLook.${k}`)}</button>
              {/each}
            </span>
          </SettingRow>
          <SettingRow label={t("ui.volumeLabels")} for="set-vollabels" help={t("ui.volumeLabelsHelp")}>
            <select id="set-vollabels" value={volumeLabels.mode} onchange={(e) => setVolumeLabels(e.currentTarget.value as VolumeLabelMode)}>
              <option value="off">{t("ui.volumeLabels.off")}</option>
              <option value="changes">{t("ui.volumeLabels.changes")}</option>
              <option value="all">{t("ui.volumeLabels.all")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.timbreZones")} for="set-zones" help={t("ui.timbreZonesHelp")}>
            <Switch id="set-zones" checked={timbreZones.on} onchange={setTimbreZones} />
          </SettingRow>
          <SettingRow label={t("ui.tabTrackTint")} for="set-tabtint" help={t("ui.tabTrackTintHelp")}>
            <Switch id="set-tabtint" checked={tabTint.on} onchange={setTabTint} />
          </SettingRow>
          <SettingRow label={t("ui.tabEventFont")} for="set-evfont" help={t("ui.tabEventFontHelp")}>
            <select id="set-evfont" value={tabEventPrefs.font} onchange={(e) => setTabEventFont(Number(e.currentTarget.value))}>
              {#each TAB_EVENT_FONTS as px (px)}<option value={px}>{t(px === TAB_EVENT_FONT ? "ui.tabEventFontDefault" : "ui.tabEventFontPx", { px })}</option>{/each}
            </select>
          </SettingRow>
        </SettingGroup>
        {#if labs.on}
          <SettingGroup title={t("ui.labChordRow")}>
            <SettingRow label={t("ui.chordRowSevenths")} for="set-chordsevenths" help={t("ui.chordRowSeventhsHelp")}>
              <Switch id="set-chordsevenths" checked={chordRowPrefs.sevenths} onchange={(on) => setChordRow("sevenths", on)} />
            </SettingRow>
            <SettingRow label={t("ui.chordRowWeakShow")} for="set-chordweak" help={t("ui.chordRowWeakShowHelp")}>
              <Switch id="set-chordweak" checked={chordRowPrefs.weak} onchange={(on) => setChordRow("weak", on)} />
            </SettingRow>
          </SettingGroup>
        {/if}
        <SettingGroup title={t("ui.laneSettings")}>
          <SettingRow label={t("ui.laneShow")} for="set-lane" help={t("ui.laneHelp")}>
            <select id="set-lane" value={volumeLane.state} onchange={(e) => saveVolumeLane({ state: e.currentTarget.value as LaneState })}>
              <option value="collapsed">{t("ui.laneStateCollapsed")}</option>
              <option value="compact">{t("ui.laneStateCompact")}</option>
              <option value="expanded">{t("ui.laneStateExpanded")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.laneSize")} for="set-lanesize" help={t("ui.laneSizeHelp")}>
            <input
              id="set-lanesize"
              class="ctl-range"
              type="range" use:rangeFill
              min={LANE_MIN}
              max={LANE_MAX}
              step="4"
              value={volumeLane.size}
              oninput={(e) => saveVolumeLane({ size: Number(e.currentTarget.value), state: "expanded" })}
            />
            <output class="muted">{volumeLane.size}px</output>
          </SettingRow>
        </SettingGroup>
        <SettingGroup title={t("ui.settingGroupEditor")}>
          <SettingRow label={t("ui.editorMax")} for="set-editormax" help={t("ui.editorMaxHelp")}>
            <select id="set-editormax" value={editorMax} onchange={(e) => oneditormax(Number(e.currentTarget.value))}>
              {#each Array.from({ length: Math.max(1, editorLimit - 1) }, (_, k) => k + 2) as n (n)}<option value={n}>{n}</option>{/each}
            </select>
          </SettingRow>
          <SettingRow label={t("ui.settingEditorText")} for="set-edfont">
            <select id="set-edfont" aria-label={t("ui.editorFont")} value={appearance.editorFont} onchange={(e) => onappearance({ ...appearance, editorFont: e.currentTarget.value as EditorFont })}>
              {#each Object.keys(EDITOR_FONTS) as f (f)}<option value={f}>{t(`ui.editorFont.${f as EditorFont}`)}</option>{/each}
            </select>
            <select aria-label={t("ui.editorFontSize")} value={appearance.editorFontSize} onchange={(e) => onappearance({ ...appearance, editorFontSize: Number(e.currentTarget.value) })}>
              {#each EDITOR_FONT_SIZES as px (px)}<option value={px}>{px}px</option>{/each}
            </select>
          </SettingRow>
        </SettingGroup>
      {:else if section === "input"}
        <SettingGroup title={t("ui.tabPad")}>
          <SettingRow label={t("ui.padAdvanceDir")} for="set-padadvance" help={t("ui.padAdvanceDirHelp")}>
            <select id="set-padadvance" value={fretPadPrefs.advance} onchange={(e) => setPadAdvanceDir(e.currentTarget.value as PadAdvanceDir)}>
              <option value="right">{t("ui.padAdvanceRight")}</option>
              <option value="down">{t("ui.padAdvanceDown")}</option>
            </select>
          </SettingRow>
          <SettingRow label={t("ui.lengthPadTriplets")} for="set-triplets" help={t("ui.lengthPadTripletsHelp")}>
            <Switch id="set-triplets" checked={fretPadPrefs.triplets} onchange={setLengthPadTriplets} />
          </SettingRow>
          <SettingRow label={t("ui.lengthPadTuplet")} for="set-tuplet" help={t("ui.lengthPadTupletHelp")}>
            <Switch id="set-tuplet" checked={tupletPrefs.pad} onchange={setLengthPadTuplet} />
          </SettingRow>
        </SettingGroup>
        <SettingGroup title={t("ui.midiKeys")}>
          <SettingRow label={t("ui.midiKeysVelocity")} for="set-velocity" help={t("ui.midiKeysVelocityHelp")}>
            <Switch id="set-velocity" checked={midiKeys.velocity} onchange={(on) => midiKeys.setVelocity(on)} />
          </SettingRow>
        </SettingGroup>
        {#if labs.on}
          <SettingGroup title={t("ui.event.key")}>
            <SettingRow label={t("ui.keySuggestOn")} for="set-key-suggest" help={t("ui.keySuggestOnHelp")}>
              <Switch id="set-key-suggest" checked={keySuggestPrefs.on} onchange={setKeySuggest} />
            </SettingRow>
          </SettingGroup>
        {/if}
      {:else if section === "chords"}
        <SettingGroup>
          <SettingRow label={t("ui.mergeOnImport")} for="set-merge" help={t("ui.mergeSettingHelp")}>
            <Switch id="set-merge" checked={chordPrefs.merge} onchange={setMidiMerge} />
          </SettingRow>
          <SettingRow label={t("ui.spreadOnSplit")} for="set-spread" help={t("ui.spreadSettingHelp")}>
            <Switch id="set-spread" checked={splitPrefs.spread} onchange={setSplitSpread} />
          </SettingRow>
        </SettingGroup>
      {:else if section === "save"}
        {#if canAskSave || canPickFolder}
          <SettingGroup title={t("ui.saveFolder")}>
            <div class="save-modes" role="radiogroup" aria-label={t("ui.saveFolder")}>
              {#if canAskSave}
                <SettingRow label={t("ui.saveAsk")} for="set-save-ask" help={t("ui.saveAskHelp")}>
                  <input id="set-save-ask" type="radio" name="save-mode" checked={saveTarget.mode === "ask"} onchange={() => setSaveMode("ask")} />
                </SettingRow>
              {/if}
              {#if canPickFolder}
                <SettingRow label={t("ui.saveFolderFixed")} for="set-save-folder" help={t("ui.saveFolderHelp")}>
                  <button onclick={() => void pickSaveFolder()}>{t("ui.saveFolderPick")}…</button>
                  <input
                    id="set-save-folder"
                    type="radio"
                    name="save-mode"
                    checked={saveTarget.mode === "folder" && !!saveTarget.folder}
                    onclick={(e) => {
                      // 정해 둔 폴더가 없으면 먼저 고른다. 고르지 않고 닫으면 원래 방식 그대로
                      if (saveTarget.folder) return;
                      e.preventDefault();
                      void pickSaveFolder();
                    }}
                    onchange={() => setSaveMode("folder")}
                  />
                  {#snippet below()}
                    {#if saveTarget.folder}<span class="folder-name">{saveTarget.folder}</span>{/if}
                  {/snippet}
                </SettingRow>
              {/if}
              <SettingRow label={t("ui.saveFolderDownloads")} for="set-save-download">
                <input
                  id="set-save-download"
                  type="radio"
                  name="save-mode"
                  checked={saveTarget.mode === "download" || (saveTarget.mode === "folder" && !saveTarget.folder) || (saveTarget.mode === "ask" && !canAskSave)}
                  onchange={() => setSaveMode("download")}
                />
              </SettingRow>
            </div>
          </SettingGroup>
        {:else if canShareFiles}
          <SettingGroup>
            <SettingRow label={t("ui.saveShare")} for="set-share" help={t("ui.saveShareHelp")}>
              <Switch id="set-share" checked={saveTarget.share} onchange={setSaveShare} />
            </SettingRow>
          </SettingGroup>
        {:else}
          <p class="muted help">{t("ui.saveDownloadOnly")}</p>
        {/if}
        <SettingGroup title={t("ui.autoVersionGroup")}>
          <SettingRow label={t("ui.autoVersionOn")} for="set-auto-version" help={t("ui.autoVersionHelp", { auto: SNAPSHOT_AUTO_MAX })}>
            <Switch id="set-auto-version" checked={autoVersionPrefs.on} onchange={setAutoVersion} />
          </SettingRow>
        </SettingGroup>
        {#if driveAutoShown()}
          <SettingGroup title={t("ui.driveAutoGroup")}>
            <SettingRow label={t("ui.labDriveAuto")} for="set-drive-auto" help={t("ui.driveAutoHelp")}>
              <Switch id="set-drive-auto" checked={driveAutoPrefs.on} onchange={setDriveAuto} />
            </SettingRow>
            <SettingRow label={t("ui.driveDeviceName")} for="set-device-name" help={t("ui.driveDeviceNameHelp")}>
              <input id="set-device-name" type="text" maxlength={DEVICE_NAME_MAX} value={driveAutoPrefs.name} placeholder={defaultDeviceName()} onchange={(e) => setDeviceName(e.currentTarget.value)} />
            </SettingRow>
            <SettingRow label={t("ui.driveBackups")}>
              <button onclick={oncleardrivebackups}>{t("ui.driveBackupsClear")}…</button>
            </SettingRow>
          </SettingGroup>
        {/if}
        <SettingGroup title={t("ui.mmiPrefsTitle")}>
          <SettingRow label={t("ui.mmiExportQuick")} for="set-mmi-export" help={t("ui.mmiExportQuickHelp")}>
            <Switch id="set-mmi-export" checked={mmiPrefs.exportQuick} onchange={setMmiExportQuick} />
          </SettingRow>
          <SettingRow label={t("ui.mmiImportQuick")} for="set-mmi-import" help={t("ui.mmiImportQuickHelp")}>
            <Switch id="set-mmi-import" checked={mmiPrefs.importQuick} onchange={setMmiImportQuick} />
          </SettingRow>
        </SettingGroup>
        <!-- 설정 파일. 되돌리기는 되돌릴 이전 설정이 있을 때만 -->
        <SettingGroup title={t("ui.settingsFileTitle")}>
          <SettingRow label={t("ui.settingsExport")} help={t("ui.settingsExportIntro")}>
            <button onclick={() => settingsFile.openExport()}>{t("ui.settingsExportButton")}…</button>
          </SettingRow>
          <SettingRow label={t("ui.settingsImport")} help={t("ui.settingsImportHelp")}>
            <button onclick={() => settingsFile.pickFile()}>{t("ui.settingsImportButton")}…</button>
          </SettingRow>
          {#if hasSettingsBackup}
            <SettingRow label={t("ui.settingsRestore")} help={t("ui.settingsRestoreBody")}>
              <button onclick={() => void settingsFile.restore()}>{t("ui.settingsRestoreAction")}…</button>
            </SettingRow>
          {/if}
          <SettingRow label={t("ui.settingsReset")} help={t("ui.settingsResetBody")}>
            <button onclick={() => void settingsFile.reset()}>{t("ui.settingsResetButton")}…</button>
          </SettingRow>
        </SettingGroup>
        {#if backup}
          <SettingGroup title={t("ui.labFullBackup")}>
            <SettingRow label={t("ui.backupSave")} help={t("ui.backupIntro")}>
              {#if backupLast.at}<span class="muted">{t("ui.backupLast", { date: backupDay(backupLast.at) })}</span>{/if}
              <button onclick={() => void backup.openSave()}>{t("ui.backupSave")}…</button>
            </SettingRow>
            <SettingRow label={t("ui.backupOpen")} help={t("ui.backupOpenHelp")}>
              <button onclick={() => void backup.openList()}>{t("ui.backupOpen")}…</button>
            </SettingRow>
          </SettingGroup>
        {/if}
      {:else if section === "labs"}
        <SettingGroup>
          <SettingRow label={t("ui.labsOn")} for="set-labs" help={t("ui.labsHelp")}>
            <span data-guide="settings.labs" class="guide-wrap"><Switch id="set-labs" checked={labs.on} onchange={setLabs} /></span>
          </SettingRow>
        </SettingGroup>
        <SettingGroup title={t("ui.labsMenuFeatures")} dim={!labs.on}>
          {#each LAB_FEATURES as f (f.id)}
            <SettingRow label={t(f.label)} help={t(f.help)} />
          {/each}
        </SettingGroup>
        <SettingGroup title={t("ui.labsSettings")}>
          <SettingRow label={t("ui.labButtonNames")} for="set-lab-names" help={t("ui.labButtonNamesHelp")}>
            <Switch id="set-lab-names" checked={labs.buttonNames} disabled={!labs.on} onchange={setButtonNames} />
          </SettingRow>
          <SettingRow label={t("ui.labFade")} for="set-lab-fade" help={t("ui.labFadeHelp")}>
            <Switch id="set-lab-fade" checked={labs.fade} disabled={!labs.on} onchange={setFade} />
          </SettingRow>
          <SettingRow label={t("ui.labLiveEdit")} for="set-lab-live" help={t("ui.labLiveEditHelp")}>
            <Switch id="set-lab-live" checked={labs.liveEdit} disabled={!labs.on} onchange={setLiveEdit} />
          </SettingRow>
          <!-- 펜 입력: 글 칸 대신 고르기 (아이패드 손글씨 입력이 글 칸을 잡는다) -->
          <SettingRow label={t("ui.penFingers")} for="set-lab-pen-fingers" help={t("ui.penFingersHelp")}>
            <select id="set-lab-pen-fingers" value={penMode.fingers} disabled={!labs.on} onchange={(e) => setPenFingers(e.currentTarget.value === "edit" ? "edit" : "pan")}>
              <option value="pan">{t("ui.penFingersPan")}</option>
              <option value="edit">{t("ui.penFingersEdit")}</option>
            </select>
          </SettingRow>
        </SettingGroup>
        {#if labs.on}
          <!-- 펜 신호 확인: 애플펜슬·S펜이 보내는 신호를 기기에서 재 보는 칸 (곡은 바꾸지 않음) -->
          <SettingGroup title={t("ui.penProbeTitle")}>
            <SettingRow label={t("ui.penProbeTitle")} help={t("ui.penProbeHelp")}>
              {#snippet below()}<PenProbe />{/snippet}
            </SettingRow>
          </SettingGroup>
        {/if}
        {#if scriptorOn()}
          <!-- 열쇠로 연 사람에게만 보인다. 열쇠를 넣는 칸은 두지 않는다 -->
          <SettingGroup>
            <SettingRow label={t("ui.scriptorLimited")} help={t("ui.scriptorLimitedHelp")}>
              <button onclick={onhidescriptor}>{t("ui.scriptorHide")}</button>
            </SettingRow>
          </SettingGroup>
        {/if}
      {:else if section === "language"}
        <div class="langs" role="radiogroup" aria-label={t("ui.language")}>
          {#each LOCALES as l (l)}
            <label class="lang" lang={l === "zh-TW" ? "zh-Hant" : l}>
              <input type="radio" name="locale" value={l} checked={i18n.locale === l} onchange={() => setLocale(l)} />
              <span>{LOCALE_LABELS[l]}</span>
            </label>
          {/each}
        </div>
        {#if i18n.locale !== "ko" && i18n.locale !== "en"}
          <p class="muted help">
            {t("ui.translationNote")}
            <a href={`${REPO_URL}/issues/new/choose`} target="_blank" rel="noopener">{t("ui.aboutReport")}</a>
          </p>
        {/if}
      {:else}
        <button onclick={onkeymap}>{t("ui.openKeymap")}</button>
      {/if}
    </div>
  </div>
  <p class="about muted">
    {t("ui.about", { version: __MMLCE_BUILD__.version, build: __MMLCE_BUILD__.build, commit: __MMLCE_BUILD__.commit || "-" })}
    · {t("ui.aboutCredit")} ·
    <a href={guideUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.helpGuide")}</a> ·
    <button class="link" onclick={onabout}>{t("ui.aboutTitle")}…</button>
  </p>
</dialog>

{#if tapSync && labs.on}
  <TapSyncDialog engine={tapEngine} current={syncOffsetMs} onbegin={onsyncbegin} onapply={onsync} onclose={() => (tapSync = false)} />
{/if}

<style>
  dialog {
    width: min(720px, calc(100vw - 32px));
    /* 분류를 바꿔도 창이 움직이지 않게 높이를 내용과 상관없이 둔다 */
    height: min(680px, calc(100dvh - 48px));
    max-height: none;
    box-sizing: border-box;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  .gains {
    border-top: 1px solid var(--line);
    padding: 4px 0;
  }
  .gains summary {
    cursor: pointer;
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 2px 0;
    font-size: var(--size-body);
  }
  .pack-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .gain-row {
    display: grid;
    grid-template-columns: minmax(0, 9em) minmax(0, 1fr) 4.5em;
    align-items: center;
    gap: 8px;
    font-size: var(--size-label);
    padding: 2px 0;
  }
  .gain-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .gain-row input {
    width: 100%;
  }
  .gain-value {
    font-size: var(--size-caption);
    padding: 1px 4px;
    font-variant-numeric: tabular-nums;
  }
  .gain-value.changed {
    color: var(--accent-text);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h2 {
    margin: 0;
  }
  /* 분류와 내용이 따로 스크롤한다: 내용을 내려도 분류는 제자리에 있다 */
  .body {
    display: grid;
    flex: 1;
    grid-template-columns: 144px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 12px;
    margin-top: 8px;
    min-height: 0;
  }
  nav {
    display: grid;
    align-content: start;
    gap: 4px;
    min-height: 0;
    overflow-y: auto;
    /* 초점 테두리가 스크롤 칸 가장자리에서 잘리지 않게 */
    padding: 2px;
  }
  nav button {
    text-align: left;
    border-color: transparent;
    background: none;
  }
  nav button.on {
    background: var(--accent-soft);
    border-color: var(--accent-focus);
    font-weight: 600;
  }
  .content {
    display: grid;
    align-content: start;
    gap: 14px;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 2px 4px;
  }
  .packs-list {
    display: grid;
    gap: 6px;
  }
  .basic-sound {
    display: grid;
    gap: 4px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .basic-sound .pack {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .packs-list :global(.pack) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .primary {
    justify-self: start;
  }
  .langs {
    display: grid;
    gap: 6px;
  }
  .lang {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .audio-state {
    display: grid;
    gap: 8px;
    padding: 8px 0;
  }
  .audio-state summary {
    cursor: pointer;
  }
  .audio-state[open] summary {
    margin-bottom: 6px;
  }
  .audio-report {
    margin: 0;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-check);
    font-size: var(--size-label);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    user-select: text;
  }
  .help {
    margin: -4px 0 0;
    font-size: var(--size-label);
  }
  .about a {
    color: var(--accent-text);
  }
  .about .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  .about {
    flex: none;
    margin: 12px 0 0;
    padding-top: 8px;
    border-top: 1px solid var(--line);
    font-size: var(--size-label);
  }
  .spacer {
    flex: 1;
  }
  /* 세로 화면: 항목 목록을 위로 */
  @media (max-aspect-ratio: 1/1) {
    .body {
      grid-template-columns: minmax(0, 1fr);
      /* 분류 줄(nav)은 옆으로 미는 스크롤 칸이라 최소 높이가 0이다. 큰 화면 배율에서도 눌려 잘리지 않게 내용 높이로 두고, 남는 높이는 모두 내용 칸에 준다 */
      grid-template-rows: max-content minmax(0, 1fr);
      gap: 8px;
    }
    /* 칸 이름이 길어도(언어 · Language) 글자가 꺾이지 않게 한 줄로 두고, 넘치면 옆으로 민다 */
    nav {
      grid-auto-flow: column;
      grid-auto-columns: max-content;
      overflow-x: auto;
      overflow-y: hidden;
    }
    nav button {
      white-space: nowrap;
    }
  }
  .folder-name {
    font-size: var(--size-label);
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .swatches,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: flex-end;
  }
  .chip {
    font-size: var(--size-label);
    padding: 2px 10px;
    border-radius: var(--radius-pill);
    background: var(--panel);
  }
  .chip[aria-pressed="true"] {
    border-color: var(--accent-focus);
    background: var(--accent-soft);
    font-weight: 600;
  }
  .other-group {
    display: contents;
  }
  .other-preview {
    flex: none;
    align-self: center;
    margin-left: 4px;
    border-radius: var(--radius-check);
    background: var(--panel);
  }
  .other-preview.roll .own {
    fill: var(--c);
    fill-opacity: var(--roll-own-fill);
    stroke: color-mix(in srgb, var(--c) 60%, var(--text));
  }
  .other-preview.roll .other {
    fill: var(--c);
    fill-opacity: var(--roll-other-fill);
    stroke: var(--c);
    stroke-opacity: var(--roll-other-edge);
  }
  .other-preview.tab rect.own {
    fill: var(--c);
    fill-opacity: var(--tab-tint-own);
  }
  .other-preview.tab rect.other {
    fill: var(--c);
    fill-opacity: var(--tab-tint);
  }
  .other-preview.tab text {
    font-family: "D2Coding", ui-monospace, monospace;
  }
  .other-preview.tab text.own {
    fill: var(--tab-own-ink);
  }
  .other-preview.tab text.other {
    fill: var(--muted);
  }
  .other-preview.staff .own {
    fill: var(--c);
  }
  .other-preview.staff .other {
    fill: color-mix(in srgb, var(--muted) calc(var(--staff-other-grey) * 100%), var(--c));
    opacity: calc(1 - var(--staff-other-dim));
  }
  .chip[aria-pressed="true"]::before {
    content: "✓ ";
    color: var(--accent-text);
  }
  .tools {
    display: flex;
    justify-content: flex-end;
    margin-bottom: -6px;
  }
  .content .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text);
    font-size: var(--size-label);
    cursor: pointer;
  }
  .in-box {
    margin: 8px 0 4px;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ctl-range {
    width: min(160px, 40vw);
  }
  .swatch {
    width: 24px;
    height: 24px;
    min-height: 0;
    padding: 0;
    border-radius: 50%;
    border: 2px solid var(--line);
    background: var(--sw-light);
  }
  :global(:root[data-theme="dark"]) .swatch,
  :global(:root[data-theme="modern-minimal-dark"]) .swatch {
    background: var(--sw-dark);
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme])) .swatch {
      background: var(--sw-dark);
    }
  }
  .swatch.on {
    border-color: var(--text);
    box-shadow: 0 0 0 2px var(--panel) inset;
  }
</style>
