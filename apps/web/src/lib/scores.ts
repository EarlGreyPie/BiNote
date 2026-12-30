import { songJoins, add, chainVolumes, cmp, type Note, type Rat, type Song } from "@mmlce/core";
import { SCORE_TONES, toneSlot } from "@mmlce/mml";

/** 사슬 볼륨은 core 한곳에서 계산한다 (울림·재생·표시가 같은 판정) */
export { chainVolumes };

/** 게임에 붙여넣는 단위 하나: 연주자 한 명의 트랙 최대 maxChords개 */
export interface ScoreGroup {
  /** 곡 안에서 1부터 */
  readonly number: number;
  readonly playerId: string;
  readonly trackIds: readonly string[];
}

/**
 * 곡의 트랙을 악보 단위로 묶는다. 연주자 순서대로, 연주자마다 트랙 순서대로 maxChords개씩 끊는다
 * (MML@ 복사와 같은 묶음). 연주자가 없는 트랙은 맨 끝에 따로 묶는다.
 */
export function scoreGroups(song: Song, maxChords: number | ((playerId: string) => number)): ScoreGroup[] {
  const out: ScoreGroup[] = [];
  const owners = [...song.players.map((p) => p.id), ...new Set(song.tracks.map((t) => t.playerId))];
  for (const playerId of new Set(owners)) {
    const ids = song.tracks.filter((t) => t.playerId === playerId).map((t) => t.id);
    const size = Math.max(1, typeof maxChords === "number" ? maxChords : maxChords(playerId));
    for (let i = 0; i < ids.length; i += size) {
      out.push({ number: out.length + 1, playerId, trackIds: ids.slice(i, i + size) });
    }
  }
  return out;
}

/**
 * 멜로디 트랙 (음량 레인 여러 트랙 그리기에서 그은 값을 그대로 받는다). "멜로디"로 표시한 트랙,
 * 악보에 표시한 트랙이 없으면 그 악보 첫 트랙 (첫 트랙에 다른 역할을 주면 빠진다)
 */
export function melodyTrackIds(song: Song, groups: readonly ScoreGroup[]): Set<string> {
  const out = new Set<string>();
  const roleOf = (id: string) => song.tracks.find((t) => t.id === id)?.role;
  for (const g of groups) {
    const marked = g.trackIds.filter((id) => roleOf(id) === "melody");
    if (marked.length > 0) marked.forEach((id) => out.add(id));
    else if (g.trackIds[0] && roleOf(g.trackIds[0]) === "free") out.add(g.trackIds[0]);
  }
  return out;
}

/** 트랙 목록에서 무엇을 보여 줄지: 곡 전체, 악보 하나, 고른 트랙 하나 */
export type TrackView = { readonly kind: "all" } | { readonly kind: "score"; readonly number: number } | { readonly kind: "track" };

/** 이 보기에서 보여 줄 트랙 id. 모르는 악보 번호면 곡 전체 */
export function visibleTrackIds(song: Song, groups: readonly ScoreGroup[], view: TrackView, activeTrackId: string | undefined): string[] {
  if (view.kind === "track" && activeTrackId && song.tracks.some((t) => t.id === activeTrackId)) return [activeTrackId];
  if (view.kind === "score") {
    const group = groups.find((g) => g.number === view.number);
    if (group) return [...group.trackIds];
  }
  return song.tracks.map((t) => t.id);
}

/**
 * 트랙 색 방식.
 * - position: 악보 안 위치마다 같은 색 (어느 악보든 1번 파랑, 2번 주황 …)
 * - score: 악보마다 톤 (기본·연한·진한·사이 색), 같은 악보 안 트랙은 6색으로 구분. 보는 방식이라 트랙을 옮기면 색이 바뀐다
 * - stored: 트랙마다 고정 색 (기본). 트랙을 만들 때 받은 색(파일에 저장됨)을 그대로 써서 순서를 바꾸거나 다른 악보로 옮겨도 색이 안 바뀐다
 * 어느 방식이든 사용자가 정한 색(colorPinned)이 있는 트랙은 그 색을 쓴다
 */
export type ColorScheme = "position" | "score" | "stored";
/** 트랙 색을 고를 바탕: 밝은 테마는 진한 색, 어두운 테마는 밝은 색. light-* = 밝은 화면 바탕의 회색 셋(appearance.ts) */
export type PaletteTheme = "light" | "dark" | `light-${GrayBackground}`;
/** 밝은 화면 바탕 가운데 흰색이 아닌 셋: 연회색·회색·짙은 회색 */
export type GrayBackground = "gray" | "midgray" | "darkgray";
/** 색을 따로 고른 바탕. 회색 바탕 셋은 밝은 바탕 색에서 대비가 모자란 색만 바꾼다 */
type BaseTheme = "light" | "dark";

