import { expect, openApp, test } from "./fixtures";

// 공통 UI 규격 2판 덧붙임 7 (1.1.0-beta.12): 언어별 글꼴 차례, 고르는 칸 꺾쇠, 바이노트 색의 가림막·위험 단추 글

const LOCALES = [
  { locale: "ko", lang: "ko" },
  { locale: "en", lang: "en" },
  { locale: "ja", lang: "ja", font: "Pretendard JP" },
  { locale: "zh-Hans", lang: "zh-Hans", font: "Noto Sans SC" },
  { locale: "zh-TW", lang: "zh-Hant-TW", font: "Noto Sans TC" },
];

for (const l of LOCALES) {
  test(`${l.locale}: --font-body는 바이노트 언어별 글꼴 차례(--ui-font)를 쓴다 (tokens.css :lang 줄에 덮이지 않음)`, async ({ page }) => {
    await page.addInitScript((loc) => localStorage.setItem("mmlce.locale", loc), l.locale);
    await page.goto("./");
    await expect(page.locator("html")).toHaveAttribute("lang", l.lang);
    const { body, ui, family } = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return { body: s.getPropertyValue("--font-body").trim(), ui: s.getPropertyValue("--ui-font").trim(), family: getComputedStyle(document.body).fontFamily };
    });
    expect(body).toBe(ui);
    // 바이노트 차례에만 있는 기기 대체 글꼴 (규격 줄에는 없다)
    expect(body).toMatch(l.locale === "ja" ? /Hiragino Sans/ : l.locale.startsWith("zh") ? /PingFang/ : /Malgun Gothic/);
    if (l.font) expect(family).toContain(l.font);
  });
}

test("고르는 칸은 기본 화살표 대신 꺾쇠를 그리고 오른쪽 여백을 둔다, 바이노트 색 가림막·위험 단추 글은 예전 값", async ({ page }) => {
  // 처음 값이 모던 미니멀이 되어 바이노트 색을 고른 것으로 둔다
  await page.addInitScript(() => localStorage.setItem("mmlce.appearance", JSON.stringify({ palette: "classic", palettePicked: true })));
  await openApp(page);
  // 시작 화면에는 고르는 칸이 없어 설정 창 화면 칸의 테마 칸을 본다
  await page.getByRole("button", { name: "설정", exact: true }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "화면", exact: true }).click();
  const sel = page.locator("#set-theme");
  await expect(sel).toBeVisible();
  const st = await sel.evaluate((el) => {
    const s = getComputedStyle(el);
    return { appearance: s.appearance, image: s.backgroundImage, right: s.paddingRight };
  });
  expect(st.appearance).toBe("none");
  expect(st.image).toContain("linear-gradient");
  expect(st.right).toBe("28px");
  // 빌드가 색 글을 줄여 적으므로 칸 하나에 칠해 계산된 색으로 본다
  const v = await page.evaluate(() => {
    const d = document.createElement("div");
    d.style.background = "var(--scrim)";
    d.style.color = "var(--on-danger)";
    d.style.borderColor = "var(--dialog-scrim)";
    document.body.append(d);
    const s = getComputedStyle(d);
    const out = { scrim: s.backgroundColor, onDanger: s.color, dialog: s.borderTopColor };
    d.remove();
    return out;
  });
  expect(v.scrim).toBe("rgba(0, 0, 0, 0.4)");
  expect(v.onDanger).toBe("rgb(255, 255, 255)");
  expect(v.dialog).toBe("rgba(0, 0, 0, 0.1)");
});

test("모던 미니멀에서는 모달 대화 창 뒤에 규격 가림막(--scrim, 바탕 60%)이 깔린다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mmlce.labs", "1");
    localStorage.setItem("mmlce.appearance", JSON.stringify({ palette: "modern", theme: "light" }));
  });
  await openApp(page);
  await page.getByRole("button", { name: "MML@ 붙여넣기" }).first().click();
  const back = await page.locator("dialog[open]").evaluate((d) => getComputedStyle(d, "::backdrop").backgroundColor);
  expect(back).toBe("rgba(245, 246, 248, 0.6)");
});
