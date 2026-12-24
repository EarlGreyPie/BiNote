import { describe, expect, it } from "vitest";
import { mayClearUnused } from "../src/lib/storageSpace";

const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

describe("며칠 쓰지 않으면 저장 자료를 지울 수 있는 브라우저", () => {
  it("Safari와 아이패드·아이폰의 브라우저만이고, 홈 화면 앱은 아니다", () => {
    expect(mayClearUnused(MAC_SAFARI, 0, false)).toBe(true);
    expect(mayClearUnused(MAC_SAFARI, 5, false)).toBe(true); // 아이패드는 맥으로 알린다
    expect(mayClearUnused(IPHONE_CHROME, 5, false)).toBe(true);
    expect(mayClearUnused(MAC_SAFARI, 5, true)).toBe(false);
    expect(mayClearUnused(MAC_CHROME, 0, false)).toBe(false);
    expect(mayClearUnused(ANDROID, 5, false)).toBe(false);
  });
});