/** 위치 방식 6색. 밝은 바탕·어두운 바탕에서 각각 또렷하게 따로 고른 짝 */
const POSITION_COLORS: Record<BaseTheme, readonly string[]> = {
  light: ["#2f6fe4", "#e0592f", "#1f9d5c", "#9146e0", "#c48a00", "#0094b3"],
  dark: ["#6ea2ff", "#ff8a66", "#4fcf8a", "#c08cff", "#f5c542", "#3fd0ec"],
};
/** 톤 하나의 색 수 */
const HUES = 6;
/** 차분하게 보기의 위치 방식 6색: 같은 색조를 채도만 낮춘 짝 (트랙끼리는 여전히 구분된다) */
const CALM_POSITION_COLORS: Record<BaseTheme, readonly string[]> = {
  light: ["#4a6fa8", "#b0705a", "#5a8a6e", "#7f6aa0", "#a08a4f", "#4f8a95"],
  dark: ["#8fa9d6", "#d4a08e", "#93bfa3", "#b3a3cf", "#cdbb88", "#8fbcc4"],
};
/** 트랙을 만들 때 차례로 주는 6색(파일에 저장되는 값). 고정 색 방식은 이 색을 테마에 맞는 위치 방식 색으로 바꿔 보여 준다 */
const CREATED_COLORS = ["#4f8cff", "#ff7a59", "#2bb673", "#b061ff", "#f2b705", "#00b8d9"];

/**
 * 악보마다 톤(24색, @mmlce/mml SCORE_TONE_COLORS)의 톤 1·2·3을 화면에 보일 색. 톤 0은 위의 위치 방식 6색 그대로.
 * 바탕과 대비 3:1 이상(밝은 테마는 흰 바탕, 어두운 테마는 #262c3a)이 되도록 고른 값 (scores.test.ts가 잰다)
 */
const TONE_COLORS: Record<BaseTheme, readonly (readonly string[])[]> = {
  light: [
    ["#6991d7", "#cd7d65", "#639f78", "#a580da", "#af8d56", "#5f9aac"],
    ["#0943a7", "#a53001", "#046b3b", "#6318a4", "#8b6106", "#00647b"],
    ["#594dcc", "#b1610b", "#07857c", "#b10e76", "#808e04", "#267bae"],
  ],
  dark: [
    ["#acc7f7", "#fec3b1", "#aee6c2", "#d8c0fa", "#ffefc8", "#b0ebf8"],
    ["#4a76c5", "#be5a3b", "#1b965c", "#8f62c4", "#b99008", "#0d97ae"],
    ["#8583e8", "#dd851c", "#0bb9aa", "#e165a4", "#a8c74e", "#51b4ed"],
  ],
};
const CALM_TONE_COLORS: Record<BaseTheme, readonly (readonly string[])[]> = {
  light: [
    ["#7b92b6", "#b0897b", "#7b9786", "#988bad", "#9e9170", "#75979d"],
    ["#254474", "#7d4735", "#345d46", "#53416f", "#715e2a", "#295d67"],
    ["#535694", "#956636", "#387971", "#89506b", "#70834b", "#47748e"],
  ],
  dark: [
    ["#becce3", "#e6cac1", "#c6dcce", "#d2cbe1", "#e8dfc6", "#c5dbdf"],
    ["#62789e", "#9a6e5f", "#638971", "#7e7196", "#96875b", "#60878d"],
    ["#8e91c1", "#b9936f", "#74ada4", "#b9899f", "#a0b180", "#83a6bb"],
  ],
};

/**
 * 회색 바탕의 판에서 3:1이 되게 어둡게 맞춘 색. 여기 없는 색은 밝은 바탕 색 그대로 쓴다 (scores.test.ts가 잰다).
 * 연회색(#f2f3f5)은 2-6%, 회색(#dfe1e5)은 14%까지, 짙은 회색(#cbced4)은 23%까지 어둡다
 */
