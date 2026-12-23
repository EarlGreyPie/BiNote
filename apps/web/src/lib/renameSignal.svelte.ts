/**
 * 이름 바꾸기 단축키(F2, 공통 UI 규격 "꼭 지키는 키")가 화면의 이름 칸(InlineName)에 보내는 신호.
 * 지금 트랙 이름을 보이는 칸 하나가 받아 그 자리에서 고치기를 연다. 아무 칸도 받지 못하면 App이 물어보는 창으로 대신한다
 */
export const renameSignal = $state<{ n: number; trackId: string | undefined; claimed: boolean }>({ n: 0, trackId: undefined, claimed: false });

/** 이 트랙의 이름 고치기를 연다. 받은 칸이 있으면 true (다음 틀에서 확인) */
export function requestRename(trackId: string): Promise<boolean> {
  renameSignal.trackId = trackId;
  renameSignal.claimed = false;
  renameSignal.n++;
  return new Promise((done) => setTimeout(() => done(renameSignal.claimed), 0));
}
