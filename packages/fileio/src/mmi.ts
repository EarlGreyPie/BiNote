import {
  add,
  cmp,
  countOf,
  sameCount,
  textLimit,
  gameAt,
  DEFAULT_BPM,
  emptySong,
  gameNotes,
  usesTicks,
  withTicks,
  type LengthLimit,
  mul,
  normalizeTempo,
  PROFILES,
  rat,
  structureMarkers,
  sub,
  toFloat,
  trackInstrument,
  ZERO,
  songProfile,
  type Marker,
  type Player,
  type Rat,
  type Song,
  type TempoEvent,
  type TimeSigEvent,
  type Track,
} from "@mmlce/core";
import { audibleTempo, localAt, optimizeMml, padScore, parseMml, restText, sameTempo, spliceText, surgicalSource, tempoInsertOffset, tempoTokens, textEnd, textMatches } from "@mmlce/mml";
import { readBackNotice } from "./read-back.js";
import { outsideLengthNotice, printedNotices, channelToTrack, idMaker, readProfile, type ReadGameOption, instrumentFromProgram, mergeTempo, type ChannelTempo, type FileDiagnostic } from "./common.js";
import type { ReadResult } from "./threemle.js";

/**
 * 마비꼬 .mmi 파일. 공개된 파일 구조만 보고 독자 구현한다.
 *
 * [mml-score]  title, author, time=4/4, tempo=96T150,192T120 (tick T bpm),
 *              mml-track=MML@멜로디,화음1,화음2[,노래]; (다음 줄들이 들여쓰기로 이어짐)
 *              그 뒤 name, program, songProgram, startDelta 등이 그 트랙에 붙는다
 * [marker]     tick=이름
 * [time-signature] tick=n/d
 *
 * tick은 4분음표 = 96 (PC 마비노기 기준).
 */
export const MMI_TPQN = 96;
const WHOLE_TICKS = MMI_TPQN * 4;

/** 파트·연주자 이름. 앱이 화면 언어로 넘긴다 (기본 한국어) */
export interface MmiNames {
  readonly parts: readonly [string, string, string, string];
  readonly songPlayer: (name: string) => string;
}

const KO_NAMES: MmiNames = { parts: ["멜로디", "화음1", "화음2", "노래"], songPlayer: (name) => `${name} 노래` };

interface RawTrack {
  mml: string;
  props: Map<string, string>;
}

function tickToRat(tick: number): Rat {
  return rat(tick, WHOLE_TICKS);
}

function ratToTick(at: Rat): { tick: number; exact: boolean } {
  const exact = mul(at, rat(WHOLE_TICKS));
  const tick = Math.round(exact.n / exact.d);
  return { tick, exact: exact.d === 1 };
}

/**
 * .mmi를 곡으로 읽는다. mml-track 하나가 연주자 하나이고,
 * 그 안의 멜로디·화음1·화음2(·노래)를 각각 화음별 트랙으로 푼다.
 */
