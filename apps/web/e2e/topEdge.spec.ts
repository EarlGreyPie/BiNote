import type { Page } from "@playwright/test";
import { expect, openApp, pasteAsNewSong, SAMPLE_MML, test } from "./fixtures";

// 아이패드 홈 화면 앱의 위 띠 흐림(iPadOS 26~ Liquid Glass). 흐림은 크로미움에 없어 화면으로는 볼 수 없다.
// WebKit이 흐림 대신 단색을 쓰는 조건(LocalFrameView::fixedContainerEdges)을 위 띠가 지키는지만 본다

/** 맨 위 가운데(4px 아래)에서 위로 올라가며 처음 만나는 sticky·fixed 칸 */
const topEdge = (page: Page) =>
  page.evaluate(() => {
    let el = document.elementFromPoint(innerWidth / 2, 4);
    while (el) {
      const style = getComputedStyle(el);
      if (style.position === "sticky" || style.position === "fixed") {
        const box = el.getBoundingClientRect();
        return {
          topbar: el.classList.contains("topbar"),
          top: box.top,
          tall: box.height > 10,
          wide: box.width >= innerWidth * 0.9,
          // 불투명한 색은 rgb(...)로 나온다 (비치면 rgba)
          opaque: style.backgroundColor.startsWith("rgb("),
          backdrop: style.backdropFilter,
        };
      }
      el = el.parentElement;
    }
    return undefined;
  });

const SOLID = { topbar: true, top: 0, tall: true, wide: true, opaque: true, backdrop: "none" };

for (const [name, width, height] of [["가로", 1376, 1032], ["세로", 1032, 1376], ["화면 분할", 688, 1032]] as const) {
  for (const layout of ["classic", "new"] as const) {
    for (const colorScheme of ["dark", "light"] as const) {
      test(`위 띠가 화면 맨 위를 불투명한 한 색으로 채운다 (${name}, ${layout}, ${colorScheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme });
        await page.addInitScript((l) => localStorage.setItem("mmlce.shell", JSON.stringify({ layout: l, layoutPicked: true })), layout);
        await openApp(page);
        // 시작 화면과 곡을 연 화면 둘 다 본다
        expect(await topEdge(page)).toEqual(SOLID);
        await pasteAsNewSong(page, SAMPLE_MML);
        await expect(page.locator("dialog[open]")).toHaveCount(0);
        expect(await topEdge(page)).toEqual(SOLID);
      });
    }
  }
}
