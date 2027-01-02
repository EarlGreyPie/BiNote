import { PC_SAMPLE_DECAY, PC_SAMPLE_SECONDS } from "./pc-samples.js";

/**
 * 대상 게임마다 다른 숫자를 모아 둔 프로필.
 * 검사기·최적화기·분할기는 이 값만 읽으므로, 실측 결과나 게임 한도가 바뀌면
 * 여기 숫자만 고친다. PC 마비노기 기능은 `pc` 프로필에 FeatureModule로 붙인다.
 */
export interface GameProfile {
  readonly id: string;
  readonly label: string;
  /** 트랙 하나에 넣을 수 있는 글자 수. 붙여넣는 자리마다 한도가 다르면(trackCharLimits) 그 가운데 가장 큰 값 */
  readonly charLimitPerScore: number;
  /**
   * 붙여넣는 자리(MML@ 몇 번째 채널, 0부터)마다 다른 글자 수 한도. 목록보다 뒤 자리와, 목록이 없는 게임은 charLimitPerScore.
   * 값은 charLimitAt 한 곳에서 읽는다
   */
  readonly trackCharLimits?: readonly number[];
  /** 내보내기·복사 창에 보일 안내 (i18n 키). 이 프로필로 맞춘 글을 게임에 넣으려면 해야 할 일 (예: 노래 파트 제외 켜기) */
  readonly exportNotice?: string;
  readonly maxChordsPerPlayer: number;
  /** 악기마다 한 번에 내는 화음 수가 더 적으면 (오르골 3). 악보 하나에 이만큼씩 나눠 담는다 */
  readonly instrumentMaxChords: Readonly<Record<string, number>>;
  /**
   * 연주자가 아니라 장식품이 치는 악기 (오르골·축음기). 악보의 모든 트랙을 이 악기 하나로 치므로
   * 트랙마다 다른 악기를 줄 수 없다
   */
  readonly soloInstruments: readonly string[];
  /** 2단계 압축 목표 화음 수 후보 */
  readonly ensembleChordHint: readonly number[];
  readonly tempo: { readonly min: number; readonly max: number };
  /**
   * 게임이 받는 길이 숫자(min~max)와 점 수(dots). ticks가 있으면 길이 숫자의 값이 정확한 분수가 아니라
   * 정수 틱이다 (마비꼬와 같은 셈: 온음표 perWhole틱, lN = floor(perWhole / N)틱, 점마다 앞에 더한 틱의 절반을 버려 더한다).
   * 없으면 정확한 분수 (l5 다섯 개 = 온음표). 값은 note-length.ts의 noteLengthValue 한 곳에서 계산한다
   */
  readonly length: {
    readonly min: number;
    readonly max: number;
    readonly dots: number;
    readonly ticks?: LengthTicks;
    /**
     * 음 가운데(&로 이은 자리 포함)에 템포를 넣으면 박자가 밀릴 수 있는 게임인지. 켜면 &로 이은 두 음 사이도 음 가운데로 보고 피하며,
     * 피할 자리가 없어 넣은 템포는 내보낼 때 알린다 (tempo-placement.ts tempoInNotes)
     */
    readonly avoidTempoInNote?: boolean;
    /**
     * 높이가 다른 음을 &로 이어도 뒤 음을 새로 치는 게임인지 (tieBendLimit 0과 같은 뜻, 글을 쓰고 견주는 곳은 length만 받는다).
     * 켜면 그런 & 뒤 음은 제 v로 나므로 글에도 v를 적는다
     */
    readonly slurRestrikes?: boolean;
  };
  /** o 명령으로 받아들이는 옥타브 (범위 밖이어도 오류 없음) */
  readonly octave: { readonly min: number; readonly max: number };
  /**
   * 실제로 그 높이로 소리 나는 음 범위 (MIDI 번호). 밖의 음은 오류 없이 옥타브째 접혀 범위 안에서 난다
   * (예: 피아노 o1c → o2c, o8b → o6b). 악기(canonical)별로 다르면 instrumentRanges에 둔다
   */
  readonly soundingRange: PitchRange;
  readonly instrumentRanges: Readonly<Record<string, PitchRange>>;
  /**
   * 악기(canonical)별로 MML 음보다 몇 옥타브 높게 소리 나는지. 낮게 나면 음수(모바일 샬루모 -1), 없는 악기는 0 (적은 높이 그대로 소리 난다).
   * 오선보 보기가 음자리표에 8va·15ma·8vb를 붙일 때 읽는다 (적은 음은 MML 높이 그대로)
   */
  readonly soundingOctave: Readonly<Record<string, number>>;
  readonly volume: { readonly min: number; readonly max: number };
  /**
   * 트랙 글에 v가 나오기 전까지 게임이 쓰는 v. 모르면 null. 편집기는 v 없는 글을 v8로 읽으므로(@mmlce/mml READ_VOLUME)
   * 이 값이 그것과 다르면 v 없는 글을 열 때 알린다
   */
  readonly startVolume: number | null;
  /** v 값마다 음량(dB). 길이는 volume.max - volume.min + 1 */
  readonly volumeCurve: readonly number[];
  /** 악보책에서 다음 악보로 넘어갈 때 더해지는 지연(ms). 모르면 null */
  readonly scoreBookGapMs: number | null;
  /**
   * 악보책 모양. perPart면 악보책이 파트(자리)마다 글을 따로 이어 읽는다 (PC 자브키엘의 악보집):
   * 파트마다 글을 자리 한도에서 끊어 k번째 조각끼리 한 장으로 담고, 장 머리에 상태를 다시 적지 않는다 (splitParts).
   * 아니면 장마다 곡을 시간으로 잘라 따로 붙여넣는 악보로 만든다 (모바일 악보책, splitSong).
   * maxScores: 한 책에 담는 장 수 한도. choices: 아이템마다 다른 한도 (고를 수 있으면)
   */
  readonly scoreBook: { readonly perPart: boolean; readonly maxScores: number; readonly choices?: readonly number[] };
  /** 악기(canonical)별 음색 경계. 경계 바로 위 음의 MIDI 번호 목록 */
  readonly sampleBoundaries: Readonly<Record<string, readonly number[]>>;
  /**
   * &로 이은 음이 음색 경계를 넘으면 몇 반음 어긋나는지: 악기 → 경계(바로 위 음의 MIDI 번호) → 반음 수. 위로 넘으면 그만큼 낮게,
   * 아래로 넘으면 그만큼 높게 난다. 게임에서 잰 경계만 적는다. 음색 경계인데 여기 없으면 모르는 것이다 (판정은 tie-crossing.ts 한곳).
   * 음색 차이가 없어 timbreBoundaries에는 없는 경계도 여기에만 적는다 (플루트 60)
   */
  readonly tieCrossShift: Readonly<Record<string, Readonly<Record<number, number>>>>;
  /** 타악기(큰북·심벌즈)를 칠 때 쓰는 음 높이 (MIDI 번호). 큰북은 높이를 바꿔도 소리가 옮겨지지 않았다 */
  readonly percussionPitch: number;
  /**
   * 높이를 바꿔도 같은 소리인 악기(canonical). 게임에 넣을 글(게임에 넣기·MML로 내보내기·악보책)에서는 이 악기 트랙의 음을
   * 모두 percussionPitch 한 높이로 써서 옥타브 명령과 #·♭을 없앤다 (pitchlessForOutput). 편집 중인 곡과 저장 파일은 그대로
   */
  readonly pitchlessInstruments: readonly string[];
  /** 드럼·타악기를 칸으로 찍을 때 약·중·강의 처음 v. 잰 값이 아니라 볼륨 곡선과 소리 크기로 고른 권장값 (사용자가 바꾼다) */
  readonly hitVolumes: HitVolumes;
  /** 이 게임에만 있는 악기(canonical). 다른 게임 곡에서는 고르는 목록에 나오지 않는다 (instrumentsOf) */
  readonly extraInstruments: readonly string[];
  /** 이 게임에 없는 악기(canonical). 악기 목록에서 빼고, 이미 쓴 곡은 그대로 두고 곡 검사가 알린다 */
  readonly missingInstruments?: readonly string[];
  /** 높이와 상관없이 같은 소리인 악기(pitchlessInstruments)에서 이 음만은 다른 소리다. 게임에 넣을 글에서도 그대로 적는다 */
  readonly pitchedKeys?: Readonly<Record<string, readonly number[]>>;
  /**
   * 악기별 샘플 길이. 게임 샘플은 반복 없이 한 번 울리고 끝나서, 음을 길게 써도 이 길이 뒤로는 소리가 없다.
   * 구간(from = 그 구간 첫 음 MIDI 번호)마다 첫 음의 길이(초)를 두고, 위로 반음마다 2^(-1/12)배 짧아진다
   * (샘플을 빨리 돌려 높이를 올리므로). 맨 아래 구간은 아래로도 같은 식으로 늘린다. 없는 악기는 제한 없음
   */
  readonly sampleSeconds: Readonly<Record<string, readonly SampleZone[]>>;
  /**
   * 악기별 소리 줄어듦(감쇠). 구간(from = 그 구간 첫 음 MIDI 번호, sampleSeconds와 같은 구간)마다 그 첫 음이
   * 가장 큰 때(peakAt)와 처음 소리(startDb, 가장 클 때 기준), 가장 클 때보다 6·12·20·40dB 작아져 다시 커지지 않는
   * 시각(초, 친 때부터). 샘플이 끝날 때까지 그만큼 안 줄면 null (지속음 악기는 샘플 끝에서 끊긴다).
   * 길이처럼 구간 안에서 위로 반음마다 2^(-1/12)배 빨라진다. 없는 악기는 모름
   */
  readonly sampleDecay: Readonly<Record<string, readonly DecayZone[]>>;
  /**
   * 화음감쇠: 같은 v로 n음을 함께 치면 단음보다 perDoublingDb × log2(n) dB 커진다 (3dB면 음 에너지의 단순 합).
   * 화음의 v는 볼륨 곡선에서 그만큼 낮춘 값으로 고른다
   */
  readonly chordAttenuation: { readonly perDoublingDb: number };
  /** 게임에 붙여넣는 형식. "mml-at" = 악보 하나를 MML@트랙1,트랙2,...; 로 (PC와 같음, 2026-10-14 확인) */
  readonly clipboardFormat: "mml-at";
  /**
   * 붙여넣은 글 가운데의 빈 채널(`,,`)을 게임이 없는 것으로 보고 뒤 채널을 앞으로 당기는지. true면 빈 채널을 쉼표로 채워 내보낸다.
   * 모바일은 당긴다 (2026-12-25 오르골 실측). PC는 재지 않아 지금까지처럼 빈 채널로 둔다
   */
  readonly emptyChannelsPulled: boolean;
  /**
   * 트릴·트레몰로 창의 빠름 안내: 초당 이만큼보다 자주 다시 치면 게임에서 흐려진다고 알린다 (막지는 않는다).
   * 악기(canonical)별로 더 일찍 흐려지면 ornamentFastRateByInstrument에 둔다
   */
  readonly ornamentFastRate: number;
  readonly ornamentFastRateByInstrument: Readonly<Record<string, number>>;
  /**
   * 트릴·트레몰로 "전체 낮추기" 자동 값(v 단계): 빠르게 다시 치면 한 음보다 커지는 만큼. 한 음(single)과
   * 같은 연주자 화음을 함께 되풀이할 때(chord)
   */
  readonly ornamentRepeatLower: { readonly single: number; readonly chord: number };
  /**
   * &로 이은 다른 음을 다시 치지 않고 높이만 옮기는 최대 거리(반음). 더 멀면 새로 친다고 본다.
   * 재생(벤드)·악보 진단·트릴·꾸밈음·미끄러짐 창이 모두 이 값을 쓴다. 0이면 높이가 다른 음은 &로 이어지지 않는 게임이다 (joinsPitches)
   */
  readonly tieBendLimit: number;
  /**
   * 연주 누락음(음 씹힘): 한 악기의 같은 샘플 구간(voiceBoundaries)에서 소리가 동시에 voices개까지 나고, 넘는 음은 게임에서 빠진다.
   * 재지 않은 게임이면 null이고, 그때는 검사와 고치기를 하지 않는다 (@mmlce/mml voice-limit.ts, pending voiceLimit)
   */
  readonly voiceLimit: VoiceLimitRule | null;
  /**
   * 악보 하나에 연주자가 들어가는 방법: 첫 연주자(악보 악기)가 1~firstMax트랙, 그다음 연주자(트랙 악기)는 한 명이 othersEach트랙씩.
   * 합주 안내의 인원 계산이 읽는다 (@mmlce/mml ensemble.ts). 모르는 게임이면 null이고, 그때는 악보 하나를 한 명으로 센다 (pending ensembleSeats).
   * 다른 연주자가 있으면 첫 연주자는 firstMax트랙까지다 (4+1+1은 안 됨, EarlGreyPie 확인 2026-12-24). 혼자 치는 악보에는 이 한도를 대지 않는다
   */
  readonly ensembleSeats: { readonly firstMax: number; readonly othersEach: number } | null;
  /** 첫 연주자가 내는 트랙 수가 firstMax보다 적은 악기 (큰북·심벌즈·실로폰 1). 읽는 곳은 firstSeatMax 하나다. 악보 하나에 담는 트랙 수(instrumentMaxChords)와는 다르다 */
  readonly firstSeatTracks: Readonly<Record<string, number>>;
  /**
   * 아직 인게임 실측으로 확인하지 못한 항목. 그 항목에 걸린 값·동작은 임시 가정이다.
   * 검사기·창은 isPending·pendingItem으로 읽는다 (실측하면 목록에서 지우고 주석에 잰 날과 결과를 적는다)
   */
  readonly pending: readonly PendingItem[];
}

