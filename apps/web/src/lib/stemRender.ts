import type { BasicSoundBank } from "@mmlce/audio";
import type { Schedule, SlotPatch } from "@mmlce/audio/browser";
import { crc32 } from "./zipStore";

// 워커(stem.worker.ts)가 부른다. jobs.ts에 두면 워커끼리 서로 불러오는 고리가 생겨 빌드되지 않는다

/** 트랙별 WAV: 파일 하나를 굽는 요청 */
export interface StemRequest {
  readonly schedule: Schedule;
  readonly patches: readonly SlotPatch[];
  /** key: 이 팩 파일을 가리키는 이름. 바이트는 처음 한 번만 싣고, 뒤에는 워커가 읽어 둔 것을 쓴다 */
  readonly packs: readonly { readonly key: string; readonly id: string; readonly bank: number; readonly bytes?: ArrayBuffer }[];
  /** 모든 파일에 똑같이 곱하는 배율. "max"면 파일마다 가장 크게 키운다 */
  readonly gain: number | "max";
}

/** missing: 읽어 둔 팩이 없다 (워커를 새로 만들었거나 화면 쪽에서 대신 계산할 때). 바이트를 실어 다시 보낸다 */
export type StemResult =
  | { readonly missing: true }
  | {
      readonly missing?: false;
      readonly wav: ArrayBuffer;
      /** zip에 적을 CRC-32 */
      readonly crc: number;
      /** 배율을 곱하기 전 가장 큰 값. peak × gain이 1을 넘으면 잘린 곳이 있다 */
      readonly peak: number;
    };

/** 파일을 하나씩 굽는 함수. 읽은 사운드뱅크를 기억해 두어 파일마다 다시 읽지 않는다 */
export function stemRenderer(): (request: StemRequest, onProgress: (fraction: number) => void) => Promise<StemResult> {
  const banks = new Map<string, BasicSoundBank>();
  return async (request, onProgress) => {
    if (request.packs.some((p) => !p.bytes && !banks.has(p.key))) return { missing: true };
    const { loadSoundBank, peakOf, renderPatched, toWav } = await import("@mmlce/audio");
    onProgress(0);
    for (const p of request.packs) if (!banks.has(p.key)) banks.set(p.key, loadSoundBank(p.bytes!));
    onProgress(0);
    const packs = request.packs.map((p) => ({ id: p.id, bank: p.bank, soundBank: banks.get(p.key)! }));
    // 리미터는 파일마다 다르게 눌러 균형을 바꾸므로 거치지 않는다
    const result = await renderPatched(request.schedule, request.patches, packs, { onProgress, limit: false });
    const wav = toWav(result, request.gain === "max" ? {} : { normalize: false, gain: request.gain });
    return { wav, crc: crc32(new Uint8Array(wav)), peak: peakOf(result) };
  };
}