const GRAY_COLORS: Readonly<Record<GrayBackground, Readonly<Record<string, string>>>> = {
  gray: {
    "#c48a00": "#b98200",
    "#6991d7": "#668dd1",
    "#cd7d65": "#c57861",
    "#639f78": "#5f9973",
    "#a580da": "#9f7cd2",
    "#af8d56": "#a88753",
    "#5f9aac": "#5c95a6",
    // 차분하게 보기의 연한 톤
    "#7b92b6": "#788eb1",
    "#b0897b": "#aa8477",
    "#7b9786": "#789383",
    "#988bad": "#9387a8",
    "#9e9170": "#988c6c",
    "#75979d": "#719298",
  },
  midgray: {
    "#e0592f": "#d9562e",
    "#1f9d5c": "#1d9256",
    "#c48a00": "#a97700",
    "#0094b3": "#008ca9",
    "#6991d7": "#5d80be",
    "#cd7d65": "#b46e59",
    "#639f78": "#578b69",
    "#a580da": "#9171c0",
    "#af8d56": "#997b4b",
    "#5f9aac": "#548897",
    "#808e04": "#7a8704",
    "#a08a4f": "#927e48",
    "#4f8a95": "#4f8994",
    "#7b92b6": "#6d81a1",
    "#b0897b": "#9b796c",
    "#7b9786": "#6d8677",
    "#988bad": "#877b99",
    "#9e9170": "#8a7f62",
    "#75979d": "#67858a",
  },
  darkgray: {
    "#2f6fe4": "#2e6de1",
    "#e0592f": "#c34d29",
    "#1f9d5c": "#1a834d",
    "#c48a00": "#986b00",
    "#0094b3": "#007e98",
    "#6991d7": "#5373ab",
    "#cd7d65": "#a26350",
    "#639f78": "#4e7d5e",
    "#a580da": "#8265ac",
    "#af8d56": "#8a6f44",
    "#5f9aac": "#4b7a88",
    "#b1610b": "#ad5f0b",
    "#07857c": "#078178",
    "#808e04": "#6d7903",
    "#267bae": "#2579ab",
    "#b0705a": "#9e6551",
    "#5a8a6e": "#517c63",
    "#7f6aa0": "#7e699f",
    "#a08a4f": "#837141",
    "#4f8a95": "#467b85",
    "#7b92b6": "#627491",
    "#b0897b": "#8b6c61",
    "#7b9786": "#62786b",
    "#988bad": "#786e89",
    "#9e9170": "#7c7258",
    "#75979d": "#5c777c",
    "#70834b": "#687945",
  },
};

/** 톤·색 칸의 화면 색 */
export function toneColor(tone: number, hue: number, theme: PaletteTheme, calm = false): string {
  if (theme !== "light" && theme !== "dark") {
    const color = toneColor(tone, hue, "light", calm);
    return GRAY_COLORS[theme.slice("light-".length) as GrayBackground][color] ?? color;
  }
  if (tone === 0) return (calm ? CALM_POSITION_COLORS : POSITION_COLORS)[theme][hue]!;
  return (calm ? CALM_TONE_COLORS : TONE_COLORS)[theme][tone - 1]![hue]!;
}

/** 트랙 색 고르기 판에 보여 줄 색 (밝은·어두운 테마 어디서나 보이도록 중간 진하기) */
export const PICK_COLORS: readonly string[] = [
  "#3b7cf0", "#e8643a", "#24a865", "#9a52e6", "#d29a00", "#0aa2c2",
  "#e04a8a", "#7a8a1e", "#c0392b", "#5b5fd6", "#8d6e4f", "#6f7c8a",
];

/**
 * 트랙 id → 화면에 쓸 색. calm(차분하게 보기)이면 채도를 낮춘 색을 쓴다.
 * 사용자가 트랙 색에서 고른 색(colorPinned)은 차분하게 보기에서도 그대로 둔다
 */
export function trackColors(song: Song, groups: readonly ScoreGroup[], scheme: ColorScheme, theme: PaletteTheme = "light", calm = false): Map<string, string> {
  const out = new Map<string, string>();
  for (const t of song.tracks) {
    // 저장 색이 24색 표에 있으면 테마에 맞는 짝 색으로 (실험실을 꺼도 늘: 켠 채 만든 곡을 끈 채 열어도 테마 색이 맞게)
    const slot = t.colorPinned ? undefined : toneSlot(t.color);
    out.set(t.id, slot ? toneColor(slot.tone, slot.hue, theme, calm) : t.color);
  }
  if (scheme === "stored") return out;
  const pinned = new Set(song.tracks.filter((t) => t.colorPinned).map((t) => t.id));
  for (const g of groups) {
    g.trackIds.forEach((id, k) => {
      if (pinned.has(id)) return;
      if (scheme === "position") out.set(id, toneColor(0, k % HUES, theme, calm));
      else {
        // 악보마다 톤: 악보 차례로 톤(기본·연한·진한·사이 색), 색 차례는 악보 차례만큼 밀어서 (악보마다 색 칠하기와 같은 모양)
        const n = g.number - 1;
        out.set(id, toneColor(n % SCORE_TONES, (n + k) % HUES, theme, calm));
      }
    });
  }
  return out;
}

