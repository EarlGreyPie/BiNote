import { add, barAt, cmp, DEFAULT_BPM, eq, firstBarNumber, measureStart, normalizeTempo, pickupOf, shownMeters, ZERO, type Rat, type Song } from "@mmlce/core";

/**
 * 새 배치 살펴보기 칸의 "곡" 묶음 값 (고른 음이 없을 때). 곡 전체 값이라 재생 자리와 상관없다.
 * 시간은 Rat 그대로 세고, 템포 범위는 곡 처음에 t가 없으면 기본 t120을 넣어 잰다 (게임과 같음)
 */
export interface SongSummary {
  /** 곡 끝 (가장 늦게 끝나는 음) */
  readonly end: Rat;
  /** 마디 수 (곡 끝이 든 마디까지. 음이 없으면 0) */
  readonly bars: number;
  readonly tempoMin: number;
  readonly tempoMax: number;
  /** 곡 처음 박자 */
  readonly meter: { readonly beats: number; readonly unit: number };
  /** 곡 처음 뒤에 박자·조가 바뀌는 횟수 */
  readonly meterChanges: number;
  readonly keyChanges: number;
  readonly scores: number;
  readonly tracks: number;
  readonly notes: number;
}

export function songSummary(song: Song): SongSummary {
  let end = ZERO;
  let notes = 0;
  for (const tr of song.tracks) {
    notes += tr.notes.length;
    for (const n of tr.notes) {
      const e = add(n.start, n.dur);
      if (cmp(e, end) > 0) end = e;
    }
  }
  const tempo = normalizeTempo(song.tempo);
  const bpms = tempo.map((e) => e.bpm);
  if (tempo.length === 0 || cmp(tempo[0]!.at, ZERO) > 0) bpms.push(DEFAULT_BPM);
  // 못갖춘마디의 박자표(0의 pickup)는 길이만 나타내므로 빼고, 본 박자표를 곡 처음 박자로 본다 (롤·타브 표시와 같음)
  // 곡 처음(0)에 박자표가 없으면 처음은 기본 4/4이고, 첫 박자표는 곡 중간의 바뀜이다 (meterAt·격자와 같음)
  const shown = [...shownMeters(song.timeSig)].sort((x, y) => cmp(x.at, y.at));
  const meters = !pickupOf(song.timeSig) && (shown.length === 0 || cmp(shown[0]!.at, ZERO) > 0) ? [{ at: ZERO, beats: 4, unit: 4 }, ...shown] : shown;
  const first = meters[0]!;
  // 마디 수: 끝 음이 든 마디까지. 끝이 마디 경계에 딱 걸리면 그 앞 마디까지 (못갖춘마디가 있으면 0마디부터 센다)
  const lastBar = cmp(end, ZERO) <= 0 ? undefined : barAt(song.timeSig, end) - (eq(measureStart(song.timeSig, end), end) ? 1 : 0);
  return {
    end,
    bars: notes === 0 || lastBar === undefined ? 0 : lastBar - firstBarNumber(song.timeSig) + 1,
    tempoMin: Math.min(...bpms),
    tempoMax: Math.max(...bpms),
    meter: { beats: first.beats, unit: first.unit },
    meterChanges: Math.max(0, meters.length - 1),
    keyChanges: (song.keys ?? []).filter((e) => cmp(e.at, ZERO) > 0).length,
    scores: song.players.length,
    tracks: song.tracks.length,
    notes,
  };
}

/** 검사 한 종류 (같은 단계·같은 코드의 진단을 한 줄로). 살펴보기 칸은 종류마다 한 줄, 펴면 항목이 나온다 */
export interface CheckKind<D> {
  readonly key: string;
  readonly level: string;
  readonly code: string;
  /** 줄 글: 항목 글이 모두 같으면 그 글, 값(음역·높이 등)이 항목마다 다르면 값 자리를 비운 글 */
  readonly text: string;
  readonly items: readonly D[];
}

/**
 * 진단을 종류별로 묶는다: 단계와 코드가 같으면 한 종류. 트랙이나 값이 달라도 한 줄에 모은다
 * (상태줄 검사 판은 트랙·글마다 나누지만, 칸에서는 무엇이 몇 개인지만 먼저 보인다). 오류 → 경고 → 정보, 같은 단계는 처음 나온 순.
 * textOf는 항목 하나의 글, kindTextOf는 값 자리를 비운 종류 글
 */
export function checkKinds<D extends { readonly level: string; readonly code: string }>(diagnostics: readonly D[], textOf: (d: D) => string, kindTextOf: (d: D) => string): CheckKind<D>[] {
  const out = new Map<string, { key: string; level: string; code: string; text: string; same: boolean; items: D[] }>();
  for (const d of diagnostics) {
    const text = textOf(d);
    const key = `${d.level}|${d.code}`;
    const g = out.get(key);
    if (!g) out.set(key, { key, level: d.level, code: d.code, text, same: true, items: [d] });
    else {
      if (g.same && g.text !== text) {
        g.same = false;
        g.text = kindTextOf(d);
      }
      g.items.push(d);
    }
  }
  const rank: Record<string, number> = { error: 0, warning: 1, info: 2 };
  return [...out.values()].map(({ same: _same, ...k }) => k).sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3));
}
