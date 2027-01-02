import { isZip, readZipEntry, type GpBar, type GpBeat, type GpBeatEffect, type GpDirection, type GpDuration, type GpDynamic, type GpHarmonicType, type GpNote, type GpScore, type GpTrack } from "@mmlce/midi";
import type { model } from "@coderline/alphatab/core";
import { GP_MAX_BYTES } from "./gpFiles";

/**
 * 기타 프로 파일(.gp3·.gp4·.gp5·.gpx·.gp)을 읽어 바이노트의 중간 모양(GpScore)으로 바꾼다. alphaTab(MPL-2.0)을 아는 곳은 여기 하나다.
 * alphaTab은 1.6 MB쯤이라 처음 쓸 때 받고(미리 담지 않음, vite.config.ts), 웹 워커에서 돌린다 (gp.worker.ts)
 */

export type AlphaTab = typeof import("@coderline/alphatab/core");

/** 풀었을 때 크기 한도 (작게 압축한 큰 파일을 막는다) */
const GP_MAX_UNPACKED = 64 * 1024 * 1024;

/** 읽기 결과. download: 읽는 기능(alphaTab)을 받지 못함, file: 기타 프로 파일이 아니거나 깨짐 */
export type GpReadResult = { readonly ok: true; readonly score: GpScore } | { readonly ok: false; readonly reason: "download" | "file" };

const HEADER = /^FICHIER GUITAR PRO v(\d)/;

/** 파일 머리로 알아본 형식. 기타 프로 파일이 아니면 undefined */
export async function gpFormat(bytes: Uint8Array): Promise<{ name: string; legacy: boolean } | undefined> {
  const latin = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  // 3·4·5: 글 길이 한 바이트 뒤에 "FICHIER GUITAR PRO v5.10"
  const old = HEADER.exec(latin(1, 31));
  if (old) return { name: `Guitar Pro ${old[1]}`, legacy: true };
  const magic = latin(0, 4);
  if (magic === "BCFZ" || magic === "BCFS") return { name: "Guitar Pro 6", legacy: false };
  if (!isZip(bytes)) return undefined;
  // 7·8: zip 안의 VERSION에 "7.0"처럼 적혀 있다
  const version = await readZipEntry(bytes, "VERSION");
  const major = version && /^\s*(\d+)/.exec(new TextDecoder().decode(version))?.[1];
  if (!major && !(await readZipEntry(bytes, "Content/score.gpif"))) return undefined;
  return { name: major ? `Guitar Pro ${major}` : "Guitar Pro", legacy: false };
}

/** 파일 바이트를 읽는다. load는 시험에서 바꾼다 */
export async function readGpFile(bytes: ArrayBuffer, load: () => Promise<AlphaTab> = () => import("@coderline/alphatab/core")): Promise<GpReadResult> {
  const data = new Uint8Array(bytes);
  let format: Awaited<ReturnType<typeof gpFormat>>;
  try {
    format = data.length > GP_MAX_BYTES ? undefined : await gpFormat(data);
  } catch {
    format = undefined;
  }
  if (!format) return { ok: false, reason: "file" };
  let alphaTab: AlphaTab;
  try {
    alphaTab = await load();
  } catch {
    return { ok: false, reason: "download" };
  }
  try {
    const settings = new alphaTab.Settings();
    settings.core.logLevel = alphaTab.LogLevel.None;
    settings.importer.maxDecodingBufferSize = GP_MAX_UNPACKED;
    const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(data, settings);
    return { ok: true, score: toGpScore(alphaTab, score, format.name, format.legacy ? legacyText : (s) => s) };
  } catch {
    return { ok: false, reason: "file" };
  }
}

/** windows-1252로 읽은 글자 → 원래 바이트 */
let latinBytes: Map<string, number> | undefined;

/**
 * 3·4·5의 글은 만든 컴퓨터의 글자표로 적혀 있고 어느 것인지는 적혀 있지 않다. alphaTab은 서유럽 글자표로 읽으므로,
 * 바이트로 되돌려 UTF-8, 일본어(가나가 있을 때), 한국어(한글이 있을 때) 순서로 맞는 것을 찾는다. 모두 아니면 그대로 둔다
 */
