/**
 * 지금 쓰는 단축키 표 (App이 키 설정을 고를 때마다 채운다). 보기(피아노롤·타브·오선보)가 자기 범위 키를 여기서 읽는다.
 * 보기 키를 표로 올린 beta.9 키 층(keymap.ts KEY_SCOPES)의 한 곳
 */
import { isApplePlatform } from "./applePlatform";
import { keyLabel, keyName, keysIn, PRESET_BINDINGS, scopedCommand, shownKeys, type Bindings, type CommandId, type KeyLike, type KeyScope, type PresetId } from "./keymap";

export const activeKeys = $state<{ bindings: Bindings; /** 지금 키 설정의 바탕 (내 키 설정이면 그 바탕) */ preset: PresetId }>({ bindings: PRESET_BINDINGS.mmlce, preset: "mmlce" });

/** 이 키 입력을 그 범위에서 받는 명령 (없으면 undefined) */
export function scopeCommandOf(e: KeyLike, scope: KeyScope, bindings: Bindings = activeKeys.bindings): CommandId | undefined {
  const key = keyName(e);
  return key ? scopedCommand(bindings, scope, key) : undefined;
}

const mac = isApplePlatform();

/** 버튼 툴팁 뒤에 붙이는 단축키 (" (Alt+R)"). 키가 없는 명령이면 빈 글 */
export function commandHint(command: CommandId): string {
  const key = shownKeys(keysIn(activeKeys.bindings, command, "common"), mac)[0];
  return key === undefined ? "" : ` (${keyLabel(key, mac)})`;
}