export interface HitVolumes {
  readonly soft: number;
  readonly medium: number;
  readonly strong: number;
}

export interface VoiceLimitRule {
  /** 악기와 샘플 구간마다 동시에 나는 소리 수 */
  readonly voices: number;
  /** 끝난 소리가 자리를 차지하는 시간 (ms) */
  readonly holdMs: number;
  /** 직접 고칠 때 권하는 간격 (ms): 앞 음을 다음 음보다 이만큼 먼저 끝낸다. 0.31초를 비운 시험 43번 가운데 한 번은 빠져 holdMs보다 넉넉히 둔다. 계산에는 쓰지 않는다 */
  readonly clearMs: number;
  /**
   * 마지막 이만큼의 자리까지 쓰는 순간은 아슬아슬한 자리로 나눠 알리고, 고치기의 2단계는 이만큼을 비운다.
   * 합주 녹화(2026-12-31)에서 8개가 꽉 찬 음 325개 가운데 7개가 빠졌고, 7개 이하에서는 빠지지 않았다
   */
  readonly spare: number;
  /** 같은 높이의 두 음을 겹쳐 친 음으로 보는 시작 시각 차 (ms) */
  readonly nearMs: number;
  /**
   * 주선율을 먼저 시작하게 밀 때(틱밀기) 앞서는 시간 (ms). 류트 2명의 합주를 두 PC에서 함께 녹화해(2027-01-01) 정했다:
   * 42ms 이상 늦은 음은 두 PC 모두에서 빠졌고, 33ms는 PC마다 달랐고, 25ms 늦은 음은 지켜지기도 빠지기도 했다.
   * 늘 지켜지지는 않는다: 75ms 먼저 시작한 음도 상대의 PC에서 빠진 경우가 있었고, 한 연주자의 트랙끼리는 75ms까지 효과가 없었다
   */
  readonly leadMs: number;
}

export interface SampleZone {
  readonly from: number;
  readonly seconds: number;
  /** 이 구간은 건반마다 자기 샘플이 있다 (PC). 높이가 올라가도 짧아지지 않고, 구간 안과 이웃한 each 구간 사이에는 음색 경계가 없다 */
  readonly each?: true;
}

export interface DecayZone {
  readonly from: number;
  readonly peakAt: number;
  readonly startDb: number;
  readonly db6: number | null;
  readonly db12: number | null;
  readonly db20: number | null;
  readonly db40: number | null;
  /** 건반마다 자기 샘플이 있는 구간 (SampleZone.each와 같다): 높이가 올라가도 빨리 줄지 않는다 */
  readonly each?: true;
}

/** 감쇠 시각을 아는 깊이(dB). 이 밖은 앞뒤 점을 이어 어림한다 */
export const DECAY_STEPS = [6, 12, 20, 40] as const;

/** 길이 숫자를 정수 틱으로 읽는 게임의 틱 모형 */
export interface LengthTicks {
  /** 온음표 하나의 틱 수 (4분음표 96틱이면 384) */
  readonly perWhole: number;
  /** 길이 숫자 → 틱: 나눈 값을 버린다 (지금 아는 셈은 이것뿐) */
  readonly rounding: "floor";
}

export interface PitchRange {
  readonly low: number;
  readonly high: number;
  /**
   * 소리가 나는 건반 (PC). 이 밖의 음은 접히지 않고 소리가 나지 않는다. 이 안에서 low~high를 벗어난 음만 옥타브째 접힌다.
   * 없으면 모든 음이 접혀서 난다 (모바일)
   */
  readonly keys?: { readonly low: number; readonly high: number };
  /** keys 안에서도 소리가 나지 않는 음 (드럼 표에 없는 반음, 베이스 o3g+~o4c+) */
  readonly gaps?: readonly number[];
}

/** 실측 전 항목 이름. 실측을 마친 항목은 여기서도 지운다 (남겨 두면 검사기가 아직 모르는 것으로 읽는다) */
export type PendingKey =
  | "playerChannelSeparation"
  | "mobileInstrumentPrograms"
  | "sampleDecay"
  | "tieBendLimit"
  | "trillVolumePattern"
  | "tempoChannelScope"
  | "lengthAfterTie"
  | "octaveCrossingAccidental"
  | "nCommand"
  | "voiceLimit"
  | "lengthTicks"
  | "borrowedMeasurements"
  | "trackCharLimits"
  | "scoreBookParts"
  | "tieSplit"
  | "newInstrumentValues"
  | "kitNoteCut"
  | "pcSampleValues"
  | "pcInstruments"
  | "ensembleSeats"
  | "accompFold"
  | "emptyFirstTrack";

/**
 * 실측 전 항목이 걸린 곳.
 * - sound: 게임에서 나는 소리 (재생·소리 경고)
 * - syntax: 게임이 MML 글을 읽는 방법 (해석·출력)
 * - instrument: 악기 목록·번호
 */
export type PendingScope = "sound" | "syntax" | "instrument";

export interface PendingItem {
  readonly key: PendingKey;
  readonly scope: PendingScope;
  /** 이 악기(canonical)에만 걸리면 그 목록. 없으면 모든 악기 */
  readonly instruments?: readonly string[];
  /** 무엇을 아직 모르는지, 지금은 어떻게 가정하는지 */
  readonly note: string;
  /** 실측 전으로 적은 날 (YYYY-MM-DD) */
  readonly since: string;
}

/**
 * 인게임 실측(2026-08-23, MMLCS): 피아노·류트·기타 v1~v15 녹음 45점이
 * dB = 40·log10(v/15)에 잔차 RMS 0.06dB로 맞았다. 세기 = v×127/15에 DLS 기본 곡선을
 * 쓴 것과 같다(게임이 따로 곡선을 쓰지 않음). v0은 소리 없음.
 */
function measuredCurve(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) =>
    i + min === 0 ? -Infinity : 40 * Math.log10((i + min) / max),
  );
}

// DLS 분석: 피아노·류트·하프는 o3d+|o3e, o4d+|o4e, o5e|o5f 근처에서 샘플이 바뀐다.
// 인게임에서도 e 근처 음색 튐을 확인함(2026-10-14).
const E_BOUNDARIES = [52, 64, 77];

/*
 * 인게임 실측 (2026-10-14, 게임 CLI로 연주하며 PC 출력 녹음, 피아노 기준):
 * - 화음(c·e·g, 3화음 악기 9종): 같은 v에서 3음 화음은 단음 c보다 류트 4.3·만돌린 5.4·하모니카 4.1·플루트 4.7·
 *   바이올린 4.3·샬루모 4.7dB 커서 음 에너지의 단순 합(4.8dB)과 맞는다 → 2배마다 3dB.
 *   피아노 2.5·하프 2.7·포크 기타 7.0dB은 음마다 샘플 크기가 달라서다 (피아노 o4e~o5e는 다른 음보다 4~5dB 작다).
 *   1화음 악기(그냥 "피아노")는 첫 트랙만 소리 나고, 3화음 악기는 4트랙 악보에서도 ChannelCount가 3이고, 혼자 치면 4번째 트랙부터 소리가 나지 않는다 (2026-12-24 게임에서 확인).
 * - 악보책: 2초짜리 악보가 3.01초마다 반복(14회, ±20ms) → 지연 1010ms. 악보 하나 반복은 틈 없음.
 * - 옥타브: o0~o9 모두 오류 없음(o0c도 소리 남). 범위 밖 음은 옥타브째 접혀 범위 안에서 난다.
 *   보유 악기 33종을 흰건반으로 훑음(경계 ±1반음): 피아노·류트·하프·기타 o1e~o7e, 만돌린 o1f~, 플루트·샬루모 o2e~,
 *   고양이 하모니카 o4g~ (o1c → o5c). 위 끝은 모두 o7e. 스킨만 다른 악기는 결과가 같았다.
 *   플루트·샬루모·고양이 하모니카의 아래 끝은 2027-01-01에 반음씩 다시 재서 고쳤다(처음에는 o2f·o4a로 넣었다). 고양이 하모니카 o4g는 &로 이은 음으로만 확인했다.
 *   바이올린·하모니카도 o1e부터(반음씩 친 녹음에서 o1c~o1d+만 옥타브 위 음과 같은 소리). 실로폰은 적은 범위는 같고
 *   소리가 한 옥타브 위로 나는데, 이건 사운드팩 샘플이 그렇게 들어 있어 미리듣기에서 따로 옮기지 않는다.
 * - 샬루모는 적은 음보다 한 옥타브 낮게 난다 (2027-01-01 녹음, o3c·o4c·o5c·o6c의 파형이 적은 음의 절반 주파수로 되풀이된다.
 *   같은 방법으로 피아노·플루트·바이올린은 적은 높이로 나온다). 샬루모 o4c와 피아노 o3c를 나란히 녹음한 것도 둘 다 130.8 Hz였다.
 * - v0 무음, v1은 v15보다 47dB 작음 (곡선 그대로). 피아노 v15·v5 음색(스펙트럼 모양) 같음 → 세기별 샘플 없음.
 * - 같은 음 붙임(c&v5c): & 뒤 v는 무시되고 다시 치지 않는다.
 * - 다른 음 붙임(c&d): 다시 치지 않고 붙임 자리에서 높이만 바로 바뀐다(미끄러지지 않음). 새 음의 샘플 구간으로
 *   바꿔 타되 재생 위치(샘플 안 시각)는 이어 간다. 그래서 소리가 끝나는 때는 그 위치가 새 샘플 끝에 닿을 때다
 *   (c&d 3.19초, c&>c 3.36초, d+&e 3.51초, c&g 3.8초가 이 식과 0.05초 안에서 맞음).
 *   경계를 넘은 뒤의 높이는 틀리게 난다(tieCrossShift). 처음에는 배음이 겹쳐 d+&e를 맞는 높이로 잘못 읽었고, 2027-01-01에 다시 재서 한 옥타브 낮은 것을 확인했다.
 * - 샘플 길이(음마다 6초로 친 녹음 o1e~o7e, 11종): 반복 구간이 없어 샘플이 끝나면 소리도 끝난다. 지속음 악기(플루트 등)도 같다. 구간 안에서 위로 갈수록
 *   반음마다 2^(-1/12)배 짧아지고 음색 경계(o3e·o4e·o5f)에서 다시 길어진다. 식과 실측 차이 0.1초 이내.
 *   이음 길이나 템포와 상관없이 첫 음을 친 때부터 샘플 길이에서 끝난다(같은 음 20초 이음도 o4c 피아노 3.3초).
 *   고양이 하모니카는 샘플이 0.4~0.7초로 아주 짧다. 오르골(하우징 가구로 직접 재생해 녹음)은 o1e~o7e, 샘플 1.8~5초.
 *   샬루모는 o2f·o2f+가 같은 샘플이라 맨 아래 구간이 o2f+(42) 샘플이다 (6초 녹음, 2026-10-22). 축음기 o4f·o5g 경계도 이날 녹음으로 확인.
 *   오르골 맨 위 구간은 o6f(89)부터 (녹음 다시 확인, 2026-10-22). 처음 o6f+(90)로 넣어 1.97초는 o6f+ 값이라 o6f 기준 2.09초로 옮김.
 *   플루트 가운데 구간은 o5d+(75)부터 (2026-10-31): 반음씩 친 음계에서 배음 모양이 o5d → o5d+에서만 튀고, 6초 녹음은
 *   o5d 1.51초(아래 구간 식과 맞음)·o5d+ 5.71초·o5e 5.39초. 처음 o5e(76)로 넣었던 것을 옮기고, 감쇠 시각은 o5e 값을 2^(1/12)배 해 o5d+ 기준으로 옮김.
 *   바이올린 맨 위 구간은 o5c+(73)부터 (2026-10-31, 반음씩 친 음계): 배음 모양이 o5c → o5c+에서만 12.7dB 튄다.
 *   처음 o5d(74)로 넣었던 것을 옮기고, 샘플 길이·감쇠 시각은 o5d 값을 2^(1/12)배 해 o5c+ 기준으로 옮김.
 *   2026-10-31 반음 음계·6초 녹음으로 재확인: 플루트 맨 위 o6d+(87), 샬루모 o3g(55)·o4a(69)(o5a+ 82는 그대로),
 *   실로폰·오르골 o4f(65)·o5g(79), 고양이 하모니카 o5g(79)·o5b(83). 모두 처음 넣은 값보다 한 반음 아래가 구간 첫 음이다.
 * - 음색 경계 위 e를 붙이면 한 번만 치고 이어진다 (튐 없음).
 * - 축음기(하우징 가구, 2026-10-16 직접 재생해 녹음): 오르골처럼 악보 하나에 3트랙. o1e~o7e(28~100), 범위 밖은 옥타브째 접힌다.
 *   줄지 않는 지속음인데 샘플이 끝나면 끊긴다(4.5~5.3초). 구간 경계 51|52·88|89는 반음씩 친 녹음의 음색 변화로,
 *   64|66·78|80은 6초 녹음 길이로 확인했다. 65·79는 위 구간 첫 음이 맞다(2026-10-22 녹음으로 확인). 식과 실측 차이 0.01초 이내.
 */
