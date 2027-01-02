<script lang="ts" module>
  import type { SyncState } from "./driveSync";
  import { i18n, t } from "./i18n.svelte";

  /** 상태줄에 보일 글. 드라이브에 이어지지 않은 곡이면 undefined */
  export function driveStateText(s: SyncState): string | undefined {
    switch (s.at) {
      case "none":
        return undefined;
      case "synced":
        return t("ui.driveStateSynced", { time: new Date(s.time).toLocaleTimeString(i18n.locale, { hour: "2-digit", minute: "2-digit" }) });
      case "checking":
        return t("ui.driveStateChecking");
      case "uploading":
        return t("ui.driveStateUploading");
      case "pending":
        return t("ui.driveStatePending");
      case "offline":
        return t("ui.driveStateOffline");
      case "waiting":
        return t("ui.driveStateWaiting");
      case "login":
        return t("ui.driveStateLogin");
      case "otherTab":
        return t("ui.driveStateOtherTab");
      case "attention":
        return t("ui.driveStateAttention");
    }
  }
</script>

<script lang="ts">
  import { PROJECT_EXTENSION } from "@mmlce/fileio";

  /** 상태줄의 드라이브 표시를 누르면 펼치는 메뉴 (드라이브 자동 이어 쓰기). 곡 파일을 다루는 일이라 세 보기에서 같다 */
  interface Props {
    state: SyncState;
    onnow: () => void;
    onask: () => void;
    onlogin: () => void;
    onbackups: () => void;
    onoff: () => void;
  }
  let { state, onnow, onask, onlogin, onbackups, onoff }: Props = $props();

  const help = $derived.by(() => {
    if (state.at === "synced") return t("ui.driveHelpSynced");
    if (state.at === "pending") return t("ui.driveHelpPending");
    if (state.at === "offline") return t("ui.driveHelpOffline");
    if (state.at === "waiting") return t("ui.driveHelpWaiting");
    if (state.at === "otherTab") return t("ui.driveHelpOtherTab");
    if (state.at === "login") return t("ui.driveHelpLogin");
    if (state.at !== "attention") return "";
    if (state.why === "conflict") return t("ui.driveHelpConflict");
    if (state.why === "gone") return t("ui.driveGoneAuto");
    if (state.why === "newer") return t("ui.driveHelpNewer");
    if (state.why === "unreadable") return t("ui.driveHelpUnreadable");
    if (state.why === "quota") return t("ui.driveQuota");
    if (state.why === "tooLarge") return t("ui.driveTooLarge", { ext: PROJECT_EXTENSION });
    return t("ui.driveHelpStorage");
  });
  const asks = $derived(state.at === "attention" && (state.why === "conflict" || state.why === "gone"));
</script>

<p class="head">{driveStateText(state)}</p>
{#if help}<p class="muted">{help}</p>{/if}
{#if state.at === "login"}
  <button onclick={onlogin}>{t("ui.driveLogin")}</button>
{:else if asks}
  <button onclick={onask}>{t("ui.driveChoose")}…</button>
{:else if state.at !== "otherTab"}
  <button onclick={onnow}>{t(state.at === "waiting" ? "ui.driveReceiveNow" : "ui.driveSyncNow")}</button>
{/if}
<button onclick={onbackups}>{t("ui.driveBackups")}…</button>
<button onclick={onoff}>{t("ui.driveAutoOff")}</button>

<style>
  p {
    margin: 0 0 4px;
    overflow-wrap: anywhere;
  }
  .head {
    font-weight: 600;
  }
</style>
