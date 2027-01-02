import { cmp, songProfile, trackInstrument, type Command, type Note, type NoteClip, type Song, type Track } from "@mmlce/core";
import { carryNotes } from "@mmlce/mml";

/** 복사한 음에 곡의 게임과 층마다의 악기를 적는다. trackIds: 층마다 복사해 온 트랙 (clip.layers와 같은 순서, 층이 없으면 하나) */
export function withGame(clip: NoteClip, song: Song, trackIds: readonly string[]): NoteClip {
  const instruments = trackIds.map((id) => {
    const track = song.tracks.find((t) => t.id === id);
    return track ? trackInstrument(song, track).canonical : "";
  });
  return { ...clip, game: { profileId: songProfile(song).id, instruments } };
}

/** 들어갈 트랙의 악기에 맞춘 음과, 같은 높이를 낼 수 없어 옥타브가 달라진 음 수 */
type Carried = { readonly notes: readonly Note[]; readonly octaves: number };

/** 복사한 음의 층 하나를 이 곡의 now 악기 트랙에 넣을 음으로 (carryNotes). 같은 게임이면 그대로다 */
export function carryLayer(clip: NoteClip, song: Song, notes: readonly Note[], layer: number, now: string): Carried {
  const was = clip.game?.instruments[layer];
  return clip.game && was ? carryNotes(notes, songProfile({ meta: { profileId: clip.game.profileId } }), songProfile(song), was, now) : { notes, octaves: 0 };
}

/** 다른 게임 곡에서 복사한 음을 이 곡에 붙일 음으로. into: 층 k가 들어갈 트랙 */
export function carryClip(clip: NoteClip, song: Song, into: (layer: number) => Track | undefined): { readonly clip: NoteClip; readonly octaves: number } {
  if (!clip.game || clip.game.profileId === songProfile(song).id) return { clip, octaves: 0 };
  let octaves = 0;
  const layers = (clip.layers ?? [clip.notes]).map((notes, k) => {
    const track = into(k);
    if (!track) return notes;
    const carried = carryLayer(clip, song, notes, k, trackInstrument(song, track).canonical);
    octaves += carried.octaves;
    return carried.notes;
  });
  return { clip: { ...clip, notes: layers.flat().sort((a, b) => cmp(a.start, b.start)), ...(clip.layers ? { layers } : {}) }, octaves };
}

/** 피아노롤에서 복사·잘라낸 음 (앱 안에서만 쓰는 클립보드. 트랙을 바꿔 붙일 수 있다) */
class NoteClipboard {
  /**
   * 통째로만 바꾼다($state.raw). 속까지 반응형($state)으로 두면 꺼낸 음의 길이(Rat) 같은 속 값이 Proxy가 되어,
   * 붙여 넣은 음에 그대로 실려 곡 안으로 들어간다. Proxy가 든 곡은 뒤쪽 계산(Web Worker)으로 넘기지 못한다
   */
  clip = $state.raw<NoteClip | undefined>(undefined);
  /** 마지막으로 꺼낸 음 가운데 받는 악기가 같은 높이를 낼 수 없어 옥타브가 달라진 음 수 (붙인 뒤 앱이 알린다) */
  octaves = 0;

  /**
   * 이 곡에 붙일 음을 꺼낸다. 다른 게임 곡에서 복사했으면 들리던 높이로 바꾼 음이다.
   * 들어갈 트랙을 미리 아는 피아노롤과 오선보가 쓴다. 타브는 놓을 트랙이 정해진 뒤에 맞춘다 (carryLayer)
   */
  take(song: Song, into: (layer: number) => Track | undefined): NoteClip | undefined {
    this.octaves = 0;
    if (!this.clip) return undefined;
    const carried = carryClip(this.clip, song, into);
    this.octaves = carried.octaves;
    return carried.clip;
  }

  /** 곡의 게임 이름표만 바꾼 명령마다, 그때 함께 이름표를 바꾼 음. 그 명령을 실행 취소하면 음의 이름표도 되돌린다 */
  private switches: readonly { readonly command: Command; readonly notes: NoteClip["notes"]; readonly from: string; readonly to: string }[] = [];

  private label(profileId: string) {
    if (this.clip?.game) this.clip = { ...this.clip, game: { ...this.clip.game, profileId } };
  }

  /** 이름표만 바꾸면 곡의 음은 적은 그대로다. 그 게임에서 복사해 둔 음도 곡과 같게 적은 그대로 붙인다 */
  switched(command: Command, from: string, to: string) {
    const clip = this.clip;
    if (clip?.game?.profileId !== from) return;
    this.switches = [...this.switches.filter((s) => s.notes === clip.notes), { command, notes: clip.notes, from, to }];
    this.label(to);
  }

  /** 실행 취소·다시 실행 한 칸 뒤에 부른다 */
  stepped(command: Command | undefined, way: "undo" | "redo") {
    const done = this.switches.find((s) => s.command === command && s.notes === this.clip?.notes);
    if (done) this.label(way === "undo" ? done.from : done.to);
  }
}
export const noteClipboard = new NoteClipboard();
