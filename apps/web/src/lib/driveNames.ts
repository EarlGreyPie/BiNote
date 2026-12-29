import { PROJECT_EXTENSION } from "@mmlce/fileio";

/** 확장자를 뗀 곡 파일 이름 */
export const plainDriveName = (name: string): string => (name.toLowerCase().endsWith(PROJECT_EXTENSION) ? name.slice(0, -PROJECT_EXTENSION.length) : name);

/** 따로 남기는 파일의 이름: 뒤에 지금 날짜와 시각 */
export function driveCopyName(name: string, d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${plainDriveName(name)} (${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())})${PROJECT_EXTENSION}`;
}
