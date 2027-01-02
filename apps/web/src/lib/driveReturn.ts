/** 구글 로그인에 다녀온 주소(?drive=save.작업id). 서버 함수(server/driveAuth.ts)가 붙인다 */
export interface DriveReturn {
  /** sync: 자동 이어 쓰기 상태 표시에서 로그인했다 (창을 열지 않고 이어서 맞춘다) */
  readonly mode: "save" | "open" | "sync";
  /** 떠날 때 고치던 작업 */
  readonly workId?: string;
  readonly error?: string;
}

export function driveReturn(search: string): DriveReturn | undefined {
  const query = new URLSearchParams(search);
  const [, mode, workId] = /^(save|open|sync)(?:\.([\w-]{1,64}))?$/.exec(query.get("drive") ?? "") ?? [];
  if (!mode) return undefined;
  const error = query.get("drive-error")?.replace(/[^\w-]/g, "").slice(0, 40);
  return { mode: mode as DriveReturn["mode"], ...(workId ? { workId } : {}), ...(error ? { error } : {}) };
}

/** 돌아온 표시를 뗀 주소 (새로고침해도 다시 저장하지 않게) */
export function withoutDriveReturn(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("drive");
  url.searchParams.delete("drive-error");
  return url.href;
}

export function driveLoginUrl(base: string, back: { readonly mode: DriveReturn["mode"]; readonly workId?: string | undefined }): string {
  const url = new URL("auth/login", base);
  url.searchParams.set("back", back.workId ? `${back.mode}.${back.workId}` : back.mode);
  return url.href;
}
