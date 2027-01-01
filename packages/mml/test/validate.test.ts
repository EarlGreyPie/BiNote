import { describe, expect, it } from "vitest";
import { emptySong, INSTRUMENTS, MOBILE_PROFILE, PC_PROFILE, soundingRangeOf, timbreBoundaries, type GameProfile, type Player, type Song, type Track } from "@mmlce/core";
import { parseMml, parseTrackText, validateChannel, validateSong } from "../src/index.js";

const codes = (text: string) => validateChannel(text, parseMml(text), MOBILE_PROFILE).map((d) => d.code);

const piano: Player = { id: "p1", name: "피아노", instrument: { canonical: "piano" } };

function track(id: string, text: string, playerId = "p1"): Track {
  return {
    id,
    playerId,
    name: id,
    color: "#000",
    role: "free",
    mute: false,
    solo: false,
    notes: parseTrackText(id, { text }).notes,
    spelling: {},
  };
}

function song(tracks: Track[], players: Player[] = [piano]): Song {
  return { ...emptySong({ title: "", author: "", profileId: "mobile" }), players, tracks };
}

describe("채널 검사", () => {
  it("한도 안이면 아무것도 없다", () => {
    expect(codes("t120 l8 v12 o4 cdef")).toEqual([]);
  });

  it("값 범위 밖은 경고, 위치를 짚는다", () => {
    const text = "t300 c128 v20 c64..";
    const out = validateChannel(text, parseMml(text), MOBILE_PROFILE);
    expect(out.map((d) => d.code)).toEqual(["tempo-range", "length-range", "volume-range", "dots-range"]);
    expect(out.every((d) => d.level === "warning")).toBe(true);
    expect(text.slice(...out[0]!.span)).toBe("t300");
    expect(text.slice(...out[1]!.span)).toBe("c128");
  });

  it("앞뒤와 합쳐 게임 길이가 되는 숫자는 경고 대신 알림", () => {
    const codes = (text: string) => validateChannel(text, parseMml(text), MOBILE_PROFILE).map((d) => [d.level, d.code, text.slice(...d.span)]);
    expect(codes("c64&c128 r64r128 c..")).toEqual([
      ["info", "length-merged", "c128"],
      ["info", "length-merged", "r128"],
      ["info", "length-merged", "c.."],
    ]);
    // 한 자리만 게임 밖이면 그 자리만 경고
    expect(codes("c64&c128 d4 e128 f4")).toEqual([
      ["info", "length-merged", "c128"],
      ["warning", "length-range", "e128"],
    ]);
    // l 명령은 여러 음에 걸리므로 글 전체를 본다
    expect(codes("l128c&c")).toEqual([["info", "length-merged", "l128"]]);
    expect(codes("l128cd")).toEqual([["warning", "length-range", "l128"]]);
  });

  it("글자 수 한도를 넘으면 오류, 넘친 부분을 짚는다", () => {
    const text = "c".repeat(MOBILE_PROFILE.charLimitPerScore + 5);
    const out = validateChannel(text, parseMml(text), MOBILE_PROFILE);
    expect(out[0]).toMatchObject({ level: "error", code: "char-limit", span: [2400, 2405] });
  });

  it("o 범위 밖 옥타브와 MML로 쓸 수 없는 높이는 경고", () => {
    const text = "o10c o0<<c";
    const out = validateChannel(text, parseMml(text), MOBILE_PROFILE);
    expect(out.map((d) => d.code)).toEqual(["octave-range", "pitch-unwritable"]);
    expect(out.every((d) => d.level === "warning")).toBe(true);
    expect(text.slice(...out[0]!.span)).toBe("o10");
    expect(out[0]!.params).toEqual({ value: 10, min: 0, max: 9 });
    expect(text.slice(...out[1]!.span)).toBe("c");
    expect(out[1]!.span[0]).toBe(9);
  });

  it("경계 이름으로 쓸 수 있는 o0c-·o0c<b·o9b+는 알리지 않는다", () => {
    expect(codes("o0c- o0c<b o9b+ o9>c")).toEqual([]);
    expect(codes("o0<c")).toEqual(["pitch-unwritable"]);
    expect(codes("o9b++")).toEqual(["pitch-unwritable"]);
  });
});