/** options.profileId: 어느 게임의 글로 읽을지 (마비꼬는 PC 게임용 도구라 길이 셈이 PC와 같다고 본다. 앱이 고르게 한다) */
export function readMmi(text: string, names: MmiNames = KO_NAMES, options: ReadGameOption = {}): ReadResult {
  const game = readProfile(options);
  const score = new Map<string, string>();
  const raws: RawTrack[] = [];
  const markers: Marker[] = [];
  const timeSig: TimeSigEvent[] = [];
  let section = "";
  let last: RawTrack | undefined;
  let lastKey = "";

  for (const line of text.split(/\r?\n/)) {
    const header = /^\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      section = header[1]!;
      continue;
    }
    if (section === "mml-score") {
      // 들여쓴 줄은 바로 앞 mml-track 값의 이어지는 줄
      if (/^\s/.test(line) && lastKey === "mml-track" && last) {
        last.mml += line;
        continue;
      }
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq);
      const value = line.slice(eq + 1);
      lastKey = key;
      if (key === "mml-track") {
        last = { mml: value, props: new Map() };
        raws.push(last);
      } else if (last) {
        last.props.set(key, value);
      } else {
        score.set(key, value);
      }
    } else if (section === "marker") {
      const m = /^(\d+)=(.*)$/.exec(line);
      if (m) markers.push({ id: `m${markers.length + 1}`, at: tickToRat(Number(m[1])), label: m[2]! });
    } else if (section === "time-signature") {
      const m = /^(\d+)=(\d+)\/(\d+)$/.exec(line);
      if (m) timeSig.push({ at: tickToRat(Number(m[1])), beats: Number(m[2]), unit: Number(m[3]) });
    }
  }

  const diagnostics: FileDiagnostic[] = [];
  const tempo: ChannelTempo[] = [];
  for (const item of (score.get("tempo") ?? "").split(",")) {
    const m = /^(\d+)T(\d+)$/.exec(item.trim());
    if (m) tempo.push({ at: tickToRat(Number(m[1])), bpm: Number(m[2]), channel: -1 });
  }

  const tempoLine = [...tempo];

  const time = /^(\d+)\/(\d+)$/.exec(score.get("time") ?? "");
  // [time-signature]에 곡 처음 박자가 있으면 그것이 곡 박자다 (머리의 time=은 기본값 4/4로 남아 있기도 하다)
  if (time && !timeSig.some((s) => cmp(s.at, ZERO) === 0)) timeSig.unshift({ at: ZERO, beats: Number(time[1]), unit: Number(time[2]) });

  const players: Player[] = [];
  const tracks: Track[] = [];
  const noVolume: string[] = [];
  const nextNoteId = idMaker("n");

  raws.forEach((raw, k) => {
    const body = raw.mml.replace(/^MML@/i, "").replace(/;\s*$/, "");
    const parts = body.split(",");
    const baseName = raw.props.get("name") || `Track${k + 1}`;
    const program = Number(raw.props.get("program") ?? 0) || 0;
    const songProgram = Number(raw.props.get("songProgram") ?? -1);
    const startDelta = Number(raw.props.get("startDelta") ?? 0) || 0;
    const startSongDelta = Number(raw.props.get("startSongDelta") ?? startDelta) || 0;
    // 편집기는 쓰지 않는 팬·보이기도 저장할 때 돌려주도록 트랙에 남긴다 (3MLE의 Panpot처럼).
    // 기본값(가운데 64·보이기)은 남기지 않는다: 소리 묶음을 가르는 열쇠(spread 등)에 mix가 들어가서, 새로 더한 트랙과 갈리지 않게
    const pan = Number(raw.props.get("panpot"));
    const mix = {
      ...(raw.props.get("panpot")?.trim() && Number.isInteger(pan) && pan >= 0 && pan <= 127 && pan !== 64 ? { pan } : {}),
      ...(raw.props.get("visible")?.trim().toLowerCase() === "false" ? { visible: false } : {}),
    };

    const player: Player = { id: `p${players.length + 1}`, name: baseName, instrument: instrumentFromProgram(program, game) };
    players.push(player);
    let songPlayer: Player | undefined;

    parts.forEach((partText, partIndex) => {
      if (partText.trim() === "") return;
      const isSong = partIndex === 3;
      let owner = player;
      if (isSong) {
        // 노래 파트는 다른 악기(목소리)라 연주자를 따로 둔다
        songPlayer ??= {
          id: `p${players.length + 1}`,
          name: names.songPlayer(baseName),
          instrument: instrumentFromProgram(songProgram >= 0 ? songProgram : program, game),
        };
        if (!players.includes(songPlayer)) players.push(songPlayer);
        owner = songPlayer;
      }
      const delta = isSong ? startSongDelta : startDelta;
      const before = tempo.length;
      const track = channelToTrack(
        {
          name: `${baseName} ${names.parts[partIndex] ?? partIndex + 1}`,
          text: partText,
          player: owner,
          parse: { lengths: game.length },
          ...(delta ? { offset: tickToRat(delta) } : {}),
        },
        tracks.length,
        nextNoteId,
        tempo,
        diagnostics,
        noVolume,
      );
      tempo.push(...withoutDrifted(tempo.splice(before), tempoLine, partText, game.length, tickToRat(delta)));
      tracks.push({ ...track, ...(Object.keys(mix).length > 0 ? { mix } : {}), ...(isSong ? { mmiSong: true } : {}), mmlDialect: "mabiicco" });
    });
  });

  const base = emptySong({ title: score.get("title") ?? "", author: score.get("author") ?? "", profileId: game.id });
  const song: Song = {
    ...base,
    tempo: mergeTempo(tempo),
    timeSig: timeSig.sort((a, b) => cmp(a.at, b.at)),
    markers,
    players,
    tracks,
  };
  return { song, diagnostics, noVolume };
}

/**
 * 마비꼬가 트랙 글에 되풀이해 적은 tempo= 줄의 템포 가운데, 분수로 읽어 자리가 밀린 것을 뺀다.
 * 템포가 짧게 바뀌었다 돌아오는 곳(t100이 32분음표 셋)에서는 밀린 되풀이가 지나간 템포를 다시 켜서 없던 템포가 생긴다.
 * 마비꼬 틱으로 읽은 자리가 tempo= 줄과 똑같은데 분수로 읽은 자리는 1틱 넘게 다른 것만 뺀다 (다른 템포는 그대로 둔다)
 */
function withoutDrifted(own: readonly ChannelTempo[], line: readonly ChannelTempo[], text: string, limit: LengthLimit, offset: Rat): ChannelTempo[] {
  const ticks = parseMml(text, { lengths: withTicks(limit, WHOLE_TICKS) }).tempo;
  return own.filter((e, k) => {
    const at = ticks[k] && add(ticks[k].at, offset);
    if (!at || !line.some((l) => l.bpm === e.bpm && cmp(l.at, at) === 0)) return true;
    return Math.abs(toFloat(sub(e.at, at))) * WHOLE_TICKS <= 1;
  });
}

/** 가져올 때 BiNote 악보 하나로 모을 마비꼬 트랙들 (readMmi가 만든 연주자 id, 차례대로) */
export interface MmiScoreGroup {
  readonly name: string;
  readonly players: readonly string[];
}

/** 노래 칸에서 읽은 트랙만 든 연주자 ('○○ 노래') */
function songOnly(song: Song, playerId: string): boolean {
  const own = song.tracks.filter((t) => t.playerId === playerId);
  return own.length > 0 && own.every((t) => t.mmiSong);
}

