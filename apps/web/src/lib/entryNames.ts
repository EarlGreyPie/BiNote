/** 압축 파일이나 폴더에 여러 파일을 넣을 때의 이름 규칙 (트랙별 WAV 저장, 전체 백업) */

/** 이름 한 토막의 길이 상한 (글자). 파일 이름은 UTF-8로 255바이트까지인 곳이 있고 한글은 한 글자가 3바이트다 */
const MAX_PART = 80;
/** 글자 하나의 몫 (바이트). 이모지처럼 4바이트인 글자가 많으면 글자 수보다 먼저 이 한도에 걸린다 */
const BYTES_PER_CHAR = 3;
const encoder = new TextEncoder();

/** 파일 이름에 쓸 수 없는 글자를 _로 바꾼 한 토막. 빈 이름이면 빈 글. 길이는 max글자이면서 max × 3바이트까지다. 토막을 여럿 이으면 max를 나눠 준다 */
export function safeNamePart(text: string, max = MAX_PART): string {
  const safe = text.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "_").trim();
  let out = "";
  let bytes = 0;
  for (const c of [...safe].slice(0, max)) {
    bytes += encoder.encode(c).length;
    if (bytes > max * BYTES_PER_CHAR) break;
    out += c;
  }
  return out.replace(/[. ]+$/, "");
}

/** 같은 이름에는 확장자 앞에 " 2", " 3"을 붙인다. 대문자·소문자만 다른 이름도 같은 이름으로 본다 (윈도우·맥 폴더) */
export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  // 정규화가 다른 한글(NFC·NFD)도 맥에서는 같은 이름이다
  const keyOf = (name: string) => name.normalize("NFC").toLowerCase();
  return names.map((name) => {
    const ext = /\.[^.]+$/.exec(name)?.[0] ?? "";
    const base = name.slice(0, name.length - ext.length);
    let out = name;
    for (let n = 2; used.has(keyOf(out)); n++) out = `${base} ${n}${ext}`;
    used.add(keyOf(out));
    return out;
  });
}
