import { toGame, emptySong, mul, pickupOf, rat, trackInstrument, ZERO, type Player, type Rat, type Song, type TempoEvent, type Track, songProfile } from "@mmlce/core";
import { bpmBefore, optimizeMml, padScore, placeTempoByScore, scoreEnd, scoreTrackIds, songChordsPerScore, type TempoMove, limitOf, trackLimits } from "@mmlce/mml";
import { encodeCp949 } from "./cp949.js";
import { channelToTrack, idMaker, readProfile, type ReadGameOption, instrumentFromProgram, mergeTempo, type ChannelTempo, verbatimTexts, type FileDiagnostic } from "./common.js";

/**
 * 3MLE .mml 파일. 공개된 파일 구조만 보고 독자 구현한다.
 *
 * [Settings]           Title, Source, Memo, TimeBase, TimeSignatureNN/DD, Encoding
 * [ChannelPropertyN]   Name, Patch, Volume, Panpot, Marker
 * [ChannelN]           MML 본문 (여러 줄, /* *\/ 주석 가능)
 */

interface Section {
  readonly name: string;
  readonly lines: string[];
}

function sections(text: string): Section[] {
  const out: Section[] = [];
  let current: Section | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const header = /^\[([^\]]+)\]\s*$/.exec(raw);
    if (header) {
      current = { name: header[1]!, lines: [] };
      out.push(current);
    } else if (current) {
      current.lines.push(raw);
    }
  }
  return out;
}

function keyValues(lines: readonly string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of lines) {
    const eq = line.indexOf("=");
    if (eq > 0) map.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  return map;
}

/** 길이·값 숫자를 받는 명령: 음(a~g, 뒤에 +#-)·쉼표·l·o·v·t·n */
const VALUE_COMMAND = /[a-gnrlovt]/i;
/** 길이 뒤에 점을 받는 명령: 음(a~g)·쉼표·l */
const DOT_COMMAND = /[a-grl]/i;

/**
 * 3MLE는 명령과 숫자 사이의 빈칸·줄바꿈을 건너뛰고 읽는다 (`f 4` = `f4`, `l\n12` = `l12`).
 * 우리 파서는 떨어진 숫자를 모르는 글자로 보고 버려서, 그 음이 l 길이로 짧아지고 뒤가 모두 앞당겨졌다.
 * 3MLE 파일을 읽을 때 그런 빈칸을 지워 원문과 음 자리가 3MLE와 같게 한다. 주석 안은 건드리지 않는다.
 * 길이 뒤 점도 같다: 3MLE는 `c4⏎.d`를 `c4.d`로 읽으므로 음·쉼표·l 뒤 빈칸·줄바꿈 다음 점은 붙인다.
 * 숫자를 이미 쓴 뒤 다시 오는 숫자(`c4 8`)는 그대로 둔다. 줄로 갈라진 숫자(`c1⏎6`)를 3MLE가 어떻게 읽는지는 아직 모른다
 */
