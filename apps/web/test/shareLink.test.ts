import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readProject, shareText } from "@mmlce/fileio";
import { SHARE_LINK_LIMIT, SHARE_TEST_LENGTHS, SHARE_TEXT_BYTES } from "../src/lib/shareLimits";
import { readShareLink, shareBase, shareLink, testLink } from "../src/lib/shareLink";

const BASE = "https://binote.pages.dev/";
const text = (id: string) => {
  const out = shareText(readProject(readFileSync(new URL(`../src/examples/${id}.mme`, import.meta.url), "utf8")).snapshots.find((s) => s.id === "final")!.song);
  if (!("text" in out)) throw new Error("blocked");
  return out.text;
};
const problem = (p: string) => ({ kind: "problem", problem: p });

describe("공유 링크", () => {
  it("예제 완성본 셋은 한도 안의 링크가 되고 그대로 읽힌다", async () => {
    for (const id of ["ode-to-joy", "danny-boy", "turkish-march"]) {
      const link = await shareLink(text(id), BASE);
      expect(link.length).toBeLessThan(SHARE_LINK_LIMIT / 2);
      expect(link).toMatch(/^https:\/\/binote\.pages\.dev\/#s=1\.[0-9a-z]+\.[\w-]+0$/);
      const back = await readShareLink(link);
      if (back?.kind !== "song") throw new Error(id);
      expect(shareText(back.song)).toEqual({ text: text(id) });
    }
  });

  it("앞뒤에 다른 글이 붙어도 링크를 찾는다", async () => {
    const link = await shareLink(text("ode-to-joy"), BASE);
    expect(await readShareLink(`이 곡 들어 봐: ${link} 어때?`)).toMatchObject({ kind: "song" });
    expect(await readShareLink(`${link}abc`)).toMatchObject({ kind: "song" });
    expect(await readShareLink("MML@cde;")).toBeUndefined();
  });

  it("어디서 잘려도, 한 글자가 바뀌어도 손상으로 본다", async () => {
    const link = await shareLink(text("ode-to-joy"), BASE);
    const start = link.indexOf("#s=") + 3;
    for (let n = start; n < link.length - 1; n += 7) expect(await readShareLink(link.slice(0, n)), `${n}`).toEqual(problem("broken"));
    // 맨 끝의 0은 읽지 않으므로 빠져도 된다
    expect(await readShareLink(link.slice(0, -1))).toMatchObject({ kind: "song" });
    for (const n of [link.length - 3, link.length - 20, link.length - 90]) {
      const swapped = link.slice(0, n) + (link[n] === "A" ? "B" : "A") + link.slice(n + 1);
      expect(await readShareLink(swapped), `${n}`).toEqual(problem("broken"));
    }
  });

  it("더 새 형식과 너무 크게 풀리는 글을 가려낸다", async () => {
    expect(await readShareLink(`${BASE}#s=2.4.abcd0`)).toEqual(problem("newer"));
    const bomb = await shareLink("c".repeat(SHARE_TEXT_BYTES + 1), BASE);
    expect(bomb.length).toBeLessThan(1000);
    expect(await readShareLink(bomb)).toEqual(problem("broken"));
  });

  it("앱 주소에서 ?와 # 뒤를 뗀다", () => {
    expect(shareBase("https://binote.pages.dev/app/?share-target#s=1.x")).toBe("https://binote.pages.dev/app/");
  });

  it("시험 링크는 길이가 딱 맞고, 잘리거나 바뀐 것을 알린다", async () => {
    for (const n of SHARE_TEST_LENGTHS) {
      const link = testLink(n, BASE);
      expect(link).toHaveLength(n);
      expect(await readShareLink(link)).toEqual({ kind: "test", got: n, full: n, whole: true });
      expect(await readShareLink(link.slice(0, 300))).toEqual({ kind: "test", got: 300, full: n, whole: false });
      expect(await readShareLink(link.slice(0, 299) + "." + link.slice(300))).toMatchObject({ whole: false });
    }
  });
});
