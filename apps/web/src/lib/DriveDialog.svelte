<script lang="ts" module>
  /** 드라이브에 저장할 지금 곡 */
  export interface DriveSong {
    readonly workId: string;
    /** 파일 이름 (확장자 포함) */
    readonly name: string;
    readonly text: string;
    /** 드라이브에 저장된 것을 확인했다 (그 뒤 고치지 않았으면 다른 곡을 열 때 묻지 않는다) */
    readonly saved: () => Promise<void>;
  }
</script>

<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { PROJECT_EXTENSION } from "@mmlce/fileio";
  import { DriveError, driveFolderMemo, makeDrive, makeToken, type DriveHead } from "./driveApi";
  import { driveAutoPrefs, driveIntroDue, driveIntroSeen, setDriveAuto } from "./driveAutoPrefs.svelte";
  import { driveLinkOf, keepDriveLink } from "./driveLinks";
  import { driveLogin } from "./driveLogin";
  import { driveCopyName, plainDriveName } from "./driveNames";
  import { driveTurn } from "./driveSyncStore";
  import { driveLoginUrl } from "./driveReturn";
  import { openFromDrive, saveAsNew, saveToDrive, type DriveSaved, type DriveSaveJob } from "./driveSave";
  import { i18n, t } from "./i18n.svelte";
  import { privacyUrl } from "./links";
  import Switch from "./Switch.svelte";

  /**
   * 구글 드라이브 창 (1.1.5): 누를 때만 저장하고 연다. 저장은 창을 열자마자 시작한다.
   * 곡 파일을 다루는 창이라 피아노롤·타브·오선보에서 같다
   */
  interface Props {
    mode: "save" | "open";
    /** 로그인하고 돌아왔는데 마치지 못한 까닭 */
    loginError?: string | undefined;
    /** 방금 로그인하고 돌아왔다. 처음이면 자동 이어 쓰기를 알리고 스위치를 둔다 */
    afterLogin?: boolean | undefined;
    /** 앱 주소 (로그인 함수가 이 아래에 있다) */
    base: string;
    /** 지금 곡 (편집기에 남은 입력까지). 곡이 없으면 undefined */
    song: () => DriveSong | undefined;
    /** 프로젝트 파일 열기와 같은 길로 연다. 열었으면 새 작업 id, 그만뒀으면 "cancelled", 열지 못했으면 까닭 */
    onopen: (file: File) => Promise<{ readonly workId: string } | "cancelled" | { readonly problem: string }>;
    /** 이 페이지를 떠나기 전에 지금 곡을 이 기기에 적는다. 적었으면 작업 id, 곡이 없으면 "", 적지 못했으면 undefined */
    onleave: () => Promise<string | undefined>;
    /** 드라이브에서 연 곡을 그 파일과 이었다 */
    onopened: (workId: string) => Promise<void>;
    /** 드라이브에 저장했다고 알린다 */
    onsaved: (message: string) => void;
    onflash: (message: string) => void;
    onclose: () => void;
  }
  let { mode, loginError, afterLogin = false, base, song, onopen, onleave, onopened, onsaved, onflash, onclose }: Props = $props();

  type Shown =
    | { readonly at: "busy"; readonly text: string }
    | { readonly at: "login"; readonly problem: string }
    | { readonly at: "note"; readonly text: string }
    | { readonly at: "problem"; readonly text: string; readonly retry: boolean }
    | { readonly at: "changed"; readonly head: DriveHead }
    | { readonly at: "gone" }
    | { readonly at: "list"; readonly files: readonly DriveHead[]; readonly problem: string };
  let shown = $state.raw<Shown>({ at: "busy", text: "" });

  /** 자동 이어 쓰기 안내를 이번에 보일지. 저장이나 목록이 끝난 자리에만 덧붙여 하던 일을 막지 않는다 */
  const intro = untrack(() => afterLogin) && driveIntroDue();
  const introShown = $derived(intro && (shown.at === "note" || shown.at === "list"));
  $effect(() => {
    if (introShown) driveIntroSeen();
  });

  let dialog: HTMLDialogElement;
  /** 창을 닫은 뒤에 끝난 일은 화면에 손대지 않는다 */
  let closed = false;
  const fetcher = driveLogin.fetch((...a) => fetch(...a));
  const drive = makeDrive(makeToken(untrack(() => base), fetcher, Date.now, driveLogin.mark), fetcher, driveFolderMemo);

  // 한 번만 한다. $effect로 두면 곡이 바뀔 때마다 다시 저장한다
  onMount(() => {
    dialog.showModal();
    if (loginError) shown = { at: "login", problem: t("ui.driveLoginFailed", { code: loginError }) };
    else if (mode === "save") void save();
    else void list();
    return () => void (closed = true);
  });

  const when = (time: string) => new Date(time).toLocaleString(i18n.locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  function troubleText(e: unknown): string {
    const trouble = e instanceof DriveError ? e.trouble : "server";
    if (trouble === "offline") return t("ui.driveOffline");
    if (trouble === "quota") return t("ui.driveQuota");
    if (trouble === "tooLarge") return t("ui.driveTooLarge", { ext: PROJECT_EXTENSION });
    if (trouble === "notReady") return t("ui.driveNotReady");
    return t("ui.driveServer");
  }
  function failed(e: unknown): Shown {
    if (e instanceof DriveError && e.trouble === "login") return { at: "login", problem: "" };
    return { at: "problem", text: troubleText(e), retry: !(e instanceof DriveError && (e.trouble === "tooLarge" || e.trouble === "notReady")) };
  }

  /** 자동 이어 쓰기와 겹치지 않게 차례를 선다 */
  const save = (asNew = false) => driveTurn(() => saveNow(asNew));
  const open = (id: string, name: string) => driveTurn(() => openNow(id, name));

  async function saveNow(asNew: boolean) {
    const now = song();
    if (!now) return dialog.close();
    shown = { at: "busy", text: t("ui.driveSaving") };
    try {
      const link = await driveLinkOf(now.workId);
      const job: DriveSaveJob = { drive, text: now.text, name: asNew && link?.fileId ? driveCopyName(now.name) : now.name, copyName: driveCopyName, link, keep: (l) => keepDriveLink(now.workId, l) };
      const result: DriveSaved = await (asNew ? saveAsNew(job) : saveToDrive(job));
      if (result.state === "saved") {
        await now.saved();
        const text = result.copies.length > 0 ? t("ui.driveSplit", { name: result.name, copy: result.copies.join(", ") }) : t(result.unchecked ? "ui.driveUnchecked" : "ui.driveSaved", { name: result.name });
        // 알릴 것이 저장 이름뿐이면 창을 남기지 않는다
        if (result.copies.length === 0 && !result.unchecked && (closed || !intro)) {
          onsaved(text);
          if (!closed) dialog.close();
        } else if (closed) onflash(text);
        else shown = { at: "note", text };
      } else if (result.state === "changed") shown = { at: "changed", head: result.head };
      else shown = { at: "gone" };
    } catch (e) {
      shown = failed(e);
    }
    // 창을 닫고 기다리던 저장이 되지 않았으면 상태줄에라도 알린다
    if (closed && (shown.at === "problem" || shown.at === "changed" || shown.at === "gone" || shown.at === "login")) onflash(t("ui.driveNotSaved"));
  }

  async function list() {
    shown = { at: "busy", text: t("ui.driveLoading") };
    try {
      shown = { at: "list", files: await drive.list(), problem: "" };
    } catch (e) {
      shown = failed(e);
    }
  }

  async function openNow(id: string, name: string) {
    const before = shown;
    const stay = (problem: string) => (shown = before.at === "list" ? { ...before, problem } : { at: "problem", text: problem, retry: false });
    shown = { at: "busy", text: t("ui.driveOpening", { name: plainDriveName(name) }) };
    try {
      const got = await openFromDrive(drive, id);
      if (closed) return;
      if (!got) return stay(t("ui.driveFileGone"));
      const done = await onopen(new File([got.text], name, { type: "application/json" }));
      if (done === "cancelled") return void (shown = before.at === "list" ? { ...before, problem: "" } : before);
      if ("problem" in done) return stay(done.problem || t("ui.driveServer"));
      await keepDriveLink(done.workId, got.link);
      await onopened(done.workId);
      onflash(t("ui.driveOpened", { name }));
      if (!closed) dialog.close();
    } catch (e) {
      const next = failed(e);
      if (next.at === "problem") stay(next.text);
      else shown = next;
    }
  }

  async function login() {
    const workId = await onleave();
    if (workId === undefined) return void (shown = { at: "login", problem: t("ui.driveKeepFailed", { ext: PROJECT_EXTENSION }) });
    location.assign(driveLoginUrl(base, { mode, workId: workId || undefined }));
  }
  async function logout() {
    try {
      const response = await fetch(new URL("auth/logout", base), { method: "POST", headers: { "X-BiNote": "1" } });
      if (!response.ok) throw new DriveError("server");
      // 자동 이어 쓰기와 다른 탭도 남은 출입증을 버리고 바로 멈춘다
      driveLogin.say("out");
      shown = { at: "login", problem: "" };
    } catch (e) {
      shown = failed(e instanceof DriveError ? e : new DriveError("offline"));
    }
  }
</script>

<dialog class="drive-dialog" bind:this={dialog} {onclose}>
  <h2>{t(mode === "save" ? "ui.driveSave" : "ui.driveOpen")}</h2>
  {#if shown.at === "busy"}
    <p role="status">{shown.text}</p>
  {:else if shown.at === "login"}
    {#if shown.problem}<p class="msg-error" role="alert">{shown.problem}</p>{/if}
    <p>{t("ui.driveLoginHelp")}</p>
    <div class="ways"><button class="primary" onclick={() => void login()}>{t("ui.driveLogin")}</button></div>
    <p class="muted"><a href={privacyUrl(i18n.locale)} target="_blank" rel="noopener">{t("ui.privacy")}</a></p>
  {:else if shown.at === "note"}
    <p role="status">{shown.text}</p>
  {:else if shown.at === "problem"}
    <p class="msg-error" role="alert">{shown.text}</p>
    {#if shown.retry}<div class="ways"><button class="primary" onclick={() => void (mode === "save" ? save() : list())}>{t("ui.autosaveRetry")}</button></div>{/if}
  {:else if shown.at === "changed"}
    {@const head = shown.head}
    <p class="msg-warn" role="alert">{t("ui.driveChanged", { when: when(head.modifiedTime) })}</p>
    <p class="muted">{t("ui.driveChangedHelp")}</p>
    <div class="ways">
      <button class="primary" onclick={() => void save(true)}>{t("ui.driveKeepBoth")}</button>
      <button onclick={() => void open(head.id, head.name)}>{t("ui.driveOpenTheirs")}</button>
    </div>
  {:else if shown.at === "gone"}
    <p class="msg-warn" role="alert">{t("ui.driveGone")}</p>
    <div class="ways"><button class="primary" onclick={() => void save(true)}>{t("ui.driveSaveNew")}</button></div>
  {:else}
    {#if shown.problem}<p class="msg-error" role="alert">{shown.problem}</p>{/if}
    {#if shown.files.length === 0}
      <p>{t("ui.driveEmpty")}</p>
    {:else}
      <ul>
        {#each shown.files as file (file.id)}
          <li>
            <div class="info"><strong>{plainDriveName(file.name)}</strong><span class="muted">{when(file.modifiedTime)}</span></div>
            <button class="small" aria-label={t("ui.driveOpenSong", { name: plainDriveName(file.name) })} onclick={() => void open(file.id, file.name)}>{t("ui.askOpenAction")}</button>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="muted">{t("ui.driveListHelp")}</p>
  {/if}
  {#if introShown}
    <section class="intro" aria-labelledby="drive-intro-title">
      <h3 id="drive-intro-title">{t("ui.driveIntroTitle")}</h3>
      <div class="intro-row"><label for="drive-intro-auto">{t("ui.labDriveAuto")}</label><Switch id="drive-intro-auto" checked={driveAutoPrefs.on} onchange={setDriveAuto} /></div>
      <p class="muted">{t("ui.driveIntroHelp")}</p>
    </section>
  {/if}
  <div class="actions">
    {#if shown.at === "list"}<button class="away" onclick={() => void logout()}>{t("ui.driveLogout")}</button>{/if}
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 var(--space-3);
  }
  p {
    overflow-wrap: anywhere;
  }
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: var(--space-3) 0;
  }
  ul {
    list-style: none;
    margin: 8px 0;
    padding: 0 12px;
    max-height: 50dvh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
  }
  li {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    min-height: 44px;
    padding: 6px 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .info > * {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .info .muted {
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
  }
  .intro {
    margin: var(--space-3) 0;
    padding-top: var(--space-3);
    border-top: 1px solid var(--line);
  }
  .intro h3 {
    margin: 0;
    font-size: inherit;
  }
  .intro-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 44px;
  }
  .intro p {
    margin: 0;
  }
  .away {
    margin-right: auto;
  }
  /* 폰: 화면 아래에서 올라온다 */
  @media (max-width: 599px) {
    dialog {
      width: 100vw;
      max-width: 100vw;
      margin: auto 0 0;
    }
    .actions {
      padding-bottom: env(safe-area-inset-bottom);
    }
  }
</style>
