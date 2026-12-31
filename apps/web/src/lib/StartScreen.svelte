<script lang="ts">
  import type { GameProfile } from "@mmlce/core";
  import { onDestroy } from "svelte";
  import type Backup from "./Backup.svelte";
  import { isApplePlatform } from "./applePlatform";
  import { GAME_KINDS, gameKind, gameName, gameShort, type GameKind } from "./gameLook";
  import { i18n, t } from "./i18n.svelte";
  import RecoverList from "./RecoverList.svelte";
  import { keyLabel } from "./keymap";
  import { BETA_ISSUE_URL, guideQuickStartUrl, guideSpecUrl, guideUrl } from "./links";
  import { specDevice, specLine, startFormats, startLabFormats, startLayout, type StartFormatRow } from "./startScreen";
  import type { WorkSummary } from "./workStore";

  /**
   * 시작 화면(대문, 실험실을 켠 때). 곡이 없을 때 작업 칸에 한 기둥으로 놓는다.
   * 위에서부터: 소개(베타 판은 베타 안내) → 시작 버튼 → 지난 작업(있을 때) → 불러올 수 있는 것(+실험실) → 소리 준비 → 링크 줄 → 기기 사양 한 줄 → 베타 줄.
   * 곡 데이터·편집 기록은 건드리지 않고, 동작은 모두 App이 넘긴 함수로 부른다
   */
  interface Props {
    works: readonly WorkSummary[];
    elsewhere?: ReadonlySet<string> | undefined;
    /** 지난번에 갑자기 닫힌 곡. 맨 위에서 이어서 열지 묻는다. inRoll: 오선보 대신 피아노롤로 연다 */
    resume?: { work: WorkSummary; inRoll: boolean; onopen: () => void; onclose: () => void } | undefined;
    /** 전체 백업. 없으면 버튼을 두지 않는다 */
    backup?: ReturnType<typeof Backup> | undefined;
    /** 올린 사운드팩 수 (0이면 소리 준비 카드가 보인다) */
    packCount: number;
    basicState: "none" | "getting" | "on" | "off" | "lost" | "failed";
    basicMB: string | number;
    labs: boolean;
    pc: boolean;
    scriptorOn: boolean;
    scriptorUrl: string;
    /** 베타 판이면 판 번호·build (정식판은 undefined) */
    beta?: { version: string; build: string } | undefined;
    /** 새로 만들 곡의 게임 (newSongProfile). 없으면(정식판, 실험실 끔) 스위치를 두지 않는다 */
    game?: GameProfile | undefined;
    ongame?: ((profileId: string) => void) | undefined;
    onnew: () => void;
    /** 실험실 화음으로 시작: 새 곡과 창을 연다. 없으면(실험실을 껐으면) 칸을 두지 않는다 */
    onchordstart?: (() => void) | undefined;
    onopen: () => void;
    onpaste: () => void;
    ontranscribe: () => void;
    ongetbasic: () => void;
    onaddpack: () => void;
    onabout: () => void;
    onrestore: (id: string) => void;
    onforget: (id: string) => void;
    /** 튜토리얼 창을 연다 (examples). 없으면 칸을 두지 않는다 */
    ontutorial?: (() => void) | undefined;
  }

  let { works, elsewhere, resume, backup, packCount, basicState, basicMB, labs, pc, scriptorOn, scriptorUrl, beta, game, ongame, onnew, onchordstart, onopen, onpaste, ontranscribe, ongetbasic, onaddpack, onabout, onrestore, onforget, ontutorial }: Props = $props();

  let width = $state(800);
  const layout = $derived(startLayout(width));
  const formats = startFormats();
  const labFormats = $derived(startLabFormats({ labs, pc, scriptorOn, scriptorUrl }));
  /** 마우스로 쓰는 기기에만 "Ctrl+V로 붙여넣거나 끌어다 놓아도 열린다"를 보인다 */
  const finePointer = typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches;

  /** 모바일 기기 최소·권장 사양 (안내만 하고 막지 않는다) */
  const spec = specLine(typeof navigator === "undefined" ? "all" : specDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0));

  /** 문제 신고 문장을 링크 앞·뒤로 가른다 (언어마다 링크 자리가 다르다) */
  const contact = $derived(t("ui.startBetaContact", { link: "\u0000" }).split("\u0000"));

  /** 게임을 바꾼다. 이미 그 게임이면 그대로 둔다 (마비노기의 노래 파트 제외도 마비노기이므로 눌러도 풀리지 않는다) */
  function pickGame(kind: GameKind) {
    if (game && gameKind(game.id) !== kind) ongame?.(kind === "mobile" ? "mobile" : "pc");
  }
  const gameHelp = $derived(!game ? "" : gameKind(game.id) === "mobile" ? t("ui.startGameMobile") : t("ui.startGameMabinogi"));

  function act(row: StartFormatRow) {
    if (row.action === "paste") onpaste();
    else if (row.action === "transcribe") ontranscribe();
  }

  // ── "지난 작업" 단추: 목록으로 내려가 한 번 번쩍 (EarlGreyPie 2026-12-05 확정 A) ──
  let recoverBox = $state<HTMLDivElement>();
  let flashing = $state(false);
  let outlined = $state(false);
  let announce = $state("");
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  function reducedMotion(): boolean {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function clearOutline() {
    outlined = false;
    removeEventListener("pointerdown", clearOutline, true);
    removeEventListener("keydown", clearOutline, true);
  }

  function goRecover() {
    const box = recoverBox;
    if (!box || works.length === 0) return;
    const reduce = reducedMotion();
    const scroller = box.closest(".empty-start");
    if (scroller instanceof HTMLElement) {
      const sr = scroller.getBoundingClientRect();
      const br = box.getBoundingClientRect();
      const fits = br.top >= sr.top && br.bottom <= sr.bottom;
      if (!fits) scroller.scrollTo({ top: scroller.scrollTop + (br.top - sr.top) - 16, behavior: reduce ? "auto" : "smooth" });
    }
    if (reduce) {
      // 움직임 줄이기: 번쩍 대신 테두리를 가만히 두었다가 다음 누름·키 입력에 지운다
      outlined = true;
      setTimeout(() => {
        addEventListener("pointerdown", clearOutline, true);
        addEventListener("keydown", clearOutline, true);
      });
    } else {
      // 다시 누르면 처음부터 다시 번쩍
      flashing = false;
      void box.offsetWidth;
      flashing = true;
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => (flashing = false), 1200);
    }
    box.querySelector<HTMLButtonElement>("li button")?.focus({ preventScroll: true });
    announce = "";
    queueMicrotask(() => (announce = t("ui.startRecoverCount", { count: works.length })));
  }

  onDestroy(() => {
    clearTimeout(flashTimer);
    clearOutline();
  });
