/**
 * Basic Scriptor 연결을 여는 열쇠(BSK1)를 읽고 검증한다. 규격은 dev docs/BASIC_SCRIPTOR_KEY.md.
 * 열쇠는 EarlGreyPie만 가진 비밀키로 서명한 짧은 글이고, 여기에는 공개키만 있다. 숨김 장치이지 보안 장치가 아니다:
 * 실제 제한은 Basic Scriptor를 받았는가와 그 이용 조건이 한다
 */

/** 주소의 # 뒤 머리. 뒤에 열쇠 글이 그대로 온다 */
const HASH = "#bs-key=";
/** 이보다 긴 글은 읽지 않는다 (보통 180자 안팎) */
const MAX = 600;

/** 공개키 표: 번호 → P-256 점 65바이트(04‖x‖y)의 base64url. 만드는 법은 dev docs/tools/bs-key.mjs */
export const BS_PUBLIC_KEYS: Readonly<Record<number, string>> = {
  // 비밀키는 EarlGreyPie의 PC에만 있다 (2027-01-02에 만듦)
  1: "BDGcAa9VmLpTZjYOlCqvzeDlAZDooj6AYII8_kirrb80qcdDpOaFUASaXo_Q_xiZhV9bzmom_VSIQmUjHJeW3xA",
};

/** 막은 열쇠의 id. 퍼진 열쇠를 다음 판에서 막을 때 더한다 */
export const BS_BLOCKED_IDS: readonly string[] = [];

export interface BsKey {
  readonly id: string;
  /** 끝나는 날 (YYYY-MM-DD, 그날 UTC 끝까지). 없으면 기한 없음 */
  readonly exp: string | undefined;
}

/**
 * - bad: 모양, 쓰임, 서명이 틀렸거나 막은 열쇠
 * - newer: 이 판이 모르는 머리(BSK2…)나 공개키 번호. 바이노트를 새로 고치면 맞을 수 있다
 * - unchecked: 이 브라우저가 검증하지 못함 (안전하지 않은 주소 등). 틀린 것과 다르므로 저장된 열쇠를 지우지 않는다
 */
export type KeyCheck = { readonly kind: "ok" | "expired"; readonly key: BsKey } | { readonly kind: "bad" | "newer" | "unchecked" };

export interface KeyRules {
  readonly keys: Readonly<Record<number, string>>;
  readonly blocked: readonly string[];
  /** 지금 시각 (ms) */
  readonly now: number;
}

/** 주소의 # 뒤가 열쇠면 그 글, 아니면 undefined */
export function keyInHash(hash: string): string | undefined {
  return hash.startsWith(HASH) ? hash.slice(HASH.length).trim() : undefined;
}

function bytesOf(text: string): Uint8Array<ArrayBuffer> | undefined {
  if (!/^[\w-]+$/.test(text)) return undefined;
  try {
    return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  } catch {
    return undefined;
  }
}

interface Payload extends BsKey {
  readonly k: number;
}

function payloadOf(text: string): Payload | undefined {
  const bytes = bytesOf(text);
  if (!bytes) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const { for: use, k, id, exp } = value as Record<string, unknown>;
  if (use !== "bs" || typeof k !== "number" || !Number.isInteger(k) || k < 1) return undefined;
  if (typeof id !== "string" || !/^[a-z0-9-]{1,32}$/.test(id)) return undefined;
  if (exp !== undefined && (typeof exp !== "string" || endOfDay(exp) === undefined)) return undefined;
  return { k, id, exp };
}

/** 그날(UTC)이 끝나는 시각. 없는 날짜면 undefined */
function endOfDay(day: string): number | undefined {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return undefined;
  const start = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(start) && new Date(start).toISOString().startsWith(day) ? start + 86_400_000 : undefined;
}

export async function checkKey(text: string, rules: KeyRules): Promise<KeyCheck> {
  if (text.length > MAX) return { kind: "bad" };
  const head = /^BSK(\d+)\./.exec(text)?.[1];
  if (head === undefined) return { kind: "bad" };
  if (head !== "1") return { kind: "newer" };
  const parts = text.split(".");
  const payload = parts.length === 3 ? payloadOf(parts[1]!) : undefined;
  const signature = parts.length === 3 ? bytesOf(parts[2]!) : undefined;
  if (!payload || signature?.length !== 64) return { kind: "bad" };
  const publicKey = Object.hasOwn(rules.keys, payload.k) ? rules.keys[payload.k] : undefined;
  if (publicKey === undefined) return { kind: "newer" };
  let valid: boolean;
  try {
    const key = await crypto.subtle.importKey("raw", bytesOf(publicKey) ?? new Uint8Array(), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch {
    return { kind: "unchecked" };
  }
  if (!valid || rules.blocked.includes(payload.id)) return { kind: "bad" };
  const key: BsKey = { id: payload.id, exp: payload.exp };
  return { kind: payload.exp !== undefined && rules.now >= endOfDay(payload.exp)! ? "expired" : "ok", key };
}