/** 여러 마비꼬 트랙 이름이 '이름 1'·'이름 2'처럼 같은 이름에 번호만 다르면 그 이름 (BiNote가 저장할 때 붙인 번호), 아니면 첫 이름 */
function groupName(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  const bases = names.map((n) => /^(.*\S)\s+\d+$/.exec(n)?.[1]);
  return bases[0] !== undefined && bases.every((b) => b === bases[0]) ? bases[0] : names[0]!;
}

/**
 * 가져오기 권장 묶기: 3MLE 열기처럼 마비꼬 트랙을 차례로 화음 수(기본 6)까지 BiNote 악보 하나에 모은다.
 * 넘치면 새 악보를 시작하고, 노래 칸 트랙('○○ 노래')은 따로 악보 하나로 둔다. 트랙이 없는 마비꼬 트랙은 뺀다
 */
export function recommendedMmiGroups(song: Song, chordsPerScore: number | ((instrument: string) => number) = 6): MmiScoreGroup[] {
  /** 악보 화음 수는 악보 악기(첫 마비꼬 트랙 악기)로 정한다 (오르골 등은 프로필의 악기별 화음 수) */
  const limitOf = (player: Player) => Math.max(1, typeof chordsPerScore === "number" ? chordsPerScore : chordsPerScore(player.instrument.canonical));
  const groups: { players: string[]; count: number; limit: number }[] = [];
  let open: { players: string[]; count: number; limit: number } | undefined;
  for (const player of song.players) {
    const count = song.tracks.filter((t) => t.playerId === player.id).length;
    if (count === 0) continue;
    if (songOnly(song, player.id)) {
      // 노래 칸은 따로 두되, 앞 악보는 이어서 모은다 (readMmi는 '○○ 노래'를 그 마비꼬 트랙 바로 뒤에 둔다)
      groups.push({ players: [player.id], count, limit: limitOf(player) });
      continue;
    }
    if (open && open.count + count <= open.limit) {
      open.players.push(player.id);
      open.count += count;
    } else {
      open = { players: [player.id], count, limit: limitOf(player) };
      groups.push(open);
    }
  }
  const nameOf = (id: string) => song.players.find((p) => p.id === id)?.name ?? id;
  return groups.map((g) => ({ name: groupName(g.players.map(nameOf)), players: g.players }));
}

/**
 * 마비꼬 트랙(readMmi의 연주자)을 고른 대로 BiNote 악보로 모은다. 악보 악기는 첫 마비꼬 트랙 악기이고,
 * 다른 악기의 마비꼬 트랙에서 온 트랙은 그 악기를 트랙 악기로 둔다 (3MLE 열기와 같다). 트랙 순서는 악보 차례대로.
 * 어느 묶음에도 없는 마비꼬 트랙의 트랙은 가져오지 않는다
 */
export function groupMmiPlayers(song: Song, groups: readonly MmiScoreGroup[]): Song {
  const byId = new Map(song.players.map((p) => [p.id, p]));
  const players: Player[] = [];
  const tracks: Track[] = [];
  const used = new Set<string>();
  for (const group of groups) {
    const members = group.players.filter((id) => !used.has(id) && byId.has(id));
    members.forEach((id) => used.add(id));
    const own = members.flatMap((id) => song.tracks.filter((t) => t.playerId === id));
    if (own.length === 0) continue;
    const first = byId.get(members[0]!)!;
    const player: Player = { ...first, name: group.name.trim() || first.name };
    players.push(player);
    for (const track of own) {
      const inst = trackInstrument(song, track);
      const same = inst.canonical === player.instrument.canonical && inst.program === player.instrument.program;
      const { instrument: _own, ...rest } = track;
      tracks.push({ ...rest, playerId: player.id, ...(same ? {} : { instrument: inst }) });
    }
  }
  return { ...song, players, tracks };
}

/** mml-track 하나에 들어갈 트랙: 멜로디·화음1·화음2(최대 3)와 노래 칸. 노래 칸만 쓴 mml-track이면 parts가 비어 있다 */
interface MmiEntry {
  readonly name: string;
  /** 이 mml-track의 연주자. parts가 비어 있을 때 악기 번호를 여기서 읽는다 */
  readonly player: Player;
  readonly parts: readonly Track[];
  song?: Track;
}

/**
 * 곡 트랙을 mml-track으로 묶는다. 연주자마다 트랙을 3개씩 묶되, mml-track 하나는 악기·팬·보이기가 하나라
 * 그것이 바뀌는 자리에서도 나눈다. 노래 칸에서 읽은 트랙(mmiSong)은 노래 칸으로 돌려보낸다:
 * 노래 트랙만 있는 연주자(readMmi가 만든 '○○ 노래')면 바로 앞 연주자의 첫 mml-track에, 아니면 그 연주자의 첫 mml-track에.
 * 바로 앞 연주자에 트랙이 하나도 없으면(노래 칸만 쓴 mml-track을 읽은 곡) 멜로디·화음이 빈 mml-track을 만들어 노래 칸에 넣는다.
 * 노래 칸이 이미 찼거나 붙일 곳이 없는 노래 트랙은 보통 트랙처럼 쓴다 (더 앞의 다른 연주자 mml-track에는 붙이지 않는다)
 */
