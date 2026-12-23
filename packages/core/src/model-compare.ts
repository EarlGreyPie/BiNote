import { barAt, barsOfRange } from "./meter.js";
import type { Note, Song } from "./model.js";
import { add, cmp, eq, type Rat } from "./rat.js";

/**
 * 본보기 견주기 (설계_튜토리얼_예제곡 4.4-(4)): 예제의 완성본(본보기)과 지금 곡을 마디마다 견준다.
 * - 기준은 들리는 결과: 시작·길이는 Rat로 정확히 같아야 하고(허용 오차 없음), 같은 높이를 &로 이은 음은 한 음으로 본다 (c4&c4 = c2)
 * - 음량은 보지 않는다. 실험실 음 표시(고스트 노트·하모닉스)는 본보기에 있으면 지금 곡에도 같은 종류가 있어야 맞음
 * - 화음은 연주자(악보) 단위로 모아 견줘서 어느 트랙에 넣었는지는 따지지 않는다
 */

/** 본보기 음 하나의 상태. pitch = 같은 자리에 다른 높이, length = 높이는 같고 길이가 다름, mark = 고스트·하모닉스 표시가 없음 */
export type ModelNoteState = "ok" | "pitch" | "length" | "mark" | "missing";
/** 마디 상태. empty = 본보기에는 음이 있는데 지금 곡 그 마디(그 악보)가 비었음 */
export type ModelBarState = "ok" | "empty" | "diff";

export interface ModelCompare {
  /** 마디 번호 → 상태 (견준 범위의 마디만) */
  readonly bars: ReadonlyMap<number, ModelBarState>;
  /** 본보기 음 id → 상태. &로 이은 음은 사슬의 모든 id에 같은 상태 */
  readonly notes: ReadonlyMap<string, ModelNoteState>;
  /** 본보기에 없는 지금 곡의 음 id (&로 이은 사슬의 모든 id) */
  readonly extra: readonly string[];
}

/** 들리는 음 하나: 같은 높이로 &로 이은 음을 합친 것 */
interface Sounding {
  readonly ids: readonly string[];
  readonly start: Rat;
  readonly end: Rat;
  readonly pitch: number;
  readonly mark: string | undefined;
  readonly bar: number;
  /** 이 음이 울리는 마지막 마디 (&로 잇거나 길어서 마디를 넘으면 bar보다 크다) */
  readonly lastBar: number;
}

function soundings(song: Song, notes: readonly Note[]): Sounding[] {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start) || a.pitch - b.pitch);
  const used = new Set<string>();
  const out: Sounding[] = [];
  for (const n of sorted) {
    if (used.has(n.id)) continue;
    used.add(n.id);
    const ids = [n.id];
    let last = n;
    let end = add(n.start, n.dur);
    while (last.tie === "next") {
      const next = sorted.find((x) => !used.has(x.id) && x.pitch === last.pitch && eq(x.start, end));
      if (!next) break;
      used.add(next.id);
      ids.push(next.id);
      last = next;
      end = add(next.start, next.dur);
    }
    out.push({ ids, start: n.start, end, pitch: n.pitch, mark: n.lab?.kind, bar: barAt(song.timeSig, n.start), lastBar: barsOfRange(song.timeSig, n.start, end)[1] });
  }
  return out;
}

/** 악보(연주자)마다 들리는 음 (트랙마다 &를 이은 뒤 모은다) */
function byPlayer(song: Song, bars: readonly [number, number]): Map<string, Sounding[]> {
  const out = new Map<string, Sounding[]>();
  for (const tr of song.tracks) {
    const list = out.get(tr.playerId) ?? [];
    // 범위와 겹치는 사슬은 모두 (앞 마디에서 &로 이어 들어오는 음도 견준다)
    for (const s of soundings(song, tr.notes)) if (s.bar <= bars[1] && s.lastBar >= bars[0]) list.push(s);
    out.set(tr.playerId, list);
  }
  return out;
}

