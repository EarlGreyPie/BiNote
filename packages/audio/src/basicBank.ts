/**
 * 사운드뱅크 파일이 BiNote 기본 소리(BINOTE BASIC)인지 알아본다.
 * 기본 소리는 사이트에서 sf3·DLS로 따로 받을 수 있어, 사용자가 그 파일을 사운드팩으로 다시 올릴 수 있다.
 * 앱에 딸린 기본 소리와 같은 소리이므로 사용자 팩(앞 순위)으로 올리지 않고 앱의 기본 소리를 쓰게 한다.
 * 파일 이름은 바꿀 수 있으므로 파일 안 이름 칸(RIFF INFO INAM)으로 알아본다. sf2·sf3·DLS 모두 맨 위 LIST INFO에 있다.
 */

/** 파일 안 이름이 이것으로 시작하면 기본 소리. 2판까지는 "BiNote Basic Sound v2", 3판부터 "BINOTE BASIC v3" */
const BASIC_NAME = /^(BINOTE BASIC|BiNote Basic Sound)\b/;

const ascii = (bytes: Uint8Array, at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n));

/** RIFF 사운드뱅크(sf2·sf3·DLS)의 이름 칸. 못 찾으면 undefined */
export function soundBankName(buffer: ArrayBuffer): string | undefined {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== "RIFF") return undefined;
  const end = Math.min(bytes.length, 8 + view.getUint32(4, true));
  // 맨 위 덩어리들 가운데 LIST INFO를 찾는다
  for (let at = 12; at + 8 <= end; ) {
    const id = ascii(bytes, at, 4);
    const size = view.getUint32(at + 4, true);
    if (id === "LIST" && at + 12 <= end && ascii(bytes, at + 8, 4) === "INFO") {
      const stop = Math.min(end, at + 8 + size);
      for (let p = at + 12; p + 8 <= stop; ) {
        const sub = ascii(bytes, p, 4);
        const n = view.getUint32(p + 4, true);
        if (sub === "INAM") {
          const raw = bytes.subarray(p + 8, Math.min(stop, p + 8 + n));
          const zero = raw.indexOf(0);
          return new TextDecoder().decode(zero < 0 ? raw : raw.subarray(0, zero)).trim();
        }
        p += 8 + n + (n % 2);
      }
      return undefined;
    }
    at += 8 + size + (size % 2);
  }
  return undefined;
}

/** BiNote 기본 소리(BINOTE BASIC) 파일이면 true */
export function isBasicSoundBank(buffer: ArrayBuffer): boolean {
  const name = soundBankName(buffer);
  return name !== undefined && BASIC_NAME.test(name);
}