export const MOBILE_PROFILE: GameProfile = {
  id: "mobile",
  label: "마비노기 모바일",
  charLimitPerScore: 2400,
  maxChordsPerPlayer: 6,
  instrumentMaxChords: { "music-box": 3, gramophone: 3 },
  soloInstruments: ["music-box", "gramophone"],
  ensembleChordHint: [6, 12, 18, 24],
  tempo: { min: 32, max: 255 },
  length: { min: 1, max: 64, dots: 1 },
  octave: { min: 0, max: 9 },
  soundingRange: { low: 28, high: 100 },
  instrumentRanges: {
    mandolin: { low: 29, high: 100 },
    flute: { low: 40, high: 100 },
    chalumeau: { low: 40, high: 100 },
    "cat-harmonica": { low: 67, high: 100 },
  },
  // 실로폰: 2026-10-14 실측(접힘 범위 녹음). 오르골: 2026-10-28 녹음 분석, 가장 센 성분이 적은 음의 정확히 2배.
  // 샬루모: 2027-01-01 실측, 바탕음이 적은 음의 절반 주파수 (한 옥타브 낮게)
  soundingOctave: { xylophone: 1, "music-box": 1, chalumeau: -1 },
  volume: { min: 0, max: 15 },
  // 2027-01-01 피아노 녹음, 1번부터 3번 트랙: v가 없으면 v15와 같은 크기. 반복해도 같다
  startVolume: 15,
  volumeCurve: measuredCurve(0, 15),
  scoreBookGapMs: 1010,
  // 악보책 최대 20권 (EarlGreyPie 확인 2026-11-16)
  scoreBook: { perPart: false, maxScores: 20 },
  sampleBoundaries: { piano: E_BOUNDARIES, lute: E_BOUNDARIES, harp: E_BOUNDARIES },
  // 2027-01-01 녹음, 음정 악기 13개. 경계마다 짧게·길게·빠르게, 위·아래, 갔다 돌아오기, 다섯 반음 건너뛰기를 쟀고 모두 같은 규칙이었다.
  // 2026-10-14 녹음(o4d+&e, 두 음 모두 약 2초)도 다시 재면 같다. 플루트 60은 음색 차이로는 찾지 못한 경계다.
  // 같은 날 13개 모두 o1e~o7e를 반음씩 &로 이어 봤고, 이 표 밖의 경계는 없었다
  tieCrossShift: {
    piano: { 52: 12, 64: 12, 77: 12, 89: 12 },
    harp: { 52: 12, 64: 12, 77: 12, 89: 12 },
    "folk-guitar": { 52: 12, 64: 12, 77: 12, 89: 12 },
    harmonica: { 52: 12, 64: 12, 77: 12, 89: 12 },
    lute: { 52: 12, 64: 12, 77: 12 },
    mandolin: { 52: 12, 64: 12, 77: 12 },
    xylophone: { 52: 12, 65: 12, 79: 12 },
    gramophone: { 52: 12, 65: 12, 79: 12, 89: 12 },
    "music-box": { 52: 12, 65: 12, 79: 12, 89: 12 },
    violin: { 60: 7, 66: 7, 73: 7 },
    flute: { 60: 12, 75: 12, 87: 12 },
    chalumeau: { 55: 12, 69: 12, 82: 12 },
    "cat-harmonica": { 79: 5, 83: 4 },
  },
  percussionPitch: 60,
  // 큰북·심벌즈: 높이와 상관없이 같은 소리 (게임 녹음 MTS_2초, 28~100 짝수 음 37개: 6옥타브 내내 피크 고정
  // 큰북 135·141Hz, 심벌즈 773·803·3498Hz, 길이도 같음. 2026-11-02 DLS 분석 스레드). 길게 치면 큰북은 약 1.1초, 심벌즈는 약 3.9초에 소리가 끝나고,
  // 짧게 적으면 적은 길이가 끝난 뒤 0.15초 안에 끊긴다. v0을 붙여도 쉼표와 같다 (2027-01-01 녹음).
  // 게임은 칠 때마다 샘플 몇 개(심벌즈 3, 큰북 4) 가운데 하나를 높이와 상관없이 고른다 (제3자 팩의 건반 구간별 샘플과 다름)
  pitchlessInstruments: ["bass-drum", "cymbal"],
  // 게임 녹음 MTS_2초(음 37개의 중앙값, K 가중 50ms 최대)에서 큰북은 피아노보다 7.5dB, 심벌즈는 0.8dB 크다 (악기마다 같은 v로 녹음했다고 본다).
  // 큰북 v10·v7·v5는 피아노 v15·v11·v8쯤의 크기다 (40·log10 곡선, 단계마다 약 6dB). 심벌즈는 그보다 6.7dB 작다. 볼륨 곡선은 큰북이 0.5dB 안에서 맞고, 심벌즈는 v3부터 v12까지 맞고 v15만 약 2dB 크다 (2027-01-01 녹음)
  hitVolumes: { soft: 5, medium: 7, strong: 10 },
  extraInstruments: [],
  // 플루트 맨 위·샬루모·실로폰·오르골·고양이 하모니카 경계: 2026-10-31 반음 음계·6초 녹음으로 재확인 (한 반음 아래로 옮김)
  sampleSeconds: {
    piano: [{ from: 40, seconds: 5.31 }, { from: 52, seconds: 5.3 }, { from: 64, seconds: 5.29 }, { from: 77, seconds: 5.04 }, { from: 89, seconds: 4.99 }],
    lute: [{ from: 38, seconds: 5.8 }, { from: 52, seconds: 4.8 }, { from: 64, seconds: 5.24 }, { from: 77, seconds: 4.86 }],
    mandolin: [{ from: 38, seconds: 5.67 }, { from: 52, seconds: 5.13 }, { from: 64, seconds: 4.98 }, { from: 77, seconds: 4.94 }],
    harp: [{ from: 40, seconds: 5.26 }, { from: 52, seconds: 5.23 }, { from: 64, seconds: 5.02 }, { from: 77, seconds: 4.33 }, { from: 89, seconds: 4.4 }],
    "folk-guitar": [{ from: 40, seconds: 5.26 }, { from: 52, seconds: 5.26 }, { from: 64, seconds: 5.27 }, { from: 77, seconds: 4.44 }, { from: 89, seconds: 4.67 }],
    xylophone: [{ from: 28, seconds: 5.26 }, { from: 52, seconds: 2.66 }, { from: 65, seconds: 2.39 }, { from: 79, seconds: 2.2 }],
    flute: [{ from: 52, seconds: 5.35 }, { from: 75, seconds: 5.71 }, { from: 87, seconds: 5.69 }],
    violin: [{ from: 50, seconds: 5.49 }, { from: 60, seconds: 4.58 }, { from: 66, seconds: 4.9 }, { from: 73, seconds: 4.71 }],
    chalumeau: [{ from: 42, seconds: 5.67 }, { from: 55, seconds: 5.4 }, { from: 69, seconds: 4.84 }, { from: 82, seconds: 4.56 }],
    harmonica: [{ from: 40, seconds: 5.25 }, { from: 52, seconds: 5.28 }, { from: 64, seconds: 5.27 }, { from: 77, seconds: 4.97 }, { from: 89, seconds: 4.99 }],
    "music-box": [{ from: 28, seconds: 5.05 }, { from: 52, seconds: 2.24 }, { from: 65, seconds: 2.17 }, { from: 79, seconds: 1.9 }, { from: 89, seconds: 2.09 }],
    gramophone: [{ from: 40, seconds: 5.33 }, { from: 52, seconds: 5.33 }, { from: 65, seconds: 5.02 }, { from: 79, seconds: 4.47 }, { from: 89, seconds: 5.02 }],
    "cat-harmonica": [{ from: 28, seconds: 0.47 }, { from: 32, seconds: 0.74 }, { from: 44, seconds: 0.73 }, { from: 56, seconds: 0.72 }, { from: 67, seconds: 0.78 }, { from: 79, seconds: 0.42 }, { from: 83, seconds: 0.42 }],
  },
  // BINOTE DLS Pack v0.3 샘플(= 게임 6초 녹음을 구간마다 한 음씩 자른 것)을 20ms RMS로 잼 (2026-10-27). 구간 첫 음 기준으로 옮김.
  // 같은 날 게임 녹음 약 380음(구간 첫 음이 아닌 음)과 견줌: 끝나는 때 중앙값 0.001초, 12·20·40dB 시각은 거의 ±5% 안 →
  // 구간마다 한 샘플을 높이만큼 빠르게 돌리는 식이 맞다. 하프 6dB(최대 0.6초 늦음)·류트 맨 위 40dB·만돌린 o3e 12dB·오르골 12dB만
  // 0.1~0.2초 어긋나고 20dB 뒤는 맞는다. 타악기는 넣지 않음 (pending sampleDecay).
  // 고양이 하모니카는 2027-01-01 게임 녹음(o4a·o5g·o5b)에서 쟀고, 같은 구간의 o5f+·o5a+·o7e도 0.03초 안에서 맞았다. 위 두 구간은 40dB보다 샘플 끝이 먼저다
  sampleDecay: {
    "cat-harmonica": [
      { from: 67, peakAt: 0.21, startDb: -5.2, db6: 0.44, db12: 0.58, db20: 0.63, db40: 0.75 },
      { from: 79, peakAt: 0.09, startDb: -6.97, db6: 0.27, db12: 0.38, db20: 0.41, db40: null },
      { from: 83, peakAt: 0.13, startDb: -14.33, db6: 0.27, db12: 0.39, db20: 0.41, db40: null },
    ],
    lute: [
      { from: 38, peakAt: 0.07, startDb: -2.84, db6: 0.5, db12: 1.26, db20: 2.62, db40: 5.38 },
      { from: 52, peakAt: 0.03, startDb: -1.06, db6: 0.28, db12: 0.62, db20: 1.16, db40: 2.52 },
      { from: 64, peakAt: 0.07, startDb: -0.75, db6: 0.22, db12: 0.42, db20: 0.92, db40: 2.14 },
      { from: 77, peakAt: 0.01, startDb: -2.08, db6: 0.06, db12: 0.21, db20: 0.38, db40: 2.37 },
    ],
    mandolin: [
      { from: 38, peakAt: 0.25, startDb: -13.05, db6: 0.5, db12: 0.74, db20: 1.52, db40: 5.44 },
      { from: 52, peakAt: 0.05, startDb: -5.98, db6: 0.34, db12: 2.42, db20: 4.74, db40: 4.96 },
      { from: 64, peakAt: 0.01, startDb: -0.77, db6: 0.24, db12: 0.9, db20: 2.08, db40: 4.8 },
      { from: 77, peakAt: 0.12, startDb: -4.18, db6: 0.34, db12: 0.49, db20: 0.91, db40: 4.45 },
    ],
    flute: [
      { from: 52, peakAt: 0.23, startDb: -16.44, db6: 5.06, db12: 5.2, db20: 5.26, db40: null },
      { from: 75, peakAt: 0.2, startDb: -6.65, db6: 5.66, db12: 5.66, db20: 5.68, db40: null },
      { from: 87, peakAt: 0.12, startDb: -4.38, db6: 5.66, db12: 5.66, db20: 5.68, db40: 5.68 },
    ],
    chalumeau: [
      { from: 42, peakAt: 0.21, startDb: -4.91, db6: 5.6, db12: 5.6, db20: 5.62, db40: null },
      { from: 55, peakAt: 0.37, startDb: -2.32, db6: 5.3, db12: 5.32, db20: 5.34, db40: 5.36 },
      { from: 69, peakAt: 0.05, startDb: -1.49, db6: 4.28, db12: 4.77, db20: null, db40: null },
      { from: 82, peakAt: 0.09, startDb: -1.08, db6: 4.26, db12: 4.5, db20: 4.52, db40: null },
    ],
    piano: [
      { from: 40, peakAt: 0.05, startDb: -2.62, db6: 0.56, db12: 1.18, db20: 2.32, db40: null },
      { from: 52, peakAt: 0.03, startDb: -1.28, db6: 0.4, db12: 0.88, db20: 2.5, db40: null },
      { from: 64, peakAt: 0.01, startDb: -0.19, db6: 0.26, db12: 0.68, db20: 1.32, db40: null },
      { from: 77, peakAt: 0.03, startDb: -0.41, db6: 0.28, db12: 0.44, db20: 0.66, db40: 4.98 },
      { from: 89, peakAt: 0.03, startDb: -0.94, db6: 0.13, db12: 0.21, db20: 0.3, db40: 4.77 },
    ],
    violin: [
      { from: 50, peakAt: 0.73, startDb: -12.51, db6: 5.24, db12: 5.36, db20: 5.4, db40: 5.48 },
      { from: 60, peakAt: 0.59, startDb: -14.33, db6: 4.42, db12: 4.5, db20: 4.54, db40: null },
      { from: 66, peakAt: 0.65, startDb: -9.53, db6: 4.7, db12: 4.78, db20: 4.8, db40: 4.88 },
      { from: 73, peakAt: 0.65, startDb: -8.63, db6: 4.7, db12: 4.73, db20: null, db40: null },
    ],
    harp: [
      { from: 40, peakAt: 0.03, startDb: -1.61, db6: 1.14, db12: 3.58, db20: 4.34, db40: 5.02 },
      { from: 52, peakAt: 0.03, startDb: -1.55, db6: 0.38, db12: 1.7, db20: 3.5, db40: 4.76 },
      { from: 64, peakAt: 0.01, startDb: -0.52, db6: 0.34, db12: 0.76, db20: 2.14, db40: 4.34 },
      { from: 77, peakAt: 0.03, startDb: -0.5, db6: 0.08, db12: 0.17, db20: 0.81, db40: 3.43 },
      { from: 89, peakAt: 0.01, startDb: -1.18, db6: 0.15, db12: 0.3, db20: 1.06, db40: 4.03 },
    ],
    "music-box": [
      { from: 28, peakAt: 0.05, startDb: -3.54, db6: 0.18, db12: 1.2, db20: 3.7, db40: 4.2 },
      { from: 52, peakAt: 0.01, startDb: -2.96, db6: 0.02, db12: 0.6, db20: 1.4, db40: 2.06 },
      { from: 65, peakAt: 0.01, startDb: -0.58, db6: 0.61, db12: 1.0, db20: 1.48, db40: 1.95 },
      { from: 79, peakAt: 0.01, startDb: -0.45, db6: 0.34, db12: 1.04, db20: 1.59, db40: 1.8 },
      { from: 89, peakAt: 0.01, startDb: -2.27, db6: 0.04, db12: 0.13, db20: 0.59, db40: 1.93 },
    ],
    "folk-guitar": [
      { from: 40, peakAt: 0.05, startDb: -2.14, db6: 0.34, db12: 1.74, db20: 3.84, db40: 4.86 },
      { from: 52, peakAt: 0.03, startDb: -1.12, db6: 0.6, db12: 1.74, db20: 3.92, db40: 5.04 },
      { from: 64, peakAt: 0.05, startDb: -0.8, db6: 0.6, db12: 1.04, db20: 3.68, db40: 4.96 },
      { from: 77, peakAt: 0.03, startDb: -0.85, db6: 0.25, db12: 0.49, db20: 0.95, db40: 2.35 },
      { from: 89, peakAt: 0.01, startDb: -0.49, db6: 0.11, db12: 0.17, db20: 0.61, db40: 3.94 },
    ],
    harmonica: [
      { from: 40, peakAt: 1.91, startDb: -8.4, db6: 4.24, db12: 4.58, db20: 4.9, db40: 5.2 },
      { from: 52, peakAt: 2.21, startDb: -8.85, db6: 4.18, db12: 4.54, db20: 4.8, db40: 5.16 },
      { from: 64, peakAt: 0.09, startDb: -6.76, db6: 4.34, db12: 4.66, db20: 4.9, db40: 5.2 },
      { from: 77, peakAt: 0.05, startDb: -2.49, db6: 3.69, db12: 4.24, db20: 4.53, db40: 4.87 },
      { from: 89, peakAt: 1.81, startDb: -5.65, db6: 3.67, db12: 4.26, db20: 4.58, db40: 4.89 },
    ],
    gramophone: [
      { from: 40, peakAt: 3.29, startDb: -6.99, db6: 4.54, db12: 4.84, db20: 5.1, db40: 5.26 },
      { from: 52, peakAt: 2.55, startDb: -7.7, db6: 4.76, db12: 4.94, db20: 5.1, db40: 5.26 },
      { from: 65, peakAt: 0.92, startDb: -3.7, db6: 4.49, db12: 4.7, db20: 4.83, db40: 4.98 },
      { from: 79, peakAt: 1.39, startDb: -11.12, db6: 3.5, db12: 3.92, db20: 4.2, db40: 4.41 },
      { from: 89, peakAt: 2.91, startDb: -10.76, db6: 4.36, db12: 4.64, db20: 4.79, db40: 4.96 },
    ],
    xylophone: [
      { from: 28, peakAt: 0.13, startDb: -5.7, db6: 1.54, db12: 2.32, db20: 3.28, db40: 4.8 },
      { from: 52, peakAt: 0.03, startDb: -1.0, db6: 0.9, db12: 1.3, db20: 1.76, db40: 2.48 },
      { from: 65, peakAt: 0.2, startDb: -1.82, db6: 0.59, db12: 0.89, db20: 1.25, db40: 2.01 },
      { from: 79, peakAt: 0.01, startDb: -0.59, db6: 0.42, db12: 0.76, db20: 1.17, db40: 1.91 },
    ],
  },
  chordAttenuation: { perDoublingDb: 3 },
  clipboardFormat: "mml-at",
  emptyChannelsPulled: true,
  // 트레몰로 실측(2026-10-27, 피아노·류트·만돌린·바이올린·플루트·하프): 뜯는 악기는 초당 16번까지 다시 치는 게 들리고
  // 20번 넘으면 흐려지며 27번부터 거의 한 음. 바이올린·플루트는 12번에서 이미 약하고 16번부터 거의 안 들림
  ornamentFastRate: 20,
  ornamentFastRateByInstrument: { violin: 12, flute: 12 },
  // 같은 실측: 한 음을 l64로 되풀이하면 한 음보다 약 7dB, 세 음 화음을 l32로 되풀이하면 그냥 화음보다 약 10dB 커지고 줄지 않는다.
  // 다 맞추면 너무 작아져(같은 v로 쳐도 음마다 4~9dB 흔들림) 권장값은 그 절반쯤
  ornamentRepeatLower: { single: 3, chord: 5 },
  // 다시 치지 않음을 확인한 거리: 피아노 13·19·23반음, 바이올린 13·19·24·25·31반음 (2027-01-01). 게임의 한도는 찾지 못했다. 24는 재생의 벤드 범위(schedule.ts BEND_RANGE)다
  tieBendLimit: 24,
  // 동시에 나는 수 시험(2026-12-31, 피아노·바이올린, 혼자 3트랙, 11가지를 네 번씩): 44번 모두 8개까지 나고 9번째부터 빠졌다.
  // 끝난 소리는 0.25초 뒤에도 자리를 차지했고 0.31초 뒤에는 비어 있었다(연주 시각이 흔들려 실제로는 0.25~0.28초) → 280ms. 휴대폰에서는 0.31초 뒤에도 한 번 빠졌지만(43번 가운데 하나) 오차일 수 있어 넣지 않는다.
  // 쉼표를 두는 것과 앞 음을 늘이는 것은 같았다. 볼륨은 상관없고, 다른 샘플 구간의 음은 빠지지 않는다(2026-10-31 아리아 시험).
  // 합주 영상(Grand Escape, 바이올린 연주자 셋)에서는 이미 8개 이상 울리던 21번 모두 빠져, 같은 악기의 연주자들이 자리를 함께 쓰는 것으로 본다.
  // 큰북은 빠지지 않아 타악기는 세지 않는다. nearMs는 재서 정한 값이 아니다: 틱밀기로 민 음(t146의 점64분음표 39ms)까지 겹쳐 친 음으로 본다.
  // 2026-10-31에 정한 옛 규칙(빠른 음 뒤 6번째부터 빠짐)은 이 규칙에서 긴 음이 차지한 자리를 뺀 것과 같다. 아리아 24판과 견준 것은 voice-drop.test.ts
  voiceLimit: { voices: 8, holdMs: 280, clearMs: 350, spare: 1, nearMs: 65, leadMs: 45 },
  // 실측으로 확인한 볼륨 곡선·악기별 음역·트레몰로 빠르기는 넣지 않는다 (위 주석에 잰 날과 결과)
  // 되는 나눔 3+1+1+1, 2+1+1+1+1, 1×6 / 안 되는 나눔 2+2+2, 3+3, 4+1+1 (게임에서 확인, 가이드북 "게임 규칙". 4+1+1은 2026-12-24)
  ensembleSeats: { firstMax: 3, othersEach: 1 },
  // 혼자 연주한 녹음(2027-01-01, 여섯 트랙을 한 박씩 어긋나게): 큰북, 심벌즈, 실로폰은 첫 트랙만 나고 나머지는 무음이었다.
  // 셋 다 한 트랙만 내는 악기라(EarlGreyPie 확인 2027-01-01, 게임에 3화음 북이 없다) 합주에서도 한 트랙으로 센다
  firstSeatTracks: { "bass-drum": 1, cymbal: 1, xylophone: 1 },
  // 피아노 녹음으로 확인해 아래 목록에서 뺀 것 (2027-01-01, 아래 내용은 지금 코드가 읽는 것과 같다):
  // 한 트랙에서 낮은 베이스와 높은 화음을 번갈아 쳐도 708음이 모두 났다. 첫 트랙이 모두 쉼표여도 나머지 두 트랙이 모두 났다.
  // c&l4c는 c&c처럼 이어진다. o4b+는 o5c, o4c-는 o3b와 같다. n48은 o4c, n64는 o5e다 (MIDI 번호 - 12)
  pending: [
    {
      key: "playerChannelSeparation",
      scope: "sound",
      note: "여러 연주자가 같은 악기로 같은 음을 함께 쳐도 앞 음이 끊기지 않는다고 본다. 동시에 나는 소리 수는 같은 악기의 연주자들이 함께 쓰는 것으로 보인다 (voiceLimit)",
      since: "2026-10-31",
    },
    {
      key: "mobileInstrumentPrograms",
      scope: "instrument",
      instruments: ["folk-guitar", "harmonica", "cat-harmonica", "gramophone", "daegeum", "geomungo"],
      note: "모바일 전용 악기의 게임 안 악기 번호. 사운드팩마다 번호가 달라 이름으로만 찾는다",
      since: "2026-10-31",
    },
    {
      key: "sampleDecay",
      scope: "sound",
      instruments: ["bass-drum", "cymbal", "daegeum", "geomungo"],
      note: "소리 줄어듦(감쇠). 큰북과 심벌즈는 2027-01-01에 쟀지만, 길게 적은 타격에 줄어듦 알림과 긴 음 맞추기를 적용할지 정하지 않아 아직 넣지 않았다. 줄지 않는다고 본다",
      since: "2026-10-27",
    },
    {
      key: "newInstrumentValues",
      scope: "sound",
      instruments: ["daegeum", "geomungo"],
      note: "게임에 아직 들어오지 않은 새 악기(대금·거문고). 음역·샘플 길이·음색 경계·감쇠를 모르므로 다른 악기와 같은 음역(o1e~o7e)으로 보고 샘플 길이 제한 없이 듣는다. 들어오면 한 번에 실측한다",
      since: "2026-12-17",
    },
    {
      key: "trillVolumePattern",
      scope: "sound",
      note: "트릴·트레몰로 창의 v 모양(번갈아·첫 음 세게·점점 크게 등)이 게임에서 어떻게 들리는지",
      since: "2026-10-31",
    },
    {
      key: "tempoChannelScope",
      scope: "syntax",
      note: "혼자 치면 소리 나지 않는 4번 이후에 쓴 t도, 쉼표와 t만 있는 4번의 t도 악보 전체에 걸린다(2026-12-25 확인). 합주에서 다른 사람이 맡은 채널의 t도 그런지는 확인 전",
      since: "2026-10-31",
    },
    {
      key: "voiceLimit",
      scope: "sound",
      note:
        "한 악기의 같은 샘플 구간에서 소리가 동시에 8개까지 난다는 것은 PC와 Galaxy S26 Ultra에서 확인했다 (2026-12-31). 끝난 소리는 약 0.28초 동안 자리를 차지한다고 본다. " +
        "피아노와 바이올린을 혼자 3트랙으로 친 녹음 44번으로 확인했다. 연주자가 여럿이어도 같은 악기면 자리를 함께 쓴다는 것은 바이올린 합주 녹화로만 보았다. 합주에서는 8개로 꽉 찬 자리의 음도 가끔(325개 가운데 7개) 빠졌다. " +
        "재지 않은 것: 기기마다 빠지는 음이 다른 까닭, 다른 악기의 자리 수와 시간, 빠진 음이 자리를 차지하지 않는지, " +
        "샘플이 끝난 긴 음이 계속 자리를 차지하는지, 샘플 구간을 넘어 이은 음이 어느 구간의 자리를 차지하는지, 심벌즈. " +
        "여러 연주자의 음이 같은 순간 시작하면 PC마다 자기 캐릭터의 음이 남고 상대의 음이 빠질 때가 많다(류트 2명, 9곳 가운데 8곳, 2027-01-01). " +
        "먼저 시작한 음(틱밀기, 45ms)이 상대의 PC에서 늘 지켜지지는 않는 까닭은 모른다. " +
        "2026-10-31 아리아 시험 24판 가운데 5판은 이 값과 맞지 않는다",
      since: "2026-12-31",
    },
  ],
};