/**
 * 트랙마다 색을 정해 두지 않은 예전 곡(colorsKept 없음)을 열 때 한 번: 고정하지 않은 트랙의 색을
 * 그때까지 기본으로 보이던 색(악보 안 위치 색)으로 맞추고 colorsKept를 붙인다.
 * 그래서 트랙마다 고정 방식이 기본이 되어도 예전 곡은 열었을 때 보던 색 그대로 보이고, 그 뒤로는 트랙을 옮겨도 색이 그대로다
 */
export function keepShownColors(song: Song, groups: readonly ScoreGroup[]): Song {
  if (song.colorsKept) return song;
  const color = new Map<string, string>();
  for (const g of groups) g.trackIds.forEach((id, k) => color.set(id, CREATED_COLORS[k % CREATED_COLORS.length]!));
  const tracks = song.tracks.map((t) => {
    const c = color.get(t.id);
    return t.colorPinned || c === undefined || c === t.color ? t : { ...t, color: c };
  });
  return { ...song, tracks, colorsKept: true };
}

/** 색 문자열을 색 고르기 칸에 넣을 #rrggbb로 (파일을 읽을 때와 같은 규칙) */
export { hexColor } from "@mmlce/fileio";

/** 음 목록마다 한 번만 셈한 소리 나는 음 (재생 중에는 화면을 그릴 때마다 묻는다). 음 목록은 고치면 새 배열이 된다 */
const soundingCache = [new WeakMap<readonly Note[], readonly SoundingNote[]>(), new WeakMap<readonly Note[], readonly SoundingNote[]>()] as const;

interface SoundingNote {
  readonly start: Rat;
  readonly end: Rat;
}

/**
 * 소리 나는 음 [시작, 끝]. 재생처럼 &로 바로 이어 붙인 음은 첫 음의 볼륨으로 이어 가므로,
 * 사슬 첫 음이 v0이면 사슬 전체가 무음이고 뒤 조각의 v0은 소리를 끊지 않는다
 */
function soundingNotes(notes: readonly Note[], joins: boolean): readonly SoundingNote[] {
  const cache = soundingCache[joins ? 0 : 1];
  const hit = cache.get(notes);
  if (hit) return hit;
  const vols = chainVolumes(notes, joins);
  const out = [...notes]
    .sort((a, b) => cmp(a.start, b.start))
    .filter((n) => (vols.get(n.id) ?? 0) > 0)
    .map((n) => ({ start: n.start, end: add(n.start, n.dur) }));
  cache.set(notes, out);
  return out;
}

/** 재생에서 소리 나는 트랙인지 (음소거 제외, 솔로가 있으면 솔로만) */
function audible(song: Song): Song["tracks"] {
  const anySolo = song.tracks.some((t) => t.solo);
  return song.tracks.filter((t) => !t.mute && (!anySolo || t.solo));
}

/** 이 시점(온음표 단위)에 울리는 음 수 (음소거 트랙 제외) */
export function soundingAt(song: Song, time: number): number {
  let count = 0;
  for (const t of audible(song)) {
    for (const n of soundingNotes(t.notes, songJoins(song))) {
      // 시작은 그대로 나눠 비교하고, 끝은 분수로 더해 1/3+2/3 같은 경계가 소수 오차로 겹치지 않게 한다
      const end = n.end;
      if (n.start.n <= time * n.start.d && time * end.d < end.n) count++;
    }
  }
  return count;
}

/** 곡 전체에서 가장 많이 동시에 울리는 음 수와 그 시점 */
export function peakPolyphony(song: Song): { count: number; at: number } {
  const edges: [Rat, number][] = [];
  for (const t of audible(song)) {
    for (const n of soundingNotes(t.notes, songJoins(song))) edges.push([n.start, 1], [n.end, -1]);
  }
  // 같은 시점이면 끝나는 음을 먼저 뺀다 (시점은 분수로 정확히 비교)
  edges.sort((a, b) => cmp(a[0], b[0]) || a[1] - b[1]);
  let now = 0;
  let best = { count: 0, at: 0 };
  for (const [at, d] of edges) {
    now += d;
    if (now > best.count) best = { count: now, at: at.n / at.d };
  }
  return best;
}
