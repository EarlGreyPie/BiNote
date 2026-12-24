/** 화음 병합 칸에서 목표 트랙 수로 찾은 비울 트랙. 칸이 열려 있는 동안 트랙 목록과 트랙 띠가 읽어 표시한다 (EmptyingMark) */
export const emptyingTracks = $state<{ ids: ReadonlySet<string> }>({ ids: new Set() });
