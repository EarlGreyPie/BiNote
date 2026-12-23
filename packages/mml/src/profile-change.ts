import { PROFILES, songProfile, type Command, type Song } from "@mmlce/core";
import { restoreSong } from "./edit.js";

/**
 * 게임 바꾸기. 곡은 게임과 상관없이 늘 정확한 분수 하나이고, 원문(Track.mml)은 자기가 쓰인 셈(TrackText.count)을 갖는다.
 * 그래서 게임을 바꿔도 바뀌는 것은 곡의 게임 이름표(meta.profileId) 하나뿐이다. 음·템포·마커·조표·원문은 한 글자도 바뀌지 않아
 * 여러 번 오가도 곡이 처음과 같다. 지금 게임 셈과 다른 원문은 화면·출력에 그대로 쓰지 않고 곡에서 쓴 글을 보여 준다 (trackSource).
 * 틱으로 바꾸는 계산은 글을 쓸 때 게임 모양(toGame)에서만 한다
 */

/** 곡의 게임을 바꾼 결과 */
export interface ProfileChangeResult {
  readonly song: Song;
}

/** 곡의 게임(프로필)을 바꾼다. 이름표만 바꾼다. 모르는 게임이거나 지금과 같은 게임이면 곡을 그대로 둔다 */
export function songProfileChange(song: Song, profileId: string): ProfileChangeResult {
  const to = PROFILES[profileId];
  if (!to || songProfile(song).id === to.id) return { song };
  return { song: { ...song, meta: { ...song.meta, profileId: to.id } } };
}

/** 곡의 게임을 바꾸는 명령 (실행 취소 한 칸) */
export function setSongProfile(profileId: string, label = "게임 바꾸기"): Command {
  return {
    label,
    apply: (song) => songProfileChange(song, profileId).song,
    invert: (before) => restoreSong(before),
  };
}
