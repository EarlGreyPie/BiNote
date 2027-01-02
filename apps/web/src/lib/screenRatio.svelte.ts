/**
 * 지금 화면의 기기 배율(devicePixelRatio). 브라우저 확대·축소를 바꾸거나 창을 배율이 다른 모니터로 옮기면 바뀐다.
 * 보기의 폭과 높이가 그대로면 캔버스는 저절로 다시 그려지지 않으므로, 그리기 효과가 이 값을 읽게 한다
 */
export const screenRatio = $state({ value: 1 });

if (typeof window !== "undefined") {
  const read = () => (screenRatio.value = window.devicePixelRatio || 1);
  read();
  window.addEventListener("resize", read);
  // 창 크기 알림이 오지 않는 경우: 지금 배율에서 벗어나는 순간 한 번 알려 주므로 새 배율로 다시 건다
  if (typeof window.matchMedia === "function") {
    const watch = () => window.matchMedia(`(resolution: ${read()}dppx)`).addEventListener?.("change", watch, { once: true });
    watch();
  }
}
