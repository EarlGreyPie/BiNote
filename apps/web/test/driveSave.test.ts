import { beforeEach, describe, expect, it } from "vitest";
import { DRIVE_MAX_BYTES, DriveError, makeDrive, makeToken, type Drive } from "../src/lib/driveApi";
import { driveLoginUrl, driveReturn, withoutDriveReturn } from "../src/lib/driveReturn";
import { openFromDrive, saveAsNew, saveToDrive, type DriveLink, type DriveSaved } from "../src/lib/driveSave";
import { FakeDrive } from "./fakeDrive";

let fake: FakeDrive;
let drive: Drive;

/** 기기 하나: 자기가 본 버전을 따로 기억한다 */
class Device {
  link: DriveLink | undefined;
  private n = 0;
  constructor(private readonly tag: string) {}
  private job(text: string, name: string) {
    return { drive, text, name, copyName: (n: string) => `${n} 사본${++this.n}`, link: this.link, keep: async (l: DriveLink) => void (this.link = l), newId: () => `${this.tag}${++this.n}`, wait: async () => {} };
  }
  save = (text: string, name = "곡.mme"): Promise<DriveSaved> => saveToDrive(this.job(text, name));
  saveNew = (text: string, name = "곡 2.mme"): Promise<DriveSaved> => saveAsNew(this.job(text, name));
  async open(id: string): Promise<string | undefined> {
    const got = await openFromDrive(drive, id);
    this.link = got?.link;
    return got?.text;
  }
}
/** 드라이브에 남은 모든 글 (버전 기록 말고 파일의 지금 내용) */
const heads = () => fake.files.map((f) => f.versions.at(-1)!.text).sort();
const isUpload = (method: string, url: URL) => method !== "GET" && url.pathname.startsWith("/upload/");

beforeEach(() => {
  fake = new FakeDrive();
  drive = makeDrive(async () => "token", fake.fetcher);
});

describe("BiNote 폴더", () => {
  const places = () => fake.files.map((f) => fake.folders.find((d) => d.id === f.parent)?.name);

  it("새 곡은 BiNote 폴더에 넣고, 폴더는 하나만 만든다 (다른 기기에서도)", async () => {
    await new Device("a").save("하나");
    drive = makeDrive(async () => "token", fake.fetcher);
    await new Device("b").save("둘", "곡 2.mme");
    expect(fake.folders).toHaveLength(1);
    expect(places()).toEqual(["BiNote", "BiNote"]);
    // 폴더는 곡 목록에 나오지 않는다
    expect(await drive.list()).toHaveLength(2);
  });

  it("맨 위에 있거나 다른 곳으로 옮긴 곡은 그 자리에서 계속 열리고 저장된다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    fake.files[0]!.parent = undefined;
    fake.folders = [];
    expect((await pad.save("둘")).state).toBe("saved");
    const pc = new Device("b");
    expect(await pc.open((await drive.list())[0]!.id)).toBe("둘");
    expect((await pc.save("셋")).state).toBe("saved");
    expect(places()).toEqual([undefined]);
    expect(heads()).toEqual(["셋"]);
    expect(fake.folders).toHaveLength(0);
  });

  it("폴더 이름을 바꿔도 그 폴더를 쓰고, 휴지통에 넣었거나 지웠으면 새로 만든다", async () => {
    await new Device("a").save("하나");
    fake.folders[0]!.name = "마비노기";
    await new Device("a").save("둘");
    expect(places()).toEqual(["마비노기", "마비노기"]);
    fake.folders[0]!.trashed = true;
    await new Device("a").save("셋");
    expect(places()[2]).toBe("BiNote");
    fake.folders.pop();
    await new Device("a").save("넷");
    expect(places()[3]).toBe("BiNote");
    expect(fake.folders).toHaveLength(2);
  });

  it("방금 만든 폴더가 찾기에 아직 안 나와도 하나 더 만들지 않는다", async () => {
    await new Device("a").save("하나");
    fake.folders[0]!.appProperties = {};
    await new Device("a").save("둘");
    expect(fake.folders).toHaveLength(1);
  });

  it("폴더를 만든 답을 잃어도 다시 저장하면 곡과 폴더가 하나씩이다", async () => {
    const pad = new Device("a");
    fake.after = (method, url) => {
      if (method !== "POST" || url.pathname.startsWith("/upload/")) return;
      fake.after = undefined;
      return "drop";
    };
    await expect(pad.save("하나")).rejects.toMatchObject({ trouble: "offline" });
    expect((await pad.save("하나")).state).toBe("saved");
    expect(fake.folders).toHaveLength(1);
    expect(places()).toEqual(["BiNote"]);
  });
});