function mmiEntries(song: Song): MmiEntry[] {
  const entries: MmiEntry[] = [];
  const key = (t: Track) => `${trackInstrument(song, t).program ?? -1}|${t.mix?.pan ?? 64}|${t.mix?.visible ?? true}`;
  /** 바로 앞 연주자와 그 연주자의 첫 mml-track (트랙이 없으면 first 없음) */
  let prev: { player: Player; empty: boolean; first?: MmiEntry } | undefined;
  for (const player of song.players) {
    const own = song.tracks.filter((t) => t.playerId === player.id);
    const regular = own.filter((t) => !t.mmiSong);
    const songs = own.filter((t) => t.mmiSong);
    // 노래 트랙만 있는 연주자가 붙을 곳: 바로 앞 연주자의 첫 mml-track, 그 연주자에 트랙이 없으면 새 빈 mml-track
    let home: MmiEntry | undefined;
    if (regular.length === 0 && prev) {
      if (prev.first) home = prev.first.song ? undefined : prev.first;
      else if (prev.empty) home = { name: prev.player.name, player: prev.player, parts: [] };
    }
    const attach = songs.length > 0 && (regular.length > 0 || home) ? songs[0] : undefined;
    const groups: Track[][] = [];
    for (const track of [...regular, ...songs.filter((t) => t !== attach)]) {
      const last = groups.at(-1);
      if (last && last.length < 3 && key(last[0]!) === key(track)) last.push(track);
      else groups.push([track]);
    }
    const mine = groups.map((parts, g): MmiEntry => ({ name: groups.length > 1 ? `${player.name} ${g + 1}` : player.name, player, parts }));
    const target = regular.length > 0 ? mine[0] : home;
    if (attach && target) {
      target.song = attach;
      if (target === home && home.parts.length === 0) entries.push(home);
    }
    entries.push(...mine);
    prev = { player, empty: own.length === 0, ...(mine[0] ? { first: mine[0] } : {}) };
  }
  return entries;
}

/** 원문 글이 mml-track 칸에 그대로 들어갈 수 있는지: 칸 구분자(, ;)나 줄바꿈이 없고, 시작 자리가 96칸 격자 위 */
function fitsMmi(track: Track): track is Track & { readonly mml: NonNullable<Track["mml"]> } {
  return !!track.mml && !/[,;\r\n]/.test(track.mml.text) && ratToTick(track.mml.offset ?? ZERO).exact;
}

/**
 * 틱 셈으로 쓸 때 원문을 그대로 둬도 되는지: 마비꼬 셈(tickLimit)으로 읽은 음이 곡 셈으로 읽은 음의 게임 모양과 같고,
 * 원문 속 템포 자리와 원문 길이(끝 쉼표 포함)도 tempo= 줄·곡처럼 가장 가까운 틱과 같아야 한다.
 * (마지막 음 뒤 l5 같은 쉼표가 이어지면 음은 같아도 뒤 템포·길이가 틱 셈에서 밀린다)
 */
function tickReadMatches(mml: NonNullable<Track["mml"]>, lengths: LengthLimit, tickLimit: LengthLimit): boolean {
  const asTicks = parseMml(mml.text, { lengths: tickLimit });
  const asSong = parseMml(mml.text, { lengths });
  if (!textMatches(asTicks.notes, asSong.notes, tickLimit)) return false;
  const tick = (at: Rat) => ratToTick(at).tick;
  const tTicks = tempoTokens(mml, asTicks, tickLimit);
  const tSong = tempoTokens(mml, asSong, lengths);
  if (tTicks.length !== tSong.length || tTicks.some((e, k) => e.bpm !== tSong[k]!.bpm || tick(e.at) !== tick(tSong[k]!.at))) return false;
  return tick(textEnd(mml, asTicks, tickLimit)) === tick(textEnd(mml, asSong, lengths));
}

/**
 * 모든 트랙에 사용자가 쓴 원문이 있고, 한 mml-track의 멜로디·화음 칸이 같은 시작 자리(startDelta)를 쓰고,
 * 원문 속 템포를 모으면 곡 템포 지도와 같으면(들리는 템포로 비교) 트랙 id마다 원문을 준다 (3MLE의 verbatimTexts처럼).
 * 원문에 템포가 하나도 없으면(tempo= 줄에만 적힌 곡) 첫 파트 원문의 음 경계에 곡 템포를 끼워 본다.
 * 이때는 다시 출력하지 않고 원문을 그대로 저장해서 쓴 사람의 표기(l·o·v 습관, 주석)를 지킨다.
 * 하나라도 아니면 undefined (출력기로 새로 쓴다).
 */
