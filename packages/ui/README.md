# @mmlce/ui

BiNote와 Basic Scriptor가 함께 쓰는 화면 토큰과 Svelte 부품 묶음이다. 공통 UI 규격 2판(모비캣 기준, 2026-12-04)을 웹에 옮긴 것이다.

**조건: 이 폴더(`packages/ui`)만 MIT**다(`LICENSE`). 저장소의 나머지(BiNote)는 GPL-3.0-only 그대로다.

## 지키는 것 (MIT로 내놓기 위한 조건)

`test/license.test.ts`가 아래를 검사한다.

1. 바이노트의 GPL 꾸러미(`@mmlce/core`, `mml`, `midi`, `audio`, `fileio`, `i18n`, `apps/web`)를 불러오지 않는다. 묶음 밖 상대 경로도 쓰지 않는다. 방향은 늘 앱 → ui 한쪽이다.
2. 3MLE·마비꼬 등 GPL 코드에서 온 것, 그 동작을 참고한 코드를 넣지 않는다.
3. 의존은 MIT·ISC·BSD·Apache-2.0 조건인 것만 받는다.
4. 남의 것은 `THIRD-PARTY.txt`에 표시를 옮겨 적는다(Lucide ISC). 글꼴 파일은 넣지 않는다.
5. 앱에 있던 부품을 옮겨 올 때는 그 파일의 git 기록을 보고 밖에서 가져온 조각이 없는지 확인하고, PR 설명에 "옮긴 파일과 원래 자리, git 기록 확인 결과"를 적는다.

## 들어 있는 것

| 파일 | 하는 일 |
| --- | --- |
| `tokens/ui-tokens.json` | 규격 수치. 공방(workshop) 저장소 `standards/ui/`의 사본이라 여기서 고치지 않는다. 규격을 바꾸는 제안은 공방으로 보낸다 |
| `tokens.css` | 위 수치에서 만든 CSS 변수. **공방의 파일을 그대로 넣는다.** 이 저장소에서는 생성 스크립트를 돌리지 않고, `test/tokens.test.ts`가 원본 값과 어긋나지 않는지만 본다. 새 버전은 `pnpm standards:pull`로 두 파일을 함께 가져온다 |
| `controls.css` | 컨트롤 모양: 단추 4종(보통·`.primary`·`.ghost`·`.icon`, 확인 창 지우기 `.primary.danger`), 칸 전환(`.seg`, 고른 칸 = 고른 면), 대화 창(모서리 16, 아래 오른쪽 취소 → 주 동작, 단추 최소 폭 80), 초점 고리, 못 쓰는 상태, 글자 7단계 크기 변수(`--size-*`). 선택자는 모두 `:where()`라 쓰는 쪽 스타일이 늘 이긴다. 예외는 상태를 알리는 글 `.msg-error`·`.msg-warn`·`.msg-info`·`.msg-done`(상태 상자: 아이콘 + 옅은 배경 + 테두리 + 기본 글자색. 긴 목록의 행은 `.msg-row`, 토스트와 띠 안의 글은 `.msg-plain`을 함께 단다)과 짧은 상태 이름 `.state-name`(점 + 글자)이다(규격 5.1절, 5.3절). tokens.css 다음에 읽는다 |
| `src/onAccent.ts` | 강조색에서 계산하는 색(규격 4.3절): 글자를 올리는 면 `accentFill`, 그 위의 글자 `onAccent`, 옅은 바탕·글자·포커스 `deriveAccent`. 공방의 `make-tokens-css.py`와 같은 계산이다 |
| `src/ListPanel.svelte` | 목록 판(제목 줄 + 줄 목록, 위아래 화살표로 옮겨 다니기) |
| `src/ListRow.svelte` | 목록 줄(28·32·44, 자리·이름·값, 고른 줄 = 강조 옅은 바탕) |
| `src/commandSearch.ts` | 명령 찾기 규칙: 이름·메뉴 자리·다른 이름(다른 언어)·단축키로 찾기, 빈칸 빼고 맞추기, 한글 초성, 차례 |
| `src/CommandPalette.svelte` | 명령 찾기 판(Ctrl+K, 폭 560, 위 20%, 찾기 칸 36, 줄 32). 명령 목록과 글귀는 쓰는 쪽이 넘긴다 |

## 쓰는 쪽이 줄 것

- 맨 위 요소에 `data-density="compact"`(또는 터치 기기 `roomy`)와 색 역할 변수(`--bg-*`, `--line-*`, `--text-*`, `--state-*`). 규격 테마를 그대로 쓰려면 `data-theme="modern-minimal-dark"`처럼 이름을 단다.
- `--accent`: 프로그램의 기준 강조색(고른 줄 바탕, 켜짐 표시, 초점 고리). tokens.css에 든 값은 MOBICAT 로즈 피치라 꼭 덮어쓴다. `--accent-fill`은 `accentFill()`로, `--on-accent`는 그 면을 기준으로 `onAccent()`로 골라 덮는다.
- 규격 2판은 모서리(`--radius-*`)·트랙 색·위험 동작 채움을 테마에 묶었다. 규격 테마 이름을 쓰지 않는 쪽(바이노트 기본 색)은 이 값도 스스로 정한다.
- 글귀. 부품은 글귀를 갖지 않고 쓰는 쪽이 넘긴다(바이노트는 5개 언어).
