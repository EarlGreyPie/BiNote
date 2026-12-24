import type { PreparedStems, StemPack } from "./engine";
import { stemJob } from "./jobs";
import type { FilesFolder } from "./saveTarget.svelte";
import { STEM_GAIN, STEM_SAFE_PEAK } from "./stemLimits";
import type { StemRequest, StemResult } from "./stemRender";
import { makeZip, ZIP_MIME, type ZipEntry } from "./zipStore";

/**
 * 트랙별 WAV 저장의 진행 (실험실 stemWav): 파일을 하나씩 워커에서 굽고, 폴더에 쓰거나 압축 파일 하나로 묶는다.
 * 구울 것은 시작할 때 모두 정해져 있어(PreparedStems) 굽는 동안 곡을 고쳐도 결과는 저장을 누른 때의 곡이다.
 * 소리가 넘쳐 잘린 파일이 있으면 그 자리를 남겨 두었다가, 모든 파일을 같은 배율로 줄여 다시 굽는다
 */

export interface StemInput {
  readonly prepared: PreparedStems;
  /** prepared.units와 같은 차례의 파일 이름 */
  readonly names: readonly string[];
  /** 파일마다 가장 크게 키운다 (같은 배율을 쓰지 않으므로 넘치지 않는다) */
  readonly loudest: boolean;
  /** 하나씩 쓸 폴더. 없으면 압축 파일(파일이 하나면 .wav 그대로) */
  readonly folder?: FilesFolder | undefined;
  /** 압축 파일 이름 */
  readonly zipName: string;
}

export interface StemFile {
  readonly data: Blob;
  readonly name: string;
  readonly mime: string;
}

export type StemEnd =
  | { readonly kind: "folder"; readonly count: number; readonly folder: string }
  | { readonly kind: "file"; readonly file: StemFile }
  /** saved: 폴더에 이미 쓴 파일 수 */
  | { readonly kind: "cancelled"; readonly saved: number }
  | { readonly kind: "failed"; readonly saved: number; readonly reason: string | undefined };

/** 소리가 잘린 파일. mixed: 줄여 다시 쓰다 멈춰, 폴더에 크기가 다른 파일이 섞여 있다 */
export interface StemClipped {
  readonly names: readonly string[];
  readonly mixed: boolean;
}

export interface StemProgress {
  readonly done: number;
  readonly total: number;
  /** 전체 진행 (0~1) */
  readonly fraction: number;
}

interface StemJob {
  run(request: StemRequest, onProgress: (fraction: number) => void): Promise<StemResult | undefined>;
  readonly lastError: string | undefined;
  dispose(): void;
}

/** 다시 저장할 수 있게 남겨 두는 것 */
interface Session {
  readonly input: StemInput;
  /** 배율을 곱하기 전 파일마다 가장 큰 값 */
  peaks: number[];
}

export class StemExport {
  progress = $state.raw<StemProgress | undefined>(undefined);
  clipped = $state.raw<StemClipped | undefined>(undefined);
  private session: Session | undefined;
  private run: { cancelled: boolean; job: StemJob } | undefined;

  constructor(
    private readonly onend: (end: StemEnd) => void,
    private readonly makeJob: () => StemJob = () => stemJob(),
  ) {}

  get busy(): boolean {
    return this.progress !== undefined;
  }

  async start(input: StemInput): Promise<void> {
    if (this.busy) return;
    this.session = { input, peaks: [] };
    this.clipped = undefined;
    await this.bake(this.session, input.loudest ? "max" : STEM_GAIN);
  }

  /** 잘린 소리가 없도록 모든 파일을 같은 배율로 줄여 다시 굽는다. 16비트로 적은 뒤에는 되살릴 수 없어 소리부터 다시 만든다 */
  async lowerAll(): Promise<void> {
    if (this.busy || !this.session || !this.clipped) return;
    await this.bake(this.session, STEM_SAFE_PEAK / Math.max(...this.session.peaks));
  }

  dismiss(): void {
    if (this.busy) return;
    this.clipped = undefined;
    this.session = undefined;
  }

  cancel(): void {
    const run = this.run;
    if (!run) return;
    run.cancelled = true;
    run.job.dispose();
  }

  private async bake(session: Session, gain: number | "max"): Promise<void> {
    const { input } = session;
    const { units } = input.prepared;
    const retry = this.clipped;
    const run = { cancelled: false, job: this.makeJob() };
    this.run = run;
    this.progress = { done: 0, total: units.length, fraction: 0 };
    const peaks: number[] = [];
    const files: ZipEntry[] = [];
    let saved = 0;
    const stop = (reason?: string): StemEnd => {
      // 줄여 다시 쓰던 폴더에는 처음 크기와 줄인 크기가 섞였다: 마저 하거나 알 수 있게 자리를 남긴다
      if (retry && saved > 0) this.clipped = { ...retry, mixed: true };
      return run.cancelled ? { kind: "cancelled", saved } : { kind: "failed", saved, reason };
    };
    const work = async (): Promise<StemEnd> => {
      const sent = new Set<string>();
      for (const [i, unit] of units.entries()) {
        const name = input.names[i]!;
        const onProgress = (p: number) => {
          if (!run.cancelled) this.progress = { done: i, total: units.length, fraction: (i + p) / units.length };
        };
        onProgress(0);
        const ask = async (withBytes: (p: StemPack) => boolean) => {
          const packs = await Promise.all(unit.packs.map(async (p) => ({ key: p.key, id: p.id, bank: p.bank, ...(withBytes(p) ? { bytes: await p.bytes() } : {}) })));
          if (run.cancelled) return undefined;
          return run.job.run({ schedule: unit.schedule, patches: unit.patches, packs, gain }, onProgress);
        };
        let result = await ask((p) => !sent.has(p.key));
        // 워커가 바뀌어 읽어 둔 팩이 없다: 바이트를 모두 실어 한 번만 다시 보낸다
        if (result?.missing) result = await ask(() => true);
        if (run.cancelled || !result || result.missing) return stop(run.job.lastError);
        for (const p of unit.packs) sent.add(p.key);
        peaks.push(result.peak);
        const data = new Blob([result.wav], { type: "audio/wav" });
        if (input.folder) {
          if (!(await input.folder.write(name, data))) return stop("write");
          saved++;
          if (run.cancelled) return stop();
        } else files.push({ name, data, crc: result.crc });
      }
      let end: StemEnd;
      if (input.folder) end = { kind: "folder", count: saved, folder: input.folder.name };
      else if (files.length === 1) end = { kind: "file", file: { data: files[0]!.data as Blob, name: files[0]!.name, mime: "audio/wav" } };
      else end = { kind: "file", file: { data: await makeZip(files), name: input.zipName, mime: ZIP_MIME } };
      if (run.cancelled) return stop();
      session.peaks = peaks;
      const over = gain === "max" ? [] : input.names.filter((_, i) => peaks[i]! * gain > 1);
      this.clipped = over.length > 0 ? { names: over, mixed: false } : undefined;
      return end;
    };
    let end: StemEnd;
    try {
      end = await work();
    } catch (e) {
      end = stop(e instanceof Error ? e.message : String(e));
    }
    run.job.dispose();
    this.run = undefined;
    this.progress = undefined;
    // 다시 저장할 일이 없으면 곡 일정과 사운드팩 파일을 놓는다
    if (!this.clipped) this.session = undefined;
    this.onend(end);
  }
}
