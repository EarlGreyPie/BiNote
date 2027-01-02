import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";
import { appNames, BETA_ICON_FILES, isBetaVersion } from "./src/lib/appName";
import { changelogSection } from "./src/lib/releaseNotes";
import { isLocaleFontSource, woff2Only } from "./src/lib/localeFontFiles";
import { pxToRemPlugin } from "./src/lib/uiScale";

/**
 * 빌드한 파일 목록을 서비스 워커(public/sw.js)에 적어 넣는다. 캐시 이름은 파일 이름(해시)으로 만들어,
 * 새로 배포하면 옛 캐시를 지우고 새 파일을 받는다
 */
function precacheList(info: { version: string }, notes: string, notesI18n: Record<string, string>): Plugin {
  let files: string[] = [];
  let outDir = "dist";
  return {
    name: "mmlce-precache",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    generateBundle(_, bundle) {
      // 실험실 받아 적기(basic-pitch·텐서플로)는 쓰는 사람만 처음 쓸 때 받는다: 미리 담지 않는다
      const lab = (f: string) => {
        const item = bundle[f]!;
        // 기타 프로 파일 읽기(alphaTab)도 처음 열 때 받는다 (src/lib/gpRead.ts)
        if (f.includes("pitch.worker") || f.includes("gp.worker")) return true;
        // 일본어·중국어 글꼴(조각 수십 MB와 그 선언 CSS)은 그 언어로 처음 볼 때 쓰는 것만 받는다 (src/lib/localeFont.ts)
        if (item.type === "asset" && item.originalFileNames.some(isLocaleFontSource)) return true;
        // 받아 적기 조각 = basic-pitch를 담은 조각 (텐서플로도 함께 든다). 앱 첫 화면 조각에는 들지 않는다
        return item.type === "chunk" && !item.isEntry && item.moduleIds.some((id) => id.includes("@spotify/basic-pitch") || id.includes("@coderline/alphatab"));
      };
      files = Object.keys(bundle).filter((f) => !f.endsWith(".map") && !lab(f));
    },
    writeBundle() {
      const path = join(outDir, "sw.js");
      // 스타일만 든 조각(글꼴 선언 등)의 .js는 목록을 만든 뒤에 빌드가 지운다. 없는 파일이 하나라도 있으면 서비스 워커가 설치되지 않는다
      // (없는 주소에 앱 페이지를 대신 주는 서버에서는 드러나지 않는다)
      files = files.filter((f) => existsSync(join(outDir, f)));
      const list = ["./", ...files.map((f) => `./${f}`), "./manifest.webmanifest", "./icon.svg", "./favicon.ico", "./apple-touch-icon.png",
        "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-192.png", "./icons/icon-maskable-512.png",
        "./licenses/GPL-3.0.txt", "./licenses/third-party.txt", "./licenses/fonts.txt"];
      let hash = 0;
      for (const ch of files.sort().join("|")) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      const sw = readFileSync(path, "utf8")
        // 바꿀 글은 함수로 넘긴다. 글을 그대로 넘기면 CHANGELOG 등에 든 $&·$'가 바꾸기 기호로 읽힌다
        .replace('const CACHE = "mmlce-dev";', () => `const CACHE = "mmlce-${hash.toString(36)}";`)
        .replace("const PRECACHE = [];", () => `const PRECACHE = ${JSON.stringify(list)};`)
        .replace('const VERSION = "dev";', () => `const VERSION = ${JSON.stringify(info.version)};`)
        .replace('const NOTES = "";', () => `const NOTES = ${JSON.stringify(notes)};`)
        .replace("const NOTES_I18N = {};", () => `const NOTES_I18N = ${JSON.stringify(notesI18n)};`);
      writeFileSync(path, sw);
      // 앱 자체 라이선스(GPL-3.0) 본문을 라이선스 고지 옆에 둔다. 정보 화면에서 오프라인으로도 열린다
      copyFileSync(new URL("../../LICENSE", import.meta.url), join(outDir, "licenses", "GPL-3.0.txt"));
    },
  };
}

/**
 * 실험실 받아 적기 모델(basic-pitch, Apache-2.0)을 패키지에서 꺼내 basic-pitch/ 아래에 둔다.
 * 빌드에는 그대로 옮기고(미리 담기 목록에는 넣지 않음), 개발 서버는 패키지 파일을 그대로 보낸다
 */
