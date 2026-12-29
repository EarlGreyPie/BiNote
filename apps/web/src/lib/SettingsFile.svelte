<script lang="ts" module>
  import { deviceKind, type DeviceKind } from "./deviceKind";
  import { BACKUP_KEY } from "./settingsFile";
  import { loadStored } from "./persist";

  /** 되돌릴 이전 설정이 남아 있는지. 바뀌면 앱이 다시 열리므로 열 때 한 번만 본다 */
  export const hasSettingsBackup: boolean = loadStored(BACKUP_KEY, (raw) => raw !== null);
</script>

<script lang="ts">
  import { onMount, tick } from "svelte";
  import { ask } from "./ask.svelte";
  import { pcEnvironmentNow } from "./basicScriptor";
  import { fileAccept } from "./fileAccept";
  import { i18n, t } from "./i18n.svelte";
  import { labs } from "./labs.svelte";
  import { holdStored } from "./persist";
  import { pwa, reloadAfter } from "./pwa.svelte";
  import { exportSettings, groupsIn, initialGroups, planImport, planReset, planRestore, readSettings, settingsFileName, writePlan, type SettingsFile, type SettingsPlan } from "./settingsFile";
  import { SETTING_GROUPS, type SettingGroup } from "./settingsRegistry";
  import { dismissToast, toast } from "./toast.svelte";

  /**
   * 설정 내보내기·가져오기. 창 두 개와 이전 설정으로 되돌리기, 모두 기본값으로 되돌리기.
   * 설정 창·명령 찾기·끌어다 놓기·악보 열기가 모두 아래 export 함수를 부른다. 보기(피아노롤·타브·오선보)와 상관없이 같은 창이다.
   * 가져오면 앱을 다시 연다: 칸마다 열 때 한 번만 읽으므로, 켜진 채로 바꾸면 화면과 저장이 어긋난다
   */
  interface Props {
    /** 저장한 적이 없어도 지금 쓰는 값을 적는 칸 (settingsFile.ts ExportOptions.used) */
    used: () => Readonly<Record<string, string>>;
    /** 파일로 저장 (다른 파일과 같은 길) */
    onsave: (text: string, name: string) => void;
    /** 다시 열기 전: 입력을 막고 고치던 곡을 자동 보존한다. 보존하지 못하면 던진다 */
    prepare: () => Promise<void>;
    /** prepare가 막은 것을 푼다 */
    unlock: () => void;
    /** 프로젝트로 저장하지 않은 곡이 열려 있는지 */
    unsaved: boolean;
    onsaveproject: () => void;
    onflash: (text: string) => void;
  }
  let { used, onsave, prepare, unlock, unsaved, onsaveproject, onflash }: Props = $props();

  const LABEL = {
    display: "ui.settingsGroupDisplay",
    input: "ui.settingsGroupInput",
    tools: "ui.settingsGroupTools",
    playback: "ui.settingsGroupPlayback",
    keys: "ui.settingsGroupKeys",
    templates: "ui.settingsGroupTemplates",
    phrases: "ui.settingsGroupPhrases",
    labs: "ui.settingsGroupLabs",
    guide: "ui.settingsGroupGuide",
    device: "ui.settingsGroupDevice",
  } as const satisfies Record<SettingGroup, string>;
  const DEVICE = { pc: "ui.settingsDevicePc", tablet: "ui.settingsDeviceTablet", phone: "ui.settingsDevicePhone" } as const satisfies Record<DeviceKind, string>;
  /** 다시 연 뒤 알릴 것 (이 탭에만, 한 번) */
  const DONE_KEY = "mmlce-settings-done";
  type Done = "import" | "restore" | "reset";

  const here = deviceKind(pcEnvironmentNow(), navigator.userAgent, Math.min(screen.width, screen.height));
  const get = (key: string) => loadStored(key, (raw) => raw);

  let mode = $state<"export" | "import" | undefined>(undefined);
  let dialog = $state<HTMLDialogElement | undefined>(undefined);
  let input: HTMLInputElement;
  let groups = $state<SettingGroup[]>([]);
  let error = $state("");
  let read = $state.raw<{ readonly name: string; readonly file: SettingsFile } | undefined>(undefined);
  const plan = $derived(mode === "import" && read ? planImport(read.file, new Set(groups), get) : undefined);
  const shown = $derived(mode === "export" ? SETTING_GROUPS : read ? groupsIn(read.file) : []);
  const savedAt = $derived(read?.file.savedAt ? new Date(read.file.savedAt).toLocaleString(i18n.locale, { dateStyle: "medium", timeStyle: "short" }) : "");

  async function show(next: "export" | "import") {
    mode = next;
    await tick();
    if (dialog && !dialog.open) dialog.showModal();
  }

  export function openExport(): void {
    error = "";
    groups = [...SETTING_GROUPS];
    void show("export");
  }

  /** 파일 고르기를 띄운다 (누른 그 이벤트 안에서 불러야 한다) */
  export function pickFile(): void {
    input.click();
  }

  /** 설정 파일을 읽어 가져오기 창을 연다. 읽을 수 없으면 창에 까닭을 적는다 */
  export async function openFile(file: File): Promise<void> {
    error = "";
    read = undefined;
    groups = [];
    let result: ReturnType<typeof readSettings>;
    try {
      // 큰 파일은 읽기 전에 거른다
      result = readSettings(file.size > 0 ? await file.slice(0, 4 * 1024 * 1024).text() : "", file.size);
    } catch {
      result = { kind: "notSettings" };
    }
    if (result.kind === "ok") {
      read = { name: file.name, file: result.file };
      groups = initialGroups(result.file, here);
    } else {
      const key = { tooBig: "ui.settingsImportTooBig", notSettings: "ui.settingsImportNotSettings", newer: "ui.settingsImportNewer", keymap: "ui.settingsImportKeymap" } as const;
      error = t(key[result.kind], { name: file.name });
    }
    await show("import");
  }

  function save() {
    const now = new Date();
    const out = exportSettings(get, { groups: new Set(groups), app: __MMLCE_BUILD__.version, device: here, now, used: used() });
    onsave(out.text, settingsFileName(now));
    if (out.tooBig.length > 0) error = t("ui.settingsExportTooBig", { names: out.tooBig.map((g) => t(LABEL[g])).join(", ") });
    else dialog?.close();
  }

  /** 저장 칸을 바꾸고 앱을 다시 연다. 곡을 보존하지 못했거나 다 적지 못했으면 아무것도 바꾸지 않는다 */
  async function apply(make: () => SettingsPlan | undefined, done: Done): Promise<string> {
    let failed = t("ui.settingsNotKept");
    try {
      await reloadAfter(async () => {
        await prepare();
        const next = make();
        if (!next || !writePlan(next, localStorage)) {
          unlock();
          failed = t("ui.settingsNoSpace");
          throw new Error("settings not written");
        }
        holdStored();
        try {
          sessionStorage.setItem(DONE_KEY, done);
        } catch {
          // 알림만 못 띄운다
        }
      });
      return "";
    } catch {
      return failed;
    }
  }

  async function doImport() {
    const from = read;
    if (!from) return;
    const picked = new Set(groups);
    error = await apply(() => planImport(from.file, picked, get), "import");
  }

  export async function restore(): Promise<void> {
    dismissToast();
    if (!(await ask({ title: t("ui.settingsRestoreAsk"), body: t("ui.settingsRestoreBody"), action: t("ui.settingsRestoreAction") }))) return;
    const failed = await apply(() => planRestore(get), "restore");
    if (failed) onflash(failed);
  }

  export async function reset(): Promise<void> {
    if (!(await ask({ title: t("ui.settingsResetAsk"), body: t("ui.settingsResetBody"), action: t("ui.settingsResetButton") }))) return;
    const failed = await apply(() => planReset(get), "reset");
    if (failed) onflash(failed);
  }

  onMount(() => {
    let done: string | null = null;
    try {
      done = sessionStorage.getItem(DONE_KEY);
      sessionStorage.removeItem(DONE_KEY);
    } catch {
      return;
    }
    // 첫 화면을 붙이는 도중에 알림을 띄우면 Svelte가 오류를 낸다. 다 붙은 뒤에 띄운다
    void tick().then(() => {
      if (done === "restore") onflash(t("ui.settingsRestored"));
      else if (done === "import" || done === "reset") toast({ text: t(done === "import" ? "ui.settingsImported" : "ui.settingsResetDone"), action: t("ui.settingsRestoreAction"), run: () => void restore() });
    });
  });
