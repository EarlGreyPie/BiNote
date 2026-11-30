import { expect, exportMml, openApp, pasteAsNewSong, test } from "./fixtures";

// 곡 메뉴 → 템포 ▸ → 점점 느리게·빠르게 (실험실에서 정식 메뉴로 옮김, 마디 줄로 자리를 고른다)

test("곡 메뉴 → 템포 ▸ → 점점 느리게·빠르게: 실험실 없이 열리고, 적은 범위마다 계단을 넣으며 실행 취소 한 번에 돌아간다", async ({ page }) => {
  await openApp(page);
  await pasteAsNewSong(page, "MML@t120l4cdefcdefcdefcdef,l2<cecedfdf;");
  const before = await exportMml(page);
  await page.getByRole("button", { name: "곡", exact: true }).click();
  await page.getByRole("menuitem", { name: /^템포/ }).click();
  await page.getByRole("menuitem", { name: /^점점 느리게·빠르게/ }).click();
  const dialog = page.getByRole("dialog");
  // 반복 구간도 고른 음도 없으면 마디 적기가 골라져 있고 커서 마디가 적혀 있다
  const bars = dialog.getByRole("textbox", { name: "마디 적기" });
  await expect(bars).toHaveValue("1");
  await bars.fill("1, 3:3-3");
  // 구간이 여럿이면 끝은 처음의 %
  await expect(dialog).toContainText("1:1 ~ 2:1: t120 → t90");
  await expect(dialog).toContainText("3:3 ~ 4:1: t120 → t90");
  // 음을 쪼개지 않기(기본 켬): 2분음표 가운데 계단은 건너뛰고 남은 계단 값은 그대로
  await expect(dialog).toContainText("템포 2개: t120 t100");
  // 없는 박은 읽지 못한다고 알린다
  await bars.fill("3:5");
  await expect(dialog).toContainText("그 마디에 없는 박이에요");
  await expect(dialog.getByRole("button", { name: "적용" })).toBeDisabled();
  await bars.fill("1, 3:3-3");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(dialog).toBeHidden();
  const out = await exportMml(page);
  expect(out).toContain("t100");
  // 2분음표 트랙을 &로 나누지 않는다
  expect(out).not.toContain("&");
  await page.getByRole("button", { name: "실행 취소" }).click();
  expect(await exportMml(page)).toBe(before);
});