describe("곡 검사", () => {
  it("연주자 채널 수 한도", () => {
    const tracks = Array.from({ length: 7 }, (_, i) => track(`t${i}`, "c"));
    expect(validateSong(song(tracks), MOBILE_PROFILE)).toContainEqual(
      expect.objectContaining({ code: "player-channel-limit", playerId: "p1", params: { count: 7, limit: 6 } }),
    );
  });

  it("오르골 악보의 다른 악기 트랙, 보통 악보의 축음기 트랙은 경고", () => {
    const box: Player = { id: "p1", name: "오르골", instrument: { canonical: "music-box" } };
    const own = (id: string, canonical: string) => ({ ...track(id, "c"), instrument: { canonical } });
    const codesOf = (s: Song) => validateSong(s, MOBILE_PROFILE).filter((d) => d.code.startsWith("solo")).map((d) => [d.code, d.trackId]);
    expect(codesOf(song([track("t1", "c"), own("t2", "flute"), own("t3", "music-box")], [box]))).toEqual([["solo-score-own-instrument", "t2"]]);
    expect(codesOf(song([track("t1", "c"), own("t2", "gramophone"), own("t3", "flute")]))).toEqual([["solo-instrument-track", "t2"]]);
  });

  it("음색 경계(e)를 넘는 &", () => {
    // 피아노 o5e(76) → o5f(77): 경계 77을 넘는다. o5f → o5g는 넘지 않는다
    const out = validateSong(song([track("t1", "o5e&f f&g")]), MOBILE_PROFILE);
    expect(out.map((d) => [d.code, d.noteId])).toEqual([["tie-wrong-pitch", "t1.1"]]);
  });

  it("올라가며 넘으면 낮게, 내려가며 넘으면 높게 난다고 알린다 (이어 넘으면 더한 값, 돌아오면 알리지 않음)", () => {
    const of = (canonical: string, text: string) => validateSong(song([{ ...track("t1", text), instrument: { canonical } }]), MOBILE_PROFILE).map((d) => [d.code, d.params?.low ?? d.params?.high]);
    expect(of("folk-guitar", "o5e&f")).toEqual([["tie-wrong-pitch", 12]]);
    expect(of("piano", "d+&e e&f")).toEqual([["tie-wrong-pitch", 12]]);
    expect(of("folk-guitar", "o5f&e")).toEqual([["tie-high-pitch", 12]]);
    expect(of("folk-guitar", "o5e&f&e")).toEqual([["tie-wrong-pitch", 12]]);
    expect(of("folk-guitar", "o5ef")).toEqual([]);
    expect(of("violin", "l64o4f&f+&g&g+&a&a+&b&>c&c+")).toEqual([["tie-wrong-pitch", 7], ["tie-wrong-pitch", 14]]);
  });

  it("2026-10-31 재확인한 경계: 경계 바로 아래 음 → 경계 음의 &만 경고", () => {
    const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
    const mml = (m: number) => `o${Math.floor(m / 12) - 1}${NAMES[m % 12]}`;
    const cases: [string, number][] = [
      ["flute", 87], ["chalumeau", 55], ["chalumeau", 69], ["xylophone", 65], ["xylophone", 79],
      ["music-box", 65], ["music-box", 79], ["cat-harmonica", 79], ["cat-harmonica", 83],
    ];
    for (const [canonical, b] of cases) {
      const ties = (text: string) =>
        validateSong(song([{ ...track("t1", text), instrument: { canonical } }]), MOBILE_PROFILE).filter((d) => d.code === "tie-wrong-pitch").length;
      expect(ties(`${mml(b - 1)}&${mml(b)}`), `${canonical} ${b}`).toBe(1);
      expect(ties(`${mml(b)}&${mml(b + 1)}`), `${canonical} ${b}`).toBe(0);
      expect(ties(`${mml(b - 2)}&${mml(b - 1)}`), `${canonical} ${b}`).toBe(0);
    }
  });

  it("모든 악기의 프로필 경계(음역 안)에서 같은 규칙 (INSTRUMENTS에서 읽어 악기를 더하면 저절로 시험한다)", () => {
    const NAMES = ["c", "c+", "d", "d+", "e", "f", "f+", "g", "g+", "a", "a+", "b"];
    const mml = (m: number) => `o${Math.floor(m / 12) - 1}${NAMES[m % 12]}`;
    let checked = 0;
    for (const { id: canonical, percussion } of INSTRUMENTS) {
      if (percussion) continue;
      const range = soundingRangeOf(MOBILE_PROFILE, canonical);
      const cuts = timbreBoundaries(MOBILE_PROFILE, canonical);
      for (const b of cuts) {
        if (b - 2 < range.low || b + 1 > range.high) continue;
        const ties = (text: string) =>
          validateSong(song([{ ...track("t1", text), instrument: { canonical } }]), MOBILE_PROFILE).filter((d) => d.code === "tie-across-boundary" || d.code === "tie-wrong-pitch").length;
        expect(ties(`${mml(b - 1)}&${mml(b)}`), `${canonical} ${b}`).toBe(1);
        if (!cuts.includes(b + 1)) expect(ties(`${mml(b)}&${mml(b + 1)}`), `${canonical} ${b}`).toBe(0);
        if (!cuts.includes(b - 1)) expect(ties(`${mml(b - 2)}&${mml(b - 1)}`), `${canonical} ${b}`).toBe(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("높이를 바꿔도 같은 소리인 큰북·심벌즈는 접혀 난다고 알리지 않는다", () => {
    for (const canonical of ["bass-drum", "cymbal"])
      expect(validateSong(song([track("t1", "o0c4o8c4")], [{ id: "p1", name: "타악기", instrument: { canonical } }]), MOBILE_PROFILE).map((d) => d.code)).toEqual([]);
  });

  it("악기 범위 밖 음은 접혀 나는 높이를 알려 준다 (정보)", () => {
    const fold = (text: string, players?: Player[], playerId?: string) =>
      validateSong(song([track("t1", text, playerId)], players), MOBILE_PROFILE)
        .filter((d) => d.code === "pitch-fold")
        .map((d) => [d.noteId, d.params?.sounds, d.params?.octaves]);
    expect(fold("o1eo7e")).toEqual([]);
    expect(fold("o1d o0c o8b o9c")).toEqual([
      ["t1.1", "o2d", 1],
      ["t1.2", "o2c", 2],
      ["t1.3", "o6b", -2],
      ["t1.4", "o7c", -2],
    ]);
    // 고양이 하모니카는 o4a부터: o1c → o5c
    const cat: Player = { id: "p2", name: "고양이", instrument: { canonical: "cat-harmonica" } };
    expect(fold("o1c", [cat], "p2")).toEqual([["t1.1", "o5c", 4]]);
  });

  it("샘플 길이보다 길게 붙인 음은 뒷부분이 안 들린다고 알려 준다 (정보)", () => {
    const cut = (text: string) =>
      validateSong(song([track("t1", text)]), MOBILE_PROFILE)
        .filter((d) => d.code === "sample-cut")
        .map((d) => [d.noteId, d.params?.seconds]);
    // t120 피아노 o4c: 샘플 약 3.3초. 온음표(2초)는 괜찮고, 온음표 둘을 이으면(4초) 넘는다
    expect(cut("t120o4c1")).toEqual([]);
    expect(cut("t120o4c1&c1")).toEqual([["t1.1", 3.3]]);
    // 다른 음으로 붙여도 첫 음부터 잰다 (붙인 d의 샘플로 바꿔 타 실측 3.19초와 맞는다)
    expect(cut("t120o4c1&d1")).toEqual([["t1.1", 3.2]]);
    // 재생과 같은 식: 붙인 음의 샘플 구간으로 바꿔 타며 위치를 이어 간다 (감사에서 어긋났던 두 경우)
    expect(cut("t120o4d+1&e2")).toEqual([]);
    expect(cut("t120o4e1&d1")).toEqual([["t1.1", 3.9]]);
  });

  it("붙임 사슬을 끊는 높이 차는 프로필(tieBendLimit)에서 읽는다", () => {
    const cut = (text: string, tieBendLimit: number) =>
      validateSong(song([track("t1", text)]), { ...MOBILE_PROFILE, tieBendLimit })
        .filter((d) => d.code === "sample-cut")
        .map((d) => d.noteId);
    // c와 d(2반음)를 이으면 한 사슬이라 샘플이 끝나지만, 한도가 1이면 d를 새로 쳐서 끊기지 않는다
    expect(cut("t120o4c1&d1", 24)).toEqual(["t1.1"]);
    expect(cut("t120o4c1&d1", 1)).toEqual([]);
  });

  it("소리 줄어듦을 켜면 거의 안 들리게 된 뒤에도 이어지는 음을 알려 준다 (실험실, 정보)", () => {
    const guitar: Player = { id: "p1", name: "기타", instrument: { canonical: "folk-guitar" } };
    const faded = (text: string, fadeDb?: number) =>
      validateSong(song([track("t1", text)], [guitar]), MOBILE_PROFILE, fadeDb === undefined ? {} : { fadeDb })
        .filter((d) => d.code === "sample-faded" || d.code === "sample-cut")
        .map((d) => [d.code, d.params?.seconds]);
    // o5f(77)부터는 1초 안에 20dB 줄고 30dB는 약 1.65초. o4e는 4초 넘게 울린다
    expect(faded("t120o5f1", 30)).toEqual([["sample-faded", 1.7]]);
    expect(faded("t120o4e1", 30)).toEqual([]);
    // 끄면(옵션 없음) 알리지 않는다
    expect(faded("t120o5f1")).toEqual([]);
    // 샘플이 먼저 끝나면 샘플 끝만 알린다
    expect(faded("t120o5f1&f1&f1", 99)).toEqual([["sample-cut", 4.4]]);
  });

  it("소리 줄어듦을 켜면 다른 트랙이 새로 치는 음에 묻히는 긴 음과 올릴 v를 알려 준다", () => {
    const guitar: Player = { id: "p1", name: "기타", instrument: { canonical: "folk-guitar" } };
    const buried = (long: string, others: string, fadeDb: number | null = 30) =>
      validateSong(song([track("t1", long), track("t2", others)], [guitar]), MOBILE_PROFILE, fadeDb === null ? {} : { fadeDb }).filter(
        (d) => d.code === "fade-buried",
      );
    // t120 o4e 온음표 둘(4초) v6 위로 v15 8분음이 계속 친다
    const out = buried("t120v6o4e1&e1", "t120v15o5c8c8c8c8c8c8c8c8c8c8c8c8c8c8c8c8");
    expect(out.map((d) => d.trackId)).toEqual(["t1"]);
    expect(out[0]!.params?.up).toBeGreaterThan(0);
    expect(out[0]!.params?.vol).toBeLessThanOrEqual(15);
    // 긴 음이 충분히 크면 알리지 않는다
    expect(buried("t120v15o4e1&e1", "t120v8o5c8c8c8c8c8c8c8c8")).toEqual([]);
    // 끄면 알리지 않는다
    expect(buried("t120v6o4e1&e1", "t120v15o5c8c8c8c8c8c8c8c8", null)).toEqual([]);
  });

  it("묻힘 알림: v0 음은 묻히지도 덮지도 않고, 이미 v15면 올리라고 하지 않는다 (beta.32 최종 점검 9·16)", () => {
    const guitar: Player = { id: "p1", name: "기타", instrument: { canonical: "folk-guitar" } };
    const diags = (texts: string[]) =>
      validateSong(song(texts.map((t, k) => track(`t${k + 1}`, t)), [guitar]), MOBILE_PROFILE, { fadeDb: 30 }).filter((d) => d.code.startsWith("fade-buried"));
    const loud = "t120v15o5c8c8c8c8c8c8c8c8c8c8c8c8c8c8c8c8";
    expect(diags(["t120v0o4e1&e1", loud])).toEqual([]);
    // 무음 트랙을 더해도 결과가 같다
    const base = diags(["t120v6o4e1&e1", loud]);
    expect(diags(["t120v6o4e1&e1", loud, "t120v0o5e8e8e8e8e8e8e8e8"]).map((d) => [d.code, d.params?.db])).toEqual(base.map((d) => [d.code, d.params?.db]));
    expect(base.every((d) => Number.isFinite(d.params?.db))).toBe(true);
    const max = diags(["t120v15o4e1&e1&e1", loud + "c8c8c8c8c8c8c8c8"]);
    expect(max.length).toBeGreaterThan(0);
    expect(max.every((d) => d.code === "fade-buried-max")).toBe(true);
  });

  it("번호로만 아는 악기는 알려 준 실제 악기의 음역·샘플 길이로 잰다", () => {
    // 추가 사운드팩의 #42.3(mabi:1578)이 올린 팩에서 냥모니카로 알아봐지는 경우
    const numbered: Player = { id: "p1", name: "#42.3", instrument: { canonical: "mabi:1578" } };
    const s = song([track("t1", "t120o3c1")], [numbered]);
    const canonicalOf = (instrument: string) => (instrument === "mabi:1578" ? "cat-harmonica" : undefined);
    const out = validateSong(s, MOBILE_PROFILE, { canonicalOf });
    expect(out.map((d) => d.code)).toEqual(["pitch-fold", "sample-cut"]);
    expect(out[0]!.params?.octaves).toBe(2);
    // 알려 주지 않으면(팩이 없거나 해석 못 함) 전과 같이 기본 음역으로 잰다
    expect(validateSong(s, MOBILE_PROFILE)).toEqual([]);
    expect(validateSong(s, MOBILE_PROFILE, { canonicalOf: () => undefined })).toEqual([]);
  });

  it("트랙에서 고른 팩의 악기로 잰다: 같은 번호도 팩마다 다른 악기 (beta.19 점검)", () => {
    // .2 팩의 42번 = 바이올린, .3 팩의 42번 = 냥모니카. 팩을 고르지 않으면(자동) .3 팩 쪽으로 알아본다고 한다
    const canonicalOf = (instrument: string, _program: number | undefined, pack?: string) =>
      instrument !== "mabi:1578" ? undefined : pack === "pack-2.dls" ? "violin" : "cat-harmonica";
    const numbered: Player = { id: "p1", name: "#42", instrument: { canonical: "mabi:1578", program: 1578 } };
    const withTrackPack = (packId?: string) =>
      song([{ ...track("t1", "t120o3c1"), instrument: { canonical: "mabi:1578", program: 1578, ...(packId ? { packId } : {}) } }], [numbered]);
    // .2 팩을 고른 트랙: 재생처럼 바이올린 음역 그대로(48번 음, 2초)라 안내가 없다. 전에는 냥모니카로 재 접힘·샘플 길이를 안내했다
    expect(validateSong(withTrackPack("pack-2.dls"), MOBILE_PROFILE, { canonicalOf })).toEqual([]);
    // 팩을 고르지 않은 트랙은 전과 같다
    const auto = validateSong(withTrackPack(), MOBILE_PROFILE, { canonicalOf });
    expect(auto.map((d) => d.code)).toEqual(["pitch-fold", "sample-cut"]);
    expect(auto[0]!.params?.octaves).toBe(2);
  });

  it("음길이가 너무 복잡해 읽기를 멈춘 글도 곡 검사가 다시 넘치지 않는다", () => {
    const text = "c7c11c13c17c19c23c29c31c37c41c43c47";
    expect(() => validateSong(song([track("t1", text)]), MOBILE_PROFILE)).not.toThrow();
  });

  it("경계가 없는 악기는 보지 않는다", () => {
    const flute: Player = { id: "p2", name: "플루트", instrument: { canonical: "flute" } };
    expect(validateSong(song([track("t1", "d+&e", "p2")], [flute]), MOBILE_PROFILE)).toEqual([]);
  });

  it("같은 연주자 두 채널의 같은 음 겹침은 동시에 나는 수를 재지 않은 게임에서만 정보", () => {
    const overlaps = (profile: GameProfile, first: string) =>
      validateSong(song([track("t1", first), track("t2", "r4c4")]), profile, { voiceDrop: true }).filter((d) => d.code === "same-note-overlap" || d.code.startsWith("voice-"));
    expect(overlaps(PC_PROFILE, "c2")).toEqual([expect.objectContaining({ level: "info", code: "same-note-overlap", trackId: "t1" })]);
    expect(overlaps(PC_PROFILE, "c4")).toEqual([]);
    // 모바일은 연주 누락음(voiceDrops)만 알린다. 소리 두 개로는 자리가 차지 않는다
    expect(overlaps(MOBILE_PROFILE, "c2")).toEqual([]);
  });
});