/** PC 마비노기에만 있는 악기 (고르는 차례). 게임 이용자들이 부르는 이름과 번호는 instruments.ts */
const PC_INSTRUMENTS: readonly string[] = [
  "ukulele", "whistle", "roncadora", "tuba", "lyre", "electric-guitar", "cello", "gayageum", "bass-guitar", "snare-drum", "drum",
  "festival-lute", "festival-ukulele", "festival-mandolin", "festival-whistle", "festival-flute",
  "tuned-whistle", "tuned-flute", "tuned-violin", "tuned-cello",
];

/** 파일에서 감쇠를 읽지 않은 악기: 반복 구간에서 어느 크기로 남는 류트·만돌린·튜바와 타악기 */
const PC_NO_DECAY: readonly string[] = ["lute", "mandolin", "tuba", "bass-drum", "snare-drum", "cymbal", "drum"];

/** 적은 음 그대로 나고 그 밖은 소리가 없는 범위 */
const only = (low: number, high: number): PitchRange => ({ low, high, keys: { low, high } });

/**
 * PC 악기마다 소리 나는 음 (음원 파일의 건반 구간). low~high는 높이가 새로 나는 범위이고, keys 안의 나머지는 같은 소리를 옥타브째 되풀이한다
 * (플루트 o1d+~o3b는 o4~o6b 소리). 피아노는 파일에 o0a-(9)도 있으나 다른 건반보다 4옥타브 낮게 돌아 뺐다
 */
