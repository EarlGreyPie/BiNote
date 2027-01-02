<script lang="ts">
  import { cmp, DRUM_KIT, instrumentsOf, shortestLength, type GameProfile, type LossItem, type Marker, type Song } from "@mmlce/core";
  import {
    allocateByLoss,
    allocateChords,
    beatGridByDefault,
    meterChanges,
    GRID_CHOICES,
    instrumentRef,
    lossCurves,
    midiToSong,
    readMusicXml,
    shortGaps,
    suggestDrops,
    suggestionIn,
    suggestPlan,
    type CompressPreset,
    GP_CONVERTS,
    type GpConvert,
    type GpReport,
    type ImportPlan,
    type ImportResult,
    type LossCurve,
    type MidiAnalysis,
    type MusicXmlReport,
    type PedalMode,
    type ScoreMark,
    type SlurMode,
  } from "@mmlce/midi";
  import type { MessageKey } from "@mmlce/i18n";
  import { measureTracks, widestLimit } from "@mmlce/mml";
  import DialogFrame from "./DialogFrame.svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import { gameChoiceOn, labs } from "./labs.svelte";
  import GameTag from "./GameTag.svelte";
  import { chordPrefs, setMidiMerge } from "./chordPrefs.svelte";
  import LossList from "./LossList.svelte";
  import { clipOffsetMs, clipSeconds } from "./bsClipFit";
  import { signedMs } from "./referenceSaved";
  import type { ScriptorNotice } from "./basicScriptor";
  import ScriptorNotices from "./ScriptorNotices.svelte";
  import { cropToSpan, type LoopSpan } from "./loopTranscribe";
  import GpNotes from "./GpNotes.svelte";
  import GpTechniques from "./GpTechniques.svelte";
  import { slotNames, withNames } from "./importNames";
  import { gpCounts, gpMarkMemos, keptFrets, mixedTuning, tuningText } from "./gpImport";

  interface Props {
    analysis: MidiAnalysis;
    name: string;
    /** MusicXML에서 읽은 파트면 그 보고 (칸 맞추기 대신 적힌 길이 그대로, 화음 감쇠를 고를 수 있다) */
    musicXml?: MusicXmlReport | undefined;
    /** MusicXML 글. 스타카토·악센트 스위치를 끄고 켤 때 다시 읽는다 */
    musicXmlSource?: string | undefined;
    /** 기타 프로 파일에서 읽었으면 그 보고 (MusicXML처럼 적힌 길이 그대로, 실험실 gpImport) */
    gp?: GpReport | undefined;
    profile: GameProfile;
    /** 실험실을 켰는지: 템포 받는 방식·격자 "박마다 고르기"를 보인다 (beatGrid). 끄면 창과 결과가 전과 같다 */
    labsOn?: boolean;
    /** Basic Scriptor로 바로 받아 적은 결과면 그 작업이 남긴 알림 */
    notices?: readonly ScriptorNotice[] | undefined;
    /** 원곡의 한 구간만 받아 적은 결과면 그 구간과 표시. 새 곡으로 열지 않고 그 구간 안 음만 onimport로 넘긴다 */
    insert?: (LoopSpan & { readonly label: string; readonly ringing: number }) | undefined;
    /** extra: 가져온 뒤 자리로 갈 수 있게 보일 목록 (허용 오차를 넘은 템포 자리, 박자가 바뀌는 마디) */
    /** done: 가져온 뒤 한 줄로 알릴 글 (기타 프로) */
    onimport: (song: Song, extra?: readonly LossItem[], done?: string) => void;
    onclose: () => void;
  }

  let { analysis: given, name, musicXml, musicXmlSource, gp, profile, labsOn = false, notices = [], insert, onimport, onclose }: Props = $props();

  /** 적힌 길이를 그대로 쓰는 악보인지 (MusicXML·기타 프로). 격자, 짧은 틈, 겹친 음 정리가 뜻이 없다 */
  // svelte-ignore state_referenced_locally
  const exact = !!musicXml || !!gp;

  /** MusicXML 스타카토·악센트를 길이·세기로 굽기 (결정 6.5, 기본 켬) */
  let articulations = $state(true);
  // 스위치를 끄면 적힌 길이·세기로 다시 읽는다 (파트 id는 같아서 배정은 그대로 쓴다)
  const analysis = $derived(
    !articulations && musicXmlSource !== undefined ? readMusicXml(musicXmlSource, { articulations: false, shortest: shortestLength(profile.length) }).analysis : given,
  );

  interface PlayerRow {
    key: string;
    name: string;
    canonical: string;
    chords: number;
    preset: CompressPreset;
    dropFirst: "both" | "right" | "left";
    /** 빼지 않을 파트 id ("" = 없음) */
    protect: string;
    /** 새 방식: 곡 전체 화음을 나눌 때 0화음까지 줄여도(악기를 빼도) 된다 */
    droppable: boolean;
    /** 타악기 파트를 받으려고 만든 연주자인지 (기타 프로는 드럼 트랙을 가져올 때만 보인다) */
    drum: boolean;
  }

  /** 드럼 파트를 치는 악기. 드럼은 드럼이 있는 게임(PC) 곡에서만 고를 수 있다 */
  const DRUMS = new Set(["bass-drum", "cymbal", "snare-drum", DRUM_KIT]);
  const BUDGETS = [3, 6, 12, 18, 24];
  const PRESETS: CompressPreset[] = ["outer", "top", "bottom", "strong", "long"];
  /** 새 방식(실험실 midiBudget)에서만 고르는 빼는 순서 */
  const FRESH_PRESETS: CompressPreset[] = ["score", ...PRESETS, "doubled"];
  const defaultPreset = (kind: "fresh" | "classic"): CompressPreset => (kind === "fresh" ? "score" : "outer");
  const PRESET_HELP: Partial<Record<CompressPreset, MessageKey>> = { score: "ui.midiPresetScoreHelp", doubled: "ui.midiPresetDoubledHelp" };

  let dialog: HTMLDialogElement;
  /**
   * 곡 전체 화음 나누는 법 (실험실 midiBudget). fresh = 새 방식: 같은 악기는 한 연주자로, 새 음 먼저, 덜 빠지는 쪽에 한 칸씩.
   * classic = 예전 방식 (1.1.0-beta.11까지와 음 하나까지 같다). 실험실을 끄면 늘 예전 방식이고 고르는 칸도 없다
   */
  type Way = "fresh" | "classic";
  // 창을 연 뒤에는 실험실 스위치를 따라 바꾸지 않는다 (창이 떠 있는 동안 설정을 열 수 없다)
  const lab = labs.on;
  /** 모바일 게임에 없는 스네어·하이햇도 PC 곡이면 드럼으로 들어간다 (PC 게임을 고를 수 있을 때만 알린다) */
  const pcDrumHint = $derived(!insert && gameChoiceOn() && !instrumentsOf(profile).some((i) => i.id === DRUM_KIT));
  let way = $state<Way>(lab ? "fresh" : "classic");
  /** 같은 악기로 가는 여러 파트에 겹친 같은 음은 하나만 (새 방식). Basic Scriptor가 스템마다 받아 적은 파일만 처음부터 켠다: 보통 MIDI에서는 일부러 겹친 음일 수 있다 */
  // svelte-ignore state_referenced_locally
  let dedupe = $state(!exact && !!analysis.bs);

  // svelte-ignore state_referenced_locally
  const suggested = suggestPlan(analysis, profile);
  const melodic = suggested.players.filter((p) => !DRUMS.has(p.instrument.canonical)).length;
  let budget = $state(melodic > 1 ? 12 : 6);
  /** 연주자 표와 파트 배정. 나누는 법마다 묶는 연주자가 달라 따로 둔다 */
  function rowsOf(kind: Way): { players: PlayerRow[]; assign: Record<string, string> } {
    const from = kind === "fresh" ? suggestPlan(analysis, profile, { mergeSameInstrument: true }) : allocateChords(analysis, suggested, budget, profile);
    return {
      players: from.players.map((p, k) => ({
        key: `k${k}`,
        name: DRUMS.has(p.instrument.canonical) ? instrumentName(p.instrument.canonical) : p.name,
        canonical: p.instrument.canonical,
        chords: p.chords,
        preset: defaultPreset(kind),
        dropFirst: "both",
        protect: "",
        droppable: false,
        drum: DRUMS.has(p.instrument.canonical),
      })),
      assign: Object.fromEntries(analysis.parts.map((part) => [part.id, part.drum ? (gp ? "" : "drums") : `k${from.players.findIndex((p) => p.parts.includes(part.id))}`])),
    };
  }
  // svelte-ignore state_referenced_locally
  const initial = rowsOf(way);
  let players = $state<PlayerRow[]>(initial.players);
  /** 파트 → 연주자 key ("" = 빼기). 드럼 파트는 "drums"면 타악기 연주자 모두에게 */
  let assign = $state<Record<string, string>>(initial.assign);
  /** Basic Scriptor 마디별 템포 파일(kind=variable, bars=beats)은 실험실이 켜져 있으면 박마다 고르기·오차 묶기로 연다 */
  // svelte-ignore state_referenced_locally
  const bsVariable = labsOn && !exact && !analysis.keepTiming && beatGridByDefault(analysis.bs);
  let grid = $state<number | "auto" | "beat">(bsVariable ? "beat" : "auto");
  /**
   * 템포 받는 방식 (실험실 beatGrid). 받은 템포에 소수가 있을 때만 보인다. Basic Scriptor 파일은 음 시각이 원곡 그대로라
   * 템포가 하나뿐이어도 오차 묶기로 연다 (155.3을 155로만 받으면 곡 끝이 0.4초쯤 밀린다)
   */
  // svelte-ignore state_referenced_locally
  let tempoMode = $state<"fit" | "round">(analysis.bs ? "fit" : "round");
  const TOLERANCES = [20, 30, 50];
  let toleranceMs = $state(30);
  const decimalTempo = $derived(labsOn && !exact && !analysis.keepTiming && analysis.tempo.some((e) => !Number.isInteger(e.bpm)));
  const beatMode = $derived(labsOn && grid === "beat");
  let triplets = $state(true);
  let straighten = $state(false);
  let fill = $state(true);
  /** 짧은 틈 이어 붙이기 (1.1.5-beta.1, 기본 끔). 틈이 많은 MIDI에서만 묻는다. MusicXML은 적힌 길이 그대로 가져온다 */
  let join = $state(false);
  /** 서스테인 페달: 기본은 1.1.0-beta.8까지와 같은 끝까지 살리기 (결정 6.2: 꼬리부터 줄이기와 들어 보고 정한다) */
  let pedal = $state<PedalMode>("keep");
  /** 페달로 늘어난 음이 있는 파일에서만 페달 칸을 보인다 */
  const hasPedal = $derived(analysis.parts.some((p) => p.notes.some((n) => n.hand)));
  /** MIDI 채널 볼륨·익스프레션을 세기에 곱하기 (결정 6.3, 기본 켬). 그런 값이 있는 파일에서만 보인다 */
  let controllers = $state(true);
  const hasControllers = $derived(analysis.parts.some((p) => p.notes.some((n) => n.gain !== undefined)));
  /** MusicXML 이음줄 (1.1.5): 그대로(기본) / 틈 없이 잇기 / &로 잇기. 이음줄이 있는 파일에서만 보인다 */
  let slurs = $state<SlurMode>("keep");
  /** MusicXML 꾸밈음을 짧은 음으로 넣기 (1.1.5, 기본 끔) */
  let graces = $state(false);
  /** 가져오지 못한 기호를 그 자리에 작업 메모로 남기기 (1.1.5, 기본 끔) */
  let memos = $state(false);
  /** 굽지 않고 남은 기호: 넣은 꾸밈음은 뺀다. 넣다 만 묶음(화음 꾸밈음의 한 줄 등)은 남은 것으로 본다 */
  const leftMarks = $derived.by((): readonly ScoreMark[] => {
    const placed = preview?.result.graces;
    const all = musicXml?.marks ?? [];
    return placed ? all.filter((m) => !m.graces || m.graces.length === 0 || m.graces.some((id) => !placed.has(id))) : all;
  });
  /** 반영하면 CC7·CC11은 손실 목록에서 뺀다. MusicXML은 이은 이음줄과 넣은 꾸밈음을 뺀다 */
  const losses = $derived.by(() => {
    const list = controllers ? analysis.losses?.filter((l) => l.kind !== "midi-volume" && l.kind !== "midi-expression") : analysis.losses;
    if (!musicXml || !list) return list;
    return list.flatMap((l): LossItem[] => {
      if (l.kind === "xml-slur" && slurs !== "keep") return [];
      if (l.kind !== "xml-grace" || !graces) return [l];
      const left = leftMarks.filter((m) => m.kind === "xml-grace");
      return left.length > 0 ? [{ kind: "xml-grace-left", count: left.length, at: left.map((m) => m.at).filter((at, i, a) => i === 0 || cmp(at, a[i - 1]!) !== 0) }] : [];
    });
  });
  // BiNote가 내보낸 MusicXML은 v가 이미 감쇠된 값이라 처음부터 끈다
  // svelte-ignore state_referenced_locally
  let attenuate = $state(!musicXml?.fromBiNote);

  $effect(() => {
    dialog.showModal();
  });
  // 셋잇단을 끄면 곧게 맞추기도 푼다 (셋잇단 박이 없으니 할 일이 없다)
  $effect(() => {
    if (!triplets) straighten = false;
  });

  function validChords(n: unknown, least = 1): number {
    return typeof n === "number" && Number.isFinite(n) ? Math.min(profile.maxChordsPerPlayer * 2, Math.max(least, Math.floor(n))) : 1;
  }
  /** 이 연주자의 화음 수. 새 방식에서 "빼도 됨"이면 0(뺌)도 된다 */
  const chordsOf = (p: PlayerRow) => validChords(p.chords, way === "fresh" && p.droppable ? 0 : 1);

  /** 옮기지 않기로 고른 기타 프로 주법 (처음에는 옮길 수 있는 것을 모두 옮긴다) */
  let techniquesOff = $state.raw<readonly GpConvert[]>([]);
  /** 이름은 읽지 않고 자리표로 둔다: 여기서 읽으면 이름을 한 글자 칠 때마다 곡을 다시 만든다. 이름은 finish에서 넣는다 */
  function plan(): ImportPlan {
    return {
      players: slotNames(players.map((p) => ({
        instrument: instrumentRef(p.canonical),
        parts: analysis.parts
          .filter((part) => (part.drum ? DRUMS.has(p.canonical) && assign[part.id] === "drums" : assign[part.id] === p.key))
          .map((part) => part.id),
        // 입력 중 빈 칸·0은 1로 본다 (미리보기가 깨지지 않게)
        chords: chordsOf(p),
        ...(way === "fresh" && p.droppable ? { droppable: true } : {}),
        preset: p.preset,
        dropFirst: p.dropFirst,
        ...(p.protect ? { protect: [p.protect] } : {}),
      }))),
      quantize: exact ? { exact: true } : beatMode ? { grid: "beat" } : { grid: grid === "beat" ? "auto" : grid, triplets, straighten: triplets && straighten },
      ...(decimalTempo ? { tempoFit: { mode: tempoMode, toleranceMs } } : {}),
      ...(labsOn ? { dropBsStatus: true, keepPlayed: true, keepHeard: true } : {}),
      fill,
      merge: chordPrefs.merge,
      pedal,
      controllers,
      ...(musicXml ? { attenuate, slurs, graces } : gp ? { attenuate, techniques: GP_CONVERTS.filter((k) => !techniquesOff.includes(k)) } : {}),
      ...(way === "fresh" ? { order: "fresh" as const, dedupeAcrossParts: dedupe && !exact } : {}),
    };
  }

  /** 곡 전체 예산으로 연주자마다 화음 수를 다시 나눈다 */
  function rebalance() {
    const next = way === "fresh" ? allocateByLoss(analysis, plan(), budget, profile, curvesOf).plan : allocateChords(analysis, plan(), budget, profile);
    players = players.map((p, k) => ({ ...p, chords: next.players[k]!.chords }));
  }

  /** 다른 방식을 골랐을 때 돌아올 수 있게 지금 표를 둔다 (고친 이름·악기·배정이 사라지지 않게) */
  const kept: Partial<Record<Way, { players: PlayerRow[]; assign: Record<string, string> }>> = {};
  function setWay(next: Way) {
    if (next === way) return;
    kept[way] = { players: $state.snapshot(players), assign: $state.snapshot(assign) };
    const rows = kept[next] ?? rowsOf(next);
    way = next;
    players = rows.players;
    assign = rows.assign;
    rebalance();
  }

  /** 잰 손실 곡선 몇 벌 (새 방식). 화음 수나 예산만 바꿀 때 다시 재지 않는다 */
  const measured: { readonly analysis: MidiAnalysis; readonly key: string; readonly curves: readonly LossCurve[] }[] = [];
  /** 손실 곡선에 드는 것만 남긴 계획: 화음 수는 뺐는지(0)만 본다 (빠진 악기는 겹친 음과 음 점수에 들지 않는다) */
  function curveKey(p: ImportPlan): string {
    const players = p.players.map((x) => ({ ...x, name: "", droppable: undefined, chords: Math.min(1, x.chords) }));
    return JSON.stringify({ ...p, fill: undefined, merge: undefined, attenuate: undefined, slurs: undefined, graces: undefined, techniques: undefined, players });
  }
  function curvesOf(p: ImportPlan): readonly LossCurve[] {
    const key = curveKey(p);
    const seen = measured.find((m) => m.analysis === analysis && m.key === key);
    if (seen) return seen.curves;
    const curves = lossCurves(analysis, p, profile);
    measured.unshift({ analysis, key, curves });
    measured.length = Math.min(measured.length, 4);
    return curves;
  }

  // 처음 화음 수는 곡 전체 예산을 나눈 값 (예전 방식은 rowsOf에서 이미 나눴다)
  // svelte-ignore state_referenced_locally
  if (way === "fresh" || gp) rebalance();

  /** 지금 계획의 손실 곡선 (새 방식). 재다 실패하면(아주 큰 곡에서 메모리 등) 창은 그대로 두고 미리보기가 실패를 알린다 */
  const curves = $derived.by(() => {
    if (way !== "fresh") return undefined;
    try {
      return curvesOf(plan());
    } catch (e) {
      console.error(e);
      return undefined;
    }
  });

  /** 빼도 괜찮은 악기, 중요도가 낮은 순 (새 방식). 알려 주기만 하고, 빼는 것은 사용자가 누른다 */
  const suggestions = $derived.by(() => {
    const at = curves;
    if (!at) return [];
    return suggestDrops(at, players, players.map(chordsOf), budget).map((s) => ({ ...s, row: players[s.player]!, notes: at[s.player]!.notes }));
  });
  function setDedupe(on: boolean) {
    dedupe = on;
    rebalance();
  }
  function setDroppable(key: string, on: boolean) {
    players = players.map((p) => (p.key === key ? { ...p, droppable: on } : p));
    rebalance();
  }

  function addPlayer() {
    players = [...players, { key: `k${Date.now()}`, name: t("ui.midiNewPlayer", { n: players.length + 1 }), canonical: "piano", chords: 3, preset: defaultPreset(way), dropFirst: "both", protect: "", droppable: false, drum: false }];
  }

  const total = $derived(
    players
      .filter((p, k) => {
        // 이 연주자가 칠 음이 없으면(맞는 타악기 소리가 없는 드럼 등) 화음 자리를 쓰지 않는다
        if (curves) return curves[k]!.notes > 0;
        return analysis.parts.some((part) => (part.drum ? DRUMS.has(p.canonical) && assign[part.id] === "drums" : assign[part.id] === p.key));
      })
      .reduce((s, p) => s + chordsOf(p), 0),
  );

  // 미리보기: 설정이 바뀔 때마다 다시 만든다
  // 만들다 실패하면(아주 큰 곡에서 메모리 등) 창을 깨뜨리지 않고 알린다
  const preview = $derived.by((): { result: ImportResult; gaps: number; maxChars: number; over: boolean } | undefined => {
    const p = plan();
    if (p.players.every((x) => x.parts.length === 0)) return undefined;
    try {
      const whole = midiToSong(analysis, p, profile, musicXml?.title || gp?.title || name);
      // 한 구간만 받아 적었으면 틈을 세기 전에 구간 안으로 자른다: 구간 밖 틈을 세거나 끝 음을 구간 밖으로 늘이지 않게
      const built = insert ? { ...whole, song: cropToSpan(whole.song, insert, profile) } : whole;
      const short = exact ? undefined : shortGaps(built.song, profile);
      const gaps = short?.many ? short.count : 0;
      const result = join && gaps > 0 ? { ...built, song: short!.joined } : built;
      // 게임에 넣는 글(내보내기와 같은 글)로 트랙마다 그 자리 한도와 견준다
      const measured = [...measureTracks(result.song, profile).values()];
      const maxChars = Math.max(0, ...measured.map((m) => m.chars));
      const over = measured.some((m) => m.chars > m.limit);
      return { result, gaps, maxChars, over };
    } catch (e) {
      console.error(e);
      return undefined;
    }
  });
  /** 구간 안에 남은 음이 없으면 넣을 것이 없다 */
  const nothing = $derived(!!insert && !!preview && preview.result.song.tracks.length === 0);
  const previewFailed = $derived(!preview && !plan().players.every((x) => x.parts.length === 0));

  /** 곡 전체에서 제자리에 치지 못하는 음 수 (연주자마다의 빠지는 음을 더한 것) */
  const lostTotal = $derived(preview?.result.compressed.reduce((s, c) => ({ lost: s.lost + c.lost, notes: s.notes + c.notes }), { lost: 0, notes: 0 }));
  const percent = (part: number, whole: number) => (whole > 0 ? ((100 * part) / whole).toFixed(1) : "0.0");

  const partsOf = (key: string) => analysis.parts.filter((part) => !part.drum && assign[part.id] === key);
  const pitch = (p: number) => `${["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][p % 12]}${Math.floor(p / 12) - 1}`;

  /** 박마다 고르기 결과 줄의 칸 이름 (4분음표 박 기준 이름) */
  const BEAT_COUNT_KEYS = [
    [2, "ui.midiBeatCount2"],
    [3, "ui.midiBeatCount3"],
    [4, "ui.midiBeatCount4"],
    [6, "ui.midiBeatCount6"],
    [8, "ui.midiBeatCount8"],
  ] as const;

  /** 남은 기호를 자리마다 작업 메모 하나로. 같은 자리의 기호는 쉼표로 잇고 같은 이름은 한 번만 */
  function memosOf(marks: readonly ScoreMark[]): Marker[] {
    const spots: { at: Marker["at"]; names: string[] }[] = [];
    for (const m of marks) {
      const name = t(`ui.scoreMark.${m.ornament ?? m.kind}` as MessageKey);
      const last = spots.at(-1);
      if (!last || cmp(last.at, m.at) !== 0) spots.push({ at: m.at, names: [name] });
      else if (!last.names.includes(name)) last.names.push(name);
    }
    return spots.map((s, i) => ({ id: `mark${i + 1}`, at: s.at, label: s.names.join(", "), kind: "memo" }));
  }

  // ── 기타 프로 ──
  /** 가져오기 칸을 끄기 전의 연주자 (다시 켜면 그 연주자로) */
  const wasTo: Record<string, string> = {};
  function setTake(part: MidiAnalysis["parts"][number], on: boolean) {
    if (!on) wasTo[part.id] = assign[part.id]!;
    const back = [wasTo[part.id], initial.assign[part.id]].find((key) => key && players.some((p) => p.key === key));
    assign[part.id] = !on ? "" : part.drum ? "drums" : (back ?? players.find((p) => !DRUMS.has(p.canonical))?.key ?? "");
    // 드럼은 처음에 꺼져 있어 화음 자리를 받지 못했다
    if (part.drum) rebalance();
  }
  const drumsOn = $derived(analysis.parts.some((part) => part.drum && assign[part.id] === "drums"));
  const shownPlayers = $derived(players.map((p, k) => ({ p, k })).filter(({ p }) => !gp || !p.drum || drumsOn));
  /** 가져오는 트랙에 적힌 것만 (뺀 트랙의 주법은 세지 않는다) */
  const gpMarks = $derived((gp?.marks ?? []).filter((m) => assign[m.part]));
  const gpAll = $derived(gpCounts(gpMarks));
  /** 옮기고 남은 주법 (옮기지 않기로 했거나, 옮길 수 없거나, 음이 빠졌거나) */
  const gpLeftMarks = $derived(gpMarks.filter((m) => !preview?.result.techniques?.placed.has(m.id)));
  const gpLeft = $derived(gpCounts(gpLeftMarks));
  const gpMixed = $derived(!!gp && mixedTuning(analysis.parts, assign));
  const gpFrets = $derived(gp && preview ? keptFrets(preview.result.song) : 0);

  function finish() {
    if (!preview) return;
    const made = withNames(preview.result.song, players.map((p) => p.name));
    const notes = !memos ? [] : gp ? gpMarkMemos(gpLeftMarks, analysis.parts, t) : memosOf(leftMarks);
    const song = notes.length > 0 ? { ...made, markers: [...made.markers, ...notes] } : made;
    // 가져온 뒤 손볼 자리: 허용 오차를 넘은 템포 자리, 박마다 고르기면 박자가 바뀌는 마디
    const extra: LossItem[] = [];
    if (preview.result.tempoFit && preview.result.tempoFit.over.count > 0) extra.push(preview.result.tempoFit.over);
    if (preview.result.beatGrid) {
      const changes = meterChanges(song);
      if (changes.count > 0) extra.push(changes);
    }
    // MusicXML 작곡자는 곡 정보로 (내보내기의 creator와 짝)
    onimport(musicXml?.composer ? { ...song, meta: { ...song.meta, author: musicXml.composer } } : song, extra, gp && t("ui.gpDone", { tracks: song.tracks.length, left: gpLeft.total }));
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
<DialogFrame>
{#snippet head()}
  <header>
    <h2>{t(gp ? "ui.gpImport" : musicXml ? "ui.musicXmlImport" : "ui.midiImport")}</h2>
    {#if gameChoiceOn()}<GameTag profileId={profile.id} />{/if}
    <span class="muted">{name}{gp ? ` · ${gp.format}` : ""}</span>
    <span class="spacer"></span>
    <button class="small" onclick={() => dialog.close()}>{t("ui.close")}</button>
  </header>
{/snippet}
  <p class="muted">{t(gp ? "ui.gpHelp" : musicXml ? "ui.musicXmlHelp" : "ui.midiHelp")}</p>
  {#if insert}
    <p class="muted" data-testid="midi-insert">{t("ui.midiInsertHelp", { range: insert.label })}{#if insert.ringing > 0}{" "}{t("ui.midiInsertRinging", { count: insert.ringing })}{/if}</p>
  {/if}
  {#if notices.length > 0}<ScriptorNotices {notices} />{/if}
  {#if analysis.clip}
    <!-- BS가 원본의 한 구간만 받아 적은 파일: 가져오면 원곡 어긋남을 그 구간 시작에 맞춘다 -->
    <p class="muted" data-testid="midi-clip">{t("ui.midiClip", { src: analysis.clip.src, start: clipSeconds(analysis.clip.start), end: clipSeconds(analysis.clip.end), ms: signedMs(clipOffsetMs(analysis.clip)) })}</p>
  {/if}

  <section class="row">
    <label>
      {t("ui.midiBudget")}
      <select bind:value={budget} onchange={rebalance}>
        {#each BUDGETS as b (b)}<option value={b}>{b}</option>{/each}
      </select>
    </label>
    <span class={total > budget ? "warn" : "muted"}>{t("ui.midiTotal", { count: total })}</span>
    {#if lab}
      <label title={t("ui.midiWayHelp")}>
        {t("ui.midiWay")}
        <select value={way} onchange={(e) => setWay(e.currentTarget.value as Way)} data-testid="midi-way">
          <option value="fresh">{t("ui.midiWayFresh")}</option>
          <option value="classic">{t("ui.midiWayClassic")}</option>
        </select>
      </label>
      {#if way === "fresh" && !exact}
        <label title={t("ui.midiDedupeHelp")}><input type="checkbox" checked={dedupe} onchange={(e) => setDedupe(e.currentTarget.checked)} data-testid="midi-dedupe" /> {t("ui.midiDedupe")}</label>
      {/if}
      {#if lostTotal}<span class="muted" data-testid="midi-lost">{t("ui.midiLostTotal", { ...lostTotal, percent: percent(lostTotal.lost, lostTotal.notes) })}</span>{/if}
    {/if}
    {#if musicXml}
      <label title={t("ui.musicXmlAttenuateHelp")}><input type="checkbox" bind:checked={attenuate} /> {t("ui.musicXmlAttenuate")}</label>
      {#if musicXmlSource !== undefined && (musicXml?.articulated ?? 0) > 0}
        <label title={t("ui.musicXmlArticulationsHelp")}><input type="checkbox" bind:checked={articulations} /> {t("ui.musicXmlArticulations")}</label>
      {/if}
      {#if (musicXml?.slurs ?? 0) > 0}
        <label title={t("ui.musicXmlSlursHelp")}>
          {t("ui.musicXmlSlurs")}
          <select bind:value={slurs} data-testid="xml-slurs">
            <option value="keep">{t("ui.musicXmlSlursKeep")}</option>
            <option value="join">{t("ui.musicXmlSlursJoin")}</option>
            <option value="tie">{t("ui.musicXmlSlursTie")}</option>
          </select>
        </label>
      {/if}
      {#if (musicXml?.grace ?? 0) > 0}
        <label title={t("ui.musicXmlGracesHelp")}><input type="checkbox" bind:checked={graces} data-testid="xml-graces" /> {t("ui.musicXmlGraces")}</label>
      {/if}
      {#if (musicXml?.marks.length ?? 0) > 0}
        <label title={t("ui.musicXmlMemosHelp")}><input type="checkbox" bind:checked={memos} disabled={leftMarks.length === 0} data-testid="xml-memos" /> {t("ui.musicXmlMemos")}</label>
      {/if}
    {:else if gp}
      <label title={t("ui.musicXmlAttenuateHelp")}><input type="checkbox" bind:checked={attenuate} /> {t("ui.musicXmlAttenuate")}</label>
    {:else}
      <label>
        {t("ui.midiGrid")}
        <select bind:value={grid}>
          <option value="auto">{t("ui.midiGridAuto")}</option>
          {#if labsOn}<option value="beat" title={t("ui.midiGridBeatHelp")}>{t("ui.midiGridBeat")}</option>{/if}
          {#each GRID_CHOICES as g (g)}<option value={g}>{t("ui.midiGridNote", { n: g })}</option>{/each}
        </select>
      </label>
      <!-- 박마다 고르기에서는 셋잇단·곧게 맞추기가 뜻이 없어 흐리게 한다 (박마다 셋잇단을 따로 고른다) -->
      <label><input type="checkbox" bind:checked={triplets} disabled={beatMode} /> {t("ui.midiTriplets")}</label>
      <label title={t("ui.midiStraightenHelp")}><input type="checkbox" bind:checked={straighten} disabled={!triplets || beatMode} /> {t("ui.midiStraighten")}</label>
    {/if}
    {#if hasControllers}
      <label title={t("ui.midiControllersHelp")}><input type="checkbox" bind:checked={controllers} /> {t("ui.midiControllers")}</label>
    {/if}
    {#if hasPedal}
      <!-- 기타 프로의 렛 링은 손을 뗀 뒤 페달로 울리는 것과 같은 계산이다 (적힌 길이 = 손을 뗀 자리) -->
      <label title={t(gp ? "ui.gpLetRingHelp" : "ui.midiImportPedalHelp")}>
        {t(gp ? "ui.gpLetRing" : "ui.midiRecordPedal")}
        <select bind:value={pedal} data-testid="midi-import-pedal">
          <option value="keep">{t(gp ? "ui.gpLetRingKeep" : "ui.midiRecordPedalKeep")}</option>
          <option value="trim">{t(gp ? "ui.gpLetRingTrim" : "ui.midiRecordPedalTrim")}</option>
          <option value="ignore">{t(gp ? "ui.gpLetRingIgnore" : "ui.midiRecordPedalIgnore")}</option>
        </select>
      </label>
    {/if}
    <label title={t("ui.midiFillHelp")}><input type="checkbox" bind:checked={fill} /> {t("ui.midiFill")}</label>
    <label title={t("ui.mergeHelp")}><input type="checkbox" checked={chordPrefs.merge} onchange={(e) => setMidiMerge(e.currentTarget.checked)} /> {t("ui.merge")}</label>
  </section>
  {#if preview && preview.gaps > 0}
    <section class="row" data-testid="midi-short-gaps">
      <span>{t("ui.midiShortGaps", { n: preview.gaps })}</span>
      <label title={t("ui.midiJoinHelp")}><input type="checkbox" bind:checked={join} /> {t("ui.midiJoin")}</label>
      <span class="muted">{t("ui.midiJoinHelp")}</span>
    </section>
  {/if}
  {#if decimalTempo}
    <!-- 실험실 beatGrid: 받은 템포에 소수가 있을 때만. 결과 줄은 고르면 바로 바뀐다 -->
    <section class="row" data-testid="midi-tempo-fit">
      <label title={t("ui.midiTempoModeHelp")}>
        {t("ui.midiTempoMode")}
        <select bind:value={tempoMode} data-testid="midi-tempo-mode">
          <option value="fit">{t("ui.midiTempoFit")}</option>
          <option value="round">{t("ui.midiTempoRound")}</option>
        </select>
      </label>
      {#if tempoMode === "fit"}
        <label>
          {t("ui.midiTempoTolerance")}
          <select bind:value={toleranceMs} data-testid="midi-tempo-tolerance">
            {#each TOLERANCES as ms (ms)}<option value={ms}>{ms} ms</option>{/each}
          </select>
        </label>
      {/if}
      {#if preview?.result.tempoFit}
        {@const fit = preview.result.tempoFit}
        <span class="muted" data-testid="midi-tempo-result">{t("ui.midiTempoResult", { before: fit.before, after: fit.after, ms: Math.round(fit.maxErrorMs) })}</span>
        {#if fit.over.count > 0}<span class="msg-warn">{t("ui.midiTempoOver", { count: fit.over.count })}</span>{/if}
      {/if}
    </section>
  {/if}

  {#if gp}<GpNotes {gp} counts={gpAll} mixed={gpMixed} />{/if}

  <h3>{t(gp ? "ui.gpTracks" : musicXml ? "ui.musicXmlParts" : "ui.midiParts")}</h3>
  {#if losses && losses.length > 0}<div class="muted"><LossList title={t(musicXml ? "ui.lossMusicXmlImport" : "ui.lossMidiImport")} items={losses} timeSig={analysis.timeSig} /></div>{/if}
  <table class="parts" data-guide="midiImport.parts">
    <thead>
      <tr>
        {#if gp}<th>{t("ui.gpTake")}</th>{/if}
        <th>{t(gp ? "ui.gpTrack" : "ui.midiPart")}</th>
        {#if gp}<th>{t("ui.gpTuning")}</th>{/if}
        <th>{t("ui.midiNotes")}</th>
        <th>{t("ui.midiRange")}</th>
        <th>{t("ui.midiPoly")}</th>
        <th>{t("ui.midiTo")}</th>
      </tr>
    </thead>
    <tbody>
      {#each analysis.parts as part (part.id)}
        <tr>
          {#if gp}<td><input type="checkbox" aria-label={t("ui.gpTakeTrack", { name: part.name })} checked={assign[part.id] !== ""} onchange={(e) => setTake(part, e.currentTarget.checked)} /></td>{/if}
          <td class="part">
            {part.name} <span class="muted">{exact ? "" : `ch${part.channel + 1} `}{part.drum ? t("ui.midiDrum") : `#${part.program}`}</span>
            {#if !part.drum && !suggestionIn(profile, part).matched}<span class="warn" title={t("ui.midiNoMatchHelp")}>{t("ui.midiNoMatch")}</span>{/if}
          </td>
          {#if gp}<td class="tuning">{part.tab ? tuningText(part.tab, t) : "—"}</td>{/if}
          <td class="second" data-label={t("ui.midiNotes")}>{part.notes.length}</td>
          <td class="second" data-label={t("ui.midiRange")}>{pitch(part.low)}–{pitch(part.high)}</td>
          <td class="second" data-label={t("ui.midiPoly")}>{part.polyphony}</td>
          <td class="second to">
            <select bind:value={assign[part.id]} aria-label={`${part.name} · ${t("ui.midiTo")}`}>
              <option value="">{t("ui.midiSkip")}</option>
              {#if part.drum}
                <option value="drums">{t("ui.midiToDrums")}</option>
              {:else}
                {#each players.filter((p) => !DRUMS.has(p.canonical)) as p (p.key)}<option value={p.key}>{p.name}</option>{/each}
              {/if}
            </select>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  <h3>{t("ui.midiPlayers")} <button class="small" onclick={addPlayer}>+ {t("ui.midiAddPlayer")}</button></h3>
  <table>
    <thead>
      <tr>
        <th>{t("ui.midiPlayer")}</th>
        <th>{t("ui.pasteInstrument")}</th>
        <th>{t("ui.midiChords")}</th>
        {#if lab}<th title={t("ui.midiLostHelp")}>{t("ui.midiLost")}</th>{/if}
        <th>{t("ui.midiPreset")}</th>
        <th>{t("ui.midiProtect")}</th>
      </tr>
    </thead>
    <tbody>
      {#each shownPlayers as { p, k } (p.key)}
        {@const result = preview?.result.compressed.find((c) => c.plan === k)}
        <tr>
          <td><input class="name" bind:value={p.name} /></td>
          <td>
            <select bind:value={p.canonical}>
              {#each instrumentsOf(profile) as info (info.id)}<option value={info.id}>{instrumentName(info.id)}</option>{/each}
            </select>
          </td>
          <td>
            <input type="number" min={way === "fresh" && p.droppable ? 0 : 1} max={profile.maxChordsPerPlayer * 2} bind:value={p.chords} />
            {#if p.chords > profile.maxChordsPerPlayer}<span class="muted">{t("ui.midiSplitPlayers")}</span>{/if}
            {#if way === "fresh"}
              <label class="droppable" title={t("ui.midiDroppableHelp")}><input type="checkbox" checked={p.droppable} onchange={(e) => setDroppable(p.key, e.currentTarget.checked)} /> {t("ui.midiDroppable")}</label>
            {/if}
          </td>
          {#if lab}
            <td class:warn={!!result && result.player === ""}>
              {#if result}{t("ui.midiLostCount", { count: result.lost, percent: percent(result.lost, result.notes) })}{#if result.player === ""} · {t("ui.midiPlayerOut")}{/if}{/if}
            </td>
          {/if}
          <td>
            {#if DRUMS.has(p.canonical)}
              <span class="muted">—</span>
            {:else}
              <select bind:value={p.preset} aria-label={t("ui.midiPreset")} title={PRESET_HELP[p.preset] && t(PRESET_HELP[p.preset]!)}>
                {#each way === "fresh" ? FRESH_PRESETS : PRESETS as preset (preset)}<option value={preset}>{t(`ui.midiPreset.${preset}` as MessageKey)}</option>{/each}
              </select>
              {#if p.preset === "outer" || p.preset === "doubled"}
                <select bind:value={p.dropFirst} title={t("ui.midiDropFirst")}>
                  <option value="both">{t("ui.midiDropBoth")}</option>
                  <option value="right">{t("ui.midiDropRight")}</option>
                  <option value="left">{t("ui.midiDropLeft")}</option>
                </select>
              {/if}
            {/if}
          </td>
          <td>
            {#if !DRUMS.has(p.canonical)}
              <select bind:value={p.protect}>
                <option value="">{t("ui.midiProtectNone")}</option>
                {#each partsOf(p.key) as part (part.id)}<option value={part.id}>{part.name}{exact ? "" : ` ch${part.channel + 1}`}</option>{/each}
              </select>
            {/if}
            {#if result && result.player !== "" && (result.dropped > 0 || result.filled > 0)}
              <span class="muted">{t("ui.midiDropped", { dropped: result.dropped, filled: result.filled })}</span>
            {/if}
            {#if result && result.tailsTrimmed > 0}
              <span class="muted">{t("ui.midiTailsTrimmed", { count: result.tailsTrimmed })}</span>
            {/if}
            {#if result && result.merged > 0}
              <span class="muted">{t("ui.midiMerged", { count: result.merged })}</span>
            {/if}
            {#if partsOf(p.key).length === 0 && !DRUMS.has(p.canonical)}
              <button class="small" onclick={() => (players = players.filter((_, i) => i !== k))}>{t("ui.remove")}</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  {#if suggestions.length > 0}
    <section class="suggestion" data-testid="midi-suggest">
      <p title={t("ui.midiSuggestHelp")}>{t("ui.midiSuggest")}</p>
      <ul>
        {#each suggestions as s (s.row.key)}
          <li class="row">
            <span>{t("ui.midiSuggestItem", { name: s.row.name, notes: s.notes, share: percent(s.share, 1), regained: s.regained })}</span>
            <button class="small" aria-label={t("ui.midiSuggestDoName", { name: s.row.name })} onclick={() => setDroppable(s.row.key, true)}>{t("ui.midiSuggestDo")}</button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if gp && gpAll.total > 0}<GpTechniques counts={gpAll} left={gpLeft} result={preview?.result.techniques} bind:off={techniquesOff} bind:memos />{/if}

{#snippet note()}
    {#if previewFailed}<span class="msg-error">{t("ui.midiBuildFailed")}</span>{/if}
    {#if preview}
      <span class="muted">
        {#if exact}
          {t("ui.musicXmlSummary", { tracks: preview.result.song.tracks.length })}
        {:else if preview.result.beatGrid}
          {@const counts = preview.result.beatGrid.counts}
          <span data-testid="midi-beat-summary">{t("ui.midiBeatSummary", {
            beats: BEAT_COUNT_KEYS.filter(([n]) => (counts[n] ?? 0) > 0).map(([n, key]) => t(key, { count: counts[n]! })).join(", "),
            ms: Math.round(preview.result.beatGrid.medianMoveMs),
            tracks: preview.result.song.tracks.length,
          })}</span>
          {#if meterChanges(preview.result.song).count > 0}· {t("ui.midiMeterChanges", { count: meterChanges(preview.result.song).count })}{/if}
        {:else}
          {t("ui.midiSummary", { grid: preview.result.grid, triplets: preview.result.tripletBeats, tracks: preview.result.song.tracks.length })}
        {/if}
      </span>
      <!-- 구간만 넣을 때 글자 수는 넣은 뒤의 트랙으로 재야 해서 다음 창(반복 구간에 넣기)이 보인다 -->
      {#if !insert}
        <span class={preview.over ? "warn" : "muted"}>
          {t("ui.midiMaxChars", { count: preview.maxChars, limit: widestLimit(profile) })}
        </span>
      {/if}
      {#if nothing}<span class="msg-warn">{t("ui.transcribeEmptyRange")}</span>{/if}
      {#if preview.result.unmappedDrums > 0}<span class="msg-warn">{t("ui.midiUnmappedDrums", { count: preview.result.unmappedDrums })}{#if pcDrumHint}{" "}{t("ui.midiUnmappedDrumsPc")}{/if}</span>{/if}
      {#if preview.result.doubled}<span class="muted" data-testid="midi-doubled">{t("ui.midiDoubled", { count: preview.result.doubled })}</span>{/if}
      {#if preview.result.merged > 0}<span class="msg-warn">{t("ui.midiCollapsed", { count: preview.result.merged })}</span>{/if}
    {/if}
    {#if musicXml}
      {#if musicXml.pedalNotes > 0}<span class="muted">{t("ui.musicXmlPedal", { count: musicXml.pedalNotes })}</span>{/if}
      {#if musicXml.wedges > 0}<span class="muted">{t("ui.musicXmlWedges", { count: musicXml.wedges })}</span>{/if}
      {#if articulations && musicXml.articulated > 0}<span class="muted">{t("ui.musicXmlArticulated", { count: musicXml.articulated })}</span>{/if}
      {#if preview?.result.slurs}
        {@const s = preview.result.slurs}
        <span class="muted" data-testid="xml-slur-result">{t(slurs === "join" ? "ui.musicXmlSlursJoined" : "ui.musicXmlSlursTied", { count: s.made })}</span>
        {#if s.fading > 0}<span class="msg-warn">{t("ui.musicXmlSlursFading", { count: s.fading })}</span>{/if}
        {#if s.skipped > 0}<span class="muted">{t("ui.musicXmlSlursSkipped", { count: s.skipped })}</span>{/if}
      {/if}
      {#if preview?.result.graces}<span class="muted" data-testid="xml-grace-result">{t("ui.musicXmlGraced", { count: (musicXml?.marks ?? []).filter((m) => m.kind === "xml-grace").length - leftMarks.filter((m) => m.kind === "xml-grace").length })}</span>{/if}
      {#if musicXml.cue > 0}<span class="muted">{t("ui.musicXmlCue", { count: musicXml.cue })}</span>{/if}
      {#if musicXml.repeats > 0}<span class="msg-warn">{t("ui.musicXmlRepeats", { count: musicXml.repeats })}</span>{/if}
      {#if musicXml.silent > 0}<span class="muted">{t("ui.musicXmlSilent", { count: musicXml.silent })}</span>{/if}
      {#if musicXml.microtones > 0}<span class="msg-warn">{t("ui.musicXmlMicrotones", { count: musicXml.microtones })}</span>{/if}
      {#if musicXml.tabStrings > 0}<span class="muted">{t("ui.musicXmlTabs", { count: musicXml.tabStrings })}</span>{/if}
    {/if}
    {#if exact}
      {#if preview?.result.folded}<span class="msg-warn">{t("ui.musicXmlFolded", { count: preview.result.folded })}</span>{/if}
      {#if preview?.result.fitted}<span class="msg-warn">{t("ui.musicXmlFitted", { count: preview.result.fitted })}</span>{/if}
      {#if preview?.result.tempoFixed?.clamped}<span class="msg-warn">{t("ui.musicXmlTempoClamped", { count: preview.result.tempoFixed.clamped, min: profile.tempo.min, max: profile.tempo.max })}</span>{/if}
      {#if preview?.result.tempoFixed?.rounded}<span class="muted">{t("ui.musicXmlTempoRounded", { count: preview.result.tempoFixed.rounded })}</span>{/if}
    {/if}
    {#if gpFrets > 0}<span class="muted" data-testid="gp-frets">{t("ui.gpFrets", { count: gpFrets })}</span>{/if}
{/snippet}
{#snippet foot()}
    <button data-guide="midiImport.import" onclick={finish} disabled={!preview || nothing}>{insert ? t("ui.loopInsertNext") + "…" : t("ui.midiDoImport")}</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    width: min(920px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
  }
  header,
  .row {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
  }
  h3 {
    margin: 12px 0 4px;
    font-size: var(--size-body);
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .spacer {
    flex: 1;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--size-body);
  }
  th {
    text-align: left;
    font-weight: 600;
    padding: 4px 8px 4px 0;
    border-bottom: 1px solid var(--line);
  }
  td {
    padding: 3px 8px 3px 0;
    vertical-align: middle;
  }
  input[type="number"] {
    width: 4em;
  }
  input.name {
    width: 12em;
  }
  .droppable {
    white-space: nowrap;
  }
  .suggestion {
    margin: 8px 0 0;
  }
  .suggestion p {
    margin: 0;
  }
  .suggestion ul {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  .suggestion li + li {
    margin-top: 6px;
  }
  .warn {
    color: var(--danger);
  }
  /* 폰: 파트 표를 파트마다 두 줄로 (이름·튜닝 / 음 수·음역·동시음·연주자). 칸 이름은 값 앞에 붙인다 */
  @media (max-width: 600px) {
    .parts,
    .parts tbody {
      display: block;
    }
    .parts thead {
      display: none;
    }
    .parts tr {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      padding: 6px 0;
      border-bottom: 1px solid var(--line);
    }
    /* 첫 줄과 둘째 줄을 가른다 */
    .parts tr::after {
      content: "";
      flex-basis: 100%;
      order: 1;
    }
    .parts td {
      padding: 0;
    }
    .parts .second {
      order: 2;
    }
    .parts .second[data-label]::before {
      content: attr(data-label) " ";
      color: var(--muted);
    }
    .parts .to {
      margin-left: auto;
    }
  }
</style>