describe("드라이브에 저장", () => {
  it("한 기기에서 저장한 곡이 다른 기기에서 그대로 열리고, 이어서 저장하면 같은 파일에 쌓인다", async () => {
    const [pad, pc] = [new Device("a"), new Device("b")];
    expect(await pad.save("하나")).toEqual({ state: "saved", name: "곡.mme", copies: [], unchecked: false });
    const [file] = await drive.list();
    expect(await pc.open(file!.id)).toBe("하나");
    expect((await pc.save("둘")).state).toBe("saved");
    expect(fake.files).toHaveLength(1);
    expect(fake.textOf("곡.mme")).toBe("둘");
  });

  it("다른 기기에서 바뀐 파일에는 쓰지 않는다. 따로 저장하면 둘 다 남고, 다음 저장은 새 파일로 간다", async () => {
    const [pad, pc] = [new Device("a"), new Device("b")];
    await pad.save("하나");
    await pc.open(fake.files[0]!.id);
    await pc.save("PC");
    const writes = fake.writes.length;
    expect((await pad.save("아이패드")).state).toBe("changed");
    // 다시 눌러도 마찬가지다
    expect((await pad.save("아이패드")).state).toBe("changed");
    expect(fake.writes).toHaveLength(writes);
    expect((await pad.saveNew("아이패드")).state).toBe("saved");
    expect(heads()).toEqual(["PC", "아이패드"].sort());
    expect((await pad.save("아이패드 2")).state).toBe("saved");
    expect(heads()).toEqual(["PC", "아이패드 2"].sort());
  });

  it("확인과 쓰기 사이에 다른 기기가 저장했으면 그 버전을 새 파일로 따로 남긴다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    const id = fake.files[0]!.id;
    fake.before = (method, url) => {
      if (!isUpload(method, url)) return;
      fake.before = undefined;
      fake.saveElsewhere(id, "PC");
    };
    expect(await pad.save("아이패드")).toEqual({ state: "saved", name: "곡.mme", copies: [expect.stringContaining("사본")], unchecked: false });
    expect(heads()).toEqual(["PC", "아이패드"].sort());
  });

  it("여는 사이에 다른 기기가 저장했으면 새 내용으로 다시 받아, 다음 저장이 그 곡을 덮어쓰지 않는다", async () => {
    const [pad, pc] = [new Device("a"), new Device("b")];
    await pad.save("하나");
    const id = fake.files[0]!.id;
    fake.after = (_method, url) => {
      if (url.searchParams.get("alt") !== "media") return;
      fake.after = undefined;
      fake.saveElsewhere(id, "그사이");
    };
    expect(await pc.open(id)).toBe("그사이");
    expect((await pc.save("PC")).state).toBe("saved");
    // 여는 일은 버전을 고정하지 않는다
    expect(fake.files[0]!.versions.some((v) => v.kept)).toBe(false);
  });

  it("지난 버전을 그냥 주는 드라이브에서는 버전을 고정하지 않는다", async () => {
    const asked: string[] = [];
    const d = makeDrive(async () => "token", (async (_url: string, init: RequestInit) => (asked.push(init.method ?? "GET"), new Response("PC"))) as unknown as typeof fetch);
    expect(await d.readRevision("f", "r")).toBe("PC");
    expect(asked).toEqual(["GET"]);
  });

  it("쓰자마자 다른 기기가 덮었으면 저장했다고 하지 않고 바뀌었다고 알린다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    const id = fake.files[0]!.id;
    fake.after = (method, url) => {
      if (!isUpload(method, url)) return;
      fake.after = undefined;
      fake.saveElsewhere(id, "PC");
    };
    expect((await pad.save("아이패드")).state).toBe("changed");
    await pad.saveNew("아이패드");
    expect(heads()).toEqual(["PC", "아이패드"].sort());
  });

  it("저장은 됐는데 답을 못 받았으면, 다시 저장할 때 제 저장을 남의 것으로 보지 않는다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    fake.after = (method, url) => (isUpload(method, url) ? "drop" : undefined);
    await expect(pad.save("둘")).rejects.toMatchObject({ trouble: "offline" });
    fake.after = undefined;
    expect((await pad.save("셋")).state).toBe("saved");
    expect(fake.files).toHaveLength(1);
    expect(fake.textOf("곡.mme")).toBe("셋");
  });

  it("답을 못 받은 저장에 다른 버전이 끼어 있었어도 다음 저장이 따로 남긴다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    const id = fake.files[0]!.id;
    fake.before = (method, url) => {
      if (isUpload(method, url)) fake.saveElsewhere(id, "PC");
    };
    fake.after = (method, url) => (isUpload(method, url) ? "drop" : undefined);
    await expect(pad.save("둘")).rejects.toBeInstanceOf(DriveError);
    fake.before = fake.after = undefined;
    expect(await pad.save("셋")).toMatchObject({ state: "saved", copies: [expect.any(String)] });
    expect(heads()).toEqual(["PC", "셋"].sort());
  });

  it("답을 못 받은 뒤 다른 기기가 이어서 저장했으면 덮어쓰지 않는다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    fake.after = (method, url) => (isUpload(method, url) ? "drop" : undefined);
    await expect(pad.save("둘")).rejects.toBeInstanceOf(DriveError);
    fake.after = undefined;
    fake.saveElsewhere(fake.files[0]!.id, "PC");
    expect((await pad.save("셋")).state).toBe("changed");
    expect(fake.textOf("곡.mme")).toBe("PC");
  });

  it("새 파일을 만들고 답을 못 받았어도 같은 곡이 두 개 생기지 않는다", async () => {
    const pad = new Device("a");
    fake.after = (method, url) => (isUpload(method, url) ? "drop" : undefined);
    await expect(pad.save("하나")).rejects.toBeInstanceOf(DriveError);
    fake.after = undefined;
    expect((await pad.save("둘")).state).toBe("saved");
    expect(heads()).toEqual(["둘"]);
  });

  it("버전 목록을 못 읽으면 확인을 미뤘다고 알리고, 다음 저장이 낀 버전을 찾아 남긴다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    const id = fake.files[0]!.id;
    fake.before = (method, url) => {
      if (isUpload(method, url)) fake.saveElsewhere(id, "PC");
      else if (url.pathname.endsWith("/revisions")) return "drop";
    };
    expect(await pad.save("둘")).toMatchObject({ state: "saved", unchecked: true, copies: [] });
    fake.before = undefined;
    expect(await pad.save("셋")).toMatchObject({ state: "saved", unchecked: false, copies: [expect.any(String)] });
    expect(heads()).toEqual(["PC", "셋"].sort());
  });

  it("파일을 지웠거나 휴지통에 있으면 알리고, 새 파일로 저장할 수 있다", async () => {
    const pad = new Device("a");
    await pad.save("하나");
    fake.files[0]!.trashed = true;
    expect((await pad.save("둘")).state).toBe("gone");
    fake.files = [];
    expect((await pad.save("둘")).state).toBe("gone");
    expect((await pad.saveNew("둘")).state).toBe("saved");
    expect(heads()).toEqual(["둘"]);
  });

  it("5MB를 넘으면 드라이브에 보내기 전에 멈춘다", async () => {
    await expect(new Device("a").save("가".repeat(DRIVE_MAX_BYTES / 3 + 1))).rejects.toMatchObject({ trouble: "tooLarge" });
    expect(fake.writes).toEqual([]);
  });
});

