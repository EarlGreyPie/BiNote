/**
 * 시험용 구글 드라이브. 바이노트가 쓰는 요청만 받고, 저장할 때마다 새 버전을 쌓는다. 실제 드라이브처럼 버전을 확인하지 않고 덮어쓴다.
 * 단위 시험은 fetcher로, 화면 시험은 answer로 쓴다
 */
interface Version {
  id: string;
  modifiedTime: string;
  text: string;
  /** 계속 보관(keepForever). 켜지 않은 버전의 내용은 주지 않는다 (구글 문서의 약속. 실제로는 주기도 한다) */
  kept?: boolean;
}
interface FakeFile {
  id: string;
  name: string;
  trashed: boolean;
  appProperties: Record<string, string>;
  versions: Version[];
  /** 들어 있는 폴더. 없으면 내 드라이브 맨 위 */
  parent: string | undefined;
}
interface FakeFolder {
  id: string;
  name: string;
  trashed: boolean;
  appProperties: Record<string, string>;
}
export interface Answer {
  status: number;
  body: string;
}

export class FakeDrive {
  files: FakeFile[] = [];
  /** 만든 순서대로 */
  folders: FakeFolder[] = [];
  /** 요청이 드라이브에 닿기 전·후에 끼어든다. "drop"을 돌려주면 답을 잃는다 (after면 저장은 된 채로) */
  before: ((method: string, url: URL) => "drop" | void) | undefined;
  after: ((method: string, url: URL) => "drop" | void) | undefined;
  /** 받은 저장 요청 (POST·PATCH) */
  writes: string[] = [];
  private n = 0;
  private clock = Date.UTC(2026, 11, 28, 12);

  /** 다른 기기가 저장했다 */
  saveElsewhere(id: string, text: string): void {
    const f = this.files.find((x) => x.id === id)!;
    f.appProperties = { ...f.appProperties, saveId: `other-${++this.n}` };
    f.versions.push(this.version(text));
  }
  textOf(name: string): string | undefined {
    return this.files.find((f) => f.name === name)?.versions.at(-1)?.text;
  }

  answer(method: string, href: string, body: string): Answer | undefined {
    const url = new URL(href);
    if (this.before?.(method, url) === "drop") return undefined;
    const got = this.handle(method, url, body);
    return this.after?.(method, url) === "drop" ? undefined : got;
  }
  readonly fetcher = (async (input: string, init: RequestInit = {}) => {
    const body = init.body instanceof Blob ? await init.body.text() : typeof init.body === "string" ? init.body : "";
    const got = this.answer(init.method ?? "GET", input, body);
    if (!got) throw new TypeError("Failed to fetch");
    return new Response(got.body, { status: got.status });
  }) as unknown as typeof fetch;

  private version(text: string): Version {
    this.clock += 1000;
    return { id: `r${++this.n}`, modifiedTime: new Date(this.clock).toISOString(), text };
  }
  private head(f: FakeFile): object {
    const last = f.versions.at(-1)!;
    return { id: f.id, name: f.name, trashed: f.trashed, appProperties: f.appProperties, headRevisionId: last.id, modifiedTime: last.modifiedTime };
  }
  private handle(method: string, url: URL, body: string): Answer {
    const ok = (value: unknown): Answer => ({ status: 200, body: typeof value === "string" ? value : JSON.stringify(value) });
    const none: Answer = { status: 404, body: "{}" };
    const [, id, revisions, revisionId] = /\/files(?:\/([^/]+))?(?:\/(revisions)(?:\/([^/]+))?)?$/.exec(url.pathname) ?? [];
    if (url.pathname.startsWith("/upload/")) {
      this.writes.push(`${method} ${id ?? ""}`.trim());
      const parts = body.split(/\r\n--binote-[\w-]+(?:--)?\r\n|^--binote-[\w-]+\r\n/).filter(Boolean);
      const [meta, text] = parts.map((p) => p.slice(p.indexOf("\r\n\r\n") + 4)) as [string, string];
      const fields = JSON.parse(meta) as { name?: string; parents?: string[]; appProperties: Record<string, string> };
      let f = this.files.find((x) => x.id === id);
      if (method === "PATCH" && !f) return none;
      const parent = fields.parents?.[0];
      if (parent && !this.folders.some((x) => x.id === parent)) return none;
      if (!f) this.files.push((f = { id: `f${++this.n}`, name: fields.name!, trashed: false, appProperties: {}, versions: [], parent }));
      f.appProperties = { ...f.appProperties, ...fields.appProperties };
      f.versions.push(this.version(text));
      return ok(this.head(f));
    }
    if (!id && method === "POST") {
      const made = { id: `d${++this.n}`, trashed: false, ...(JSON.parse(body) as { name: string; appProperties: Record<string, string> }) };
      this.folders.push(made);
      return ok(made);
    }
    if (!id) {
      const wanted = [...(url.searchParams.get("q") ?? "").matchAll(/key='(\w+)' and value='([^']+)'/g)];
      const fits = (f: FakeFile | FakeFolder) => !f.trashed && wanted.every(([, k, v]) => f.appProperties[k!] === v);
      if (url.searchParams.get("q")!.includes("mimeType=")) return ok({ files: this.folders.filter(fits) });
      const found = this.files.filter(fits);
      return ok({ files: found.map((f) => this.head(f)).reverse() });
    }
    const dir = this.folders.find((x) => x.id === id);
    if (dir) return ok(dir);
    const f = this.files.find((x) => x.id === id);
    if (!f) return none;
    if (!revisions) return ok(url.searchParams.get("alt") === "media" ? f.versions.at(-1)!.text : this.head(f));
    if (!revisionId) return ok({ revisions: f.versions.map((v) => ({ id: v.id, modifiedTime: v.modifiedTime })) });
    const v = f.versions.find((x) => x.id === revisionId);
    if (!v) return none;
    if (method === "PATCH") {
      v.kept = (JSON.parse(body) as { keepForever: boolean }).keepForever;
      return ok({ id: v.id });
    }
    return v.kept ? ok(v.text) : { status: 403, body: JSON.stringify({ error: { errors: [{ reason: "fileNotDownloadable" }] } }) };
  }
}
