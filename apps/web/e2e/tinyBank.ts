import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

/** 사운드폰트 쓰기는 @mmlce/audio가 쓰는 spessasynth_core로 (앱 묶음은 이것을 직접 기대지 않는다) */
async function spessa(): Promise<typeof import("../../../packages/audio/node_modules/spessasynth_core")> {
  const from = createRequire(new URL("../../../packages/audio/package.json", import.meta.url));
  return import(pathToFileURL(from.resolve("spessasynth_core")).href);
}

/** 합성한 작은 사운드폰트: Piano(0)와 게임에 없는 Alto Sax(65). 넥슨 자산이 아니고 시험 때 만들어 저장소에 두지 않는다 */
export async function tinyBank(kits = false): Promise<Buffer> {
  const { BasicInstrument, BasicPreset, BasicSoundBank, EmptySample, Generator, GeneratorTypes } = await spessa();
  const bank = new BasicSoundBank();
  const rate = 8000;
  const data = new Float32Array(rate / 2);
  for (let i = 0; i < data.length; i++) data[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / rate);
  const sample = new EmptySample();
  sample.name = "sine";
  sample.originalKey = 69;
  sample.loopStart = 0;
  sample.loopEnd = data.length;
  sample.setAudioData(data, rate);
  bank.addSamples(sample);
  const inst = new BasicInstrument();
  inst.name = "Sine";
  inst.globalZone.addGenerators(new Generator(GeneratorTypes.sampleModes, 0));
  inst.createZone(sample);
  bank.addInstruments(inst);
  for (const [program, name] of [[0, "Piano"], [65, "Alto Sax"]] as const) {
    const preset = new BasicPreset(bank);
    preset.name = name;
    preset.program = program;
    preset.createZone(inst);
    bank.addPresets(preset);
  }
  // 드럼 키트 둘(35부터 57까지, 36번만)과 뱅크 8의 소리
  if (kits) {
    for (const [name, program, msb, keys] of [["Standard Kit", 0, 0, [35, 57]], ["Small Kit", 8, 0, [36, 36]], ["Piano Wide", 0, 8, undefined]] as const) {
      const preset = new BasicPreset(bank);
      preset.name = name;
      preset.program = program;
      preset.bankMSB = msb;
      preset.isGMGSDrum = keys !== undefined;
      const own = new BasicInstrument();
      own.name = name;
      const zone = own.createZone(sample);
      if (keys) zone.keyRange = { min: keys[0], max: keys[1] };
      bank.addInstruments(own);
      preset.createZone(own);
      bank.addPresets(preset);
    }
  }
  bank.flush();
  return Buffer.from(bank.writeSF2());
}
