import type { GameProfile, Rat, Song } from "@mmlce/core";
import { bookScore, bookWay, playersWithRoom, withFirstSeat, type BookPlan, type BookWay } from "@mmlce/mml";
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

/**
 * 악보책 나누기 칸의 "연주 방법 선택" 상태 (실험실 bookPeople). 지금 곡을 나눈 뒤 뒤에서 방법을 더 찾고, 찾는 대로 목록에 넣는다.
 * 선택은 더한 트랙 수로 기억해, 자르는 자리를 고정해 다시 나눠도 같은 방법이 남아 있으면 그대로 둔다
 */
export class BookWaysView {
  /** 첫 연주자가 맡는 트랙 수. 없으면 게임 규칙 그대로 (화음 수가 적은 악기만 줄인다) */
  firstSeat = $state<number | undefined>(undefined);
  /** 지금 곡 그대로인 방법과 찾은 방법들. 표시할 것이 없으면 undefined */
  private found = $state.raw<{ readonly song: Song; readonly ways: readonly BookWay[] } | undefined>(undefined);
  /** 찾는 중이면 더해 보고 있는 트랙 수 */
  adding = $state<number | undefined>(undefined);
  private picked = $state(0);
  private readonly job = waysJob();

  constructor(private readonly name: (song: Song, playerId: string) => string) {}

  profileFor(profile: GameProfile): GameProfile {
    return this.firstSeat === undefined ? profile : withFirstSeat(profile, this.firstSeat);
  }

  /** 이 곡의 방법들 (다른 곡 것이면 없다) */
  waysOf(song: Song): readonly BookWay[] | undefined {
    return this.found?.song === song ? this.found.ways : undefined;
  }

  /** 선택한 방법 */
  chosen(song: Song): BookWay | undefined {
    const ways = this.waysOf(song);
    return ways?.find((w) => w.added.length === this.picked) ?? ways?.[0];
  }

  pick(way: BookWay): void {
    this.picked = way.added.length;
  }

  /** 지금 곡을 나눈 뒤에 부른다. 나누는 자리가 있고 트랙을 더할 악보가 있을 때만 찾는다 */
  async start({ song, profile, plan, thorough, locked, fixed }: WaysInput): Promise<void> {
    this.stop();
    if (plan.result.parts.length < 2 || playersWithRoom(song, profile).size === 0) return;
    const now = bookWay(song, plan, profile);
    const show = (ways: readonly BookWay[]) => (this.found = { song, ways: [now, ...ways.map((w) => namedWay(w, this.name))] });
    show([]);
    this.adding = 1;
    let shown = 0;
    const ways = await this.job.run({ song, profile, current: bookScore(plan), thorough, locked, fixed }, (p) => {
      if (this.adding !== p.adding) this.adding = p.adding;
      if (p.ways.length === shown) return;
      shown = p.ways.length;
      show(p.ways);
    });
    // 멈췄거나 다른 곡으로 새로 시작했으면 버린다
    if (this.found?.song !== song || this.found.ways[0] !== now) return;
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
    this.picked = 0;
    this.firstSeat = undefined;
  }
}