function mmiVerbatim(song: Song, entries: readonly MmiEntry[], tickLimit?: LengthLimit): Map<string, string> | undefined {
  const texts = new Map<string, string>();
  const tempo: TempoEvent[] = [];
  const lengths = songProfile(song).length;
  for (const entry of entries) {
    for (const track of entry.song ? [...entry.parts, entry.song] : entry.parts) {
      if (!fitsMmi(track)) return undefined;
      // 원문은 쓸 셈과 같은 셈으로 쓰였을 때만 그대로 둔다 (원문 셈 표시 TrackText.count).
      // 마비꼬 틱 셈으로 쓸 때 분수 셈 원문은 틱 셈으로 읽어도 같은 소리일 때만 그대로 쓴다 (l5ccccc 같은 원문은 다시 쓴다)
      if (!sameCount(track.mml, tickLimit ?? lengths)) {
        if (!tickLimit || countOf(textLimit(track.mml, lengths)) !== undefined || !tickReadMatches(track.mml, textLimit(track.mml, lengths), tickLimit)) return undefined;
      }
      texts.set(track.id, track.mml.text);
      tempo.push(...tempoTokens(track.mml, undefined, lengths));
    }
    const start = entry.parts[0]?.mml?.offset ?? ZERO;
    if (entry.parts.some((t) => cmp(t.mml?.offset ?? ZERO, start) !== 0)) return undefined;
  }
  const want = audibleTempo(song.tempo);
  if (sameTempo(audibleTempo(tempo), want)) return texts;
  if (tempo.length > 0) return undefined;
  // 출력기와 같이 곡 템포는 첫 파트(노래 칸만 쓴 mml-track이면 노래 칸)에 넣는다. 음 가운데라 끼울 자리가 없으면 출력기로
  const first = entries[0]?.parts[0] ?? entries[0]?.song;
  if (!first?.mml) return undefined;
  const source = surgicalSource(first.mml, lengths);
  if (!source) return undefined;
  const edits: { span: [number, number]; text: string }[] = [];
  for (const e of want) {
    const local = localAt(first.mml, e.at);
    const at = local && tempoInsertOffset(first.mml.text, source.parsed, local);
    if (at === undefined) return undefined;
    edits.push({ span: [at, at], text: `t${e.bpm}` });
  }
  const text = spliceText(first.mml.text, edits);
  if (!sameTempo(audibleTempo(tempoTokens({ ...first.mml, text }, undefined, lengths)), want)) return undefined;
  texts.set(first.id, text);
  return texts;
}

export interface WriteMmiOptions {
  /** 내보낼 트랙 (곡 트랙 순서는 그대로). 없으면 모든 트랙. layout을 주면 쓰지 않는다 */
  readonly trackIds?: readonly string[];
  /**
   * 직접 묶은 mml-track (저장 창의 직접 묶기). 주면 자동 묶기(mmiEntries) 대신 이 순서·이름·칸대로 쓰고, 여기 없는 트랙은 내보내지 않는다.
   * 칸이 3개를 넘거나 곡에 없는 트랙은 빼고, 트랙이 하나도 없는 mml-track은 쓰지 않는다
   */
  readonly layout?: readonly MmiLayoutEntry[];
  /**
   * 마비꼬 틱 셈으로 쓰기: 곡의 길이 한도에 마비꼬 틱 규칙(온음표 384틱, 나머지 버림)을 더한 한도로 글을 쓴다 (gameView).
   * 5·7잇단음이나 l5 같은 길이가 마비꼬에서 박에 맞게 끝난다. 곡은 바뀌지 않는다. 곡이 이미 틱 셈 게임(PC)이면 아무 일도 하지 않는다
   */
  readonly ticks?: boolean;
}

/** 마비꼬 틱 셈으로 쓰기를 처음에 켜 둘지 (저장 창의 선택지 기본값). EarlGreyPie 확인 전이라 이 한 줄로 바꾼다 */
export const MMI_TICKS_DEFAULT = true;

/** 이 곡을 .mmi로 쓸 때 따로 넘길 틱 셈 한도. 곡이 이미 틱 셈이거나 선택지를 껐으면 undefined (곡 한도 그대로) */
export function mmiTickLimit(song: Song, ticks: boolean | undefined): LengthLimit | undefined {
  const limit = songProfile(song).length;
  return ticks && !usesTicks(limit) ? withTicks(limit, WHOLE_TICKS) : undefined;
}

/**
 * 고른 트랙만 남긴 곡. 연주자는 그대로 둔다: 트랙이 없는 연주자는 mml-track을 만들지 않고,
 * 그 뒤 '○○ 노래' 연주자의 노래 트랙은 지금처럼 그 연주자 이름의 빈 mml-track 노래 칸으로 간다 (mmiEntries)
 */
function pickTracks(song: Song, trackIds: readonly string[] | undefined): Song {
  if (!trackIds) return song;
  const keep = new Set(trackIds);
  return { ...song, tracks: song.tracks.filter((t) => keep.has(t.id)) };
}

/** .mmi의 mml-track 하나에 들어갈 모양 (내보내기 창 미리보기) */
export interface MmiLayoutEntry {
  readonly name: string;
  /** 멜로디·화음1·화음2 칸 트랙 (앞에서부터) */
  readonly parts: readonly string[];
  /** 노래 칸 트랙 */
  readonly song?: string;
}