const PC_RANGES: Readonly<Record<string, PitchRange>> = {
  lute: only(28, 100),
  ukulele: only(28, 100),
  mandolin: only(28, 100),
  whistle: { low: 72, high: 100, keys: { low: 24, high: 100 } },
  roncadora: { low: 60, high: 95, keys: { low: 24, high: 100 } },
  flute: { low: 60, high: 95, keys: { low: 27, high: 100 } },
  chalumeau: { low: 36, high: 71, keys: { low: 28, high: 100 } },
  tuba: { low: 24, high: 71, keys: { low: 24, high: 107 } },
  lyre: only(21, 92),
  "electric-guitar": only(16, 111),
  piano: only(10, 96),
  violin: only(28, 71),
  cello: only(12, 58),
  harp: only(21, 95),
  gayageum: only(16, 111),
  "bass-guitar": { ...only(14, 103), gaps: [56, 57, 58, 59, 60, 61] },
  "snare-drum": only(24, 96),
  "bass-drum": only(24, 96),
  cymbal: only(24, 96),
  xylophone: only(21, 92),
  drum: { ...only(41, 65), gaps: [42, 44, 46, 49, 51, 54, 56, 58, 61, 63] },
  "festival-lute": only(28, 100),
  "festival-ukulele": only(28, 100),
  "festival-mandolin": only(28, 100),
  "festival-whistle": only(24, 95),
  "festival-flute": only(27, 95),
  "tuned-whistle": only(24, 95),
  "tuned-flute": only(27, 95),
  "tuned-violin": only(28, 71),
  "tuned-cello": only(12, 58),
};

/**
 * PC 마비노기 (실버바인 엔진). 2026-11-16 기준 게임에서 잰 값은 없다.
 * - 길이 숫자: 마비꼬와 같은 셈(온음표 384틱, lN = floor(384/N), 점은 앞 틱 절반을 버려 더함)으로 둔다.
 *   PC에서 연주하는 사람에게 들은 말("마비꼬와 같다")과 공개 자료(4분음표 96틱)를 따른 것이고 녹음으로 확인하지 않았다 (pending lengthTicks).
 * - 악기마다 소리 나는 음, 음색 경계, 샘플 길이, 감쇠: 게임 음원 파일(MSXspirit01-05.dls)에서 읽은 값 (2026-12-30, pc-samples.ts,
 *   pending pcSampleValues). 음역은 게임 이용자들이 정리한 표와도 맞는다. 음원 파일은 저장소에 넣지 않는다.
 * - 볼륨 곡선: 음원 파일에 악기별 곡선이나 벨로시티 구간이 없어 DLS 기본 곡선(40·log10)으로 난다 (2027-01-01에 5개 파일 모두 확인). 모바일에서 잰 곡선과 같다.
 *   v가 벨로시티에 비례한다는 것은 가정이다. 비례하기만 하면 배율과 상관없이 v 사이의 dB 차이는 같다 (pending borrowedMeasurements).
 * - 그 밖의 값(화음 수, 옥타브·템포·볼륨 범위)은 모바일에서 잰 값을 빌려 쓴다 (pending borrowedMeasurements).
 * - 악보 하나 = 연주자 한 명의 멜로디·화음1·화음2 세 트랙, 자리마다 글자 수 한도가 다르다 (알려진 값 가운데 작은 쪽, pending trackCharLimits).
 * 앱은 이 프로필의 이름(id)을 보고 다르게 움직이지 않는다: 다른 점은 모두 아래 값으로만 드러난다
 */