describe("드라이브 출입증", () => {
  it("한 번 받은 것을 쓰고, 끝났다는 답(401)이면 한 번만 새로 받는다", async () => {
    let given = 0;
    const token = makeToken("https://app.test/binote/", (async (url: string) => {
      expect(url).toBe("https://app.test/binote/auth/token");
      return Response.json({ accessToken: `t${++given}`, expiresIn: 3600 });
    }) as unknown as typeof fetch);
    let refuse = 0;
    const d = makeDrive(token, (async (_url: string, init: RequestInit) => {
      const sent = (init.headers as Record<string, string>).Authorization;
      return sent === "Bearer t1" && refuse++ > 0 ? new Response("{}", { status: 401 }) : Response.json({ files: [] });
    }) as unknown as typeof fetch);
    await d.list();
    expect(given).toBe(1);
    await d.list();
    expect(given).toBe(2);
  });

  it("로그인이 없으면 login, 로그인 함수가 없는 곳이면 notReady, 연결이 없으면 offline", async () => {
    const trouble = (answer: () => Response) => makeToken("https://app.test/", (async () => answer()) as unknown as typeof fetch)().catch((e: DriveError) => e.trouble);
    expect(await trouble(() => Response.json({}, { status: 401 }))).toBe("login");
    expect(await trouble(() => new Response("<html>", { status: 200 }))).toBe("notReady");
    expect(await trouble(() => new Response("", { status: 405 }))).toBe("notReady");
    expect(await trouble(() => Response.json({}, { status: 502 }))).toBe("server");
    expect(
      await trouble(() => {
        throw new TypeError("offline");
      }),
    ).toBe("offline");
  });
});

describe("로그인에 다녀온 주소", () => {
  it("하던 일과 작업 id를 읽고, 모르는 모양은 버린다", () => {
    const url = new URL(driveLoginUrl("https://app.test/binote/", { mode: "save", workId: "ab-12" }));
    expect(url.href).toBe("https://app.test/binote/auth/login?back=save.ab-12");
    expect(driveReturn("?drive=save.ab-12")).toEqual({ mode: "save", workId: "ab-12" });
    expect(driveReturn("?drive=open&drive-error=denied")).toEqual({ mode: "open", error: "denied" });
    expect(driveReturn("?drive=erase.ab")).toBeUndefined();
    expect(driveReturn("")).toBeUndefined();
    expect(withoutDriveReturn("https://app.test/?drive=save.a&drive-error=x&k=1")).toBe("https://app.test/?k=1");
  });
});
