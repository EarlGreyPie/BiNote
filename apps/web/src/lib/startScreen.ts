import type { Locale, MessageKey } from "@mmlce/i18n";
import { isTouchWebKit } from "./audioHealth";
import { GP_EXTENSIONS } from "./gpFiles";

/**
 * 시작 화면(대문)에서 쓰는 순수 계산.
 * 화면 부품은 StartScreen.svelte, 설계는 프로젝트 파일 설계_시작화면_다시짜기.md.
 */

/** "불러올 수 있는 것"·"실험실" 카드의 한 줄 */
export interface StartFormatRow {
  /** 줄 이름 (파일·글·악보·음원) */
  label: MessageKey;
  /** 줄 내용 */
  text: MessageKey;
  /** 줄 끝에 붙는 글자 단추 (누르면 그 동작) */
  action?: "paste" | "transcribe";
  /** 음원 줄 끝의 Basic Scriptor 안내 (주소가 있을 때만) */
  scriptorUrl?: string;
}

export interface StartFormatInput {
  /** 실험실을 켰는지 */
  labs: boolean;
  /** PC 환경인지 (Basic Scriptor는 PC의 로컬 서버라 PC에서만 닿는다) */
  pc: boolean;
  /** Basic Scriptor 연결을 보일지 (scriptorGate의 scriptorOn) */
  scriptorOn: boolean;
  /** Basic Scriptor 안내 주소 (BASIC_SCRIPTOR_URL). 빈 글이면 아무것도 그리지 않는다 */
  scriptorUrl: string;
}

/** 늘 되는 양식 (실험실과 상관없이). 악보(MusicXML)는 1.1.0에 실험실에서 정식으로 */
export function startFormats(): StartFormatRow[] {
  return [
    { label: "ui.startFormatFile", text: "ui.startFormatFileList" },
    { label: "ui.startFormatText", text: "ui.startFormatTextList", action: "paste" },
    { label: "ui.startFormatScore", text: "ui.startFormatScoreList" },
  ];
}

/** 실험실 카드의 줄 (기타 프로 파일은 1.1.5부터, 음원에서 받아 적기는 1.1.0에도 실험실). 실험실을 끈 때는 카드째 없다(빈 목록) */
export function startLabFormats(input: StartFormatInput): StartFormatRow[] {
  if (!input.labs) return [];
  const showScriptor = input.scriptorUrl !== "" && input.scriptorOn && input.pc;
  const guitarPro: StartFormatRow = { label: "ui.startFormatScore", text: "ui.startFormatGpList" };
  return [guitarPro, { label: "ui.startFormatAudio", text: "ui.startFormatAudioList", action: "transcribe", ...(showScriptor ? { scriptorUrl: input.scriptorUrl } : {}) }];
}

/**
 * 가이드북 0장 "퀵 가이드" 제목의 닻 이름 (GitHub가 제목에서 만드는 것과 같게).
 * 제목을 고치면 시험(startScreen.test.ts)이 다섯 문서의 제목과 맞는지 알려 준다
 */
export const GUIDE_QUICK_ANCHORS: Record<Locale, string> = {
  ko: "0-퀵-가이드",
  en: "0-quick-guide",
  ja: "0-クイックガイド",
  "zh-TW": "0-快速指南",
  "zh-Hans": "0-快速指南",
};

/**
 * 모바일 기기 사양 (EarlGreyPie 2026-12-30 확정, 기기 시험 전 값). os는 최소 버전, min과 big은 메모리(GB)의 최소와 큰 악보 권장.
 * 안내만 한다: 브라우저가 메모리를 정확히 알려 주지 않으므로 이 값으로 기기를 막거나 기능을 줄이지 않는다.
 * 값을 바꾸면 다섯 가이드북 14장의 표도 함께 고친다 (startScreen.test.ts가 맞는지 본다)
 */
export const DEVICE_SPEC = {
  apple: { os: 17, min: 4, big: 6 },
  android: { os: 11, min: 6, big: 8 },
} as const;

/** 시작 화면에 보일 사양: 아이패드·아이폰과 안드로이드는 그 기기 것만, 그 밖(PC)은 둘 다 */
export function specDevice(ua: string, maxTouchPoints: number): "apple" | "android" | "all" {
  if (isTouchWebKit(ua, maxTouchPoints)) return "apple";
  return /Android/.test(ua) ? "android" : "all";
}

/** 시작 화면 사양 한 줄의 문구와 값. 숫자와 단위 사이에서 줄이 바뀌지 않게 붙여 둔다 */
export function specLine(device: "apple" | "android" | "all"): { key: MessageKey; params: Record<string, string | number> } {
  const gb = (n: number) => `${n}\u00a0GB`;
  const { apple, android } = DEVICE_SPEC;
  if (device === "all")
    return { key: "ui.startSpecAll", params: { appleMin: gb(apple.min), appleBig: gb(apple.big), androidMin: gb(android.min), androidBig: gb(android.big) } };
  const spec = DEVICE_SPEC[device];
  return { key: device === "apple" ? "ui.startSpecApple" : "ui.startSpecAndroid", params: { os: spec.os, min: gb(spec.min), big: gb(spec.big) } };
}

/** 가이드북 14장 기기 사양 제목의 닻 이름 (GUIDE_QUICK_ANCHORS와 같은 규칙) */
export const GUIDE_SPEC_ANCHORS: Record<Locale, string> = {
  ko: "최소-사양과-권장-사양",
  en: "minimum-and-recommended-devices",
  ja: "最小スペックと推奨スペック",
  "zh-TW": "最低規格與建議規格",
  "zh-Hans": "最低配置与推荐配置",
};

/** 시작 화면 배치 폭. 폰(<480)은 세 단추를 세로로 쌓는다 */
export function startLayout(width: number): "phone" | "wide" {
  return width < 480 ? "phone" : "wide";
}

/**
 * 악보 열기 고르기 창의 확장자: MusicXML(.musicxml·.mxl·.xml)도 고를 수 있게 한다
 * 기타 프로 파일도 실험실과 상관없이 고를 수 있다: 실험실이 꺼져 있으면 고른 뒤에 까닭을 알린다 (고르지 못하면 까닭을 알 수 없다)
 * (끌어다 놓기 openIncoming이 받는 목록과 같게). 여는 길(openPicked)은 이미 MusicXML을 받는다
 */
export function openExtensions(base: readonly string[]): string[] {
  return [...base, ".musicxml", ".mxl", ".xml", ...GP_EXTENSIONS];
}