export const PC_PROFILE: GameProfile = {
  ...MOBILE_PROFILE,
  id: "pc",
  label: "마비노기",
  // 재지 않았다
  startVolume: null,
  // 음원 파일의 드럼(27번)은 킥과 스네어가 피아노와 비슷하고 하이햇은 약 12dB 작게 이미 맞춰져 있어 v15까지 쓴다. 단계마다 약 5.5dB
  hitVolumes: { soft: 8, medium: 11, strong: 15 },
  charLimitPerScore: 1200,
  trackCharLimits: [1200, 800, 500],
  // 자브키엘의 악보집: 파트마다 이어 읽고 장 사이 지연 없음 (EarlGreyPie 확인 2026-11-16). 5장·10장 아이템 (pending scoreBookParts)
  scoreBookGapMs: 0,
  scoreBook: { perPart: true, maxScores: 10, choices: [5, 10] },
  maxChordsPerPlayer: 3,
  emptyChannelsPulled: false,
  ensembleChordHint: [3, 6, 9, 12],
  // 한 악보를 여러 명이 나눠 맡는 방법을 모른다 (pending ensembleSeats)
  ensembleSeats: null,
  firstSeatTracks: {},
  // 가장 짧은 길이는 모바일과 같이 l64·l64.까지다 (PC에서 연주하는 사람에게 들은 말, EarlGreyPie 2026-12-30. 그전에는 공개 강좌를 따라 l128로 두었다).
  // 음 가운데 템포(c2&t80c2)는 소리가 밀린 적이 있다고 해서 피한다 (pending tieSplit)
  length: { ...MOBILE_PROFILE.length, ticks: { perWhole: 384, rounding: "floor" }, avoidTempoInNote: true, slurRestrikes: true },
  // 높이가 다른 음의 &(슬러)는 먹지 않는다: 뒤 음을 새로 친다고 본다. 같은 음의 &는 이어진다 (EarlGreyPie 2026-12-30, 전해 들은 말, pending tieBendLimit)
  tieBendLimit: 0,
  extraInstruments: PC_INSTRUMENTS,
  missingInstruments: ["music-box", "folk-guitar", "harmonica", "cat-harmonica", "gramophone", "daegeum", "geomungo"],
  instrumentRanges: PC_RANGES,
  // 음원 파일의 샘플 높이 (2026-12-30): 적은 음보다 이만큼 옥타브 위로 난다. 휘슬·플루트·바이올린·첼로의 축제·튜닝 악기는 일반 악기와 다를 수 있다
  soundingOctave: {
    piano: 1, harp: 1, lyre: 1, xylophone: 2, violin: 2, "tuned-violin": 2, cello: 2, "tuned-cello": 2, "electric-guitar": 2, gayageum: 2, "bass-guitar": 1,
    "festival-whistle": 1, "festival-flute": 1, "tuned-flute": 1, "tuned-whistle": 1,
  },
  // 반복 구간이 있어 샘플 길이를 두지 않는 악기의 경계와, 높은 쪽이 다른 주법인 악기(일렉기타 o4e·가야금 o4e부터 비브라토 등, 베이스 o4d부터 슬랩)의 경계.
  // 샘플 길이 구간의 경계는 sampleSeconds에서 읽는다
  sampleBoundaries: {
    lute: [60, 78, 92],
    mandolin: [50, 57, 64, 76],
    whistle: [84, 96],
    roncadora: [72, 84],
    flute: [70, 78, 85, 92],
    chalumeau: [52],
    "electric-guitar": [64],
    gayageum: [64],
    "bass-guitar": [62],
  },
  sampleSeconds: PC_SAMPLE_SECONDS,
  sampleDecay: PC_SAMPLE_DECAY,
  pitchlessInstruments: [...MOBILE_PROFILE.pitchlessInstruments, "snare-drum"],
  // 심벌즈 o2d+만 21반음 낮은 징 소리 (음원 파일, 이용자 표도 같다)
  pitchedKeys: { cymbal: [39] },
  // 모바일에서 잰 규칙이다. PC는 재지 않았다
  voiceLimit: null,
  // 높이가 다른 음은 &로 이어지지 않는다 (tieBendLimit)
  tieCrossShift: {},
  pending: [
    ...MOBILE_PROFILE.pending.filter((p) => !["voiceLimit", "mobileInstrumentPrograms", "newInstrumentValues"].includes(p.key)).map((p) => (p.key === "sampleDecay" ? { ...p, instruments: PC_NO_DECAY } : p)),
    // 모바일에서는 2027-01-01에 확인했지만 PC에서는 재지 않은 것
    {
      key: "accompFold",
      scope: "sound",
      note: "낮은 베이스와 높은 화음 음을 한 트랙에서 번갈아 칠 때(화음 반주 넣기) 음이 빠지거나 음색이 달라지지 않는지",
      since: "2026-12-28",
    },
    {
      key: "emptyFirstTrack",
      scope: "sound",
      note: "첫 트랙이 모두 쉼표인 악보를 혼자 연주할 때(화음으로 시작에서 멜로디 없이 넣은 곡) 나머지 트랙이 그대로 들리는지. 그대로 들린다고 본다",
      since: "2026-12-29",
    },
    {
      key: "lengthAfterTie",
      scope: "syntax",
      note: "& 뒤에 l 같은 명령이 끼어도(c&l8c) 두 음이 이어지는지. 지금은 이어진다고 읽고, 출력기는 &와 음 사이에 l을 쓰지 않는다",
      since: "2026-10-31",
    },
    {
      key: "octaveCrossingAccidental",
      scope: "syntax",
      note: "b+·c-가 옥타브를 넘어 위 c·아래 b로 나는지. 지금은 넘는다고 읽고, 글자 수 줄이기도 옥타브 경계 음을 b+·c-로 쓴다(끄는 옵션 있음)",
      since: "2026-10-31",
    },
    {
      key: "nCommand",
      scope: "syntax",
      note: "n 명령이 같은 높이 음표와 소리(볼륨·음색)가 같은지. 같은지 몰라 출력기는 n을 새로 쓰지 않는다",
      since: "2026-10-31",
    },
    {
      key: "pcSampleValues",
      scope: "sound",
      note:
        "소리 나는 음, 음색 경계, 샘플 길이, 감쇠는 게임 음원 파일에서 읽은 값이다. 소리 나는 음 밖은 소리가 나지 않는다고 본다(파일에 구간이 없고, 이용자 표도 묵음이라고 적었다). " +
        "게임에서 녹음해 확인하지 않았다",
      since: "2026-12-30",
    },
    {
      key: "kitNoteCut",
      scope: "sound",
      instruments: ["drum"],
      note:
        "드럼을 짧게 적거나 같은 트랙에서 바로 다른 소리를 쳐도 앞 소리가 끊기지 않는다고 본다(음원 파일: 놓은 뒤 8초까지 울리고 서로 끊는 묶음이 없다). " +
        "드럼 무늬 넣기의 트랙 나누기와 음 길이가 이것을 따른다. 게임에서 녹음해 확인하지 않았다",
      since: "2026-12-31",
    },
    {
      key: "pcInstruments",
      scope: "instrument",
      note:
        "악기 번호와 종류(일반, 축제, 튜닝)는 음원 파일과 마비꼬의 목록을 맞춰 본 것이다. 77번(파일 이름 Chime)을 실로폰으로, 67번(snare_1)을 작은북으로 둔 것은 확인하지 않았다. " +
        "노래, 빈 병, 핸드벨, 새소리는 넣지 않았다",
      since: "2026-12-30",
    },
    {
      key: "ensembleSeats",
      scope: "syntax",
      note: "악보 하나를 여러 명이 나눠 맡는 방법. 모르므로 합주 안내는 악보 하나를 한 명으로 센다",
      since: "2026-12-24",
    },
    {
      key: "lengthTicks",
      scope: "syntax",
      note:
        "길이 숫자를 온음표 384틱으로 읽고 나눈 나머지를 버린다고 본다(마비꼬와 같은 셈). 정수 틱이라 길이가 짧아진다는 것은 PC에서 연주하는 사람에게 들었고(2026-12-30), 384라는 수는 확인하지 않았다. " +
        "녹음으로 확인하지 않았다. 확인 방법: 한 악보에 l7 음 112개와 l4 음 64개를 두 트랙으로 넣어 끝 음이 함께 나는지(t120에서 384틱 내림이면 l7 쪽이 0.5초 빠름)",
      since: "2026-11-16",
    },
    {
      key: "borrowedMeasurements",
      scope: "sound",
      note:
        "PC에서 잰 값이 없어 화음 수를 뺀 옥타브·템포·볼륨 범위와 볼륨 곡선, 화음 음량을 모바일 값으로 빌려 쓴다. " +
        "볼륨 곡선은 음원 파일의 기본 곡선과 같지만, 게임이 v를 벨로시티로 비례해 바꾸는지는 확인하지 않았다. " +
        "연주 누락음은 모바일에서 잰 규칙이라 PC 곡에는 대지 않는다",
      since: "2026-11-16",
    },
    {
      key: "tieBendLimit",
      scope: "sound",
      note:
        "높이가 다른 음을 &로 이으면(c&e) PC에서는 슬러가 먹지 않는다고 한다(PC에서 연주하는 사람에게 들은 말, 2026-12-30). 뒤 음을 새로 치고 & 뒤에 적은 v대로 난다고 본다. " +
        "녹음으로 확인하지 않았다",
      since: "2026-12-30",
    },
    {
      key: "tieSplit",
      scope: "sound",
      note:
        "음 가운데에 템포를 넣으려고 &로 나눈 음(c2&t80c2)이 PC에서는 에러는 나지 않지만 소리가 밀렸다고 한다. 지금은 고쳐졌다는 말도 있으나 확실하지 않다(PC에서 연주하는 사람에게 들은 말, 2026-12-30). " +
        "그래서 음·쉼표 경계에 먼저 적고(length.avoidTempoInNote), 그런 자리가 없을 때만 음 가운데에 적고 알린다",
      since: "2026-11-28",
    },
    {
      key: "trackCharLimits",
      scope: "syntax",
      note:
        "악보 하나에 멜로디·화음1·화음2 세 트랙, 글자 수 한도는 작곡 1랭크 기본값 1200/800/500으로 둔다. " +
        "알려진 값: 랭크가 낮으면 더 적고(F랭크 400/200/100), 노래 파트 제외를 켜면 1600/1200/900(2021-11 패치). 노래 파트(4번째 자리, 1랭크 1200)는 마이크 전용이라 넣지 않는다. " +
        "게임에서 확인하지 않았다",
      since: "2026-11-16",
    },
    {
      key: "scoreBookParts",
      scope: "sound",
      note:
        "자브키엘의 악보집은 파트마다 글을 이어 읽는다고 본다 (마비꼬 분할 복사 결과: 파트마다 한도에서 그대로 끊고 장 머리에 다시 적지 않음). " +
        "장 사이 지연 0과 5장·10장은 EarlGreyPie 확인. 우리는 명령 경계에서 끊는다. 게임에서 이어 붙인 소리는 녹음으로 확인하지 않았다",
      since: "2026-11-16",
    },
  ],
};

/**
 * PC 마비노기, 악보마다 고르는 "노래 파트 제외"를 켠 악보 (2021-11-18 패치). 노래 파트를 못 쓰는 대신 트랙마다 글자 수가 늘어난다
 * (작곡 1랭크 1600/1200/900). 나머지는 PC_PROFILE과 같다. 이 한도로 맞춘 악보는 옵션을 켜지 않은 사람에게는 넘치므로 기본은 PC_PROFILE
 */
export const PC_NO_SONG_PROFILE: GameProfile = {
  ...PC_PROFILE,
  id: "pc-nosong",
  label: "마비노기 (노래 파트 제외)",
  charLimitPerScore: 1600,
  trackCharLimits: [1600, 1200, 900],
  exportNotice: "ui.exportNotice.noSongPart",
};

export const PROFILES: Readonly<Record<string, GameProfile>> = {
  [MOBILE_PROFILE.id]: MOBILE_PROFILE,
  [PC_PROFILE.id]: PC_PROFILE,
  [PC_NO_SONG_PROFILE.id]: PC_NO_SONG_PROFILE,
};

/**
 * 곡에 프로필이 없거나 모르는 프로필일 때 쓰는 프로필 (마비노기 모바일).
 * 코드가 특정 게임을 직접 가리키는 곳은 여기 한 곳뿐이다. 나머지는 곡 프로필(songProfile)이나
 * 등록된 모든 프로필을 덮는 값(widest…)을 읽는다
 */
export const DEFAULT_PROFILE: GameProfile = MOBILE_PROFILE;

/** 이 곡의 게임 프로필. 모르는 id면 DEFAULT_PROFILE */
export function songProfile(song: { readonly meta: { readonly profileId: string } }): GameProfile {
  return PROFILES[song.meta.profileId] ?? DEFAULT_PROFILE;
}

