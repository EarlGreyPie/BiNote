import { expect, menu, openApp, pasteAsNewSong, SAMPLE_MML, test, trackTabs } from "./fixtures";

// MML로 내보내기 창의 붙여넣는 순서: 기본은 곡 순서, ▲ ▼로 직접 옮겼을 때만 바뀐다 (rc.4)

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, SAMPLE_MML);
  await expect(trackTabs(page)).toHaveCount(2);
});

test("체크를 껐다 켜도 곡 순서이고, ▼로 옮기면 직접 정한 순서대로 복사된다", async ({ page }) => {
  // 좁은 창: 게임 칸 목록이 한 단이라 고른 트랙 줄만 보인다 (넓은 창의 두 단은 아래 시험)
  await page.setViewportSize({ width: 900, height: 800 });
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "MML로 내보내기" })).toBeVisible();
  const tracks = dialog.locator(".track");
  const names = await tracks.locator("button.name").allTextContents();
  expect(names).toHaveLength(2);
  const order = dialog.getByRole("list", { name: "붙여넣는 순서" }).getByRole("listitem");

  // 좁은 화면에서는 한 줄로 접혀 있고, 누르면 펼친다
  const fold = dialog.getByRole("button", { name: "붙여넣는 순서", exact: true });
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  await expect(order).toHaveCount(0);
  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  // 처음엔 둘 다 미리 체크, 곡 순서. 고르는 목록에도 칸 번호가 붙는다
  await expect(order).toHaveCount(2);
  await expect(order.nth(0)).toContainText(names[0]!);
  await expect(order.nth(0)).toContainText("악보1");
  await expect(tracks.nth(0).locator(".slot")).toHaveText("1");
  await expect(tracks.nth(1).locator(".slot")).toHaveText("2");

  // 첫 트랙을 껐다 켜도 맨 뒤로 가지 않는다 (전에는 2번 칸으로 갔다)
  await tracks.nth(0).getByRole("checkbox").uncheck();
  await expect(order).toHaveCount(0);
  await tracks.nth(0).getByRole("checkbox").check();
  await expect(order.nth(0)).toContainText(names[0]!);
  await expect(order.nth(1)).toContainText(names[1]!);
  await expect(dialog.getByText("직접 정한 순서")).toHaveCount(0);

  // ▼로 옮기면 직접 정한 순서. 초점은 같은 줄(이제 2번 칸)의 ▲로 남는다
  await order.nth(0).getByRole("button", { name: /뒤 칸으로/ }).click();
  await expect(dialog.getByText("직접 정한 순서")).toBeVisible();
  await expect(order.nth(0)).toContainText(names[1]!);
  await expect(order.nth(1).getByRole("button", { name: /앞 칸으로/ })).toBeFocused();
  await expect(tracks.nth(0).locator(".slot")).toHaveText("2");
  // 손으로 옮긴 줄만 색이 다르다 (밀려난 줄은 그대로)
  await expect(order.nth(1)).toHaveClass(/moved/);
  await expect(order.nth(0)).not.toHaveClass(/moved/);
  await expect(tracks.nth(0).locator(".slot")).toHaveClass(/moved/);

  // 복사한 글의 칸 차례가 목록과 같다
  const before = await page.evaluate(() => window.__copied.length);
  await dialog.getByRole("button", { name: "선택한 트랙 복사" }).click();
  await expect.poll(() => page.evaluate(() => window.__copied.length)).toBe(before + 1);
  expect(await page.evaluate(() => window.__copied.at(-1))).toBe("MML@l2<v8ceg,l8v8cdefgab>c;");
});

test("곡 순서로를 누르면 곡 순서로 돌아간다", async ({ page }) => {
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const order = dialog.getByRole("list", { name: "붙여넣는 순서" }).getByRole("listitem");
  const first = (await order.nth(0).textContent())!;
  await order.nth(1).getByRole("button", { name: /앞 칸으로/ }).click();
  await expect(dialog.getByText("직접 정한 순서")).toBeVisible();
  await dialog.getByRole("button", { name: "곡 순서로" }).click();
  await expect(dialog.getByText("직접 정한 순서")).toHaveCount(0);
  await expect(order.nth(0)).toHaveText(first);
  await expect(order.nth(0)).not.toHaveClass(/moved/);
  await dialog.getByRole("button", { name: "선택한 트랙 복사" }).click();
  await expect.poll(() => page.evaluate(() => window.__copied.at(-1))).toBe("MML@l8v8cdefgab>c,l2<v8ceg;");
});