/** 직접 묶은 모양을 mml-track으로. 한 트랙은 한 칸에만 (먼저 나온 칸) */
function layoutEntries(song: Song, layout: readonly MmiLayoutEntry[]): MmiEntry[] {
  const byId = new Map(song.tracks.map((t) => [t.id, t]));
  const used = new Set<string>();
  const take = (id: string | undefined) => {
    const track = id === undefined || used.has(id) ? undefined : byId.get(id);
    if (track) used.add(track.id);
    return track;
  };
  const out: MmiEntry[] = [];
  for (const entry of layout) {
    const parts = entry.parts.slice(0, 3).map(take).filter((t): t is Track => !!t);
    const sung = take(entry.song);
    const head = parts[0] ?? sung;
    if (!head) continue;
    const player = song.players.find((p) => p.id === head.playerId) ?? { id: head.playerId, name: entry.name, instrument: trackInstrument(song, head) };
    out.push({ name: entry.name, player, parts, ...(sung ? { song: sung } : {}) });
  }
  return out;
}

/** 고른 트랙을 .mmi로 쓸 때 mml-track으로 묶이는 모양. writeMmi와 같은 규칙(연주자마다, 악기·팬·보이기가 같은 트랙 3개씩) */
export function mmiLayout(song: Song, trackIds?: readonly string[]): MmiLayoutEntry[] {
  return mmiEntries(pickTracks(song, trackIds)).map((e) => ({ name: e.name, parts: e.parts.map((t) => t.id), ...(e.song ? { song: e.song.id } : {}) }));
}

/**
 * 글 자리 at에서 울리는 빠르기 (그 자리에 있는 템포도 넣는다). 끝 쉼표를 길이에 넣으려고 글에 덧붙이는 t의 값이다.
 * .mmi에서는 이 t 뒤에 쉼표가 더 올 수 있고, 다시 읽을 때 같은 자리의 t가 tempo= 줄보다 앞서므로,
 * 바로 앞 빠르기(bpmBefore)를 적으면 그 자리에서 바뀐 템포가 사라진다.
 * tempo= 줄과 startDelta는 틱으로 맞춰 적으므로, 틱으로 맞춘 뒤 이 자리에 오는 템포도 넣는다.
 */
function bpmAtFilePlace(tempo: readonly TempoEvent[], at: Rat, lead: Rat): number {
  const place = add(at, lead);
  const filePlace = add(at, tickToRat(ratToTick(lead).tick));
  let bpm = DEFAULT_BPM;
  for (const e of normalizeTempo(tempo)) if (cmp(e.at, place) <= 0 || cmp(tickToRat(ratToTick(e.at).tick), filePlace) <= 0) bpm = e.bpm;
  return bpm;
}

/**
 * 곡을 .mmi 문자열로 쓴다. 연주자마다 트랙을 3개씩 묶어 멜로디·화음1·화음2에 넣고, 노래 칸에서 읽은 트랙은 노래 칸에 넣는다.
 * 연주자 트랙이 3개를 넘으면 mml-track을 더 만든다.
 * 모든 트랙에 원문이 있으면 원문을 그대로 쓰고(startDelta도 원문 시작 자리로), 아니면 출력기로 새로 쓴다.
 * 템포는 tempo= 줄과 첫 파트 본문에 같이 쓴다.
 */
