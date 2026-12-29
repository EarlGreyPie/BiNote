import { expect, type Locator, type Page } from "@playwright/test";

/** 화음 이름 줄을 짚는 시험들이 함께 쓰는 손동작 (chordRow, reharm) */

export const VIEWS = ["피아노롤", "타브", "오선보"] as const;
export type View = (typeof VIEWS)[number];
export async function openView(page: Page, view: View) {
  const button = page.locator(".topbar, .toolbar").getByRole("button", { name: view, exact: true }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  if (view === "오선보") await expect(page.locator("section.staff.full .chunk svg").first()).toBeVisible({ timeout: 20_000 });
}

export const surface = (page: Page, view: View): Locator =>
  page.locator(view === "피아노롤" ? ".roll canvas" : view === "타브" ? ".tab canvas" : "section.staff.full .chord-band").first();
export const tip = (page: Page) => page.locator(".chord-tip");

/** 마우스를 옮긴 자리의 풍선에 적힌 화음 이름. 없으면 undefined */
export async function nameAt(page: Page, x: number, y: number): Promise<string | undefined> {
  await page.mouse.move(x, y);
  return page.evaluate(() => new Promise<string | undefined>((done) => requestAnimationFrame(() => done(document.querySelector(".chord-tip strong")?.textContent ?? undefined))));
}

/** 곡 처음의 이름이 있는 자리. 줄이 없으면 undefined */
export async function firstSpot(page: Page, view: View): Promise<{ x: number; y: number } | undefined> {
  const box = await surface(page, view).boundingBox({ timeout: 2_000 }).catch(() => null);
  if (!box) return undefined;
  const ys = view === "오선보" ? [box.y + box.height / 2] : Array.from({ length: 13 }, (_, i) => box.y + 32 + i * 6);
  const xs = view === "오선보" ? Array.from({ length: 24 }, (_, i) => box.x + 4 + i * 8) : view === "피아노롤" ? [box.x + 48] : [box.x + 35];
  for (const y of ys) for (const x of xs) if ((await nameAt(page, x, y)) !== undefined) return { x, y };
  return undefined;
}

/** 줄을 따라가며 보이는 이름을 차례대로 모은다 */
export async function readNames(page: Page, view: View): Promise<string[]> {
  const at = await firstSpot(page, view);
  if (!at) return [];
  const names: string[] = [];
  for (let x = at.x; x < Math.min(1230, at.x + 1000); x += 7) {
    const text = await nameAt(page, x, at.y);
    if (text !== undefined && names.at(-1) !== text) names.push(text);
  }
  return names;
}