/**
 * 곡과 상관없는 설정(실험실·트릴·잔향 기본값, 튜닝)을 읽을 때 쓰는 범위: 등록된 모든 프로필을 덮는다.
 * 곡 프로필이 닿는 창은 늘 곡 프로필 값을 쓴다
 */
export function widestVolumeStepMax(): number {
  return Math.max(...Object.values(PROFILES).map(volumeStepMax));
}

/** 등록된 모든 프로필의 볼륨 범위를 덮는 범위 */
export function widestVolume(): GameProfile["volume"] {
  const all = Object.values(PROFILES);
  return { min: Math.min(...all.map((p) => p.volume.min)), max: Math.max(...all.map((p) => p.volume.max)) };
}

/** 등록된 모든 프로필의 o 명령 옥타브 범위를 덮는 범위 */
export function widestOctave(): GameProfile["octave"] {
  const all = Object.values(PROFILES);
  return { min: Math.min(...all.map((p) => p.octave.min)), max: Math.max(...all.map((p) => p.octave.max)) };
}

/** 이 악기가 그 높이로 소리 내는 범위 */
export function soundingRangeOf(profile: GameProfile, instrument: string | undefined): PitchRange {
  return (instrument !== undefined ? profile.instrumentRanges[instrument] : undefined) ?? profile.soundingRange;
}

/** 이 악기에서 소리가 나지 않는 음인지 (PC: 소리가 나는 건반 밖). 모바일은 모든 음이 접혀 나므로 늘 아니다 */
export function isSilentPitch(pitch: number, range: PitchRange): boolean {
  return range.keys !== undefined && (pitch < range.keys.low || pitch > range.keys.high || (range.gaps?.includes(pitch) ?? false));
}

/**
 * 적은 음과 실제로 나는 소리의 차이(반음)를 옮겨 적기에 셈해야 하는 악기인지와 그 차이. 소리 나는 건반이 정해진 게임(PC)에서만 셈한다:
 * PC 바이올린은 o1e~o4b만 소리 나고 두 옥타브 위로 들리므로, 다른 프로그램의 음은 두 옥타브 내려 적어야 같은 높이로 난다.
 * 모바일은 모든 음이 접혀 나고, 적은 높이를 그대로 옮긴다 (0)
 */
export function soundingShift(profile: GameProfile, instrument: string): number {
  return soundingRangeOf(profile, instrument).keys ? 12 * (profile.soundingOctave[instrument] ?? 0) : 0;
}

/** 적은 높이 그대로 나지 않는 음인지: 옥타브째 접히거나 (PC) 소리가 나지 않는다 */
export function isOutOfRange(pitch: number, range: PitchRange): boolean {
  return foldPitch(pitch, range) !== pitch || isSilentPitch(pitch, range);
}

/** 음역(low~high) 안이고 소리도 나는 음인지. 새 음의 높이를 고르는 계산이 쓴다 (PC 베이스는 음역 가운데에도 소리가 나지 않는 음이 있다) */
export function isPlayablePitch(pitch: number, range: PitchRange): boolean {
  return pitch >= range.low && pitch <= range.high && !isSilentPitch(pitch, range);
}

/** 소리 나는 음에서 만든 음 가운데 소리 나지 않는 음이 있는지 (트릴, 꾸밈음, 슬라이드 등). 원래 소리 나지 않던 음이면 새로 잃을 것이 없어 보지 않는다 */
export function fallsSilent(from: number, made: readonly number[], range: PitchRange): boolean {
  return !isSilentPitch(from, range) && made.some((p) => isSilentPitch(p, range));
}

/** 범위 밖 음을 게임처럼 옥타브째 접는다. 범위는 한 옥타브 이상이어야 한다. 소리가 나지 않는 음(isSilentPitch)은 그대로 둔다 */
export function foldPitch(pitch: number, range: PitchRange): number {
  if (isSilentPitch(pitch, range)) return pitch;
  let p = pitch;
  while (p < range.low) p += 12;
  while (p > range.high) p -= 12;
  return p;
}

/** 이 높이(접힌 뒤)를 내는 샘플 구간. 모르면 undefined */
export function sampleZoneAt(profile: GameProfile, instrument: string | undefined, pitch: number): SampleZone | undefined {
  const zones = instrument !== undefined ? profile.sampleSeconds[instrument] : undefined;
  if (!zones || zones.length === 0) return undefined;
  let zone = zones[0]!;
  for (const z of zones) if (z.from <= pitch) zone = z;
  return zone.each ? { from: pitch, seconds: zone.seconds } : zone;
}

/** 이 악기에서 이 높이(접힌 뒤)의 음이 소리 나는 최대 길이(초). 모르면 undefined */
export function sampleSecondsAt(profile: GameProfile, instrument: string | undefined, pitch: number): number | undefined {
  const zone = sampleZoneAt(profile, instrument, pitch);
  if (!zone) return undefined;
  return zone.seconds * 2 ** (-(pitch - zone.from) / 12);
}

/**
 * 이 악기에서 게임이 샘플(음색)을 바꾸는 경계 (경계 바로 위 음의 MIDI 번호, 작은 순). 실측한 샘플 길이 구간의 시작(sampleSeconds)과
 * 음색 경계(sampleBoundaries)를 합친다. &로 이은 음이 경계를 넘을 때 게임에서 나는 소리는 tie-crossing.ts
 */
export function timbreBoundaries(profile: GameProfile, instrument: string | undefined): number[] {
  if (instrument === undefined) return [];
  const zones = profile.sampleSeconds[instrument] ?? [];
  const all = new Set([...zones.slice(1).filter((z, i) => !(z.each && zones[i]!.each)).map((z) => z.from), ...(profile.sampleBoundaries[instrument] ?? [])]);
  return [...all].sort((a, b) => a - b);
}

/** 두 높이(접기 전) 사이에 음색 경계가 있는지. 재생처럼 악기 범위로 접은 높이로 잰다. &로 이은 두 음은 tieCrosses로 본다 */
export function crossesTimbre(profile: GameProfile, instrument: string | undefined, a: number, b: number): boolean {
  return boundaryBetween(profile, instrument, timbreBoundaries(profile, instrument), a, b);
}

/**
 * 이 악기의 샘플이 바뀌는 모든 자리 (작은 순): 음색 경계에, 음색은 같지만 샘플은 다른 경계(tieCrossShift에만 있다, 플루트 60)를 더한 것.
 * 동시에 나는 소리 수와 &의 높이는 이것으로 본다. 플루트 녹음(2027-01-01)에서 60 한쪽에 9음이면 하나가 빠지고(6곳 모두) 6음과 3음으로 나뉘면 빠지지 않았다(6곳 모두).
 * 음색을 보여 주거나 가리는 곳은 timbreBoundaries를 쓴다
 */
export function voiceBoundaries(profile: GameProfile, instrument: string | undefined): number[] {
  const shifts = instrument === undefined ? [] : Object.keys(profile.tieCrossShift[instrument] ?? {}).map(Number);
  return [...new Set([...timbreBoundaries(profile, instrument), ...shifts])].sort((a, b) => a - b);
}

/** 두 높이(접기 전)를 &로 이으면 경계를 넘는지 (voiceBoundaries) */
export function tieCrosses(profile: GameProfile, instrument: string | undefined, a: number, b: number): boolean {
  return boundaryBetween(profile, instrument, voiceBoundaries(profile, instrument), a, b);
}

function boundaryBetween(profile: GameProfile, instrument: string | undefined, boundaries: readonly number[], a: number, b: number): boolean {
  const range = soundingRangeOf(profile, instrument);
  const lo = Math.min(foldPitch(a, range), foldPitch(b, range));
  const hi = Math.max(foldPitch(a, range), foldPitch(b, range));
  return boundaries.some((x) => lo < x && x <= hi);
}

/** 높이가 다른 음을 &로 이으면 다시 치지 않고 이어지는 게임인지 (PC는 아니다). 아니면 재생은 뒤 음을 새로 치고, 곡 검사가 알린다 */
export function joinsPitches(profile: { readonly tieBendLimit?: number }): boolean {
  return profile.tieBendLimit === undefined || profile.tieBendLimit > 0;
}

/** 이 곡의 게임에서 높이가 다른 음의 &가 이어지는지 (joinsPitches). & 사슬의 볼륨을 보거나 고치는 셈에 넘긴다 */
export function songJoins(song: { readonly meta: { readonly profileId: string } }): boolean {
  return joinsPitches(songProfile(song));
}

/** 이 항목이 아직 실측 전인지. instrument를 주면 그 악기에 걸리는지까지 본다 (악기 목록이 없는 항목은 모든 악기) */
export function isPending(profile: GameProfile, key: PendingKey, instrument?: string): boolean {
  return pendingItem(profile, key, instrument) !== undefined;
}

/** 실측 전 항목의 설명 (창·검사기 안내에 쓴다). 실측했거나 그 악기에 걸리지 않으면 undefined */
export function pendingItem(profile: GameProfile, key: PendingKey, instrument?: string): PendingItem | undefined {
  const item = profile.pending.find((p) => p.key === key);
  if (!item) return undefined;
  if (instrument !== undefined && item.instruments && !item.instruments.includes(instrument)) return undefined;
  return item;
}

/** 음역·샘플 길이·음색 경계를 아직 재지 않은 새 악기인지. 그 값은 다른 악기의 값을 빌린 것이라 숫자로 보이면 안 된다 */
export function valuesUnknown(profile: GameProfile, instrument: string): boolean {
  return isPending(profile, "newInstrumentValues", instrument);
}

/** 이 곳(scope)에 걸린 실측 전 항목 */
export function pendingIn(profile: GameProfile, scope: PendingScope): PendingItem[] {
  return profile.pending.filter((p) => p.scope === scope);
}

/** v를 한 번에 낮출 수 있는 최대 단계 (v 범위 전체). 실험실·트릴 창의 단계 입력 상한 */
export function volumeStepMax(profile: GameProfile): number {
  return profile.volume.max - profile.volume.min;
}

/**
 * 붙임 사슬(첫 음부터 &로 이은 음들)의 소리가 샘플 끝에 닿아 끊기는 시각(초).
 * 게임은 붙인 음의 샘플 구간으로 바꿔 타되 샘플 안 재생 위치를 이어 간다(실측). 높이 p에서 Δt 동안
 * 위치는 Δt × 2^((p − 구간 시작)/12)만큼 나아가고, 위치가 지금 구간 길이에 닿으면 끝난다.
 * steps는 각 음의 시작 시각(초)과 접은 뒤 높이. 샘플 길이를 모르면 Infinity.
 * 재생 일정과 악보 진단이 같은 값을 쓰도록 여기 한 곳에서 계산한다.
 */
export function chainSampleEnd(
  profile: GameProfile,
  instrument: string | undefined,
  steps: readonly { readonly at: number; readonly pitch: number }[],
): number {
  return chainPositionEnd(steps, (pitch) => sampleZoneAt(profile, instrument, pitch));
}

/**
 * 붙임 사슬의 소리가 가장 클 때보다 drop dB 작아지는 시각(초). 샘플 안 위치가 그 구간의 drop dB 시각에 닿을 때다
 * (chainSampleEnd와 같은 식). 샘플 끝이 먼저면 샘플 끝. 감쇠를 모르는 악기는 샘플 끝(그것도 모르면 Infinity)
 */
export function chainFadeEnd(
  profile: GameProfile,
  instrument: string | undefined,
  steps: readonly { readonly at: number; readonly pitch: number }[],
  drop: number,
  options: { readonly measured?: boolean } = {},
): number {
  const fade = chainPositionEnd(steps, (pitch) => {
    const zone = decayZoneAt(profile, instrument, pitch);
    // measured: 잰 점보다 깊은 감쇠를 기울기로 짐작하지 않는다 (곡 교정의 거의 안 들리는 꼬리, 뚝 끊김 막기)
    const seconds = zone && (options.measured && !measuredDepth(zone, drop) ? undefined : decaySeconds(zone, drop));
    return zone && seconds !== undefined ? { from: zone.from, seconds } : undefined;
  });
  return Math.min(fade, chainSampleEnd(profile, instrument, steps));
}