export function writeMmi(whole: Song, options: WriteMmiOptions = {}): { text: string; diagnostics: FileDiagnostic[] } {
  const song = pickTracks(whole, options.trackIds);
  const diagnostics: FileDiagnostic[] = [];
  // 마비꼬 틱 셈으로 쓸 한도 (선택지를 켰고 곡이 틱 셈이 아닐 때만). 출력기 들머리가 이 한도로 게임 모양을 계산한다
  const tickLimit = mmiTickLimit(song, options.ticks);
  const tempoItems: string[] = [];
  for (const t of song.tempo) {
    const { tick, exact } = ratToTick(t.at);
    // 틱 셈으로 쓰면 템포 자리도 글에서 가장 가까운 틱으로 가므로 따로 알리지 않는다
    if (!exact && !tickLimit) {
      diagnostics.push({
        level: "warning",
        code: "tick-rounded",
        params: { bpm: t.bpm },
        span: [0, 0],
        where: "tempo",
      });
    }
    // 음수 startDelta 트랙 맨 앞의 템포(곡 처음보다 앞)는 tempo= 줄에서 곡 처음(0)으로 적는다. 음수 tick은 읽지 못한다
    const item = `${Math.max(0, tick)}T${t.bpm}`;
    if (tick <= 0 && tempoItems.length > 0 && tempoItems.at(-1)!.startsWith("0T")) tempoItems[tempoItems.length - 1] = item;
    else tempoItems.push(item);
  }
  const sig = song.timeSig[0];
  const lines = [
    "[mml-score]",
    "version=1",
    `title=${song.meta.title}`,
    `author=${song.meta.author}`,
    `time=${sig?.beats ?? 4}/${sig?.unit ?? 4}`,
    `tempo=${tempoItems.join(",")}`,
  ];

  /** 저장할 악기 번호. 모바일 전용 악기(포크 기타 등)는 번호가 정해지지 않아 악보 악기 번호로 쓰고 알린다 */
  const programOf = (track: Track) => {
    const inst = trackInstrument(song, track);
    if (inst.program !== undefined) return inst.program;
    const fallback = song.players.find((p) => p.id === track.playerId)?.instrument.program ?? 0;
    diagnostics.push({ level: "warning", code: "instrument-no-program", params: { instrument: inst.canonical, program: fallback }, span: [0, 0], where: track.name });
    return fallback;
  };
  const playerProgram = (entry: MmiEntry) => {
    const inst = entry.player.instrument;
    if (inst.program !== undefined) return inst.program;
    diagnostics.push({ level: "warning", code: "instrument-no-program", params: { instrument: inst.canonical, program: 0 }, span: [0, 0], where: entry.name });
    return 0;
  };
  const entries = options.layout ? layoutEntries(song, options.layout) : mmiEntries(song);
  if (options.layout) {
    // mml-track 하나는 악기·팬·보이기가 하나라 첫 칸 트랙 값을 쓴다. 다른 값의 트랙을 함께 넣었으면 알린다
    const key = (t: Track) => `${trackInstrument(song, t).program ?? -1}|${t.mix?.pan ?? 64}|${t.mix?.visible ?? true}`;
    for (const entry of entries) {
      const head = entry.parts[0] ?? entry.song!;
      // 노래 칸은 악기를 따로(songProgram) 저장하지만 팬·보이기는 하나라 그것만 견준다
      const mix = (t: Track) => `${t.mix?.pan ?? 64}|${t.mix?.visible ?? true}`;
      const odd = [...entry.parts.filter((t) => key(t) !== key(head)), ...(entry.song && entry.parts.length > 0 && mix(entry.song) !== mix(head) ? [entry.song] : [])];
      if (odd.length > 0) diagnostics.push({ level: "warning", code: "mmi-mixed-track", params: { count: odd.length }, span: [0, 0], where: entry.name });
    }
  }
  // 틱 셈으로 쓸 때 원문은 마비꼬 셈으로 읽어도 같은 소리일 때만 그대로 쓴다 (l5ccccc 같은 원문은 다시 쓴다)
  const verbatim = mmiVerbatim(song, entries, tickLimit);

  let tempoWritten = false;
  /** 출력기로 새로 쓴 칸 글. 곡 시작보다 앞선 음은 lead만큼 뒤로 민 다음 startDelta로 당긴다 */
  const print = (track: Track, lead: Rat) => {
    const shift = (at: Rat) => sub(at, lead);
    const notes = lead === ZERO ? track.notes : track.notes.map((n) => ({ ...n, start: shift(n.start) }));
    const tempo = tempoWritten ? [] : lead === ZERO ? song.tempo : song.tempo.map((t) => ({ ...t, at: shift(t.at) }));
    const printed = optimizeMml(notes, { tempo, profile: songProfile(song), ...(tickLimit ? { lengths: tickLimit } : {}) });
    tempoWritten = true;
    // 원문 끝 쉼표까지의 트랙 길이(원문을 그대로 쓰면 남는 길이)는 다시 쓴 글에도 지킨다 (틱 셈으로 쓰면 가장 가까운 틱 자리까지)
    const songLengths = songProfile(song).length;
    const written = tickLimit ?? songLengths;
    let text = printed.text;
    if (track.mml) {
      // 원문과 같은 모양으로 끝낸다: 게임 길이(맨 끝 쉼표 하나는 게임이 길이에서 뺀다)까지는 쉼표와 템포로 채우고,
      // 그 뒤 원문의 맨 끝 쉼표는 템포 없이 쉼표로만 덧붙인다 (마비꼬에서는 길이에 들고 게임에서는 전처럼 빠진다)
      const read = parseMml(track.mml.text, { lengths: textLimit(track.mml, songLengths) });
      // 원문 끝(자기 셈으로 읽은 값)을 쓸 셈의 게임 모양으로 (다른 셈 원문도 같은 자리에서 끝나게)
      const at = (r: Rat) => gameAt(shift(track.mml!.offset ? add(track.mml!.offset, r) : r), written);
      const gameEnd = at(read.gameEnd);
      const fullEnd = at(read.end);
      text = padScore([text], gameEnd, bpmAtFilePlace(song.tempo, gameEnd, lead), written)[0]!;
      const now = parseMml(text, { lengths: written }).end;
      if (cmp(fullEnd, now) > 0) text += restText(sub(fullEnd, now), written);
    }
    // 같은 알림(옥타브째 옮긴 음 등)은 트랙마다 한 번만
    const seen = new Set<string>();
    for (const d of printedNotices(printed.diagnostics, track.name)) {
      const key = `${d.code}|${JSON.stringify(d.params ?? {})}`;
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push(d);
    }
    return text;
  };
  /** 곡 시작보다 앞선 음(읽을 때 음수 startDelta로 당겨진 음)이 있으면 그 자리. 출력기는 음수 위치의 음을 쓸 수 없다 */
  const leadOf = (tracks: readonly Track[]) => {
    const earliest = tracks.flatMap((t) => t.notes.map((n) => n.start)).reduce<Rat>((a, b) => (cmp(a, b) <= 0 ? a : b), ZERO);
    return cmp(earliest, ZERO) < 0 ? earliest : ZERO;
  };

  for (const entry of entries) {
    for (const track of entry.song ? [...entry.parts, entry.song] : entry.parts) {
      // 4분음표 96칸 격자 밖의 음(9·7분음표 등). 마비꼬 1.5.12에서 이런 파일도 열리는 것은 확인했고, 위치는 격자로 맞춰질 수 있다
      // (원문을 그대로 써도 마비꼬가 격자로 맞추므로 알린다)
      const offGrid = track.notes.filter((n) => !ratToTick(n.start).exact || !ratToTick(n.dur).exact).length;
      if (tickLimit) {
        // 틱 셈으로 쓰면 어긋나지 않는다. 틱에 맞춰 적은 음 수와 가장 짧은 길이보다 짧아진 음·틈 수를 알린다
        const issues = gameNotes(track.notes, tickLimit).issues.filter((i) => i.kind !== "crowded").length;
        if (offGrid > 0) diagnostics.push({ level: "info", code: "mmi-ticked", params: { count: offGrid }, span: [0, 0], where: track.name });
        if (issues > 0) diagnostics.push({ level: "warning", code: "mmi-tick-short", params: { count: issues }, span: [0, 0], where: track.name });
      } else if (offGrid > 0) {
        diagnostics.push({
          level: "warning",
          code: "mmi-off-grid",
          params: { count: offGrid },
          span: [0, 0],
          where: track.name,
        });
      }
    }
    const texts: string[] = [];
    let start: Rat;
    let songStart: Rat = ZERO;
    let songText: string | undefined;
    if (verbatim) {
      // 이어지는 줄로 읽은 칸 앞뒤 빈칸만 떼고 원문 그대로
      for (const track of entry.parts) texts.push(verbatim.get(track.id)!.trim());
      start = entry.parts[0]?.mml?.offset ?? ZERO;
      if (entry.song) {
        songText = verbatim.get(entry.song.id)!.trim();
        songStart = entry.song.mml?.offset ?? ZERO;
      }
    } else {
      start = leadOf(entry.parts);
      for (const track of entry.parts) texts.push(print(track, start));
      if (entry.song) {
        songStart = leadOf([entry.song]);
        songText = print(entry.song, songStart);
      }
    }
    // 틱 셈으로 쓸 때는 위의 mmi-tick-short가 알린다
    if (!tickLimit) {
      entry.parts.forEach((track, k) => diagnostics.push(...outsideLengthNotice(song, track, texts[k]!)));
      if (entry.song) diagnostics.push(...outsideLengthNotice(song, entry.song, songText!));
    }
    while (texts.length < 3) texts.push("");
    if (songText !== undefined) texts.push(songText);
    // 노래 칸만 쓴 mml-track은 연주자 악기 번호로 (번호가 없는 모바일 전용 악기는 0으로 쓰고 알린다)
    const program = entry.parts[0] ? programOf(entry.parts[0]) : playerProgram(entry);
    // 노래 악기가 연주 악기와 같으면 -1 (readMmi는 -1을 연주 악기로 읽는다)
    const songProgram = entry.song ? programOf(entry.song) : -1;
    // 팬·보이기는 첫 파트에서 (노래 칸만 쓴 mml-track이면 노래 트랙에서. readMmi는 같은 값을 둘 다에 담는다)
    const head = entry.parts[0] ?? entry.song!;
    const delta = ratToTick(start).tick;
    // startSongDelta가 없으면 노래 칸도 startDelta를 쓴다
    const songDelta = entry.song ? ratToTick(songStart).tick : delta;
    lines.push(
      `mml-track=MML@${texts.join(",")};`,
      `name=${entry.name}`,
      `program=${program}`,
      `songProgram=${songProgram === program ? -1 : songProgram}`,
      ...(delta === 0 ? [] : [`startDelta=${delta}`]),
      ...(songDelta === delta ? [] : [`startSongDelta=${songDelta}`]),
      `panpot=${head.mix?.pan ?? 64}`,
      `visible=${head.mix?.visible === false ? "false" : "true"}`,
    );
  }

  // 첫 박자는 time=에, 곡 중간 박자 변화는 [time-signature]에
  if (song.timeSig.length > 1) {
    lines.push("[time-signature]");
    for (const t of song.timeSig.slice(1)) lines.push(`${ratToTick(t.at).tick}=${t.beats}/${t.unit}`);
  }
  // 작업 메모는 프로젝트 파일에만 둔다 (마비꼬로는 구조 마커만)
  const markers = structureMarkers(song.markers);
  if (markers.length > 0) {
    lines.push("[marker]");
    for (const m of markers) lines.push(`${ratToTick(m.at).tick}=${m.label}`);
  }
  const text = lines.join("\n") + "\n";
  // 파일에 적은 트랙 순서로 견준다. startDelta와 tempo= 줄은 틱으로 맞춰 적으므로 한 틱까지, 틱 셈으로 쓴 글은 음 양끝이 한 틱씩 움직일 수 있어 두 틱까지 봐준다
  const written = { ...song, tracks: entries.flatMap((e) => (e.song ? [...e.parts, e.song] : e.parts)) };
  const tick = toFloat(tickToRat(1));
  const reader = tickLimit ? Object.values(PROFILES).find((p) => usesTicks(p.length))?.id : songProfile(song).id;
  diagnostics.push(...readBackNotice(written, readMmi(text, KO_NAMES, { profileId: reader }).song, { slack: tickLimit ? 2 * tick : tick }));
  return { text, diagnostics };
}
