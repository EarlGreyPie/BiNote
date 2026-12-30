// @mmlce/core의 TypeScript 원본을 빌드 없이 읽는다 (Node 22의 타입 지우기).
// 원본은 다른 파일을 "./pc-samples.js"처럼 .js로 부르는데 Node는 그 이름의 파일을 찾으므로, core/src 안에서만 .ts로 바꿔 찾는다.
// 정적 import는 이 등록보다 먼저 풀리므로 원본은 꼭 여기서 동적 import로 읽는다
import { registerHooks } from "node:module";

const src = new URL("../../../core/src/", import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    next(context.parentURL?.startsWith(src) && /^\.{1,2}\/.*\.js$/.test(specifier) ? specifier.replace(/\.js$/, ".ts") : specifier, context),
});

export const { DRUM_PARTS } = await import(`${src}pc-drum.ts`);
export const { DEFAULT_PROFILE, decayDbAt, decayZoneAt, foldPitch, sampleSecondsAt, soundingRangeOf, timbreBoundaries } = await import(`${src}profile.ts`);
