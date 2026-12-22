// 처음 여는지는 다른 모듈이 저장소에 쓰기 전에 잰다 (맨 먼저 불러온다)
import "./lib/freshInstall";
import { mount } from "svelte";
import App from "./App.svelte";
import { registerServiceWorker } from "./lib/pwa.svelte";
import { watchWindowControls } from "./lib/windowControls";
import { densityOf } from "./lib/appearance";
// 공통 UI 규격 토큰과 컨트롤 모양(@mmlce/ui, MIT)을 먼저 읽고, 바이노트 색(app.css)이 그 위에 얹힌다
import "@mmlce/ui/tokens.css";
import "@mmlce/ui/controls.css";
import "@mmlce/ui/shell.css";
import "./fonts.css";
import "./app.css";

watchWindowControls();
// 규격 밀도: 마우스 기기는 촘촘하게, 손가락 기기는 넉넉하게 (@mmlce/ui 부품이 읽는다)
document.documentElement.dataset.density = densityOf(typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches);
mount(App, { target: document.getElementById("app")! });

// 빌드한 앱에서만 오프라인 캐시를 켠다 (개발 중에는 옛 파일이 남아 헷갈리지 않게)
if (import.meta.env.PROD) registerServiceWorker();