test("실험실: 넓은 화면에서 게임 칸 1-6이 오른쪽에 나란히 보이고, 손잡이를 끌어 칸을 바꾼다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.reload();
  await pasteAsNewSong(page, SAMPLE_MML);
  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const slots = dialog.locator("aside.slots");
  await expect(slots).toBeVisible();
  const lines = slots.getByRole("list", { name: "붙여넣는 순서" }).getByRole("listitem");
  // 고른 트랙 둘 + 남은 게임 칸 넷
  await expect(lines).toHaveCount(6);
  const names = await dialog.locator(".track button.name").allTextContents();
  await expect(lines.nth(0)).toContainText(names[0]!);

  // 둘째 줄 손잡이를 첫 줄 위로 끈다
  const grip = lines.nth(1).locator(".grip");
  const from = (await grip.boundingBox())!;
  const top = (await lines.nth(0).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, top.y + 2, { steps: 5 });
  await page.mouse.up();
  await expect(dialog.getByText("직접 정한 순서")).toBeVisible();
  await expect(lines.nth(0)).toContainText(names[1]!);
  await expect(dialog.locator(".track").nth(0).locator(".slot")).toHaveText("2");

  await dialog.getByRole("button", { name: "선택한 트랙 복사" }).click();
  await expect.poll(() => page.evaluate(() => window.__copied.at(-1))).toBe("MML@l2<v8ceg,l8v8cdefgab>c;");
});

test("실험실: 오르골 악보를 통째로 고르면 같이 붙는 소리 없는 트랙이 회색 줄로 보이고, 소리 나는 칸 뒤에 선이 있다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mmlce.labs", "1"));
  await page.reload();
  // 오르골 트랙 다섯: 악보 두 개(3 + 2)로 나뉜다
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const paste = page.locator("dialog[open]");
  await paste.locator("textarea").fill("MML@cde,efg,gab,c1,e1;");
  await paste.getByRole("combobox", { name: "악기" }).first().selectOption({ label: "오르골" });
  await paste.getByRole("button", { name: "새 곡으로 열기" }).click();
  await expect(paste).toHaveCount(0);

  await menu(page, "파일", /MML로 내보내기/);
  const dialog = page.locator("dialog[open]");
  const list = dialog.locator("aside.slots").getByRole("list", { name: "붙여넣는 순서" });
  await expect(list.locator("li[data-id]")).toHaveCount(3);
  await expect(list.locator("li.ghost").filter({ hasText: "소리 없음" })).toHaveCount(2);
  await expect(list.getByRole("separator")).toHaveText("여기부터 소리 안 남");
  // 소리 없는 줄에는 옮기는 단추가 없다
  await expect(list.getByRole("button", { name: /칸으로/ })).toHaveCount(6);
});

for (const size of [
  { name: "좁은 창", width: 500, height: 750 },
  { name: "폰", width: 390, height: 844 },
  { name: "낮은 창", width: 900, height: 650 },
]) {
  test(`${size.name}: 6트랙에서 순서를 접으면 바닥 줄이 낮고, 펼쳐도 복사 버튼이 화면 안에 있다`, async ({ page }) => {
    await page.reload();
    await pasteAsNewSong(page, "MML@cdef,efga,gab>c,c1,e1,g1;");
    await page.setViewportSize(size);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("MML로 내보내기");
    await page.getByRole("option", { name: /^MML로 내보내기/ }).first().click();
    const dialog = page.locator("dialog[open]");
    const copy = dialog.getByRole("button", { name: "선택한 트랙 복사" });
    const foot = dialog.locator("footer");
    await expect(dialog.locator(".track")).toHaveCount(6);
    await expect(copy).toBeInViewport({ ratio: 1 });
    // 바닥 줄은 창의 1/3보다 낮고, 트랙은 바닥 줄에 가려지지 않은 채 네 줄 넘게 보인다
    const [frame, low] = [(await dialog.boundingBox())!, (await foot.boundingBox())!];
    expect(low.height).toBeLessThan(frame.height / 3);
    const shown = await dialog.locator(".track").evaluateAll((rows, y) => rows.filter((r) => r.getBoundingClientRect().bottom <= y).length, low.y);
    expect(shown).toBeGreaterThanOrEqual(4);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/export-${size.width}.png` });
    await dialog.getByRole("button", { name: "붙여넣는 순서", exact: true }).click();
    await expect(dialog.getByRole("list", { name: "붙여넣는 순서" }).getByRole("listitem")).toHaveCount(6);
    await expect(copy).toBeInViewport({ ratio: 1 });
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/export-${size.width}-open.png` });
  });
}
