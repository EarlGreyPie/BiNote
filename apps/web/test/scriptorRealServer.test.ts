import { describe, expect, it } from "vitest";
import { changedAdvanced, collectOptions, EMPTY_OPTIONS, excludedIds, parseCatalog, parseOptionRows, rowBlocked, rowsFor, setOption, setPick, setSolo, type OptionContext, type OptionState } from "../src/lib/scriptorOptions";
import { parseHealth } from "../src/lib/basicScriptor";

/**
 * 실제 Basic Scriptor(main d3b838e, 2026-12-23, PR #67까지)를 모델 없이 켜서 받은 답 그대로. 도움말만 뺐다.
 * 모의 서버가 아니라 진짜 답을 읽는지 본다. 템포·박자 알려 주기 두 줄은 바이노트가 모르는 칸이다
 */
const HEALTH = JSON.parse(
  '{"app":"basic-scriptor","api":1,"version":"0.1.0.dev0","engines":[{"id":"muscriptor","label":"MuScriptor","ready":false,"status":{"installed":false,"weights_cached":false,"access_checked":null,"can_run":false}}],"velocity":[],"inputs":["audio","score"],"features":{"align":{"can_run":false,"reason":"score alignment environment not found","reason_ko":"악보 맞춤 환경이 설치되어 있지 않습니다"},"piano_transkun":{"can_run":false,"reason":"Transkun environment not found","reason_ko":"Transkun 환경이 설치되어 있지 않습니다"},"separation":{"can_run":true,"setup":"on_first_use"},"clip":{"can_run":true},"instrument_list":{"can_run":true,"ready":true,"version":1},"tempo_hint":{"can_run":true},"heard_instruments":{"can_run":true,"ready":true,"version":1},"options":{"can_run":true,"version":1}},"ui":true,"separator_notice":{"acknowledged":false,"version":"c938e04d528730d8"}}',
);
const OPTIONS = JSON.parse(
  '{"version":1,"kind":"audio","client":"binote","options":[{"id":"instrument","type":"choice","level":"basic","label":"악기","label_en":"Instrument","choices":[{"value":"auto","label":"자동","label_en":"Auto"},{"value":"piano","label":"피아노 독주","label_en":"Solo piano"},{"value":"guitar","label":"기타 독주","label_en":"Solo guitar"}],"default":"auto"},{"id":"instruments","type":"id_list","level":"basic","label":"곡의 악기","label_en":"Instruments in the song","source":"/instruments","max":12,"default":null,"needs":"instrument_list","only_when":[{"option":"instrument","in":["auto"]}]},{"id":"separate","type":"choice","level":"advanced","label":"악기 분리","label_en":"Separate instruments","choices":[{"value":"auto","label":"자동","label_en":"Auto"},{"value":"on","label":"켜기","label_en":"On","needs":"separation"},{"value":"off","label":"끄기","label_en":"Off"}],"default":"auto"},{"id":"piano_engine","type":"choice","level":"advanced","label":"피아노 엔진 (Transkun)","label_en":"Piano engine (Transkun)","choices":[{"value":"auto","label":"자동","label_en":"Auto"},{"value":"transkun","label":"늘 쓰기","label_en":"Always","needs":"piano_transkun"},{"value":"off","label":"끄기","label_en":"Off"}],"default":"auto","locked_when":[{"option":"instrument","in":["piano","guitar"]},{"option":"instruments","equals":[["piano"],["guitar"],["acoustic_guitar"],["electric_guitar"]]}]},{"id":"tempo_bpm","type":"number","level":"advanced","label":"템포 알려 주기","label_en":"Tempo hint","min":20.0,"max":400.0,"step":0.1,"unit":"BPM","unit_en":"BPM","default":null,"needs":"tempo_hint"},{"id":"time_signature","type":"choice","level":"advanced","label":"박자 알려 주기","label_en":"Time signature hint","choices":[{"value":"auto","label":"자동","label_en":"Auto"},{"value":"2/4","label":"2/4","label_en":"2/4"},{"value":"3/4","label":"3/4","label_en":"3/4"},{"value":"4/4","label":"4/4","label_en":"4/4"},{"value":"6/8","label":"6/8","label_en":"6/8"},{"value":"12/8","label":"12/8","label_en":"12/8"}],"default":"auto","needs":"tempo_hint"}]}',
);
/** GET /instruments에서 현·금관 묶음과 빠른 선택 하나만 남김 */
const INSTRUMENTS = JSON.parse(
  '{"version":1,"max":12,"groups":[{"id":"strings","label":"현","label_en":"Strings","items":[{"id":"violin","label":"바이올린","label_en":"Violin","excludes":["strings"],"stem":"other"},{"id":"viola","label":"비올라","label_en":"Viola","excludes":["strings"],"stem":"other"},{"id":"cello","label":"첼로","label_en":"Cello","excludes":["strings"],"stem":"other"},{"id":"strings","label":"현악 합주","label_en":"String section","excludes":["violin","viola","cello"],"stem":"other"}]}],"presets":[{"id":"string_quartet","label":"현악 사중주","label_en":"String quartet","items":["violin","viola","cello"]}]}',
);

const health = parseHealth(HEALTH)!;
const rows = parseOptionRows(OPTIONS)!;
const ctx = (state: OptionState): OptionContext => ({ rows: rowsFor(rows, health.features), state, features: health.features, engine: "muscriptor", velocity: "none" });

describe("실제 Basic Scriptor의 답", () => {
  it("상태: 분리 동의 전이고 고지는 이미 확인함, 모델은 아직 없음", () => {
    expect(health).toMatchObject({ separatorPending: true, noticePending: false });
    expect(health.engines[0]).toMatchObject({ id: "muscriptor", ready: false });
  });
  it("여섯 줄을 모두 읽고, 건드리지 않으면 악기만 보낸다", () => {
    expect(rows.map((r) => r.id)).toEqual(["instrument", "instruments", "separate", "piano_engine", "tempo_bpm", "time_signature"]);
    expect(collectOptions(ctx(EMPTY_OPTIONS))).toEqual({ instrument: "auto" });
    expect(changedAdvanced(ctx(EMPTY_OPTIONS))).toEqual([]);
  });
  it("모르는 칸(템포·박자)도 고른 값이 실린다", () => {
    let s = setOption(setPick(EMPTY_OPTIONS), "instruments", ["piano", "violin"]);
    s = setOption(setOption(s, "tempo_bpm", 92.5), "time_signature", "3/4");
    expect(collectOptions(ctx(s))).toEqual({ instrument: "auto", instruments: ["piano", "violin"], tempo_bpm: 92.5, time_signature: "3/4" });
    expect(collectOptions(ctx(setOption(s, "tempo_bpm", 1000)))).not.toHaveProperty("tempo_bpm");
  });
  it("독주면 피아노 엔진이 잠기고, 환경이 없으면 늘 쓰기를 보내지 않는다", () => {
    const piano = rows.find((r) => r.id === "piano_engine")!;
    expect(rowBlocked(ctx(setSolo(EMPTY_OPTIONS, "piano")), piano)).toBe("locked");
    expect(collectOptions(ctx(setOption(EMPTY_OPTIONS, "piano_engine", "transkun")))).toEqual({ instrument: "auto" });
  });
  it("악기 목록: 합주와 낱개는 같이 고를 수 없다", () => {
    const catalog = parseCatalog(INSTRUMENTS)!;
    expect(catalog.presets).toHaveLength(1);
    expect([...excludedIds(catalog, ["violin"])]).toEqual(["strings"]);
  });
});
