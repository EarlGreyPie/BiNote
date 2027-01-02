/** 기타 프로 파일 이름과 크기 (실험실 gpImport). 첫 화면이 쓰므로 읽는 쪽(gpRead.ts)과 떼어 둔다 */

export const GP_EXTENSIONS = [".gp3", ".gp4", ".gp5", ".gpx", ".gp"] as const;

export const isGpFileName = (name: string): boolean => /\.(gp[345x]?)$/i.test(name);

/** 읽는 파일 크기 한도. 기타 프로 악보는 보통 1 MB 아래다 (8의 오디오 트랙이 든 파일은 더 크다) */
export const GP_MAX_BYTES = 20 * 1024 * 1024;
