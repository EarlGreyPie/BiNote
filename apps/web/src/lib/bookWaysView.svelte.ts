import { duoPlays, songProfile, type GameProfile, type Rat, type Song } from "@mmlce/core";
import { bookScore, bookWay, duoWay, playersWithRoom, withFirstSeat, type BookPlan, type BookWay } from "@mmlce/mml";
import { namedWay } from "./bookWaysPlan";
import { waysJob } from "./jobs";

export interface WaysInput {
  readonly song: Song;
  readonly profile: GameProfile;
  readonly plan: BookPlan;
  readonly thorough: boolean;
  readonly locked: readonly string[];
  readonly fixed: readonly Rat[];
}

/** 방법을 가리는 이름 (자르는 자리를 고정해 다시 나눠도 같다) */
export const wayKey = (way: Pick<BookWay, "added" | "duo">): string => `${way.added.length}${way.duo ? "d" : ""}`;
const NOW = "0";

/**
 * 인원이 적은 것부터 (같으면 찾은 차례). 나눠 연주는 지금 곡으로 하는 것과, 트랙을 더한 것 가운데 가장 나은 것(맨 뒤)만 둔다:
 * 인원이 모두 둘이라 나머지는 견줄 뜻이 없다
 */
function withDuo(song: Song, ways: readonly BookWay[], profile: GameProfile): BookWay[] {
  const duos = ways.flatMap((w) => duoWay(song, w, profile) ?? []);
  const kept = duos.filter((d, k) => d.added.length === 0 || k === duos.length - 1);
  return [...ways, ...kept].sort((a, b) => a.people - b.people);
}

/**
 * 악보책 나누기 칸의 "연주 방법 선택" 상태 (실험실 bookPeople). 지금 곡을 나눈 뒤 뒤에서 방법을 더 찾고, 찾는 대로 목록에 넣는다.
 * 둘이 나눠 연주(duoWay)로 인원이 줄면 그 방법도 나란히 둔다. 선택은 더한 트랙 수와 나눠 연주로 기억해, 자르는 자리를 고정해 다시 나눠도 같은 방법이 남아 있으면 그대로 둔다
 */
export class BookWaysView {
  /** 첫 연주자가 맡는 트랙 수. 없으면 게임 규칙 그대로 (화음 수가 적은 악기만 줄인다) */
  firstSeat = $state<number | undefined>(undefined);
  /** 지금 곡 그대로인 방법과 찾은 방법들. 표시할 것이 없으면 undefined */
  private found = $state.raw<{ readonly song: Song; readonly ways: readonly BookWay[] } | undefined>(undefined);
  /** 찾는 중이면 더해 보고 있는 트랙 수 */
  adding = $state<number | undefined>(undefined);
  private picked = $state(NOW);
  private readonly job = waysJob();

  constructor(private readonly name: (song: Song, playerId: string) => string) {}

  /** 켜 둔 나눠 연주는 붙여넣는 장이 게임 규칙대로 정해지므로 첫 연주자 트랙 수를 바꾸지 않는다 */
  profileFor(profile: GameProfile, song: Song): GameProfile {
    return this.firstSeat === undefined || song.players.some((p) => duoPlays(song, p.id, profile)) ? profile : withFirstSeat(profile, this.firstSeat);
  }

  /** 이 곡의 방법들 (다른 곡 것이면 없다) */
  waysOf(song: Song): readonly BookWay[] | undefined {
    return this.found?.song === song ? this.found.ways : undefined;
  }

  /** 선택한 방법 */
  chosen(song: Song): BookWay | undefined {
    const ways = this.waysOf(song);
    return ways?.find((w) => wayKey(w) === this.picked) ?? ways?.find((w) => wayKey(w) === NOW);
  }

  pick(way: BookWay): void {
    this.picked = wayKey(way);
  }

  /** 지금 곡을 나눈 뒤에 부른다. 나누는 자리가 있고 트랙을 더할 악보가 있을 때만 찾는다 */
  async start({ song, profile, plan, thorough, locked, fixed }: WaysInput): Promise<void> {
    this.stop();
    // 나눌 자리 마커 때문에만 나눈 곡은 사람을 더해도 권이 줄지 않는다
    if (!plan.result.needed || plan.result.parts.length < 2) return;
    const now = bookWay(song, plan, profile);
    // 첫 연주자가 덜 맡게 정했으면 붙여넣는 장과 어긋나므로 나눠 연주는 두지 않는다
    const duo = this.firstSeat === undefined || this.firstSeat >= (songProfile(song).ensembleSeats?.firstMax ?? 0);
    const show = (ways: readonly BookWay[]) => {
      const all = [now, ...ways.map((w) => namedWay(w, this.name))];
      this.found = { song, ways: duo ? withDuo(song, all, profile) : all };
    };
    show([]);
    // 트랙을 더할 악보가 없으면 나눠 연주로 인원이 줄 때만 견줄 것이 있다
    if (playersWithRoom(song, profile).size === 0) {
      if (this.found!.ways.length < 2) this.found = undefined;
      return;
    }
    this.adding = 1;
    let shown = 0;
    const ways = await this.job.run({ song, profile, current: bookScore(plan), thorough, locked, fixed }, (p) => {
      if (this.adding !== p.adding) this.adding = p.adding;
      if (p.ways.length === shown) return;
      shown = p.ways.length;
      show(p.ways);
    });
    // 멈췄거나 다른 곡으로 새로 시작했으면 버린다
    if (this.found?.song !== song || !this.found.ways.includes(now)) return;
    this.adding = undefined;
    if (ways) show(ways);
  }

  stop(): void {
    this.job.cancel();
    this.found = undefined;
    this.adding = undefined;
  }

  /** 창을 닫거나 곡을 바꾼 뒤: 선택과 첫 연주자 트랙 수도 처음 값으로 */
  reset(): void {
    this.stop();
    this.picked = NOW;
    this.firstSeat = undefined;
  }
}
