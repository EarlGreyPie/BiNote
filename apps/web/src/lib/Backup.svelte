<script lang="ts" module>
  import type { WorkRecord, WorkSummary } from "./workStore";

  /** 백업에 담을 수 있는 작업. 지금 연 곡은 저장소가 아니라 화면의 곡이다 */
  export interface BackupSource {
    readonly current: WorkRecord | undefined;
    /** 지난 작업 (최근 것부터) */
    readonly works: readonly WorkSummary[];
    /** 다른 탭에서 열려 있는 작업 id */
    readonly elsewhere: ReadonlySet<string>;
  }
</script>

<script lang="ts">
  import { NotBackupError, readBackup, readBackupSong, type BackupContent, type BackupSong } from "./backupFile";
  import BackupOpenDialog from "./BackupOpenDialog.svelte";
  import BackupSaveDialog from "./BackupSaveDialog.svelte";
  import { fileAccept } from "./fileAccept";
  import type { StoredPhrase } from "./phrases";
  import { t } from "./i18n.svelte";
  import { canOpenFile, pickOpenFile } from "./saveTarget.svelte";
  import { ZipReadError } from "./zipRead";

  /**
   * 전체 백업 (1.1.5, 설계_자동버전과_전체백업.md 5장). App에 하나만 두고, 설정 창·지난 작업 목록·명령 찾기·열기와
   * 끌어다 놓기가 아래 세 함수로 연다. 보기와 상관없는 기능이라 피아노롤·타브·오선보에서 같다
   */
  interface Props {
    /** 백업 창을 열 때의 작업 목록 (편집기에 남은 입력을 넣은 뒤) */
    source: () => Promise<BackupSource>;
    appVersion: string;
    /** 파일로 저장한다. 저장했으면 true */
    onsave: (data: Blob, name: string) => Promise<boolean>;
    /** 프로젝트 파일 열기와 같은 길로 연다. 물음에서 그만뒀으면 "cancelled", 열지 못했으면 까닭 */
    onopen: (file: File) => Promise<"opened" | "cancelled" | { readonly problem: string }>;
    onerror: (message: string) => void;
    onflash: (message: string) => void;
    /** 백업에 함께 담을 악구 (실험실 phraseBank) */
    phrases: () => readonly StoredPhrase[];
    /** 백업의 악구를 보관함에 더하고 결과를 글로 돌려준다. 없으면 더하기를 두지 않는다 */
    onphrases: ((items: readonly StoredPhrase[]) => string) | undefined;
  }

  let { phrases, onphrases, source, appVersion, onsave, onopen, onerror, onflash }: Props = $props();

  let input: HTMLInputElement;
  let saving = $state.raw<BackupSource | undefined>(undefined);
  /** 고른 백업 파일. 사용자가 창을 닫기 전까지 기억해, 곡을 하나 연 뒤에 다시 부르면 파일을 다시 고르지 않는다 */
  let chosen = $state.raw<{ readonly file: File; readonly content: BackupContent; readonly works: readonly WorkSummary[] } | undefined>(undefined);
  let opened = $state.raw<ReadonlySet<BackupSong>>(new Set());
  let listOpen = $state(false);

  /** 백업 받기 창을 연다 */
  export async function openSave(): Promise<void> {
    if (!saving) saving = await source();
  }

  /** 백업에서 곡 열기. 고른 파일이 있으면 그 목록을, 없으면 파일을 고르게 한다 */
  export async function openList(): Promise<void> {
    if (chosen) {
      const file = chosen;
      chosen = { ...file, works: (await source()).works };
      listOpen = true;
      return;
    }
    if (!canOpenFile) return input.click();
    const picked = await pickOpenFile([".zip"]);
    if (picked === "cancelled") return;
    if (!picked) return input.click();
    await openFile(picked.file);
  }

  /** 압축 파일을 받아 곡 목록을 띄운다 (열기와 끌어다 놓기도 여기로 온다) */
  export async function openFile(file: File): Promise<void> {
    try {
      const content = await readBackup(file);
      chosen = { file, content, works: (await source()).works };
      opened = new Set();
      listOpen = true;
      onerror("");
    } catch (e) {
      onerror(t(reasonOf(e), { name: file.name }));
    }
  }

  /** 모든 창을 닫는다 (창 자리 오류 경계의 닫기) */
  export function close(): void {
    saving = undefined;
    listOpen = false;
    chosen = undefined;
  }

  function reasonOf(e: unknown) {
    if (e instanceof NotBackupError) return "ui.backupNotOurs" as const;
    if (e instanceof ZipReadError) return ({ notZip: "ui.backupNotOurs", broken: "ui.backupBroken", unsupported: "ui.backupUnsupported", tooLarge: "ui.backupTooLarge" } as const)[e.reason];
    // 고른 뒤에 옮기거나 지운 파일
    return "ui.backupUnreadable" as const;
  }

  function onInput() {
    const file = input.files?.[0];
    input.value = "";
    if (file) void openFile(file);
  }

  /** 곡 하나를 연다. 열었으면 창을 닫고, 못 열었으면 까닭을 돌려준다 */
  async function openSong(song: BackupSong): Promise<string | undefined> {
    const from = chosen;
    if (!from) return undefined;
    let file: File;
    try {
      file = await readBackupSong(from.file, song);
    } catch (e) {
      return t(e instanceof ZipReadError ? "ui.backupSongBroken" : "ui.backupUnreadable", { name: from.file.name });
    }
    const done = await onopen(file);
    if (done === "cancelled") return undefined;
    if (done !== "opened") return done.problem || t("ui.backupSongBroken");
    opened = new Set([...opened, song]);
    listOpen = false;
    return undefined;
  }
</script>

<input type="file" accept={fileAccept(".zip")} onchange={onInput} hidden bind:this={input} data-backup-input />

{#if saving}
  <BackupSaveDialog source={saving} phrases={phrases()} {appVersion} {onsave} {onflash} onclose={() => (saving = undefined)} />
{/if}
{#if listOpen && chosen}
  <BackupOpenDialog
    fileName={chosen.file.name}
    content={chosen.content}
    works={chosen.works}
    {opened}
    onopen={openSong}
    {onphrases}
    onclose={() => {
      listOpen = false;
      chosen = undefined;
    }}
  />
{/if}