/**
 * 붙임 사슬이 at초에 샘플 안 어디까지 왔는지(초, 구간 첫 음 높이로 돌렸을 때의 길이 단위. SampleZone.seconds와 같은 단위).
 * chainSampleEnd와 같은 식이다. 게임은 경계를 넘어 붙인 음에서 새 구간 샘플로 바꿔 타되 이 위치를 이어 간다(실측).
 * 샘플 구간을 모르는 높이를 지나면 그동안은 위치가 늘지 않는다
 */
export function chainSamplePosition(
  profile: GameProfile,
  instrument: string | undefined,
  steps: readonly { readonly at: number; readonly pitch: number }[],
  at: number,
): number {
  let pos = 0;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    if (step.at >= at) break;
    const until = Math.min(at, steps[i + 1]?.at ?? Infinity);
    const zone = sampleZoneAt(profile, instrument, step.pitch);
    if (zone) pos += (until - step.at) * 2 ** ((step.pitch - zone.from) / 12);
  }
  return pos;
}

/** 샘플 안 위치가 구간 길이(zoneAt이 주는 seconds)에 닿는 시각. 구간을 모르는 높이에서는 끝나지 않는다 */
function chainPositionEnd(
  steps: readonly { readonly at: number; readonly pitch: number }[],
  zoneAt: (pitch: number) => SampleZone | undefined,
): number {
  const first = steps[0];
  if (!first) return Infinity;
  const rate = (pitch: number, zone: SampleZone) => 2 ** ((pitch - zone.from) / 12);
  let pos = 0;
  let at = first.at;
  let pitch = first.pitch;
  const endFrom = () => {
    const zone = zoneAt(pitch);
    return zone ? at + Math.max(0, zone.seconds - pos) / rate(pitch, zone) : Infinity;
  };
  for (const step of steps.slice(1)) {
    const end = endFrom();
    if (step.at >= end) return end;
    const zone = zoneAt(pitch);
    if (zone) pos += (step.at - at) * rate(pitch, zone);
    at = step.at;
    pitch = step.pitch;
  }
  return endFrom();
}

/** 이 높이(접힌 뒤)의 감쇠 구간. 모르면 undefined */
export function decayZoneAt(profile: GameProfile, instrument: string | undefined, pitch: number): DecayZone | undefined {
  const zones = instrument !== undefined ? profile.sampleDecay[instrument] : undefined;
  if (!zones || zones.length === 0) return undefined;
  let zone = zones[0]!;
  for (const z of zones) if (z.from <= pitch) zone = z;
  return zone.each ? { ...zone, from: pitch } : zone;
}

/**
 * 소리가 거의 줄지 않고 길게 이어지는 악기인지 (바이올린·플루트처럼). 잰 감쇠 구간 모두에서 6dB 작아지는 데 HOLD_SECONDS 넘게 걸리면 그렇다.
 * 감쇠를 아직 재지 않은 악기(pending sampleDecay)는 모르므로 아니라고 본다
 */
export function holdsTone(profile: GameProfile, instrument: string | undefined): boolean {
  const zones = instrument !== undefined ? profile.sampleDecay[instrument] : undefined;
  return !!zones && zones.length > 0 && zones.every((z) => z.db6 === null || z.db6 >= HOLD_SECONDS);
}

/** 이 시간(초) 넘게 6dB도 줄지 않으면 길게 이어지는 소리로 본다 (잰 값은 뜯거나 치는 악기 1.6초 아래, 부는·긋는 악기 3.5초 위로 갈린다) */
const HOLD_SECONDS = 2.5;

/** 이 구간에서 drop dB 이상 깊이의 감쇠 시각을 실제로 쟀는지 (그 깊이까지 점이 끊기지 않고 이어진다) */
function measuredDepth(zone: DecayZone, drop: number): boolean {
  for (const [db, at] of [[6, zone.db6], [12, zone.db12], [20, zone.db20], [40, zone.db40]] as const) {
    if (at === null) return false;
    if (db >= drop) return true;
  }
  return false;
}

/** 소리 줄어듦 알림·곡 교정의 처음 문턱: 가장 클 때보다 이만큼(dB) 작아지면 "거의 안 들린다"고 본다 */
export const FADE_DB = 30;

/**
 * 붙임 사슬 꼬리 판정 (곡 검사의 sample-cut·sample-faded와 곡 교정이 같이 쓴다). startAt·length는 사슬 첫 음 시각과 길이(초).
 * cut: 샘플이 먼저 끝나 heard초 뒤로는 소리가 없다. faded: heard초 뒤로는 가장 클 때보다 fadeDb 작다.
 * 0.05초 넘게 길어야 알린다. 둘 다 아니면 undefined
 */
export function chainTail(
  profile: GameProfile,
  instrument: string | undefined,
  steps: readonly { readonly at: number; readonly pitch: number }[],
  startAt: number,
  length: number,
  fade?: { readonly db: number; readonly measured?: boolean },
): { readonly kind: "cut" | "faded"; readonly heard: number } | undefined {
  const heard = chainSampleEnd(profile, instrument, steps) - startAt;
  if (Number.isFinite(heard) && length > heard + TAIL_MARGIN) return { kind: "cut", heard };
  if (!fade) return undefined;
  const faded = chainFadeEnd(profile, instrument, steps, fade.db, fade.measured ? { measured: true } : {}) - startAt;
  return faded < heard && length > faded + TAIL_MARGIN ? { kind: "faded", heard: faded } : undefined;
}

/** 꼬리로 보는 최소 넘침(초) */
const TAIL_MARGIN = 0.05;

/** 구간 첫 음 기준 감쇠 점 (시각, dB). 가장 클 때가 0dB이고, 모르는 깊이부터는 점이 없다 */
function decayPoints(zone: DecayZone): [number, number][] {
  const points: [number, number][] = [[0, Math.min(0, zone.startDb)], [zone.peakAt, 0]];
  for (const [db, at] of [[6, zone.db6], [12, zone.db12], [20, zone.db20], [40, zone.db40]] as const) {
    if (at === null) break;
    points.push([at, -db]);
  }
  return points;
}

/**
 * 구간 첫 음이 가장 클 때 뒤로 drop dB 작아지는 시각(초). 점 사이는 dB를 곧게 잇는다.
 * 잰 깊이보다 깊으면 마지막 두 점의 기울기로 이어 가고, 가장 클 때 뒤 점이 하나뿐이라 기울기를 모르면 undefined
 */
function decaySeconds(zone: DecayZone, drop: number): number | undefined {
  const points = decayPoints(zone).slice(1);
  for (let i = 1; i < points.length; i++) {
    const [t0, d0] = points[i - 1]!;
    const [t1, d1] = points[i]!;
    if (-drop >= d1) return t1 === t0 ? t1 : t0 + ((d0 + drop) / (d0 - d1)) * (t1 - t0);
  }
  if (drop <= 0) return zone.peakAt;
  // 잰 마지막 점보다 깊으면 decayDbAt처럼 마지막 두 점의 기울기로 이어 간다 (지속음처럼 가장 클 때 뒤 점이 하나뿐이면 모른다)
  if (points.length < 3) return undefined;
  const [t0, d0] = points[points.length - 2]!;
  const [t1, d1] = points[points.length - 1]!;
  return t1 === t0 || d1 >= d0 ? undefined : t1 + ((-drop - d1) / (d1 - d0)) * (t1 - t0);
}

/**
 * 한 번 친 음이 seconds초 뒤 가장 클 때보다 몇 dB 작은지 (0 이하). 점 사이는 dB를 곧게 잇고, 잰 마지막 점 뒤로는
 * 마지막 두 점의 기울기로 이어 간다. 샘플이 끝난 뒤는 -Infinity. 감쇠를 모르면 0 (줄지 않는다고 본다)
 */
export function decayDbAt(profile: GameProfile, instrument: string | undefined, pitch: number, seconds: number): number {
  const length = sampleSecondsAt(profile, instrument, pitch);
  if (length !== undefined && seconds >= length) return -Infinity;
  const zone = decayZoneAt(profile, instrument, pitch);
  if (!zone || seconds <= 0) return 0;
  // 구간 첫 음보다 높으면 샘플을 빨리 돌리므로 그만큼 앞의 시각을 본다
  const t = seconds * 2 ** ((pitch - zone.from) / 12);
  const points = decayPoints(zone);
  for (let i = 1; i < points.length; i++) {
    const [t0, d0] = points[i - 1]!;
    const [t1, d1] = points[i]!;
    if (t <= t1) return t1 === t0 ? d1 : d0 + ((t - t0) / (t1 - t0)) * (d1 - d0);
  }
  // 잰 마지막 점 뒤: 가장 클 때 뒤의 점이 하나뿐이면(지속음) 그대로, 아니면 마지막 기울기로 이어 간다
  if (points.length < 4) return points.at(-1)![1];
  const [t0, d0] = points[points.length - 2]!;
  const [t1, d1] = points[points.length - 1]!;
  // 두 점이 같은 시각이면(샘플 끝 바로 앞에서 뚝 끊김) 기울기를 모르므로 샘플 끝까지 마지막 값
  return t1 === t0 ? d1 : d1 + ((t - t1) / (t1 - t0)) * (d1 - d0);
}

/**
 * 한 번 친 음이 seconds초 울리는 동안의 평균 크기(dB, 가장 클 때 기준, 에너지 평균). 20ms마다 decayDbAt을 더한다.
 * 샘플이 끝난 뒤는 소리 없음으로 센다. 감쇠를 모르면 0
 */
export function heldMeanDb(profile: GameProfile, instrument: string | undefined, pitch: number, seconds: number): number {
  if (seconds <= 0) return decayDbAt(profile, instrument, pitch, 0);
  const steps = Math.max(1, Math.ceil(seconds / 0.02));
  let power = 0;
  for (let i = 0; i < steps; i++) power += 10 ** (decayDbAt(profile, instrument, pitch, ((i + 0.5) * seconds) / steps) / 10);
  return 10 * Math.log10(power / steps);
}

/** 이 악기를 치는 첫 연주자가 소리 내는 앞 트랙 수. 그 뒤 트랙은 사람이 더 있어야 난다. 자리를 나누는 방법을 모르는 게임이면 undefined */
export function firstSeatMax(profile: GameProfile, instrument: string | undefined): number | undefined {
  const seats = profile.ensembleSeats;
  return seats ? Math.min(seats.firstMax, (instrument !== undefined ? profile.firstSeatTracks[instrument] : undefined) ?? Infinity) : undefined;
}

/** 이 악기로 악보 하나에 담는 트랙 수 */
/** 붙여넣는 자리(MML@ 몇 번째 채널, 0부터)의 글자 수 한도 */
export function charLimitAt(profile: GameProfile, slot: number): number {
  return profile.trackCharLimits?.[slot] ?? profile.charLimitPerScore;
}

export function maxChordsOf(profile: GameProfile, instrument: string | undefined): number {
  return (instrument !== undefined ? profile.instrumentMaxChords[instrument] : undefined) ?? profile.maxChordsPerPlayer;
}

/** 악보 악기가 장식품 악기(오르골·축음기)라 트랙마다 다른 악기를 줄 수 없는지 */
export function isSoloInstrument(profile: GameProfile, instrument: string | undefined): boolean {
  return instrument !== undefined && profile.soloInstruments.includes(instrument);
}

export function getProfile(id: string): GameProfile {
  const p = PROFILES[id];
  if (!p) throw new Error(`알 수 없는 게임 프로필: ${id}`);
  return p;
}
