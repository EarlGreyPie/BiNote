/**
 * 재생 시작 자리부터 지금 들리는 데까지 흐른 곡 시간(초). 반복해도 처음으로 접지 않고 계속 는다. 시작 전(예비박)은 음수.
 * 출력 지연(lag)은 오디오 초에서 먼저 빼고 나서 재생 속도를 곱한다. 순서를 바꾸면 느린 재생에서 지연을 너무 많이 뺀다
 * (같은 지연이라도 50% 재생에서는 곡 위치로 절반 거리다)
 */
export function runElapsed(now: number, lag: number, origin: number, speed: number): number {
  return (now - lag - origin) * speed;
}
