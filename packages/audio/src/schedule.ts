import { add, chainSampleEnd, chainSamplePosition, cmp, eq, foldPitch, gmDrumKey, gmDrumKeyOf, isSilentPitch, soundingShift, sampleZoneAt, soundedSong, soundingRangeOf, tempoClock, trackInstrument, type GameProfile, type Note, type Rat, type Song } from "@mmlce/core";
import { CHANNELS } from "./patches.js";
import { midiDrumKey, midiStrokeEvents, type MidiRoute, type MidiSpan, type MidiStroke } from "./midiOut.js";
import type { PackVoiceRef } from "./registry.js";

/** 신스에 보낼 소리 지점. 악기는 아직 실제 팩 번호가 아니라 공통 ID다 */
export interface VoiceSlot {
  /** 트랙마다 채널 하나 (다른 음 붙임을 피치 벤드로 내려면 채널을 같이 쓰면 안 된다) */
  readonly key: string;
  readonly instrument: string;
  readonly program?: number;
  /** 트랙에서 고른 사운드팩 파일 이름 (InstrumentRef.packId). 없으면 자동 */
  readonly pack?: string;
  /**
   * 실험실 듣기 소리 (listenVoice): 게임 악기 대신 들려줄 프리셋. 음색만 바꾸고 길이·끊김은 게임 악기(instrument) 기준.
   * 그 팩·번호가 지금 없으면 게임 악기 소리로 (assignPatches)
   */
  readonly voice?: ListenVoiceRef;
  /** 이 악기가 게임에서 적은 음보다 몇 반음 위로 나는지 (core soundingShift, PC 곡만). 그만큼 높지 않은 팩으로 낼 때 assignPatches가 옮긴다 */
  readonly shift?: number;
  /** 실험실 외부 MIDI (midiOut): 게임 악기 대신 이 채널로 보낸다. 음높이는 이미 MIDI 음 번호로 옮겨 둔 것이다 */
  readonly midi?: MidiRoute;
}

/** 듣기 소리: 사운드팩의 소리 하나. bank가 없으면 뱅크 0의 악기 소리 */
export interface ListenVoiceRef extends PackVoiceRef {
  /** 드럼 키트로 큰북·심벌즈를 들을 때 키트에서 낼 소리(건반). 없으면 그 타악기의 GM 건반 */
  readonly key?: number;
}

/**
 * 드럼 키트로 들을 때 음 → 키트의 건반. 큰북·심벌즈는 늘 한 소리(key), PC 드럼은 부위마다 같은 부위(DRUM_KIT_KEY),
 * 그 밖의 악기는 음높이 그대로 (가운데 도 = 60번 소리)
 */
export function kitKey(instrument: string, voice: Pick<ListenVoiceRef, "key">, pitch: number): number {
  const one = gmDrumKeyOf(instrument);
  if (one !== undefined) return voice.key ?? one;
  return gmDrumKey(instrument, {})?.(pitch) ?? Math.max(0, Math.min(127, pitch));
}

/**
 * 드럼 키트 소리를 친 뒤 끄기까지(초). 키트는 한 번 치면 끝까지 울리는 소리라 음 끝에서 끊지 않는다.
 * 끄지 않으면 되풀이하는 샘플(호루라기 등)이 계속 울리므로 이만큼 뒤에는 끈다
 */
export const KIT_RING = 4;

export interface PlaybackEvent {
  readonly time: number;
  /**
   * bend: 다른 음 붙임. 다시 치지 않고 울리던 음의 높이를 bend 반음만큼 옮긴다(게임 실측).
   * 아래 셋은 음색 경계를 넘는 붙임에만 쓴다 (buildSchedule의 "바꿔 타기"):
   * cut: 그 소리 지점의 소리를 끝소리(릴리스) 없이 바로 끊는다. mute: 그 소리 지점 소리를 0으로 줄인다(음은 계속 돈다).
   * unmute: 줄인 소리를 되돌린다
   */
  readonly type: "on" | "off" | "bend" | "cut" | "mute" | "unmute";
  readonly slot: number;
  readonly note: number;
  readonly velocity: number;
  readonly trackId: string;
  /** bend 일 때 첫 음에서 옮긴 반음 수 (0이면 원래 높이로) */
  readonly bend?: number;
}

