/**
 * 원곡 다듬기 창이 닫혀도 남겨 두는 것 (같은 세션에서 다시 열면 그대로, 새로 고침하거나 곡을 바꾸면 사라진다).
 * 푼 소리는 여기에 두지 않는다 (창이 한 번에 하나만 들고 닫을 때 버린다). 원본마다 파일과 파형 요약만 든다
 */
import { addSource, cutId, sameFile, sourceToBaked, type CutPlan, type CutSource, EMPTY_PLAN } from "./referenceCut";
import type { Peaks } from "./waveform";

export class CutSession {
  plan = $state.raw<CutPlan>(EMPTY_PLAN);
  /** 원본 id → 파일 (다시 연 목록의 원본은 다시 고르기 전까지 없다) */
  files = $state.raw<ReadonlyMap<string, File>>(new Map());
  /** 원본 id → 파형 요약 */
  peaks = $state.raw<ReadonlyMap<string, Peaks>>(new Map());
  /** 구울 이름 (확장자 없이) */
  name = $state("");
  /** 크게 보는 줄 id */
  selected = $state<string | undefined>(undefined);
  /** 이 목록이 맞춰진 원곡 이름 (지금 원곡이 바뀌면 새 목록을 만든다) */
  refName: string | undefined;
  /** 지금 원곡 그대로인 원본 id (지금 원곡에서 온 조각에 마디선을 그리고, 어긋남을 옮긴다) */
  refSource: string | undefined;
  /** 지금 원곡이 구운 소리이면 그 조각 목록 (원본의 몇 초가 지금 원곡의 몇 초인지) */
  basePlan: CutPlan | undefined;

  /** 처음 이름 꼬리 ("-다듬음", 언어마다) */
  private readonly suffix: string;

  constructor(refName: string | undefined, suffix: string) {
    this.refName = refName;
    this.suffix = suffix;
  }

  /** 원본 source의 at초가 지금 원곡의 몇 초인지 (관계없는 원본이면 undefined) */
  oldTime = (source: string, at: number): number | undefined => {
    if (source === this.refSource) return at;
    return this.basePlan ? sourceToBaked(this.basePlan, source, at) : undefined;
  };

  /** 원본을 더하고 전체를 한 조각으로 목록 끝에 넣는다. 같은 파일이면 원본은 그대로 두고 그 원본의 id를 돌려준다 */
  add(source: CutSource, file: File, peaks: Peaks | undefined): string {
    const id = this.plan.sources.find((s) => sameFile(s, source))?.id ?? source.id;
    this.plan = addSource(this.plan, source);
    if (!this.files.has(id)) this.files = new Map([...this.files, [id, file]]);
    if (peaks && !this.peaks.has(id)) this.peaks = new Map([...this.peaks, [id, peaks]]);
    if (!this.name) this.name = defaultName(source.name, this.suffix);
    this.selected = this.plan.pieces[this.plan.pieces.length - 1]?.id;
    return id;
  }

  /** 지금 원곡을 원본 하나로 더한다 (전체가 한 조각) */
  addReference(file: File, duration: number, channels: number | undefined, peaks: Peaks | undefined): void {
    const id = this.add(sourceFromFile(file, duration, channels), file, peaks);
    this.refSource = id;
  }

  /** 지금 원곡(.wav)에 적힌 조각 목록을 되살린다. 원본 파일은 다시 골라야 한다 */
  restore(plan: CutPlan, wavName: string): void {
    this.plan = plan;
    this.basePlan = plan;
    this.name = stem(wavName);
    this.selected = plan.pieces[0]?.id;
  }

  /** 다시 고른 파일을 원본 자리에 넣는다 */
  resolve(source: CutSource, file: File, peaks: Peaks | undefined): void {
    this.plan = { ...this.plan, sources: this.plan.sources.map((s) => (s.id === source.id ? source : s)) };
    this.files = new Map([...this.files, [source.id, file]]);
    if (peaks) this.peaks = new Map([...this.peaks, [source.id, peaks]]);
  }

  /** 원본을 빼면 파일·파형도 버린다 */
  forget(id: string): void {
    const files = new Map(this.files);
    files.delete(id);
    this.files = files;
    const peaks = new Map(this.peaks);
    peaks.delete(id);
    this.peaks = peaks;
    if (this.refSource === id) this.refSource = undefined;
  }

  /** 구워서 원곡으로 바꾼 뒤: 지금 원곡은 이 목록으로 구운 소리다 */
  baked(wavName: string, plan: CutPlan): void {
    this.refName = wavName;
    this.refSource = undefined;
    this.plan = plan;
    this.basePlan = plan;
  }
}

export function sourceFromFile(file: File, duration: number, channels: number | undefined): CutSource {
  return {
    id: cutId("s"),
    name: file.name,
    duration,
    ...(channels !== undefined ? { channels } : {}),
    size: file.size,
    lastModified: file.lastModified,
    video: /^video\//.test(file.type) || /\.(mp4|m4v|mov|webm)$/i.test(file.name),
  };
}

function stem(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** 처음 이름: "첫 원본 이름-다듬음" */
export function defaultName(sourceName: string, suffix: string): string {
  return `${stem(sourceName)}${suffix}`;
}

/**
 * 풀기 전에 길이만 읽는다 (숨긴 미디어 요소의 메타데이터). 길이를 알려 주지 않거나 읽지 못하면 undefined
 * (그때는 크기 한도만 보고, 풀고 나서 넘으면 버린다)
 */
export function probeSeconds(file: Blob, timeoutMs = 8000): Promise<number | undefined> {
  if (typeof document === "undefined") return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const el = document.createElement("video");
    el.preload = "metadata";
    el.muted = true;
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (v: number | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = setTimeout(() => done(undefined), timeoutMs);
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : undefined);
    el.onerror = () => done(undefined);
    el.src = url;
  });
}
