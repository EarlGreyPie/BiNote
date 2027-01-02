/**
 * 명령 찾기 (공통 UI 규격 2판 "명령 찾기", Ctrl+K)의 찾기 규칙.
 *
 * 명령 목록과 글귀는 쓰는 쪽이 넘긴다. 여기는 "무엇을 쳤을 때 어느 명령을 어떤 차례로 보일지"만 정한다.
 * - 친 글을 빈칸으로 나눈 조각이 모두 이름·자리(메뉴 경로)·다른 이름(다른 언어 이름 등)·단축키 어딘가에 들어 있으면 보인다.
 * - 빈칸을 빼고도 맞춰 본다 ("템포목록"으로 "템포 목록"을 찾는다).
 * - 한글 자음만 친 조각은 초성으로 맞춘다 ("ㅌㅍ"로 "템포"를 찾는다).
 * - 차례: 이름이 친 글로 시작 → 다른 이름이 친 글과 같음 → 이름에 들어 있음 → 다른 이름이 친 글로 시작·들어 있음 → 자리·단축키에서만 맞음.
 *   같은 단계 안에서는 쓸 수 있는 명령이 먼저, 그다음은 넘긴 차례(메뉴 차례) 그대로.
 * @mmlce/ui · MIT (packages/ui/LICENSE)
 */

/** 명령 하나 */
export interface CommandEntry {
  /** 목록 안에서 겹치지 않는 이름 (줄 id에 쓴다) */
  readonly id: string;
  /** 보이는 이름 */
  readonly label: string;
  /** 메뉴 자리 (맨 위 메뉴, 하위 메뉴 …). 줄 아래 흐린 글로 보이고 찾기에도 쓴다 */
  readonly path: readonly string[];
  /** 단축키 표시 ("Ctrl+K") */
  readonly hint?: string | undefined;
  /** 지금 쓸 수 없음 (흐리게 보이고 실행하지 않는다) */
  readonly disabled?: boolean | undefined;
  /** 쓸 수 없는 까닭 (흐린 줄 아래에 보인다) */
  readonly reason?: string | undefined;
  /** 켜고 끄는 명령의 지금 상태 */
  readonly checked?: boolean | undefined;
  /** 줄 위에 올리면 뜨는 풀이 */
  readonly title?: string | undefined;
  /** 다른 이름 (다른 언어의 같은 메뉴 이름 등). 보이지 않고 찾기에만 쓴다 */
  readonly keywords?: readonly string[] | undefined;
  /** 메뉴 자리의 다른 이름 (다른 언어 메뉴 이름). 자리처럼 가장 낮은 단계로 찾는다 */
  readonly pathKeywords?: readonly string[] | undefined;
  readonly run: () => void;
}

const CHOSUNG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const ONLY_CONSONANTS = /^[ㄱ-ㅎ]+$/;

/** 맞춰 보기 좋게: 조합형 한글 모으기(NFC. NFKC는 자음 ㄱ-ㅎ을 첫소리 자모로 바꿔 초성 찾기를 깨므로 쓰지 않는다), 작은 글자, 말줄임표·마침표 셋 지우기, 빈칸 하나로 */
export function foldText(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(/…|\.\.\./g, " ").replace(/\s+/g, " ").trim();
}

/** 한글 음절을 초성으로 바꾼다 (한글이 아닌 글자는 그대로) */
export function chosung(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    out += c >= 0xac00 && c <= 0xd7a3 ? CHOSUNG[Math.floor((c - 0xac00) / 588)] : ch;
  }
  return out;
}

const squash = (s: string) => s.replace(/ /g, "");

/** 한 칸(이름·다른 이름 등)이 조각 하나를 품는지 */
function holds(field: string, token: string): boolean {
  if (field.includes(token) || squash(field).includes(squash(token))) return true;
  return ONLY_CONSONANTS.test(token) && chosung(squash(field)).includes(token);
}

/** 칸이 친 글로 시작하는지 (빈칸 빼고, 자음만이면 초성으로) */
function starts(field: string, query: string): boolean {
  const f = squash(field);
  const q = squash(query);
  if (f.startsWith(q)) return true;
  return ONLY_CONSONANTS.test(q) && chosung(f).startsWith(q);
}

/** 명령 하나의 맞음 단계 (작을수록 위). 맞지 않으면 undefined */
export function commandRank(entry: CommandEntry, query: string): number | undefined {
  const q = foldText(query);
  if (!q) return 0;
  const label = foldText(entry.label);
  const keywords = (entry.keywords ?? []).map(foldText);
  const rest = [...entry.path, ...(entry.pathKeywords ?? []), entry.hint ?? ""].map(foldText);
  const tokens = q.split(" ");
  const all = [label, ...keywords, ...rest];
  if (!tokens.every((tok) => all.some((f) => holds(f, tok)))) return undefined;
  if (starts(label, q)) return 0;
  // 친 말이 바로 이 명령의 다른 이름이면, 이름 어딘가에 그 말이 섞인 명령보다 위
  if (keywords.some((k) => squash(k) === squash(q))) return 1;
  if (holds(label, q)) return 2;
  if (keywords.some((k) => starts(k, q))) return 3;
  if (keywords.some((k) => holds(k, q))) return 4;
  if (tokens.every((tok) => holds(label, tok))) return 5;
  return 6;
}

/** 친 글에 맞는 명령을 차례대로. 빈 글이면 넘긴 차례 그대로 모두 */
export function searchCommands<T extends CommandEntry>(entries: readonly T[], query: string): T[] {
  if (!foldText(query)) return [...entries];
  const ranked: { entry: T; rank: number; order: number }[] = [];
  entries.forEach((entry, order) => {
    const rank = commandRank(entry, query);
    if (rank !== undefined) ranked.push({ entry, rank, order });
  });
  ranked.sort((a, b) => a.rank - b.rank || Number(!!a.entry.disabled) - Number(!!b.entry.disabled) || a.order - b.order);
  return ranked.map((r) => r.entry);
}