function basicPitchModel(): Plugin {
  const dir = join(dirname(createRequire(import.meta.url).resolve("@spotify/basic-pitch/package.json")), "model");
  const files = ["model.json", "group1-shard1of1.bin"];
  let outDir = "dist";
  return {
    name: "mmlce-basic-pitch-model",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = files.find((f) => req.url?.endsWith(`/basic-pitch/${f}`));
        if (!name) return next();
        res.setHeader("Content-Type", name.endsWith(".json") ? "application/json" : "application/octet-stream");
        res.end(readFileSync(join(dir, name)));
      });
    },
    writeBundle() {
      mkdirSync(join(outDir, "basic-pitch"), { recursive: true });
      for (const f of files) copyFileSync(join(dir, f), join(outDir, "basic-pitch", f));
    },
  };
}

/**
 * 베타 페이지 판(판 번호 -beta.N, -rc.N)이면 설치한 앱이 정식판과 구별되게 한다: 앱 이름에 "베타"(manifest name·short_name,
 * 창 제목, 아이폰·아이패드 홈 화면 이름)를 붙이고, 아이콘을 BETA 표시를 붙인 것(beta-icons/)으로 바꾼다.
 * 정식판은 아무것도 바꾸지 않는다
 */
function betaApp(version: string): Plugin {
  const beta = isBetaVersion(version);
  const names = appNames(beta);
  const stable = appNames(false);
  let outDir = "dist";
  return {
    name: "mmlce-beta-app",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transformIndexHtml(html) {
      if (!beta) return html;
      const from = `<title>${stable.title}</title>`;
      if (!html.includes(from)) throw new Error(`index.html에 ${from}이 없습니다`);
      return html.replace(from, () => `<title>${names.title}</title>\n    <meta name="apple-mobile-web-app-title" content="${names.short}" />`);
    },
    writeBundle() {
      if (!beta) return;
      const path = join(outDir, "manifest.webmanifest");
      const manifest = JSON.parse(readFileSync(path, "utf8")) as { name: string; short_name: string };
      manifest.name = names.installed;
      manifest.short_name = names.short;
      writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
      for (const f of BETA_ICON_FILES) copyFileSync(new URL(`./beta-icons/${f}`, import.meta.url), join(outDir, f));
    },
  };
}

/** 언어별 글꼴 선언(pretendard-jp, @fontsource/noto-sans-*)에서 woff 대체 파일을 빼, 쓰지 않을 파일을 배포하지 않는다 */
function localeFontWoff2Only(): Plugin {
  return {
    name: "mmlce-locale-font-woff2",
    enforce: "pre",
    transform(code, id) {
      if (!isLocaleFontSource(id) || !id.split("?")[0]!.endsWith(".css")) return null;
      return { code: woff2Only(code), map: null };
    },
  };
}

/** git 명령 결과. git이 없거나(압축 파일로 받은 소스 등) 실패하면 "" */
function git(args: string): string {
  try {
    return execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"], timeout: 30_000 }).toString().trim();
  } catch {
    return "";
  }
}

/** 한국 시각(KST) 날짜 YYMMDD와 그날 0시의 시각(ISO) */
function kstDay(ms: number): { day: string; start: string } {
  const kst = new Date(ms + 9 * 3600_000);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth();
  const d = kst.getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { day: `${pad(y % 100)}${pad(m + 1)}${pad(d)}`, start: new Date(Date.UTC(y, m, d) - 9 * 3600_000).toISOString() };
}

/**
 * 빌드 표기 "YYMMDD vN": 이 커밋을 만든 날(KST)과, 그날 이 줄기(첫 부모)에 쌓인 몇 번째 커밋인지.
 * 공개 저장소는 판마다 커밋 하나라 그날 몇 번째 판인지가 된다. 같은 커밋은 몇 번 빌드해도 같은 표기다.
 * 얕게 받은 저장소(Cloudflare 빌드 등)면 그날 커밋까지 더 받아 본다. 그래도 셀 수 없으면 날짜만 쓴다
 */
