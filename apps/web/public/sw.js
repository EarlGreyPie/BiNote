// 오프라인 실행용 서비스 워커. 앱 파일을 처음 받을 때 담아 두고,
// 연결이 없으면 담아 둔 것을 쓴다. 사운드팩·악보 파일은 사용자가 직접 고르므로 담지 않는다. 기본 소리(sounds/)도 담지 않는다.
// 빌드할 때 vite 설정(precacheList)이 이 다섯 줄을 채운다: 빌드마다 바뀌는 캐시 이름, 앱 파일 목록, 판 번호,
// 이 판의 CHANGELOG 절(한국어), 언어별 바뀐 내용 파일(docs/changelog)의 이 판 절.
// 소리 엔진·글꼴처럼 나중에 불러오는 파일도 처음 설치할 때 받아 두어, 처음부터 오프라인에서 쓸 수 있게 한다
const CACHE = "mmlce-dev";
const PRECACHE = [];
const VERSION = "dev";
const NOTES = "";
const NOTES_I18N = {};
// 폰 공유 시트로 받은 것을 잠시 담는 캐시와 그 약속. 앱 쪽(src/lib/shareInbox.ts)과 이름이 같아야 한다
const SHARE_CACHE = "mmlce-share";
const SHARE_QUERY = "share-target";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 하나라도 못 받으면 설치를 실패시켜 예전 판(과 그 캐시)을 그대로 쓴다. 다음 방문에 다시 시도한다
      .then((cache) => cache.addAll(PRECACHE)),
  );
  // 바로 바꾸지 않는다. 열려 있는 탭은 옛 판 파일을 계속 써야 한다. 앱이 새 판 안내를 띄우고,
  // 사용자가 새로고침을 고르면 skip-waiting을 보낸다. 탭을 모두 닫으면 다음에 열 때 저절로 바뀐다
});
self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
  // 앱이 받아 둔 새 판의 번호를 물으면 답한다 (정보 창의 "새 판 1.0.1을 받았습니다")
  if (event.data === "version") event.ports[0]?.postMessage(VERSION);
  // 바뀐 내용을 물으면 이 판의 CHANGELOG 절로 답한다 (GitHub Releases를 못 읽을 때 앱이 대신 보여 준다)
  if (event.data === "notes") event.ports[0]?.postMessage(NOTES);
  // "notes:en"처럼 언어를 붙여 물으면 그 언어 절로 답한다. 그 언어 절이 없으면 "" (앱이 한국어로 대신한다)
  if (typeof event.data === "string" && event.data.startsWith("notes:")) {
    const own = Object.prototype.hasOwnProperty.call(NOTES_I18N, event.data.slice(6)) ? NOTES_I18N[event.data.slice(6)] : "";
    event.ports[0]?.postMessage(own);
  }
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then(async (keys) => {
        // 다른 탭이 아직 옛 판으로 열려 있으면 옛 캐시를 남겨 둔다. 그 탭이 나중에 불러오는 파일(WAV 저장 등)은
        // 서버에서 없어졌어도 여기서 찾는다(아래 fetch). 남은 옛 캐시는 다음 판으로 바뀔 때 정리한다
        const windows = await self.clients.matchAll({ type: "window" });
        if (windows.length > 1) return;
        // 공유받은 것은 앱이 꺼내 가며 지운다
        await Promise.all(keys.filter((k) => k !== CACHE && k !== SHARE_CACHE).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

// 담아 둔 것은 지금 판 캐시에서 먼저 찾는다. 시작 페이지처럼 여러 판에 같은 주소로 든 파일은 caches.match가
// 먼저 만든 옛 캐시에서 꺼내 옛 판이 열릴 수 있다. 옛 캐시는 지금 판에 없는 파일(옛 탭이 부르는 옛 판 파일)을 찾을 때만 쓴다.
// 화면 열기는 주소의 ?뒤를 보지 않는다: 공유받은 뒤 여는 ./?share-target도 연결 없이 담아 둔 ./로 열린다.
// 응답의 Vary 헤더는 보지 않는다: 서버가 Vary: Origin을 붙이면, 설치할 때 담은 것(Origin 없이 받음)을
// 스크립트·스타일 요청(Origin을 붙여 보냄)으로는 찾지 못해 연결 없이 빈 화면이 됐다. 앱 파일은 요청 헤더에 따라 달라지지 않는다
function fromCache(request) {
  const options = request.mode === "navigate" ? { ignoreSearch: true, ignoreVary: true } : { ignoreVary: true };
  return caches
    .open(CACHE)
    .then((cache) => cache.match(request, options))
    .then((cached) => cached ?? caches.match(request, options));
}

/**
 * 공유 시트로 받은 글·파일(manifest의 share_target, POST ./share-target)을 캐시에 넣고 앱을 ./?share-target으로 연다.
 * 한 건마다 글이면 X-Share-Kind: text, 파일이면 X-Share-Name에 이름을 적는다. 읽다 실패해도 앱은 연다
 */
async function receiveShare(request) {
  const scope = self.registration.scope;
  try {
    const form = await request.formData();
    await caches.delete(SHARE_CACHE);
    const cache = await caches.open(SHARE_CACHE);
    let n = 0;
    const key = () => new URL(`${SHARE_QUERY}/${n++}`, scope).href;
    for (const field of ["text", "title", "url"]) {
      const value = form.get(field);
      if (typeof value === "string" && value.trim())
        await cache.put(key(), new Response(value, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Share-Kind": "text" } }));
    }
    for (const file of form.getAll("files")) {
      if (typeof file === "string") continue;
      const headers = { "X-Share-Kind": "file", "X-Share-Name": encodeURIComponent(file.name ?? "") };
      if (file.type) headers["Content-Type"] = file.type;
      await cache.put(key(), new Response(file, { headers }));
    }
  } catch {
    // 받은 것을 못 읽었다. 앱만 연다
  }
  return Response.redirect(new URL(`./?${SHARE_QUERY}`, scope).href, 303);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method === "POST" && new URL(request.url).href === new URL(SHARE_QUERY, self.registration.scope).href) {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  // 기본 소리(sounds/)는 캐시에 담지 않고 늘 서버에서 받는다. 앱이 받은 것을 IndexedDB에 따로 저장한다
  // (수 MB를 판마다 다시 받지 않게, 사운드팩을 쓰는 사람에게 짐이 되지 않게)
  if (new URL(request.url).pathname.startsWith(new URL("sounds/", self.registration.scope).pathname)) return;
  // 구글 로그인(auth/)은 서버 함수로 바로 간다. 캐시에 담지도, 담아 둔 앱 화면으로 대신하지도 않는다
  if (new URL(request.url).pathname.startsWith(new URL("auth/", self.registration.scope).pathname)) return;
  // 새 버전을 먼저 받아 보고, 안 되면 담아 둔 것
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        }
        // 새로 배포해 옛 판 파일이 서버에서 없어졌으면(404) 담아 둔 것을 쓴다
        return fromCache(request).then((cached) => cached ?? response);
      })
      .catch(() => fromCache(request).then((cached) => cached ?? Response.error())),
  );
});