/**
 * 신스에 맞추는 피치 벤드 범위(반음). 붙인 음을 새로 칠지는 profile.tieBendLimit로 정하므로,
 * 프로필 한도가 이보다 넓어지면 이 값도 넓혀야 벤드가 잘리지 않는다
 */
export const BEND_RANGE = 24;

/** 같은 시각 이벤트의 순서: 끄기·끊기 → 소리 줄이기·되돌리기 → 높이 옮기기 → 켜기 */
export const EVENT_ORDER = { off: 0, cut: 0, mute: 1, unmute: 1, bend: 2, on: 3 } as const;

/**
 * 바꿔 타기에서 앞 소리 지점을 줄인 뒤 끊기까지의 틈(초). 신스는 음량을 한 처리 단위(128샘플 ≈ 3ms)에 걸쳐
 * 바꾸므로, 그동안 줄어들게 두었다가 끊어야 "딱" 소리가 나지 않는다
 */
export const LANE_GAP = 0.004;

/** 반음 → 14비트 피치 휠 값 (가운데 8192) */
export function bendValue(semitones: number): number {
  return Math.max(0, Math.min(16383, Math.round(8192 + (semitones / BEND_RANGE) * 8192)));
}

export interface Schedule {
  /**
   * 들리는 트랙마다 하나씩(audibleTrackIds 순서). 음색 경계를 넘는 붙임이 있는 트랙은 그 뒤에 "바꿔 타기"용
   * 소리 지점을 하나 더 받는다 (key = 트랙 키 + "#zone", 같은 악기). 채널이 모자라면 받지 않는다
   */
  readonly slots: VoiceSlot[];
  /** 시각 순. 같은 시각이면 off·cut → mute·unmute → bend → on */
  readonly events: PlaybackEvent[];
  /** 악보상 마지막 음이 끝나는 시각(초). 샘플이 먼저 끝나도 줄지 않는다 */
  readonly duration: number;
}

export interface ScheduleOptions {
  /** 이 위치부터 재생 (커서 위치부터 재생). 걸쳐 있는 음은 그 위치에서 시작한다 */
  readonly from?: Rat;
  /**
   * 트랙 악기의 실제 공통 ID를 알려 준다(보통 사운드팩 등록부). `mabi:1578`(#42.3)처럼 번호로만 아는 악기도
   * 팩의 프리셋 이름이 냥모니카면 냥모니카 음역·샘플 길이로 그린다. 모르면 undefined
   */
  readonly canonicalOf?: (instrument: string, program: number | undefined, pack?: string) => string | undefined;
  /**
   * 실험실 트랙별 볼륨 (1.1.0-beta.6): 트랙마다 더할 dB. 앱에서 들을 때만 쓰고 MML·곡 검사·WAV에는 닿지 않는다 (듣기 층).
   * 세기가 이미 가장 크면(127) 더 커지지 않는다
   */
  readonly trackDb?: ReadonlyMap<string, number>;
  /**
   * 실험실 듣기 소리 (listenVoice): 트랙 id → 들려줄 소리. 듣기 층이라 MML·곡 검사에 닿지 않는다.
   * 음 길이·샘플 끝 끊김은 게임 악기 그대로 두고, 음색 경계 바꿔 타기(게임 샘플 흉내)는 하지 않는다
   */
  readonly trackVoice?: ReadonlyMap<string, ListenVoiceRef>;
  /**
   * 실험실 외부 MIDI (midiOut): 트랙 id → 보낼 채널 (allocateMidiChannels). 듣기 소리보다 먼저 본다.
   * 켜고 끄는 때는 앱 소리와 같고(샘플 끝 끊김 포함), 붙인 음은 채널을 혼자 쓸 때만 높이를 옮기고 아니면 새로 친다
   */
  readonly trackMidi?: ReadonlyMap<string, MidiRoute>;
  /** 외부 MIDI 기기에 알린 벤드 범위(반음). 0이면 붙인 음을 늘 새로 친다 */
  readonly midiBendRange?: number;
}

