// 처음 여는지는 다른 모듈이 저장소에 쓰기 전에 잰다 (맨 먼저 불러온다)
import "./lib/freshInstall";
import { mount } from "svelte";
import App from "./App.svelte";
import { registerServiceWorker } from "./lib/pwa.svelte";
import { watchWindowControls } from "./lib/windowControls";
import { APPEARANCE_STORAGE, densityOf, parseAppearance } from "./lib/appearance";
import { guardComposition } from "./lib/ime";
import { loadStored } from "./lib/persist";
// 공통 UI 규격 토큰과 컨트롤 모양(@mmlce/ui, MIT)을 먼저 읽고, 바이노트 색(app.css)이 그 위에 얹힌다
import "@mmlce/ui/tokens.css";
import "@mmlce/ui/controls.css";
import "@mmlce/ui/shell.css";
import "./fonts.css";
import "./app.css";

watchWindowControls();
guardComposition(window);
// 화면 간격: 첫 그림부터 맞게 먼저 단다. 그 뒤로는 App이 설정과 입력 방식이 바뀔 때마다 단다 (applyAppearance)
document.documentElement.dataset.density = densityOf(loadStored(APPEARANCE_STORAGE, parseAppearance).density, matchMedia("(pointer: coarse)").matches);
mount(App, { target: document.getElementById("app")! });

// 빌드한 앱에서만 오프라인 캐시를 켠다 (개발 중에는 옛 파일이 남아 헷갈리지 않게)
if (import.meta.env.PROD) registerServiceWorker();
