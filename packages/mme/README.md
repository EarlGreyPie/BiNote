# @mmlce/mme

BiNote 곡 파일(`.mme`)을 읽는 코드다. 다른 프로그램(모비캣, 베이직 스크립터 등)이 BiNote 곡을 GPL 조건 없이 읽을 수 있게 따로 두었다.

**조건: 이 폴더(`packages/mme`)만 MIT**다(`LICENSE`). BiNote의 나머지는 GPL-3.0-only 그대로이고, 곡 파일 **쓰기(저장)도 GPL 쪽**(`packages/fileio/src/project.ts`)에 있다. .mme 형식 자체는 어느 조건에도 묶이지 않으므로, 이 묶음을 쓰지 않고 직접 짠 코드로 읽고 써도 된다.

## 지키는 것 (MIT로 내놓기 위한 조건)

`test/license.test.ts`가 아래를 검사한다.

1. 의존이 없다. 바이노트의 GPL 꾸러미(`@mmlce/core` 등)를 불러오지 않고, 묶음 밖 상대 경로도 쓰지 않는다. 방향은 늘 앱 → mme 한쪽이다.
2. 3MLE·마비꼬 등 남의 코드에서 온 것, 그 동작을 참고한 코드를 넣지 않는다.
3. 게임 한도 숫자(v 범위, 틱 셈 등)를 넣지 않는다. 읽는 쪽이 게임 프로필을 알면 `profile` 설정으로 넘긴다.

## 쓰는 법

```ts
import { readMme, ProjectError } from "@mmlce/mme";

try {
  const { song, snapshots, diagnostics } = readMme(text);
  for (const track of song.tracks) {
    for (const note of track.notes) {
      // note.start, note.dur는 온음표 단위 분수 {n, d} (1/4 = 4분음표). note.pitch는 MIDI 번호 (o4c = 60)
    }
  }
} catch (e) {
  if (e instanceof ProjectError) {
    // e.code: project-json(JSON 아님) · project-format(.mme 아님) · project-newer(더 새 판) · project-broken(곡 칸 없음)
  }
}
```

설정(`MmeReadOptions`)은 다 비워도 된다.

| 설정 | 하는 일 | 비웠을 때 |
| --- | --- | --- |
| `profile(id)` | 곡 게임 프로필 id → 그 게임의 v 범위와 틱 셈 | v는 반올림만 하고 범위를 맞추지 않는다. 셈 칸이 없는 옛 PC 곡 원문은 분수 셈으로 본다 |
| `defaultProfileId` | 프로필 id가 없거나 모를 때 쓸 id | 적힌 id를 그대로 둔다 |
| `madeTools` | 받는 만든 기록 도구 이름 | 이름 있는 기록은 다 받는다 |
| `trackColor(i)` | 색이 없거나 못 읽는 트랙의 색 | BiNote 기본 6색 차례 |

BiNote 앱은 `@mmlce/fileio`의 `readProject`가 게임 프로필을 넘겨 읽고, 붙은 음이 없는 만든 기록을 지운다(이 묶음은 지우지 않는다).

## 형식 요약

- 파일은 UTF-8 JSON 하나다. 맨 위 `format`은 늘 `"mmlce"`, `version`은 판(지금 1), `minReader`는 이 파일을 열 수 있는 가장 낮은 판이다.
- 맨 위 칸: `song`(곡), `editor`(BiNote 화면 상태, 다른 프로그램은 무시해도 된다), `snapshots`·`snapshotTracks`(이름 붙여 남긴 곡 판), `template`(템플릿 파일 표시), `app`·`savedAt`.
- 위치·길이는 모두 `{ "n": 분자, "d": 분모 }` 온음표 단위 분수다. 정수 틱으로 바꾸지 않는다.
- 곡 모양은 `src/types.ts`(`MmeSong`)에 있다. 연주자(`players`) 하나가 게임 악보 하나이고, 트랙(`tracks`) 하나가 MML 채널 하나다. 한 트랙 안의 음은 겹치지 않는다.
- 새 정보는 필드를 더하는 것으로만 넣는다. 읽는 쪽이 모르는 필드는 `extras`에 담긴다. 다시 저장할 때 `unfoldExtras`와 `MME_FIELDS`로 제자리에 돌려 적으면 더 새 판의 정보를 잃지 않는다.
- 판을 올려야 할 때만 `PROJECT_VERSION`을 올리고 `PROJECT_MIGRATIONS`에 한 칸 더한다.

## BiNote에서 고칠 때

곡 모델(`@mmlce/core`의 `Song` 등)에 필드를 더하면 이 묶음의 `src/types.ts`, `src/fields.ts`, `src/read.ts`도 함께 고친다. 빠뜨리면 `packages/fileio/src/project.ts`의 `MmeModelInSync` 타입 검사가 막는다.