/**
 * 프로필의 v → dB 표를 MIDI 세기로. SoundFont/DLS 기본 감쇠가 세기 v에 대해
 * 약 40·log10(v/127) dB라서 그 역함수를 쓴다. 실측 곡선이 들어오면 표만 바뀐다.
 */
export function velocityForVolume(profile: GameProfile, vol: number, extraDb = 0): number {
  const index = Math.min(Math.max(vol, profile.volume.min), profile.volume.max) - profile.volume.min;
  const db = (profile.volumeCurve[index] ?? 0) + (Number.isFinite(extraDb) ? extraDb : 0);
  if (!Number.isFinite(db)) return 0;
  return Math.max(1, Math.min(127, Math.round(127 * 10 ** (db / 40))));
}

/** 같은 높이로 & 이은 음은 한 음으로 소리 낸다. & 뒤의 v는 게임처럼 무시하고 첫 음 v로 이어 간다(실측) */
function soundingNotes(notes: readonly Note[]): { note: Note; end: Rat; legatoNext: boolean }[] {
  const sorted = [...notes].sort((a, b) => cmp(a.start, b.start));
  const out: { note: Note; end: Rat; legatoNext: boolean }[] = [];
  for (const n of sorted) {
    const prev = out[out.length - 1];
    if (prev && prev.note.tie === "next" && eq(prev.end, n.start)) {
      if (prev.note.pitch === n.pitch) {
        prev.end = add(n.start, n.dur);
        prev.note = { ...prev.note, tie: n.tie };
        continue;
      }
      prev.legatoNext = true;
    }
    out.push({ note: n, end: add(n.start, n.dur), legatoNext: false });
  }
  return out;
}

/** 소리 내는 트랙의 ID (끄기·솔로 반영). 일정의 소리 지점은 이 순서대로 하나씩이다 */
export function audibleTrackIds(song: Song): string[] {
  const anySolo = song.tracks.some((t) => t.solo);
  return song.tracks.filter((t) => !t.mute && (!anySolo || t.solo)).map((t) => t.id);
}

/** 이 트랙들만 들리는 곡 사본 (끄기·솔로만 덮어쓴다). 트랙을 따로 구울 때 쓰며 곡은 바꾸지 않는다 */
export function onlyTracks(song: Song, ids: ReadonlySet<string>): Song {
  return { ...song, tracks: song.tracks.map((t) => ({ ...t, mute: !ids.has(t.id), solo: false })) };
}