const sameNote = (s: Sounding, h: Sounding) => h.pitch === s.pitch && eq(h.start, s.start);
/**
 * 짝짓기 단계 (차례대로, 앞 단계가 먼저 모두 짝을 가져간다). 본보기 표시가 없으면 지금 곡의 표시는 따지지 않는다
 * 1. 자리·높이·끝·표시가 모두 같음 → 맞음
 * 2. 자리·높이·끝이 같고 본보기에 표시가 없음 → 맞음 (지금 곡에 표시가 있어도)
 * 3. 자리·높이·끝이 같고 표시가 다름 → 표시 없음(mark)
 * 4. 자리·높이가 같고 끝이 다름 → 길이 다름
 * 5. 자리만 같음 → 높이 다름
 * 남은 본보기 음은 빠짐
 */
const TIERS: readonly { readonly match: (s: Sounding, h: Sounding) => boolean; readonly state: ModelNoteState }[] = [
  { match: (s, h) => sameNote(s, h) && eq(h.end, s.end) && h.mark === s.mark, state: "ok" },
  { match: (s, h) => sameNote(s, h) && eq(h.end, s.end) && s.mark === undefined, state: "ok" },
  { match: (s, h) => sameNote(s, h) && eq(h.end, s.end), state: "mark" },
  { match: (s, h) => sameNote(s, h), state: "length" },
  { match: (s, h) => eq(h.start, s.start), state: "pitch" },
];

/** 본보기(model)와 지금 곡(mine)을 마디 [첫, 끝] 범위에서 견준다 (마디 번호는 barAt과 같은 규칙) */
export function compareToModel(model: Song, mine: Song, bars: readonly [number, number]): ModelCompare {
  const notes = new Map<string, ModelNoteState>();
  const extra: string[] = [];
  const barState = new Map<number, ModelBarState>();
  const modelBy = byPlayer(model, bars);
  const mineBy = byPlayer(mine, bars);
  /** 마디마다: 본보기 음 수, 지금 곡 음 수, 다른 것이 있는지 */
  const tally = new Map<number, { model: number; mine: number; off: boolean }>();
  const at = (bar: number) => {
    let t = tally.get(bar);
    if (!t) tally.set(bar, (t = { model: 0, mine: 0, off: false }));
    return t;
  };
  /** 사슬이 걸친 마디 가운데 견준 범위 안의 것 */
  const spanned = (s: Sounding) => {
    const out: number[] = [];
    for (let b = Math.max(s.bar, bars[0]); b <= Math.min(s.lastBar, bars[1]); b++) out.push(b);
    return out;
  };
  /** 본보기 음의 상태를 적는다. 다르면 본보기 음과 맞춘 지금 곡 음(hit)이 걸친 마디 모두에 다름 표시 (길게 넣어 다음 마디로 넘친 것도) */
  const set = (s: Sounding, state: ModelNoteState, hit?: Sounding) => {
    for (const id of s.ids) notes.set(id, state);
    if (state === "ok") return;
    for (const b of spanned(s)) at(b).off = true;
    if (hit) for (const b of spanned(hit)) at(b).off = true;
  };
  for (const player of new Set([...modelBy.keys(), ...mineBy.keys()])) {
    const want = modelBy.get(player) ?? [];
    const have = mineBy.get(player) ?? [];
    for (const s of want) for (const b of spanned(s)) at(b).model++;
    for (const s of have) for (const b of spanned(s)) at(b).mine++;
    const taken = new Set<Sounding>();
    // 짝짓기는 단계(TIERS) 차례로: 앞 단계는 모든 본보기 음을 다 본 뒤에 다음 단계로 간다.
    // 그래서 트랙 배치만 다른 음(길이·표시가 다른 같은 자리·높이 음이 섞여 있어도)이 덜 맞는 짝을 먼저 가져가지 않는다
    let open = [...want];
    for (const tier of TIERS) {
      const next: Sounding[] = [];
      for (const s of open) {
        const hit = have.find((h) => !taken.has(h) && tier.match(s, h));
        if (!hit) {
          next.push(s);
          continue;
        }
        taken.add(hit);
        set(s, tier.state, hit);
      }
      open = next;
    }
    for (const s of open) set(s, "missing");
    for (const h of have) {
      if (taken.has(h)) continue;
      extra.push(...h.ids);
      for (const b of spanned(h)) at(b).off = true;
    }
  }
  for (let bar = bars[0]; bar <= bars[1]; bar++) {
    const t = tally.get(bar);
    barState.set(bar, !t ? "ok" : t.model > 0 && t.mine === 0 ? "empty" : t.off ? "diff" : "ok");
  }
  return { bars: barState, notes, extra };
}
