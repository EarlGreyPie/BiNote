import { pcEnvironmentNow } from "./basicScriptor";
import { deviceKind } from "./deviceKind";
import { t } from "./i18n.svelte";
import { DRIVE_AUTO_ON, DRIVE_ON } from "./labs.svelte";
import { loadStored, saveStored } from "./persist";

/** 설정 → 저장 → 드라이브 자동 이어 쓰기 (이 기기에만, 처음 값 끔)와 다른 기기에 보일 이 기기의 이름 */
const ON_KEY = "mmlce.driveAuto";
const NAME_KEY = "mmlce.deviceName";
const OFFERED_KEY = "mmlce.driveAuto.offered";
/** 로그인하고 돌아왔을 때의 안내를 보았다 */
const INTRO_KEY = "mmlce.driveAuto.intro";
/** 드라이브 표시 칸(124바이트)에 들어가는 길이 */
export const DEVICE_NAME_MAX = 20;

export const driveAutoPrefs = $state({
  on: loadStored(ON_KEY, (raw) => raw === "1"),
  /** 직접 정한 이름. 비었으면 기기 종류로 */
  name: loadStored(NAME_KEY, (raw) => (raw ?? "").slice(0, DEVICE_NAME_MAX)),
});

/** 자동 이어 쓰기를 쓸 수 있는 앱인지 (설정·명령·상태 표시가 보인다) */
export const driveAutoShown = (): boolean => DRIVE_ON && DRIVE_AUTO_ON;
// 다른 탭에서 켜거나 껐으면 이 탭도 따른다. 끈 뒤에 이 탭만 계속 올리지 않게 한다
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    if (e.key === ON_KEY) driveAutoPrefs.on = e.newValue === "1";
  });
/** 이 기기에서 자동으로 맞춘다 */
export const driveAutoActive = (): boolean => driveAutoShown() && driveAutoPrefs.on;

export function setDriveAuto(on: boolean): void {
  driveAutoPrefs.on = on;
  saveStored(ON_KEY, on ? "1" : "0");
}
export function setDeviceName(name: string): void {
  driveAutoPrefs.name = name.trim().slice(0, DEVICE_NAME_MAX);
  saveStored(NAME_KEY, driveAutoPrefs.name);
}

export function defaultDeviceName(): string {
  if (typeof navigator === "undefined") return "PC";
  const ua = navigator.userAgent;
  const kind = deviceKind(pcEnvironmentNow(), ua, Math.min(screen.width, screen.height));
  if (/iPhone|iPod/.test(ua)) return t("ui.deviceIphone");
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return t("ui.deviceIpad");
  return kind === "pc" ? "PC" : t(kind === "phone" ? "ui.devicePhone" : "ui.deviceTablet");
}
export const deviceName = (): string => driveAutoPrefs.name || defaultDeviceName();

/** 로그인하고 돌아온 드라이브 창에 자동 이어 쓰기 안내와 스위치를 넣을지. 기기마다 한 번, 아직 켜지 않았을 때만 */
export const driveIntroDue = (): boolean => driveAutoShown() && !driveAutoPrefs.on && !loadStored(INTRO_KEY, (raw) => raw === "1");
/** 안내를 보였다. 로그인할 때마다 묻지 않고, 저장한 뒤의 권유도 되풀이하지 않는다 */
export function driveIntroSeen(): void {
  saveStored(INTRO_KEY, "1");
  saveStored(OFFERED_KEY, "1");
}

/** 드라이브에 저장한 직후 "자동 이어 쓰기 켜기"를 권할지. 한 번만 권한다 */
export function offerDriveAuto(): boolean {
  if (!driveAutoShown() || driveAutoPrefs.on || loadStored(OFFERED_KEY, (raw) => raw === "1")) return false;
  saveStored(OFFERED_KEY, "1");
  return true;
}