export function joinSpacedValues(text: string): { text: string; joined: number } {
  let out = "";
  let joined = 0;
  let i = 0;
  while (i < text.length) {
    if (text[i] === "/" && text[i + 1] === "*") {
      const close = text.indexOf("*/", i + 2);
      const end = close < 0 ? text.length : close + 2;
      out += text.slice(i, end);
      i = end;
      continue;
    }
    const ch = text[i]!;
    out += ch;
    i++;
    if (!VALUE_COMMAND.test(ch)) continue;
    // 음 이름 뒤 반음 기호는 명령의 일부
    if (/[a-g]/i.test(ch)) {
      while (i < text.length && /[+#-]/.test(text[i]!)) out += text[i++];
    }
    let j = i;
    while (j < text.length && /\s/.test(text[j]!)) j++;
    if (j > i && j < text.length && /[0-9]/.test(text[j]!)) {
      joined++;
      i = j;
    }
    // 음·쉼표·l 길이 뒤 점도 빈칸·줄바꿈을 건너뛰어 붙인다 (`c4⏎.` = `c4.`, `c4. .` = `c4..`)
    if (!DOT_COMMAND.test(ch)) continue;
    while (i < text.length && /[0-9]/.test(text[i]!)) out += text[i++];
    // 건너뛴 빈칸·줄바꿈은 점 뒤로 옮겨 줄 모양을 남긴다
    let moved = "";
    for (;;) {
      while (i < text.length && text[i] === ".") out += text[i++];
      let k = i;
      while (k < text.length && /\s/.test(text[k]!)) k++;
      if (k === i || text[k] !== ".") break;
      joined++;
      moved += text.slice(i, k);
      i = k;
    }
    out += moved;
  }
  return { text: out, joined };
}

export interface ReadResult {
  readonly song: Song;
  readonly diagnostics: FileDiagnostic[];
}

/**
 * 3MLE 파일을 곡으로 읽는다. 채널 하나가 트랙 하나가 되고,
 * 3MLE에는 연주자 개념이 없으므로 같은 악기(Patch)의 채널을 한 연주자로 묶는다.
 */
export interface Read3mleOptions extends ReadGameOption {
  /** 악보 하나에 담을 화음(트랙) 수. 기본 6 (모바일 프로필) */
  readonly chordsPerScore?: number;
  /** 악보(연주자) 이름. 앱이 화면 언어로 넘긴다 (기본 "악보 n") */
  readonly scoreName?: (n: number) => string;
}

export function read3mle(text: string, options: Read3mleOptions = {}): ReadResult {
  const secs = sections(text);
  const settings = keyValues(secs.find((s) => s.name === "Settings")?.lines ?? []);
  const props = new Map<number, Map<string, string>>();
  const bodies = new Map<number, string>();
  for (const s of secs) {
    const prop = /^ChannelProperty(\d+)$/.exec(s.name);
    const chan = /^Channel(\d+)$/.exec(s.name);
    if (prop) props.set(Number(prop[1]), keyValues(s.lines));
    // 구역 사이 빈 줄은 본문이 아니다
    else if (chan) bodies.set(Number(chan[1]), s.lines.join("\n").replace(/\s+$/, ""));
  }

  const diagnostics: FileDiagnostic[] = [];
  for (const [num, body] of bodies) {
    const fixed = joinSpacedValues(body);
    if (fixed.joined === 0) continue;
    bodies.set(num, fixed.text);
    diagnostics.push({ level: "info", code: "spaced-value-joined", params: { count: fixed.joined }, span: [0, 0], where: props.get(num)?.get("Name") || `Channel${num}` });
  }
  const players: Player[] = [];
  const tracks: Track[] = [];
  const tempo: ChannelTempo[] = [];
  const nextNoteId = idMaker("n");

  // 채널 순서대로 화음 수(기본 6)씩 끊어 악보 하나로 묶는다. 게임은 악보 하나에 연주자 여럿이 들어가고
  // 연주자마다 악기가 따로라, 악기(Patch)가 다른 채널도 같은 악보 안 트랙 악기로 둔다
  const game = readProfile(options);
  const perScore = Math.max(1, options.chordsPerScore ?? 6);
  const channels = [...bodies.keys()].sort((a, b) => a - b);
  channels.forEach((num, index) => {
    const p = props.get(num);
    const patch = Number(p?.get("Patch") ?? 0) || 0;
    const instrument = instrumentFromProgram(patch);
    if (index % perScore === 0) players.push({ id: `p${players.length + 1}`, name: (options.scoreName ?? ((n) => `악보 ${n}`))(players.length + 1), instrument });
    const player = players[players.length - 1]!;
    const name = p?.get("Name") || `Channel${num}`;
    const read = channelToTrack({ name, text: bodies.get(num)!, player, parse: { lengths: game.length } }, index, nextNoteId, tempo, diagnostics);
    const track = instrument.canonical === player.instrument.canonical && instrument.program === player.instrument.program ? read : { ...read, instrument };
    // 편집기가 쓰지 않는 채널 볼륨·팬도 저장할 때 돌려주도록 남긴다
    const volume = Number(p?.get("Volume"));
    const pan = Number(p?.get("Panpot"));
    const mix = {
      ...(p?.has("Volume") && Number.isFinite(volume) ? { volume } : {}),
      ...(p?.has("Panpot") && Number.isFinite(pan) ? { pan } : {}),
    };
    tracks.push(Object.keys(mix).length > 0 ? { ...track, mix } : track);
  });

  const nn = Number(settings.get("TimeSignatureNN"));
  const dd = Number(settings.get("TimeSignatureDD"));
  const memo = settings.get("Memo");
  const base = emptySong({ title: settings.get("Title") ?? "", author: settings.get("Source") ?? "", profileId: game.id, ...(memo ? { memo } : {}) });
  const song: Song = {
    ...base,
    tempo: mergeTempo(tempo),
    timeSig: nn > 0 && dd > 0 ? [{ at: ZERO, beats: nn, unit: dd }] : [],
    players,
    tracks,
  };
  return { song, diagnostics };
}

export type ThreeMleEncoding = "cp949" | "utf-8";

export interface Write3mleOptions {
  /** 파일 머리의 Encoding 표기. 기본 cp949(3MLE 기본) */
  readonly encoding?: ThreeMleEncoding;
  /** 곡 템포를 모두 이 트랙에 쓴다. 없으면 악보(연주자)마다 템포마다 음을 쪼개지 않는 채널을 골라 넣는다 (게임은 악보마다 템포를 읽는다) */
  readonly tempoTrackId?: string;
}

/** 악보마다 곡 템포를 모두 넣을 자리, 곡 트랙 순서대로. 악보는 곡 프로필의 악기별 화음 수로 묶는다 (게임에 넣을 글과 같다) */
function tempoByTrack(song: Song): { placed: TempoEvent[][]; moved: number } {
  const moved = new Map<string, TempoMove[]>();
  const byScore = placeTempoByScore(toGame(song), songChordsPerScore(song), moved);
  return { placed: song.tracks.map((t) => byScore.get(t.id) ?? []), moved: [...moved.values()].reduce((sum, list) => sum + list.length, 0) };
}

/** 3MLE가 길이를 세는 틱 (TimeBase, 4분음표 하나) */
const THREEMLE_TPQN = 960;

/** 3MLE 틱(온음표 3840칸)에 정수로 떨어지는지. 5·7·9연음 등은 3MLE가 틱을 버려 셈해 조금씩 밀린다 */
function onThreeMleGrid(at: Rat): boolean {
  return mul(at, rat(THREEMLE_TPQN * 4)).d === 1;
}

/** 곡을 3MLE 파일 문자열로 쓴다. 바이트로 바꿀 때는 encode3mle를 쓴다. */
export function write3mle(song: Song, options: Write3mleOptions = {}): { text: string; diagnostics: FileDiagnostic[] } {
  const diagnostics: FileDiagnostic[] = [];
  const verbatim = options.tempoTrackId ? undefined : verbatimTexts(song);
  const byScore = verbatim || options.tempoTrackId ? undefined : tempoByTrack(song);
  const placed = verbatim
    ? []
    : options.tempoTrackId
    ? song.tracks.map((t) => (t.id === options.tempoTrackId ? [...song.tempo] : []))
    : byScore!.placed;
  if (byScore && byScore.moved > 0) diagnostics.push({ level: "warning", code: "tempo-moved", params: { count: byScore.moved }, span: [0, 0], where: "" });
  // 3MLE는 박자표 하나만 적는다. 못갖춘마디 곡은 본 박자표를 쓴다
  const sig = pickupOf(song.timeSig)?.main ?? song.timeSig[0];
  // 이 파일에는 처음 박자표 하나만 적고 마커는 적지 않는다. 말없이 빠지지 않게 알린다
  if (song.timeSig.length > 1) diagnostics.push({ level: "warning", code: "3mle-meter-dropped", params: { count: song.timeSig.length - 1 }, span: [0, 0], where: "" });
  if (song.markers.length > 0) diagnostics.push({ level: "warning", code: "3mle-markers-dropped", params: { count: song.markers.length }, span: [0, 0], where: "" });
  const lines = [
    "[Settings]",
    `Encoding=${(options.encoding ?? "cp949") === "cp949" ? "ks_c_5601-1987" : "utf-8"}`,
    `Title=${song.meta.title}`,
    `Source=${song.meta.author}`,
    `Memo=${song.meta.memo ?? ""}`,
    "TimeBase=960",
    `TimeSignatureNN=${sig?.beats ?? 4}`,
    `TimeSignatureDD=${sig?.unit ?? 4}`,
  ];
  /** 저장할 악기 번호. 모바일 전용 악기(포크 기타 등)는 번호가 정해지지 않아 악보 악기 번호로 쓰고 알린다 */
  const patchOf = (track: (typeof song.tracks)[number]) => {
    const inst = trackInstrument(song, track);
    if (inst.program !== undefined) return inst.program;
    const fallback = song.players.find((p) => p.id === track.playerId)?.instrument.program ?? 0;
    diagnostics.push({ level: "warning", code: "instrument-no-program", params: { instrument: inst.canonical, program: fallback }, span: [0, 0], where: track.name });
    return fallback;
  };
  const bodies = song.tracks.map((track, index) => {
    const body = verbatim?.[index]?.replace(/\r?\n/g, "\r\n");
    if (body !== undefined) return body;
    const printed = optimizeMml(track.notes, { tempo: placed[index] ?? [], profile: songProfile(song) });
    for (const d of printed.diagnostics) diagnostics.push({ ...d, where: track.name });
    return printed.text;
  });
  // 출력기로 다시 쓴 글은 원문 끝 쉼표가 사라지므로, 악보마다 원래 길이까지 채운다 (게임에 넣을 글과 같게)
  if (!verbatim) {
    for (const ids of scoreTrackIds(song, songChordsPerScore(song))) {
      const ks = ids.map((id) => song.tracks.findIndex((t) => t.id === id)).filter((k) => k >= 0);
      const profile = songProfile(song);
      const limits = trackLimits(song, profile);
      const end = scoreEnd(ks.map((k) => song.tracks[k]!), undefined, profile.length);
      const padded = padScore(ks.map((k) => bodies[k]!), end, bpmBefore(song.tempo, end), profile.length, undefined, ks.map((k) => limitOf(limits, song.tracks[k]!.id, profile)));
      ks.forEach((k, j) => (bodies[k] = padded[j]!));
    }
  }
  for (const track of song.tracks) {
    // 글은 정확한 길이 그대로 쓰지만, 3MLE는 틱 정수로 셈해 그 프로그램 안에서만 밀린다 (게임은 정확히 셈한다, 모바일 실측)
    const offGrid = track.notes.filter((n) => !onThreeMleGrid(n.start) || !onThreeMleGrid(n.dur)).length;
    if (offGrid > 0) diagnostics.push({ level: "warning", code: "3mle-off-grid", params: { count: offGrid }, span: [0, 0], where: track.name });
  }
  song.tracks.forEach((track, index) => {
    const body = bodies[index]!;
    const n = index + 1;
    lines.push(
      "",
      `[ChannelProperty${n}]`,
      `Name=${track.name}`,
      `Patch=${patchOf(track)}`,
      `Volume=${track.mix?.volume ?? 100}`,
      `Panpot=${track.mix?.pan ?? 64}`,
      "Marker=0",
      "",
      `[Channel${n}]`,
      body,
    );
  });
  return { text: lines.join("\r\n") + "\r\n", diagnostics };
}

export interface Encode3mleResult {
  readonly encoding: ThreeMleEncoding;
  readonly bytes: Uint8Array;
  readonly diagnostics: FileDiagnostic[];
  /** cp949로 쓸 수 없는 글자. 비어 있지 않으면 화면에서 UTF-8 저장을 권한다 */
  readonly unencodable: string[];
}

/**
 * 곡을 3MLE 파일 바이트로. 기본은 CP949이고, CP949에 없는 글자(일부 한자·번체 등)가 있으면
 * `?`로 바꾼 결과와 함께 경고를 낸다. 사용자가 고르면 encoding: "utf-8"로 다시 부른다.
 */
export function encode3mle(song: Song, options: Write3mleOptions = {}): Encode3mleResult {
  const encoding = options.encoding ?? "cp949";
  const { text, diagnostics } = write3mle(song, { ...options, encoding });
  if (encoding === "utf-8") {
    return { encoding, bytes: new TextEncoder().encode(text), diagnostics, unencodable: [] };
  }
  const { bytes, unencodable } = encodeCp949(text);
  if (unencodable.length > 0) {
    diagnostics.push({
      level: "warning",
      code: "cp949-unencodable",
      params: { chars: unencodable.join(" ") },
      span: [0, 0],
      where: "file",
    });
  }
  return { encoding, bytes, diagnostics, unencodable };
}
