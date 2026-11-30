import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INSTRUMENTS } from "@mmlce/core";
import { loadSoundBank, SoundPackRegistry, type PresetSource } from "../src/index.js";

const fury: PresetSource = {
  presets: [
    { program: 21, bankMSB: 0, name: "Piano" },
    { program: 30, bankMSB: 0, name: "guitar" },
    { program: 77, bankMSB: 0, name: "unknown thing" },
  ],
};
const basic: PresetSource = {
  presets: [
    { program: 21, bankMSB: 0, name: "Piano" },
    { program: 40, bankMSB: 0, name: "Folk Guitar" },
    { program: 43, bankMSB: 0, name: "Gramophone" },
    { program: 77, bankMSB: 0, name: "Xylophone" },
  ],
};

const SF3 = new URL("../../../apps/web/public/sounds/binote-basic.sf3", import.meta.url);

describe("기본 소리 팩", () => {
  it("올린 팩이 갖고 있는 악기는 기본 소리로 내지 않는다", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    r.add("fury", "Fury v1.02.dls", fury);
    expect(r.list.map((p) => p.id)).toEqual(["fury", "basic"]);
    expect(r.resolve("piano")).toMatchObject({ packId: "fury" });
    expect(r.resolve("folk-guitar")).toMatchObject({ packId: "fury" });
  });

  it("팩에 없는 악기만 기본 소리로 채운다", () => {
    const r = new SoundPackRegistry();
    r.add("fury", "Fury v1.02.dls", fury);
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    expect(r.resolve("gramophone")).toMatchObject({ packId: "basic", program: 43 });
    expect(r.isBasic("basic")).toBe(true);
    expect(r.isBasic("fury")).toBe(false);
  });

  it("번호로만 아는 악기에는 대답하지 않는다 (.2·.3 번호 포함)", () => {
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    expect(r.resolve("mabi:21")).toBeUndefined();
    expect(r.resolve("mabi:1045")).toBeUndefined();
    expect(r.resolve("mabi:77")).toBeUndefined();
    // 알지 못하는 이름 + 번호도 번호로는 찾지 않는다
    expect(r.resolve("something", 43)).toBeUndefined();
    // 사용자 팩은 그대로 번호로 찾는다
    r.add("fury", "Fury v1.02.dls", fury);
    expect(r.resolve("mabi:77")).toMatchObject({ packId: "fury", program: 77 });
  });

  it("순서를 바꿔도 맨 끝에 남는다", () => {
    const r = new SoundPackRegistry();
    r.add("fury", "Fury v1.02.dls", fury);
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    r.add("muse", "Harmonic Muse v0.25.dls", { presets: [{ program: 21, bankMSB: 0, name: "Piano" }] });
    expect(r.list.map((p) => p.id)).toEqual(["fury", "muse", "basic"]);
    r.setOrder(["basic", "muse", "fury"]);
    expect(r.list.map((p) => p.id)).toEqual(["muse", "fury", "basic"]);
    expect(r.resolve("piano")).toMatchObject({ packId: "muse" });
  });

  it("트랙에서 기본 소리를 고르면 이름으로 찾는 악기는 기본 소리로 듣는다", () => {
    const r = new SoundPackRegistry();
    r.add("fury", "Fury v1.02.dls", fury);
    r.add("basic", "binote-basic.sf3", basic, { basic: true });
    expect(r.resolve("piano", undefined, "basic")).toMatchObject({ packId: "basic" });
    expect(r.resolve("mabi:21", undefined, "basic")).toMatchObject({ packId: "fury" });
  });

  it("만든 파일: 3 MB 이하이고 게임 악기 15개가 모두 이름으로 찾아진다", () => {
    expect(statSync(SF3).size).toBeLessThanOrEqual(3 * 1024 * 1024);
    const bytes = readFileSync(SF3);
    const bank = loadSoundBank(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const r = new SoundPackRegistry();
    r.add("basic", "binote-basic.sf3", { presets: bank.presets }, { basic: true });
    expect(INSTRUMENTS).toHaveLength(15);
    for (const inst of INSTRUMENTS) expect(r.resolve(inst.id), inst.id).toMatchObject({ packId: "basic", canonical: inst.id });
    // 공통 표에 번호가 있는 악기는 같은 번호로 둔다
    for (const inst of INSTRUMENTS) if (inst.program !== undefined) expect(r.resolve(inst.id)?.program, inst.id).toBe(inst.program);
  });
});
