import { driveAuth, type DriveAuthEnv } from "../../apps/web/src/server/driveAuth";

/**
 * Cloudflare Pages가 /auth/ 아래 주소에서 부르는 함수 (공개 저장소 BiNote의 정식·베타 페이지). 하는 일은 driveAuth.ts에 있다.
 * GOOGLE_CLIENT_ID와 GOOGLE_CLIENT_SECRET은 Pages 설정에서 비밀로 넣는다. 베타(미리 보기)와 정식(프로덕션) 칸이 따로다.
 * 값이 없으면 앱이 "이 페이지에서는 아직 구글 드라이브를 쓸 수 없습니다"라고 알린다
 */
export async function onRequest(context: { readonly request: Request; readonly env: DriveAuthEnv }): Promise<Response> {
  return (await driveAuth(context.request, context.env, { app: "/", callback: "/auth/callback" })) ?? new Response("Not found", { status: 404 });
}
