// 앱에 딸린 예제 곡 파일 (.mme 글 그대로). 예제를 열 때만 불러오도록 lib/examples.ts가 import()로 읽는다.
// 파일은 apps/web/test/examples/*.build.ts가 만들고, examples.test.ts가 다시 만든 것과 같은지 본다.
// 출처와 편곡 기록은 docs/samples/README.md
import dannyBoy from "./danny-boy.mme?raw";
import odeToJoy from "./ode-to-joy.mme?raw";
import turkishMarch from "./turkish-march.mme?raw";

export const EXAMPLE_FILES = { odeToJoy, turkishMarch, dannyBoy } as const;