export function buildSchedule(song: Song, profile: GameProfile, options: ScheduleOptions = {}): Schedule {
  const from = options.from;
  // 템포 지도는 한 번만 정리한다 (음마다 두 번씩 바꾸므로)
  const secondsAt = tempoClock(song.tempo);
  const offset = from ? secondsAt(from) : 0;
  const anySolo = song.tracks.some((t) => t.solo);
  const slots: VoiceSlot[] = [];
  /** 바꿔 타기용 소리 지점. 들리는 트랙의 소리 지점 뒤에 붙인다 (앞쪽 번호가 트랙 순서와 맞도록) */
  const extraSlots: VoiceSlot[] = [];
  const primaryCount = audibleTrackIds(song).length;
  const events: PlaybackEvent[] = [];
  let duration = 0;
  const strokes: MidiStroke[] = [];
  const kits: { slot: number; trackId: string; hits: { on: number; off: number; key: number; velocity: number }[] }[] = [];

  // 높이가 다른 음의 &를 새로 치는 게임(PC)에서는 그 &를 푼 곡으로: 접은 높이가 같아도(24와 36) 두 번 친다
  for (const track of soundedSong(song).tracks) {
    if (track.mute || (anySolo && !track.solo)) continue;
    const ref = trackInstrument(song, track);
    // 패치는 원래 ID·번호(1578 등)로 찾고, 음역·샘플 길이는 실제 악기로 정한다
    const instrument = options.canonicalOf?.(ref.canonical, ref.program, ref.packId) ?? ref.canonical;
    const range = soundingRangeOf(profile, instrument);
    // 같은 악기라도 고른 팩이 다르면 다른 채널 (트랙마다 채널 하나라 이미 나뉘지만, 키에도 팩을 넣어 둔다)
    const key = ref.packId === undefined ? track.id : `${track.id}@${ref.packId}`;
    const slot = slots.length;
    const midi = options.trackMidi?.get(track.id);
    const voice = midi ? undefined : options.trackVoice?.get(track.id);
    /** 드럼 키트의 건반으로 치는 트랙: 팩의 키트로 듣거나, 타악기를 외부 MIDI로 보낸다 */
    // 외부 MIDI의 타악기는 MIDI로 저장할 때와 같은 건반(마비노기 심벌즈의 징 포함)이거나 적은 높이 그대로(midiDrumKey), 듣기 소리의 키트는 고른 건반(kitKey)
    const kit = midi ? midiDrumKey(instrument, profile, midi) : voice?.kit ? (pitch: number) => kitKey(instrument, voice, pitch) : undefined;
    const keyed = range.keys !== undefined;
    slots.push({
      key,
      instrument: ref.canonical,
      ...(ref.program === undefined ? {} : { program: ref.program }),
      ...(ref.packId === undefined ? {} : { pack: ref.packId }),
      ...(voice ? { voice } : {}),
      ...(midi ? { midi } : {}),
      // 드럼 키트는 건반 번호를 그대로 보내고, 외부 MIDI는 아래에서 미리 옮긴다
      ...(keyed && !kit && !midi ? { shift: soundingShift(profile, instrument) } : {}),
    });

    // 드럼 키트로 치는 트랙: 치는 때만 적고, 끄기는 아래에서 한꺼번에 정한다
    if (kit) {
      type Hit = { on: number; off: number; key: number; velocity: number };
      const hits: Hit[] = [];
      /** 붙임줄로 이어지고 있는 소리. 세기는 첫 음의 것이고(뒤 음의 v는 듣지 않는다), hit은 친 뒤에만 있다 */
      let tied: { key: number; velocity: number; hit?: Hit } | undefined;
      for (const { note, end, legatoNext } of soundingNotes(track.notes)) {
        const key = kit(note.pitch);
        // 붙임줄로 이은 음이 같은 소리면 다시 치지 않는다 (큰북·심벌즈는 높이가 달라도 같은 소리)
        const sound: NonNullable<typeof tied> =
          tied?.key === key ? tied : { key, velocity: velocityForVolume(profile, note.vol, options.trackDb?.get(track.id) ?? 0) };
        tied = legatoNext ? sound : undefined;
        if (from && cmp(end, from) <= 0) continue;
        const off = secondsAt(end) - offset;
        duration = Math.max(duration, off);
        if (isSilentPitch(note.pitch, range)) continue;
        if (sound.velocity === 0) continue;
        const on = secondsAt(from && cmp(note.start, from) < 0 ? from : note.start) - offset;
        if (sound.hit) sound.hit.off = off;
        else hits.push((sound.hit = { on, off, key, velocity: sound.velocity }));
      }
      kits.push({ slot, trackId: track.id, hits });
      continue;
    }

    // 외부 MIDI로 보내는 트랙: 음만 모으고, 다시 칠지 높이만 옮길지는 채널을 함께 쓰는 트랙까지 모은 뒤에 정한다
    if (midi) {
      const up = keyed ? soundingShift(profile, instrument) : 0;
      let chain: { head: number; velocity: number; steps: { at: number; pitch: number }[] } | undefined;
      let tied = false;
      for (const { note, end, legatoNext } of soundingNotes(track.notes)) {
        const legato = tied;
        tied = legatoNext;
        if (from && cmp(end, from) <= 0) continue;
        const on = secondsAt(from && cmp(note.start, from) < 0 ? from : note.start) - offset;
        const off = secondsAt(end) - offset;
        duration = Math.max(duration, off);
        if (isSilentPitch(note.pitch, range)) {
          chain = undefined;
          continue;
        }
        const pitch = foldPitch(note.pitch, range);
        const joined = legato && !!chain && Math.abs(pitch - chain.head) <= profile.tieBendLimit;
        if (joined && chain) {
          // 게임 악기의 샘플이 이미 끝났으면 붙인 음도 소리가 없다
          if (on >= chainSampleEnd(profile, instrument, chain.steps)) continue;
          chain.steps.push({ at: on, pitch });
        } else {
          const velocity = velocityForVolume(profile, note.vol, options.trackDb?.get(track.id) ?? 0);
          chain = velocity === 0 ? undefined : { head: pitch, velocity, steps: [{ at: on, pitch }] };
          if (!chain) continue;
        }
        strokes.push({
          slot, trackId: track.id, channel: midi.channel, on, velocity: chain.velocity, tied: joined,
          off: Math.min(off, chainSampleEnd(profile, instrument, chain.steps)),
          pitch: Math.max(0, Math.min(127, pitch + up)),
        });
      }
      continue;
    }

    let previousLegato = false;
    // 바꿔 타기용 소리 지점 (처음 필요할 때 만든다)
    let lane: number | undefined;
    const laneSlot = (): number | undefined => {
      if (lane !== undefined) return lane;
      const index = primaryCount + extraSlots.length;
      if (index >= CHANNELS.length) return undefined;
      extraSlots.push({ ...slots[slot]!, key: `${key}#zone` });
      lane = index;
      return lane;
    };
    // 다른 음 붙임 사슬: 첫 음을 계속 누른 채 높이만 옮긴다. 게임은 붙인 음의 샘플로 바꿔 타되 샘플 안 위치를
    // 이어 가므로(실측), 사슬의 음들로 샘플 끝을 계산해(chainSampleEnd, 악보 진단과 같은 식) 그때 끊는다.
    // 신스는 친 건반의 샘플을 끝까지 쓰므로, 음색 경계(샘플 구간)를 넘을 때는 높이만 옮기면 앞 구간 샘플이
    // 빨리 돌아 일찍 끝나고 음색도 다르다. 그래서 새 구간 음을 다른 소리 지점에서 소리 없이 미리 쳐서 게임의 샘플 안
    // 위치까지 돌려 두었다가, 경계를 넘는 때에 그쪽 소리를 켜고 앞 소리를 끈다 (바꿔 타기)
    type Chain = {
      /** 사슬 첫 음(접은 높이). 붙임 한도(tieBendLimit)는 이 음에서 잰다 */
      head: number;
      /** 지금 소리 내는 소리 지점과 그곳에서 친 음 */
      slot: number;
      pitch: number;
      velocity: number;
      /** 지금 높이 */
      end: number;
      start: number;
      steps: { at: number; pitch: number }[];
      offAt: number;
      /** 바꿔 타고 비운 소리 지점: at에 끊었다. 다시 쓰지 않으면 사슬 끝에서 소리·높이를 되돌린다 */
      freed?: { slot: number; note: number; at: number };
    };
    let chain: Chain | undefined;
    const restore = (freed: NonNullable<Chain["freed"]>) => {
      const base = { slot: freed.slot, note: freed.note, velocity: 0, trackId: track.id, time: freed.at };
      events.push({ ...base, type: "unmute" }, { ...base, type: "bend", bend: 0 });
    };
    const closeChain = () => {
      if (!chain) return;
      const base = { slot: chain.slot, note: chain.pitch, velocity: chain.velocity, trackId: track.id };
      events.push({ ...base, time: chain.offAt, type: "off" });
      if (chain.end !== chain.pitch) events.push({ ...base, time: chain.offAt, type: "bend", bend: 0 });
      if (chain.freed) restore(chain.freed);
      chain = undefined;
    };
    /**
     * 붙인 음(on초, 높이 pitch)에서 음색 구간이 바뀌면 다른 소리 지점으로 바꿔 탄다. 바꿔 탔으면 true.
     * 채널이 모자라거나 틈이 너무 짧으면 false (예전처럼 높이만 옮긴다)
     */
    const switchZone = (c: Chain, on: number, off: number, pitch: number): boolean => {
      // 듣기 소리 트랙은 게임 악기의 샘플 구간과 상관없는 음색이라 바꿔 타지 않는다 (높이만 옮긴다)
      if (voice) return false;
      const zone = sampleZoneAt(profile, instrument, pitch);
      const before = sampleZoneAt(profile, instrument, c.end);
      if (!zone || !before || zone.from === before.from) return false;
      // 붙인 음이 너무 짧으면 끊기 전에 다음 음이 온다
      if (off - on < LANE_GAP) return false;
      const steps = [...c.steps, { at: on, pitch }];
      // 새 구간 샘플이 이미 끝났으면 바꿔 탈 것이 없다 (소리는 on에서 끝난다)
      if (chainSampleEnd(profile, instrument, steps) <= on) return false;
      const extra = laneSlot();
      if (extra === undefined) return false;
      const target = c.slot === slot ? extra : slot;
      // 미리 칠 소리 지점이 비는 때: 이 사슬에서 아직 안 썼으면 사슬 처음, 썼으면 앞서 끊은 때
      const from = c.freed?.slot === target ? c.freed.at : c.start;
      if (from >= on) return false;
      // 게임이 on초에 닿는 샘플 안 위치. 미리 친 음이 그 위치에 닿도록 그동안 높이(재생 빠르기)를 맞춘다
      const position = chainSamplePosition(profile, instrument, c.steps, on);
      const rate = position / (on - from);
      const lead = rate > 0 ? zone.from - pitch + 12 * Math.log2(rate) : -BEND_RANGE;
      // 높이 옮기기 범위로 그 위치에 닿지 못하면(경계를 잇달아 넘어 비운 소리 지점의 틈이 짧을 때) 틀린 위치로
      // 바꿔 타지 않고 예전처럼 높이만 옮긴다 (끝나는 때는 그대로 게임과 맞다)
      if (rate > 0 && Math.abs(lead) > BEND_RANGE + 1e-9) return false;
      const bend = Math.max(-BEND_RANGE, Math.min(BEND_RANGE, lead));
      const shadow = { slot: target, note: pitch, velocity: c.velocity, trackId: track.id };
      events.push({ ...shadow, time: from, type: "mute" });
      if (bend !== 0) events.push({ ...shadow, time: from, type: "bend", bend });
      events.push({ ...shadow, time: from, type: "on" });
      // 경계에서: 새 소리를 켜고(높이 그대로) 앞 소리는 줄였다가 조금 뒤 끊는다
      events.push({ ...shadow, time: on, type: "unmute" });
      if (bend !== 0) events.push({ ...shadow, time: on, type: "bend", bend: 0 });
      const old = { slot: c.slot, note: c.pitch, velocity: c.velocity, trackId: track.id };
      events.push({ ...old, time: on, type: "mute" }, { ...old, time: on + LANE_GAP, type: "cut" });
      // 앞서 비운 소리 지점을 다시 쓰지 않았으면 되돌린다 (다시 썼으면 지금 켰다)
      if (c.freed && c.freed.slot !== target) restore(c.freed);
      c.freed = { slot: c.slot, note: c.pitch, at: on + LANE_GAP };
      c.slot = target;
      c.pitch = pitch;
      c.end = pitch;
      c.steps = steps;
      c.offAt = Math.min(off, chainSampleEnd(profile, instrument, steps));
      return true;
    };
    for (const { note, end, legatoNext } of soundingNotes(track.notes)) {
      const legato = previousLegato;
      previousLegato = legatoNext;
      if (from && cmp(end, from) <= 0) continue;
      const startPos = from && cmp(note.start, from) < 0 ? from : note.start;
      const on = secondsAt(startPos) - offset;
      const off = secondsAt(end) - offset;
      // 곡 길이는 소리가 샘플 끝에서 먼저 끊겨도 악보상 음 끝까지 (반복·끝 판정이 악보와 맞도록)
      duration = Math.max(duration, off);
      // 게임처럼 악기 범위 밖 음은 옥타브째 접어서 낸다
      // 이 게임에서 소리가 나지 않는 음 (PC: 악기에 그 건반이 없음)
      if (isSilentPitch(note.pitch, range)) {
        closeChain();
        continue;
      }
      const pitch = foldPitch(note.pitch, range);
      if (legato && chain && Math.abs(pitch - chain.head) <= Math.min(profile.tieBendLimit, BEND_RANGE)) {
        // 샘플이 이미 끝났으면 붙인 음도 소리가 없다
        if (on >= chainSampleEnd(profile, instrument, chain.steps)) continue;
        if (switchZone(chain, on, off, pitch)) continue;
        const shift = pitch - chain.pitch;
        if (Math.abs(shift) <= BEND_RANGE) {
          chain.steps.push({ at: on, pitch });
          chain.end = pitch;
          events.push({ slot: chain.slot, note: chain.pitch, velocity: chain.velocity, trackId: track.id, time: on, type: "bend", bend: shift });
          chain.offAt = Math.min(off, chainSampleEnd(profile, instrument, chain.steps));
          continue;
        }
      }
      closeChain();
      const velocity = velocityForVolume(profile, note.vol, options.trackDb?.get(track.id) ?? 0);
      if (velocity === 0) continue;
      events.push({ slot, note: pitch, velocity, trackId: track.id, time: on, type: "on" });
      const steps = [{ at: on, pitch }];
      chain = { head: pitch, slot, pitch, velocity, end: pitch, start: on, steps, offAt: Math.min(off, chainSampleEnd(profile, instrument, steps)) };
    }
    closeChain();
  }

  // 드럼 키트의 끄기: 길게 울리게 두되, 같은 건반을 다시 치면 그때 끄고 곡 끝을 넘지 않는다
  const drumSpans: MidiSpan[] = [];
  for (const { slot, trackId, hits } of kits) {
    const channel = slots[slot]!.midi?.channel;
    const next = new Map<number, number>();
    for (const h of [...hits].reverse()) {
      const base = { slot, note: h.key, velocity: h.velocity, trackId };
      const off = Math.min(Math.max(h.off, h.on + KIT_RING), next.get(h.key) ?? Infinity, duration);
      next.set(h.key, h.on);
      if (channel !== undefined) drumSpans.push({ trackId, channel, on: h.on, off });
      events.push({ ...base, time: h.on, type: "on" }, { ...base, time: off, type: "off" });
    }
  }

  // 음이 수만 개면 인수로 펼칠 수 없어 하나씩 더한다
  for (const e of midiStrokeEvents(strokes, options.midiBendRange ?? BEND_RANGE, drumSpans)) events.push(e);

  slots.push(...extraSlots);
  // 같은 시각이면 끄기 → 소리 줄이기·되돌리기 → 높이 옮기기 → 켜기
  events.sort((a, b) => a.time - b.time || EVENT_ORDER[a.type] - EVENT_ORDER[b.type]);
  return { slots, events, duration };
}