export function legacyText(text: string): string {
  if (!latinBytes) {
    const table = new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i));
    latinBytes = new Map([...table].map((ch, i) => [ch, i]));
  }
  const bytes = [...text].map((ch) => latinBytes!.get(ch));
  if (bytes.every((b) => b !== undefined && b < 128) || bytes.some((b) => b === undefined)) return text;
  const data = Uint8Array.from(bytes as number[]);
  const tries: [string, RegExp][] = [["utf-8", /./], ["shift_jis", /[\u3041-\u3096\u30a1-\u30fa]/], ["euc-kr", /[\uac00-\ud7a3]/]];
  for (const [encoding, expected] of tries) {
    try {
      const got = new TextDecoder(encoding, { fatal: true }).decode(data);
      if (expected.test(got)) return got;
    } catch {
      // 이 글자표가 아니다
    }
  }
  return text;
}

/** alphaTab의 Score를 GpScore로 */
export function toGpScore(alphaTab: AlphaTab, score: model.Score, format: string, text: (s: string) => string = (s) => s): GpScore {
  const m = alphaTab.model;
  const D = m.Direction;
  const DIRECTIONS = new Map<model.Direction, GpDirection>([
    [D.TargetFine, "fine"], [D.TargetSegno, "segno"], [D.TargetSegnoSegno, "segnoSegno"], [D.TargetCoda, "coda"], [D.TargetDoubleCoda, "doubleCoda"],
    [D.JumpDaCoda, "daCoda"], [D.JumpDaDoubleCoda, "daDoubleCoda"],
    [D.JumpDaCapo, "dc"], [D.JumpDaCapoAlCoda, "dcCoda"], [D.JumpDaCapoAlDoubleCoda, "dcDoubleCoda"], [D.JumpDaCapoAlFine, "dcFine"],
    [D.JumpDalSegno, "ds"], [D.JumpDalSegnoAlCoda, "dsCoda"], [D.JumpDalSegnoAlDoubleCoda, "dsDoubleCoda"], [D.JumpDalSegnoAlFine, "dsFine"],
    [D.JumpDalSegnoSegno, "dss"], [D.JumpDalSegnoSegnoAlCoda, "dssCoda"], [D.JumpDalSegnoSegnoAlDoubleCoda, "dssDoubleCoda"], [D.JumpDalSegnoSegnoAlFine, "dssFine"],
  ]);
  const V = m.DynamicValue;
  const DYNAMICS = new Map<model.DynamicValue, GpDynamic>([
    [V.PPPPPP, "ppp"], [V.PPPPP, "ppp"], [V.PPPP, "ppp"], [V.PPP, "ppp"], [V.PP, "pp"], [V.P, "p"], [V.MP, "mp"], [V.MF, "mf"], [V.PF, "mf"], [V.F, "f"], [V.FP, "f"], [V.SF, "f"], [V.SFP, "f"], [V.SFPP, "f"], [V.FZ, "f"], [V.RF, "f"],
    [V.RFZ, "ff"], [V.SFZ, "ff"], [V.SFZP, "ff"], [V.FF, "ff"], [V.SFFZ, "fff"], [V.FFF, "fff"], [V.FFFF, "fff"], [V.FFFFF, "fff"], [V.FFFFFF, "fff"], [V.N, "ppp"],
  ]);
  const H = m.HarmonicType;
  const HARMONICS = new Map<model.HarmonicType, GpHarmonicType>([[H.Natural, "natural"], [H.Artificial, "artificial"], [H.Pinch, "pinch"], [H.Tap, "tap"], [H.Semi, "semi"], [H.Feedback, "feedback"]]);
  const S = m.SlideOutType;
  const SLIDE_OUT = new Map<model.SlideOutType, NonNullable<GpNote["slideOut"]>>([[S.Shift, "next"], [S.Legato, "next"], [S.OutUp, "up"], [S.OutDown, "down"], [S.PickSlideUp, "pick"], [S.PickSlideDown, "pick"]]);

  const CHOKES = new Set([29, 94, 95, 96, 97, 98]);

  const durationOf = (b: model.Beat): GpDuration => ({
    type: b.duration,
    dots: b.dots,
    ...(b.hasTuplet ? { tuplet: { actual: b.tupletNumerator, normal: b.tupletDenominator } } : {}),
  });

  /** 드럼: 기타 프로 소리 번호로만 나뉘는 치는 방법 (91 림숏, 94-98 라이드·스플래시·차이나·크래시 초크, 29 라이드 2 초크) */
  function strokeOf(n: model.Note, drum: boolean): Pick<GpNote, "stroke"> {
    const id = drum ? n.getPercussionArticulation()?.id : undefined;
    if (id === undefined) return {};
    return id === 91 ? { stroke: "rim-shot" } : CHOKES.has(id) ? { stroke: "choke" } : {};
  }

  function noteOf(n: model.Note, beat: model.Beat, strings: number): GpNote {
    const drum = n.isPercussion;
    const stringed = n.isStringed && !drum;
    const harmonic = HARMONICS.get(n.harmonicType);
    const slideOut = SLIDE_OUT.get(n.slideOutType);
    // 붙임줄로 이은 음의 "올린 채 머물기"는 앞 음 벤딩이 이어지는 것이라 새 벤딩이 아니다
    const bend = n.hasBend && !(n.isTieDestination && n.bendType === m.BendType.Hold) ? n.bendPoints!.map((p) => ({ at: p.offset / m.BendPoint.MaxPosition, semitones: p.value / 2 })) : [];
    return {
      // alphaTab의 1번 줄은 가장 낮은 줄이다
      ...(stringed ? { string: strings - n.string + 1, fret: n.fret } : {}),
      pitch: n.realValueWithoutHarmonic,
      ...strokeOf(n, drum),
      ...(n.isTieDestination ? { tie: true } : {}),
      ...(n.isDead || beat.deadSlapped ? { dead: true } : {}),
      ...(n.isLetRing || beat.isLetRing ? { letRing: true } : {}),
      ...(n.isGhost ? { ghost: true } : {}),
      ...(n.accentuated === m.AccentuationType.Heavy ? { accent: "heavy" as const } : n.accentuated === m.AccentuationType.Normal ? { accent: "normal" as const } : {}),
      ...(n.isStaccato ? { staccato: true } : {}),
      ...(n.isPalmMute ? { palmMute: true } : {}),
      ...(bend.some((p) => p.semitones !== 0) ? { bend } : {}),
      ...(n.slideInType === m.SlideInType.IntoFromBelow ? { slideIn: "below" as const } : n.slideInType === m.SlideInType.IntoFromAbove ? { slideIn: "above" as const } : {}),
      ...(slideOut ? { slideOut } : {}),
      ...(n.isHammerPullOrigin && n.hammerPullDestination ? { hammer: true } : {}),
      ...(harmonic ? { harmonic: { type: harmonic, pitch: n.realValue } } : {}),
      ...(n.vibrato !== m.VibratoType.None ? { vibrato: true } : {}),
      ...(n.isTrill ? { trill: { pitch: n.trillValue - n.beat.voice.bar.staff.transpositionPitch, length: n.trillSpeed } } : {}),
    };
  }

  function beatOf(b: model.Beat, strings: number): GpBeat {
    const effects = new Set<GpBeatEffect>();
    if (b.vibrato !== m.VibratoType.None) effects.add("vibrato");
    if (b.hasWhammyBar) effects.add("whammy");
    if (b.tap || b.notes.some((n) => n.isLeftHandTapped)) effects.add("tap");
    if (b.slap || b.deadSlapped) effects.add("slap");
    if (b.pop) effects.add("pop");
    if (b.wahPedal !== m.WahPedal.None) effects.add("wah");
    if (b.fade !== m.FadeType.None) effects.add("fade");
    if (b.pickStroke !== m.PickStroke.None) effects.add("pick");
    if (b.brushType !== m.BrushType.None || b.hasRasgueado) effects.add("strum");
    if (b.notes.some((n) => n.ornament !== m.NoteOrnament.None)) effects.add("ornament");
    // 점점 세게·여리게는 걸친 박마다 적혀 있다. 시작하는 박에서만 센다
    if (b.crescendo !== m.CrescendoType.None && b.previousBeat?.crescendo !== b.crescendo) effects.add("crescendo");
    const dynamic = DYNAMICS.get(b.dynamics);
    const grace = b.graceType === m.GraceType.None ? undefined : b.graceType === m.GraceType.BendGrace ? "bend" : b.graceType === m.GraceType.OnBeat ? "on" : "before";
    return {
      dur: durationOf(b),
      notes: b.isRest ? [] : b.notes.map((n) => noteOf(n, b, strings)),
      ...(grace ? { grace } : {}),
      ...(dynamic ? { dynamic } : {}),
      ...(b.isTremolo && b.tremoloSpeed ? { tremolo: b.tremoloSpeed } : {}),
      ...(effects.size > 0 ? { effects: [...effects] } : {}),
    };
  }

  /** 앞 마디와 같다는 표(％)가 있는 마디는 비어 있다: 그 음이 적힌 마디 번호로 */
  function contentBar(staff: model.Staff, i: number): number {
    const mark = staff.bars[i]?.simileMark ?? m.SimileMark.None;
    const back = mark === m.SimileMark.None ? 0 : mark === m.SimileMark.Simple ? 1 : 2;
    return back === 0 || i - back < 0 ? i : contentBar(staff, i - back);
  }

  const bars = score.masterBars.map((b): GpBar => {
    const directions = [...(b.directions ?? [])].map((d) => DIRECTIONS.get(d)).filter((d): d is GpDirection => d !== undefined);
    const section = b.section ? text(b.section.text || b.section.marker) : "";
    return {
      beats: b.timeSignatureNumerator,
      unit: b.timeSignatureDenominator,
      fifths: b.keySignature,
      ...(b.isAnacrusis ? { anacrusis: true } : {}),
      ...(b.isRepeatStart ? { repeatStart: true } : {}),
      ...(b.repeatCount > 1 ? { repeatEnd: b.repeatCount } : {}),
      ...(b.alternateEndings !== 0 ? { endings: b.alternateEndings } : {}),
      ...(directions.length > 0 ? { directions } : {}),
      ...(section ? { section } : {}),
      ...(b.tempoAutomations.length > 0 ? { tempos: b.tempoAutomations.map((a) => ({ ratio: a.ratioPosition, bpm: a.value, ...(a.isLinear ? { linear: true } : {}) })) } : {}),
      ...(b.tripletFeel !== m.TripletFeel.NoTripletFeel ? { swing: true } : {}),
    };
  });

  const tracks = score.tracks.flatMap((t) =>
    // 연주하지 않는 보표(화음 기호만 적는 것 등)는 뺀다
    t.staves.filter((s) => s.role === m.StaffRole.Regular).map((s): GpTrack => {
      const strings = s.isPercussion ? [] : s.tuning.map((p) => p - s.transpositionPitch);
      const content = new Map<number, readonly (readonly GpBeat[])[]>();
      return {
        group: `${t.index}`,
        name: text(t.name),
        program: t.playbackInfo.program,
        drum: s.isPercussion,
        strings,
        capo: s.capo,
        bars: s.bars.map((_, i) => {
          const from = contentBar(s, i);
          let voices = content.get(from);
          if (!voices) content.set(from, (voices = s.bars[from]!.voices.filter((v) => !v.isEmpty).map((v) => v.beats.map((b) => beatOf(b, s.tuning.length)))));
          return voices;
        }),
      };
    }),
  );
  return { format, title: text(score.title), bars, tracks };
}