function buildLabel(): string {
  const committed = Date.parse(git("log -1 --format=%cI HEAD"));
  if (!Number.isFinite(committed)) return kstDay(Date.now()).day;
  const { day, start } = kstDay(committed);
  // 얕게 받았으면 그날 0시 뒤의 커밋을 모두 받는다. 받기에 실패했는데 가진 가장 오래된 커밋도 그날 것이면, 그 앞에도 그날 커밋이 있을 수 있어 세지 않는다
  const shallow = git("rev-parse --is-shallow-repository") === "true";
  const fetched = shallow && git(`fetch --quiet --shallow-since=${start} origin && echo ok`) === "ok";
  const count = Number(git(`rev-list --first-parent --count --since=${start} HEAD`));
  if (!(count >= 1)) return day;
  if (shallow && !fetched) {
    const oldest = git("rev-list --first-parent --reverse HEAD").split("\n")[0];
    if (!oldest || Date.parse(git(`log -1 --format=%cI ${oldest}`)) >= Date.parse(start)) return day;
  }
  return `${day} v${count}`;
}

/** 화면에 띄울 판 정보: package.json 버전, 커밋(짧게), 빌드 표기(YYMMDD vN) */
function buildInfo(): { version: string; commit: string; build: string; published: boolean } {
  const version = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version as string;
  // Cloudflare 빌드는 커밋을 환경 변수로도 준다. 둘 다 없으면(압축 파일로 받은 소스 등) 비운다
  const commit = process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA ?? git("rev-parse HEAD");
  // 공개 사이트는 공개 저장소를 Pages로 빌드한다. 그 커밋이어야 정보 화면에서 소스 링크를 그 커밋으로 건다
  return { version, commit: commit.slice(0, 7), build: buildLabel(), published: !!process.env.CF_PAGES_COMMIT_SHA };
}

const build = buildInfo();
// 이 판의 CHANGELOG 절을 서비스 워커에 넣어, 옛 판이 새 판을 받았을 때 GitHub Releases를 못 읽으면 대신 보여 준다
const notes = changelogSection(readFileSync(new URL("../../CHANGELOG.md", import.meta.url), "utf8"), build.version);
// 언어별 바뀐 내용(docs/changelog/언어.md, 1.0.0부터)의 이 판 절. 그 언어 절이 없으면 빼 둔다 (앱이 한국어로 대신한다)
const notesI18n: Record<string, string> = {};
for (const locale of ["en", "ja", "zh-TW", "zh-Hans"]) {
  const file = new URL(`../../docs/changelog/${locale}.md`, import.meta.url);
  const section = existsSync(file) ? changelogSection(readFileSync(file, "utf8"), build.version) : "";
  if (section) notesI18n[locale] = section;
}

export default defineConfig({
  // 지금 판의 CHANGELOG 절은 ? 메뉴 "이번 업데이트 내역"이 Releases를 못 읽을 때 쓴다
  define: { __MMLCE_BUILD__: JSON.stringify(build), __MMLCE_NOTES__: JSON.stringify(notes), __MMLCE_NOTES_I18N__: JSON.stringify(notesI18n) },
  // GitHub Pages 등 하위 경로에 올려도 되도록 상대 경로로 만든다
  base: "./",
  plugins: [svelte(), localeFontWoff2Only(), precacheList(build, notes, notesI18n), basicPitchModel(), betaApp(build.version)],
  // basic-pitch는 tfjs 전체를 부르지만 쓰는 것은 계산·모델 읽기뿐이다 (src/lib/tfjs.ts)
  // basic-pitch의 MIDI 파일 쓰기(@tonejs/midi)는 쓰지 않아 빈 자리로 둔다 (src/lib/tonejsStub.ts)
  resolve: {
    alias: [
      { find: /^@tensorflow\/tfjs$/, replacement: fileURLToPath(new URL("./src/lib/tfjs.ts", import.meta.url)) },
      { find: /^@tonejs\/midi$/, replacement: fileURLToPath(new URL("./src/lib/tonejsStub.ts", import.meta.url)) },
    ],
  },
  // 화면 배율: 소스의 px를 rem으로 바꾼다 (src/lib/uiScale.ts)
  css: { postcss: { plugins: [pxToRemPlugin()] } },
});
