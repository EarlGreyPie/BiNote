import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { dropBackdrop, getBackdrop, putBackdrop } from "../src/lib/backdropStore";

// 녹화 꾸미기 배경 이미지 저장소: 이 작업 id로 넣은 이미지가 곡에 적힌 (옛) 이름보다 앞선다

describe("getBackdrop", () => {
  it("이 작업의 이미지는 곡에 적힌 이름이 옛것이어도 그대로 돌려준다 (Codex 지적)", async () => {
    expect(await putBackdrop("w-a", "A.png", new Blob(["a"]))).toBe(true);
    // 다른 작업에도 A가 있다 (이것으로 덮어쓰면 안 된다)
    expect(await putBackdrop("w-other", "A.png", new Blob(["old"]))).toBe(true);
    // A로 자동 보존된 뒤 곡은 안 고치고 B로 바꿨다
    expect(await putBackdrop("w-a", "B.png", new Blob(["b"]))).toBe(true);
    const got = await getBackdrop("w-a", "A.png");
    expect(got?.name).toBe("B.png");
    expect(await got?.blob.text()).toBe("b");
    // 이름이 없어도 이 작업 것을 찾는다
    expect((await getBackdrop("w-a"))?.name).toBe("B.png");
  });

  it("이 작업에 없으면 같은 이름의 최근 이미지를 옮겨 쓰고, 이름이 없으면 찾지 않는다", async () => {
    expect(await putBackdrop("w-src", "C.png", new Blob(["c"]))).toBe(true);
    expect(await getBackdrop("w-new")).toBeUndefined();
    const moved = await getBackdrop("w-new", "C.png");
    expect(moved?.work).toBe("w-new");
    expect(await moved?.blob.text()).toBe("c");
    await dropBackdrop("w-new");
    await dropBackdrop("w-src");
    expect(await getBackdrop("w-new", "C.png")).toBeUndefined();
  });
});