</script>

<input
  bind:this={input}
  type="file"
  accept={fileAccept(".json")}
  hidden
  data-testid="settings-file"
  onchange={(e) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file) void openFile(file);
  }}
/>

{#if mode}
  <dialog bind:this={dialog} onclose={() => (mode = undefined)} aria-labelledby="settings-file-title">
    <h2 id="settings-file-title">{t(mode === "export" ? "ui.settingsExport" : "ui.settingsImport")}</h2>
    {#if mode === "export"}
      <p class="muted">{t("ui.settingsExportIntro")}</p>
    {:else if read}
      <p class="file">{read.name}</p>
      <p class="muted">{[read.file.app ? `BiNote ${read.file.app}` : "", savedAt, read.file.device ? t(DEVICE[read.file.device]) : ""].filter(Boolean).join(" · ")}</p>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if shown.length > 0}
      <fieldset>
        <legend>{t(mode === "export" ? "ui.settingsExportPick" : "ui.settingsImportPick")}</legend>
        {#each shown as g (g)}
          <label>
            <input type="checkbox" value={g} bind:group={groups} />
            <span>
              {t(LABEL[g])}
              {#if g === "device"}
                <small>{t("ui.settingsGroupDeviceHelp")}</small>
                {#if mode === "import" && read?.file.device !== here}<small>{t("ui.settingsImportOtherDevice")}</small>{/if}
              {:else if mode === "import" && (g === "keys" || g === "templates" || g === "phrases")}
                <small>{t("ui.settingsImportAdds")}</small>
              {:else if mode === "import" && g === "labs" && read?.file.values.get("mmlce.labs") === "1" && !labs.on}
                <small>{t("ui.settingsImportLabsOn")}</small>
              {/if}
            </span>
          </label>
        {/each}
      </fieldset>
    {/if}
    {#if mode === "export"}
      <p class="muted">{t("ui.settingsExportShare")}</p>
    {:else if read}
      {#if read.file.skipped > 0}<p class="muted">{t("ui.settingsImportSkipped", { count: read.file.skipped })}</p>{/if}
      {#if plan && plan.dropped.length > 0}<p class="muted">{t("ui.settingsImportDropped", { names: plan.dropped.join(", ") })}</p>{/if}
      {#if plan && plan.deletedPhrases > 0}<p class="muted">{t("ui.phrasesDeletedHere", { count: plan.deletedPhrases })}</p>{/if}
      {#if plan && plan.changes.size === 0 && groups.length > 0}<p class="muted">{t("ui.settingsImportSame")}</p>{/if}
      <p>{t("ui.settingsImportReload")}</p>
      {#if unsaved}
        <p class="unsaved">
          {t("ui.settingsImportUnsaved")}
          <button class="small" onclick={onsaveproject}>{t("ui.settingsSaveSong")}</button>
        </p>
      {/if}
    {/if}
    <footer>
      {#if mode === "import"}<button onclick={pickFile}>{t("ui.settingsImportOther")}</button>{/if}
      <span class="spacer"></span>
      <button onclick={() => dialog?.close()}>{t("ui.cancel")}</button>
      {#if mode === "export"}
        <button class="primary" disabled={groups.length === 0} onclick={save}>{t("ui.settingsExportSave")}</button>
      {:else}
        <button class="primary" disabled={pwa.applying || !plan || plan.changes.size === 0} onclick={() => void doImport()}>{t("ui.settingsImportDo")}</button>
      {/if}
    </footer>
  </dialog>
{/if}

<style>
  dialog {
    width: min(480px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
  }
  p {
    margin: 8px 0 0;
    word-break: keep-all;
    overflow-wrap: anywhere;
  }
  .file {
    font-weight: 600;
  }
  .error {
    color: var(--state-error);
  }
  fieldset {
    display: grid;
    gap: 6px;
    margin: 12px 0 0;
  }
  label {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  label input {
    flex: none;
  }
  label span {
    min-width: 0;
  }
  small {
    display: block;
    color: var(--muted);
    font-size: var(--size-label);
    word-break: keep-all;
  }
  .unsaved {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
</style>