</script>

<div class="start" class:phone={layout === "phone"} bind:clientWidth={width}>
  {#if resume}
    <section class="card resume" aria-labelledby="start-resume">
      <h2 id="start-resume">{t("ui.resumeTitle")}</h2>
      <p>
        {t("ui.resumeBody", {
          name: resume.work.title || resume.work.fileName || t("ui.recoverUntitled"),
          time: new Date(resume.work.savedAt).toLocaleString(i18n.locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }),
        })}
        {#if resume.inRoll}{t("ui.resumeInRoll")}{/if}
      </p>
      <div class="resume-btns">
        <button onclick={resume.onopen}>{t("ui.resumeOpen")}</button>
        <button class="text" onclick={resume.onclose}>{t("ui.close")}</button>
      </div>
    </section>
  {/if}
  <div class="intro">
    {#if beta}
      <!-- 베타 판: 맨 위에서 베타임을 알린다 (EarlGreyPie 2026-12-05 문구) -->
      <h1>{t("ui.startBetaTitle", { version: beta.version })}</h1>
      <p class="lead small">
        {t("ui.startBetaNew")}<br />
        {t("ui.startBetaUnstable")}<br />
        {contact[0]}<a class="link" href={BETA_ISSUE_URL} target="_blank" rel="noopener">{t("ui.startBetaIssue")}</a>{contact[1] ?? ""}
      </p>
    {:else}
      <h1>{t("ui.startTitle")}</h1>
      <p class="lead">{t("ui.startLead")}</p>
    {/if}
  </div>

  {#if game}
    {@const now = gameKind(game.id)}
    <div class="game">
      <div class="game-row">
        <span class="game-label" id="start-game">{t("ui.startGame")}</span>
        <span class="seg game-seg" role="group" aria-labelledby="start-game">
          {#each GAME_KINDS as kind (kind)}
            <button data-game={kind} class:on={now === kind} aria-pressed={now === kind} aria-label={gameName(kind)} onclick={() => pickGame(kind)}>
              {#if now === kind}<span class="tick" aria-hidden="true">✓</span>{/if}{layout === "phone" ? gameShort(kind) : gameName(kind)}
            </button>
          {/each}
        </span>
      </div>
      <p class="hint" aria-live="polite">{gameHelp}</p>
    </div>
  {/if}

  <div class="starts">
    <button class="start-btn primary" onclick={onnew} title={t("ui.newSongHelp")} aria-label={t("ui.newSong")} aria-describedby="start-new-sub">
      <span class="name">{t("ui.newSong")}</span>
      <span class="sub" id="start-new-sub">{t("ui.startNewSongSub")}</span>
    </button>
    <button class="start-btn" onclick={onpaste} aria-label={t("ui.paste")} aria-describedby="start-paste-sub">
      <span class="name">{t("ui.paste")}</span>
      <span class="sub" id="start-paste-sub">{t("ui.startPasteSub")}</span>
    </button>
    <button class="start-btn" onclick={onopen} title={t("ui.openFileHelp")} aria-label={t("ui.startOpen")} aria-describedby="start-open-sub">
      <span class="name">{t("ui.startOpen")}</span>
      <span class="sub" id="start-open-sub">{t("ui.startOpenSub")}</span>
    </button>
    <button class="start-btn" onclick={goRecover} disabled={works.length === 0} aria-label={t("ui.recoverTitle")} aria-describedby="start-recover-sub">
      <span class="name">{t("ui.recoverTitle")}{#if works.length > 0}<span class="count">{works.length}</span>{/if}</span>
      <span class="sub" class:one-line={works.length === 0} id="start-recover-sub">{works.length > 0 ? t("ui.startRecoverSub") : t("ui.startRecoverNone")}</span>
    </button>
    {#if ontutorial}
      <!-- 튜토리얼: 누르면 예제 곡·기능 따라 하기 목록을 창으로 띄운다 (EarlGreyPie 2026-12-08) -->
      <button class="start-btn" data-guide="start.tutorial" onclick={ontutorial} aria-label={t("ui.firstStepsTitle")} aria-describedby="start-tutorial-sub">
        <span class="name">{t("ui.firstStepsTitle")}</span>
        <span class="sub" id="start-tutorial-sub">{t("ui.startTutorialSub")}</span>
      </button>
    {/if}
    {#if onchordstart}
      <!-- 실험실 동안은 맨 끝 칸. 정식으로 올릴 때 자리를 다시 본다 (EarlGreyPie 2026-12-31) -->
      <button class="start-btn" onclick={onchordstart} title={t("ui.labChordStartHelp")} aria-label={t("ui.labChordStart")} aria-describedby="start-chords-sub">
        <span class="name">{t("ui.labChordStart")}</span>
        <span class="sub" id="start-chords-sub">{t("ui.chordStartSub")} <small class="lab">{t("ui.labBadge")}</small></span>
      </button>
    {/if}
  </div>
  {#if finePointer}<p class="hint pc-hint">{t("ui.startPcHint", { key: keyLabel("Ctrl+V", isApplePlatform()) })}</p>{/if}

  <!-- 지난 작업이 있으면 단추 바로 아래에 둔다 (누르지 않아도 보이게) -->
  {#if works.length > 0}
    <div class="recover-box" class:flash={flashing} class:outlined bind:this={recoverBox}>
      <RecoverList {works} {elsewhere} {backup} {onrestore} onforget={onforget} />
    </div>
  {:else if backup}
    <!-- 지난 작업이 없는 새 기기에서도 백업을 바로 연다 -->
    <p class="hint"><button class="link" onclick={() => void backup.openList()}>{t("ui.backupOpen")}…</button></p>
  {/if}

  <section>
    <h2 class="label">{t("ui.startFormatsTitle")}</h2>
    <dl class="card rows">
      {#each formats as row (row.label)}
        <div class="row">
          <dt>{t(row.label)}</dt>
          <dd>
            {t(row.text)}{#if row.action}{" · "}<button class="link" onclick={() => act(row)}>{t("ui.paste")}</button>{/if}
          </dd>
        </div>
      {/each}
    </dl>
  </section>

  {#if labFormats.length > 0}
    <section>
      <h2 class="label">{t("ui.menuLabs")}</h2>
      <dl class="card rows">
        {#each labFormats as row (row.label)}
          <div class="row">
            <dt>{t(row.label)}</dt>
            <dd>
              {t(row.text)}{#if row.action}{" · "}<button class="link" onclick={() => act(row)}>{t("ui.labTranscribe")}</button>{/if}
              {#if row.scriptorUrl}<br /><a class="link" href={row.scriptorUrl} target="_blank" rel="noopener">{t("ui.startScriptorNote")}</a>{/if}
            </dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}

  {#if packCount === 0}
    <section>
      <h2 class="label">{t("ui.startSoundTitle")}</h2>
      <div class="card sound">
        <p>{t("ui.startSoundLead")}</p>
        <div class="sound-btns" class:single={basicState === "off"}>
          {#if basicState !== "off"}
            <button class="start-btn" data-guide="start.basicSound" onclick={ongetbasic} disabled={basicState === "getting"}>
              <span class="name">{basicState === "getting" ? t("ui.basicSoundGetting") : t("ui.startBasicSound")}</span>
              <span class="sub">{t("ui.startBasicSoundSub", { mb: basicMB })}</span>
            </button>
          {/if}
          <button class="start-btn" onclick={onaddpack}>
            <span class="name">{t("ui.startAddPack")}</span>
            <span class="sub">{t("ui.startAddPackSub")}</span>
          </button>
        </div>
      </div>
    </section>
  {/if}

  <nav class="links">
    <a class="link" href={guideQuickStartUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.startQuickGuide")}</a>
    <span class="sep" aria-hidden="true"></span>
    <a class="link" href={guideUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.helpGuide")}</a>
    <span class="sep" aria-hidden="true"></span>
    <button class="link" onclick={onabout}>{t("ui.aboutTitle")}</button>
  </nav>

  <p class="spec">
    {t(spec.key, spec.params)} · <a class="link" href={guideSpecUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.startSpecMore")}</a>
  </p>

  <p class="sr-only" aria-live="polite">{announce}</p>

  {#if beta}
    <p class="beta-line">
      {t("ui.startBetaBuild", beta)} · <a class="link" href={BETA_ISSUE_URL} target="_blank" rel="noopener">{t("ui.startBetaReport")}</a>
    </p>
  {/if}
</div>

<style>
  .start {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: min(560px, 100%);
    /* 화면이 남아도 가운데가 아니라 위에서부터 놓는다 (목록이 늘어도 단추 자리가 그대로) */
    margin: 16px auto 0;
    font-size: var(--size-body);
  }
  .start > * {
    flex-shrink: 0;
  }
  /* 주 동작 색은 새 악보 하나에만 쓴다 */
  .card.resume {
    padding: 12px 16px;
    word-break: keep-all;
    overflow-wrap: anywhere;
  }
  .resume h2 {
    margin: 0;
    font-size: var(--size-body);
    font-weight: 600;
  }
  .resume p {
    margin: 0;
  }
  .resume-btns {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .resume-btns .text {
    border-color: transparent;
    background: none;
    color: var(--muted);
  }
  .intro {
    text-align: center;
  }
  h1 {
    margin: 0;
    font-size: var(--size-title-large);
    font-weight: 600;
    word-break: keep-all;
    white-space: pre-line;
  }
  .lead {
    margin: 8px 0 0;
    color: var(--muted);
  }
  .lead.small {
    font-size: var(--size-label);
  }
  .game {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    text-align: center;
    word-break: keep-all;
  }
  .game-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-2) var(--space-4);
  }
  .game-label {
    font-weight: 600;
  }
  /* 선택한 게임은 그 게임의 옅은 배경과 테두리, 체크 표시로 (주 동작 채움은 새 악보 하나) */
  /* 두 칸이 만나는 세로선을 겹쳐 두고, 선택한 칸을 위로 올려 어느 쪽을 골라도 네 변에 테두리가 둘린다 */
  .game-seg button + button {
    margin-left: -1px;
    border-left: 1px solid var(--line-base);
  }
  .game-seg button.on {
    position: relative;
    z-index: 1;
  }
  .game-seg button.on,
  .game-seg button.on:hover:not(:disabled) {
    border-color: var(--game-focus);
    background: var(--game-soft);
    color: var(--game-text);
    font-weight: 600;
  }
  .tick {
    margin-right: var(--space-2);
  }
  .starts {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .start-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 56px;
    padding: 8px 12px;
    border-radius: var(--radius-control);
  }
  .start-btn .name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }
  .start-btn .sub {
    color: var(--muted);
    font-size: var(--size-label);
    text-wrap: balance;
    word-break: keep-all;
  }
  /* 지난 작업이 없을 때 회색 줄은 한 줄로 (EarlGreyPie 2026-12-08) */
  .start-btn .sub.one-line {
    white-space: nowrap;
  }
  .start-btn.primary .sub {
    color: inherit;
    opacity: 0.85;
  }
  .lab {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-caption);
    font-weight: 600;
    white-space: nowrap;
  }
  .count {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--size-caption);
  }
  /* 폰: 버튼을 세로로 쌓고 이름 왼쪽·풀이 오른쪽 */
  .phone .starts {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .phone .starts .start-btn {
    flex-direction: row;
    justify-content: space-between;
    min-height: 48px;
  }
  .phone {
    margin-top: 0;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .label {
    margin: 0;
    color: var(--muted);
    font-size: var(--size-label);
    font-weight: 600;
  }
  .card {
    padding: 4px 16px;
    border-radius: var(--radius-card);
    background: var(--panel);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--text) 12%, transparent);
  }
  .rows {
    margin: 0;
  }
  .row {
    display: grid;
    grid-template-columns: 4em minmax(0, 1fr);
    gap: 12px;
    padding: 12px 0;
  }
  .row + .row {
    border-top: 1px solid var(--line);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    word-break: keep-all;
  }
  .hint {
    margin: 0;
    color: var(--muted);
    font-size: var(--size-label);
  }
  /* 버튼 줄에 딸린 안내라 바로 아래에 붙인다 */
  .pc-hint {
    margin-top: -12px;
    text-align: center;
  }
  .sound {
    padding: 12px 16px 16px;
  }
  .sound p {
    margin: 0 0 12px;
    color: var(--muted);
  }
  .sound-btns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .sound-btns.single,
  .phone .sound-btns {
    grid-template-columns: minmax(0, 1fr);
  }
  .link {
    border: none;
    background: none;
    min-height: 0;
    padding: 0;
    color: var(--accent-text);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 12px;
  }
  .recover-box :global(.recover) {
    width: 100%;
  }
  .recover-box :global(ul) {
    border-radius: var(--radius-card);
  }
  .recover-box.flash :global(ul) {
    animation: start-flash 1.2s ease-out;
  }
  .recover-box.outlined :global(ul) {
    box-shadow: 0 0 0 2px var(--accent-focus);
  }
  @keyframes start-flash {
    from {
      box-shadow: 0 0 0 2px var(--accent-focus);
      background-color: color-mix(in srgb, var(--accent) 10%, transparent);
    }
    to {
      box-shadow: 0 0 0 2px transparent;
      background-color: transparent;
    }
  }
  .spec {
    margin: 0;
    color: var(--muted);
    font-size: var(--size-label);
    text-align: center;
    text-wrap: balance;
    word-break: keep-all;
  }
  .beta-line {
    margin: 0 0 16px;
    color: var(--muted);
    font-size: var(--size-label);
    text-align: center;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  /* 터치 기기: 링크 누름 높이 44 */
  :global([data-density="roomy"]) .links .link,
  :global([data-density="roomy"]) .spec .link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
</style>
