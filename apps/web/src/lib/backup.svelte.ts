import { i18n } from "./i18n.svelte";
import { loadStored, saveStored } from "./persist";

/** 마지막으로 전체 백업을 저장한 때 (이 브라우저의 값이라 설정 파일로 옮기지 않는다) */
const LAST_KEY = "mmlce.backup.last";

export const backupLast = $state<{ at: number | undefined }>({
  at: loadStored(LAST_KEY, (raw) => {
    const at = Number(raw);
    return raw && Number.isFinite(at) && at > 0 ? at : undefined;
  }),
});

export function setBackupLast(at: number): void {
  backupLast.at = at;
  saveStored(LAST_KEY, String(at));
}

/** "12월 24일". 올해가 아니면 해도 적는다 */
export function backupDay(at: number): string {
  const date = new Date(at);
  return date.toLocaleDateString(i18n.locale, { ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }), month: "long", day: "numeric" });
}
