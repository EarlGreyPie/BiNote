/**
 * 개발 서버(pnpm dev)와 단위 시험에서만 쓰는 열쇠. 빌드에는 들어가지 않는다 (scriptorGate.svelte.ts의 import.meta.env.DEV, e2e bsKey.spec.ts가 확인).
 * 서명한 비밀키는 만들고 바로 버렸다. 개발 서버에서 연결을 보려면 http://localhost:5173/#bs-key= 뒤에 DEV_KEY를 붙여 연다
 */
export const DEV_PUBLIC_KEYS: Readonly<Record<number, string>> = {
  9001: "BKLpaLKA9UV906NbspuwYCKueqgZhgOOFU-5soqmIEBsh90c41e2sBuJVKXo5Lg0FVXkOsqvuuVaX-wI5MfHNbM",
};
export const DEV_KEY = "BSK1.eyJmb3IiOiJicyIsImsiOjkwMDEsImlkIjoiZGV2In0.61Vy8aHQ9zt4JXET4zpKXjbRL7FKrSJibw_ckT_nIQaf6b5IyhZCiDOl5Yu52-34THccTYirY2uwcrO24tKuig";
