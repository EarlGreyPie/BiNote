/**
 * 명령 찾기(commandFind, Ctrl+K)에 넘길 명령 목록.
 *
 * 따로 명령 표를 두지 않고 지금 화면의 메뉴(파일·편집·곡·보기·실험실·재생 선택·? 메뉴·설정)를 그대로 펼친다. 그래서
 * - 실행은 메뉴를 누른 것과 같은 함수(run)를 부른다. 새 길이 없으니 곡을 바꾸는 명령은 메뉴와 똑같이 History를 지난다.
 * - 흐림(disabled)·켜짐(✓)·단축키·숨김(실험실 끔, 보기에 없는 항목)도 메뉴와 늘 같다.
 * 다른 언어 이름은 화면 글에서 문구 키를 되찾아(지금 언어로 같은 글인 키) 다섯 언어 글을 모은다. 글에 숫자 등을 끼운 항목은
 * 되찾지 못해 지금 언어 이름으로만 찾는다.
 */

import { LOCALES, messageKeys, translate, type Locale, type MessageKey } from "@mmlce/i18n";
import type { CommandEntry } from "@mmlce/ui/commandSearch";
import type { MenuAction, MenuItem } from "./menuLayout";

/** 메뉴 한 덩이: 맨 위 메뉴 이름(없으면 빈 글)과 항목 */
export interface MenuSource {
  readonly label: string;
  readonly items: readonly MenuItem[];
}

const trimLabel = (s: string) => s.replace(/(…|\.\.\.)\s*$/, "").trim();

/** 언어마다: 화면 글 → 그 글을 내는 문구 키들 (처음 찾을 때 한 번 만든다) */
const byText = new Map<Locale, Map<string, MessageKey[]>>();

function keysFor(locale: Locale, label: string): readonly MessageKey[] {
  let map = byText.get(locale);
  if (!map) {
    map = new Map();
    for (const key of messageKeys()) {
      const text = trimLabel(translate(locale, key));
      // 끼울 자리({n})가 남은 글이나 긴 풀이 글은 메뉴 이름이 아니다
      if (!text || text.length > 60 || text.includes("{")) continue;
      const list = map.get(text);
      if (list) list.push(key);
      else map.set(text, [key]);
    }
    byText.set(locale, map);
  }
  return map.get(trimLabel(label)) ?? [];
}

/**
 * 이름을 바꾼 메뉴의 옛 이름 (옛 이름으로 쳐도 찾히게). 1.1.0-beta.5에서 입력 판 이름을 "입력기"로 바꿨다(EarlGreyPie 확정).
 * 문구 키로도, 새 이름 글로도 건다: 이름을 바꾸며 키가 바뀌거나 그대로여도 걸리게
 */
const OLD_BY_KEY: Partial<Record<MessageKey, readonly string[]>> = {
  "ui.mmlPad": ["MML 키판", "키판"],
  "ui.menuImportGame": ["불러올 때 게임", "새로 만들 곡의 게임", "Import as game", "読み込むゲーム", "匯入時的遊戲", "导入时的游戏"],
  "ui.tabPad": ["타브 숫자판", "프렛 숫자판", "숫자판"],
  "ui.fretPad": ["프렛 숫자판", "숫자판"],
  "ui.fretPadOpen": ["숫자판"],
  "ui.lengthPad": ["음표 입력판"],
  "ui.menuWindows": ["창·판"],
  "ui.menuInputs": ["창·판"],
  "ui.timeScale": ["더블 타임", "하프 타임", "두배", "절반", "음 길이", "템포 두 배", "표기", "double time", "half time", "note values", "倍テンポ", "ハーフタイム", "音の長さ", "兩倍", "一半", "音長", "两倍", "音长"],
  "ui.gameMove": ["게임 변환", "PC 변환", "마비노기로 옮기기", "모바일로 옮기기", "convert game", "ゲーム変換", "轉換遊戲", "转换游戏"],
  "ui.instrumentKey": ["조옮김", "악기 추천", "조 바꾸기", "악기 바꾸기", "이조", "음역", "transpose", "change key", "suggest instrument", "instrument range", "移調", "楽器のおすすめ", "キー変更", "音域", "移调", "推荐乐器", "推薦樂器"],
  "ui.print": ["인쇄", "PDF", "출력", "프린트", "프린터", "종이", "악보 뽑기", "print", "printer", "paper", "印刷", "プリント", "列印", "打印"],
  "ui.lengthFit": ["음 길이 맞추기", "원곡 길이", "손 뗀 자리", "페달 울림", "페달 가져오기", "note length", "key release", "pedal from reference", "sustain", "原曲の長さ", "ペダル", "音長", "音长", "踏板"],
  "ui.tempoFit": ["템포 자동 교정", "원곡 싱크", "어긋남", "템포 맞추기", "박자 맞추기", "tempo match", "sync to original", "drift", "原曲に合わせる", "ずれ", "對齊原曲", "对齐原曲"],
  "ui.duoPlay": ["3+3", "둘이 3+3", "두 명이 나눠 연주", "2인 연주", "duo", "two players", "2人", "两人", "兩人"],
  // 1.1.5-beta.7에서 창 안의 이름을 바꿨다 (반주 모양 → 리듬, 5음 빼기 → 화음 음 수, 놓을 곳 → 연주 방식)
  "ui.labChordStart": ["코드로 작곡", "화음 진행", "코드 진행", "멜로디 후보", "멜로디 만들기", "작곡", "새 곡 만들기", "chord progression", "melody ideas", "compose", "songwriting", "コード進行", "作曲", "メロディー候補", "和弦进行", "和弦進行", "作曲", "旋律候选", "旋律候選"],
  // 1.1.5에서 원곡 다듬기의 "이음매"를 "연결 지점"으로 바꿨다
  "ui.labReferenceCut": ["이음매", "이음매 듣기"],
  "ui.labSimilarSpans": ["함께 고치기", "같은 구간", "반복되는 구간", "비슷한 마디", "구간 옮기기", "다른 곳에도 적용", "패턴", "similar", "repeat", "same passage", "pattern", "似た小節", "同じ区間", "繰り返し", "相同區間", "相同区间", "重複", "重复"],
  "ui.labPhraseBank": ["조각 모음", "프레이즈", "자주 쓰는 대목", "패턴", "phrase", "clip", "snippet", "library", "フレーズ", "樂句", "乐句", "片段"],
  "ui.labDrumPattern": ["드럼 찍기", "스텝", "스텝 시퀀서", "시퀀서", "비트", "리듬", "하이햇", "드럼 패턴", "drum", "beat", "step sequencer", "drum pattern", "drum machine", "ドラム", "ステップ", "シーケンサー", "打ち込み", "鼓", "步進", "音序器", "節奏型", "步进", "节奏型"],
  "ui.labPhraseSave": ["조각 모음", "프레이즈", "보관함에 담기", "phrase", "snippet", "フレーズ", "樂句", "乐句", "片段"],
  "ui.labSectionOrder": ["짧은 버전", "구간 빼기", "구간 옮기기", "간주 빼기", "드럼 빼기", "곡 줄이기", "연결 지점", "자를 자리 추천", "재배치", "short version", "reorder", "arrangement", "remove section", "短いバージョン", "並べ替え", "短版", "重新排列", "移除區間", "移除区间"],
  "ui.labAccomp": ["반주 모양", "5음 빼기", "놓을 곳", "재즈 반주", "스윙", "보사노바", "텐션", "워킹 베이스", "굿거리", "세마치", "backing", "jazz", "swing", "bossa nova", "walking bass", "tension", "伴奏の形", "ジャズ", "爵士", "伴奏型態", "伴奏型态"],
  "ui.labReharm": ["화음 교체", "대리 화음", "대리코드", "코드 바꾸기", "리하모니제이션", "세컨더리 도미넌트", "트라이톤", "reharmonization", "chord substitution", "secondary dominant", "tritone substitution", "リハーモナイズ", "代理コード", "コードを変える", "重配和聲", "重配和声", "替代和弦"],
  // 1.1.5-beta.10에서 바꾼 이름 (나머지는 아래 OLD_WORDS의 낱말로 찾는다)
  "ui.recoverMenu": ["지난 작업 되살리기", "되살리기", "작업 복구"],
  "ui.deleteBar": ["마디 빼기"],
  "ui.transpose": ["음정 변환"],
  "ui.keyMode": ["조성 변환"],
  "ui.fitTrim": ["글자 수 조정하기", "글자 수 조정"],
  "ui.midiKeysConnect": ["MIDI 키보드 연결", "미디 키보드"],
  "ui.mute": ["끄기"],
  "ui.muteAllTracks": ["모든 트랙 끄기"],
  "ui.listenMix": ["재생 볼륨", "playback volume", "再生音量", "播放音量"],
  "ui.pickCommand": ["트랙 악기", "사운드팩 선택", "듣기 소리"],
  // 1.1.5-beta.6에서 이름을 바꿨다 (진하게 → 없음, 윤곽만 → 강하게)
  "ui.otherTracks": ["다른 트랙 진하기", "Other tracks", "他のトラックの濃さ", "其他音轨浓淡", "其他音軌濃淡"],
  "ui.otherTracksAllViewsCmd": ["다른 트랙 진하기", "Other tracks", "他のトラックの濃さ", "其他音轨浓淡", "其他音軌濃淡"],
  "ui.otherTracks.strong": ["진하게", "Strong", "濃く", "浓", "濃"],
  // 1.1.5-beta.9에서 게임을 정식 이름으로만 부르게 바꿨다 (PC는 기기에만 쓴다)
  "ui.profileName.pc": ["PC 마비노기", "마비노기 PC", "Mabinogi PC", "PC版マビノギ", "PC 版瑪奇", "PC 版玛奇"],
  "ui.profileName.pc-nosong": ["PC 마비노기", "마비노기 PC", "Mabinogi PC", "PC版マビノギ", "PC 版瑪奇", "PC 版玛奇"],
  "ui.otherTracks.outline": ["윤곽만", "Outline", "輪郭のみ", "仅轮廓", "僅輪廓"],
};
const OLD_BY_TEXT: readonly (readonly [RegExp, readonly string[]])[] = [
  [/음 입력기/, ["MML 키판", "키판"]],
  [/숫자 입력기/, ["타브 숫자판", "프렛 숫자판", "숫자판"]],
  [/음표 입력기/, ["음표 입력판"]],
  [/^(입력기|창)$/, ["창·판"]],
];
/**
 * 1.1.0에서 공통 문서 표준에 맞춰 바꾼 낱말의 옛말 (긴 말부터 바꾼다). 이름 속 낱말을 옛말로 되돌린 이름으로도 찾히게:
 * "선택한 음 지우기"는 "고른 음 지우기"로도, "전체 볼륨"은 "전체 음량"으로도
 */
const OLD_WORDS: readonly (readonly [RegExp, string])[] = [
  [/선택한/g, "고른"],
  [/선택해/g, "골라"],
  [/선택/g, "고르기"],
  [/볼륨/g, "음량"],
  [/버전/g, "판"],
  [/버튼/g, "단추"],
  // 1.1.5: "재생 커서"를 실제 동작대로 "편집 커서"로
  [/편집 커서/g, "재생 커서"],
  [/MML(@?) 코드/g, "MML$1 글"],
];
/** 1.1.5-beta.10에서 공통 표준 0.7.2-0.7.5에 맞춰 바꾼 낱말의 옛말. 위 목록과 따로 되돌려, 1.1의 이름 그대로도 찾히게 한다 */
const OLD_WORDS_1_1: readonly (readonly [RegExp, string])[] = [
  [/채보/g, "받아 적기"],
  [/추가/g, "더하기"],
  [/한 번에/g, "한꺼번에"],
  [/코드 이름/g, "화음 이름"],
  [/템플릿/g, "서식"],
  [/파일로 만들기/g, "굽기"],
  [/트랙별 볼륨/g, "재생 볼륨"],
  [/트랙의 MML 볼륨/g, "트랙 볼륨"],
];
const reword = (name: string, words: typeof OLD_WORDS) => words.reduce((s, [now, old]) => s.replace(now, old), name);
const oldWording = (name: string) => reword(name, OLD_WORDS);

/**
 * 흔히 쓰는 비슷한 말 (1.1.0). 메뉴 이름과 글자가 겹치지 않아 찾지 못하던 말을 명령에 잇는다.
 * 화면 언어와 상관없이 모두 건다 (다른 언어 이름으로 찾는 것과 같게)
 */
const KEY_WORDS = ["조옮김", "이조", "전조", "키 변경", "키 바꾸기", "change key", "key change", "キー変更", "升降調", "升降调"];
const STACCATO = ["스타카토", "staccato", "スタッカート", "斷奏", "断奏"];
const CHOPPY = ["끊김", "choppy", "途切れ", "斷開", "断开"];
const TAKES = ["테이크", "takes", "テイク"];
const DELETE = ["삭제", "delete", "remove", "消去", "削除", "刪除", "移除", "删除"];
const PRINT_BREAK = ["줄바꿈", "쪽바꿈", "페이지 나누기", "인쇄", "system break", "page break", "改ページ", "改行", "換頁", "換行", "换页", "换行"];
const ENHARMONIC = ["이명동음", "올림표", "내림표", "겹올림표", "겹내림표", "enharmonic", "respell", "sharp", "flat", "異名同音", "等音"];
const OTTAVA = ["옥타브 올림", "옥타브 내림", "오타바", "ottava", "octave line", "オッターヴァ", "八度"];
const TOGETHER = ["함께 선택", "볼륨 레인에 같이 그리기", "여러 트랙 볼륨", "select together", "also draw volume on this track", "several tracks", "一緒に選択", "音量レーンに一緒に描く", "一起選取", "在音量欄一起繪製", "一起选中", "在音量栏中一起绘制"];
const SAME_MEANING: Partial<Record<MessageKey, readonly string[]>> = {
  "ui.undo": ["되돌리기", "취소", "revert", "go back", "取り消し", "アンドゥ", "撤銷", "還原", "上一步", "回退", "还原"],
  "ui.deleteNotes": [...DELETE, "음 삭제"],
  "ui.removeTrack": [...DELETE, "트랙 삭제", "remove track"],
  "ui.openFile": ["미디 가져오기", "미디 열기", "MIDI 가져오기", "import midi", "open midi", "MIDIを読み込む", "MIDI 読み込み", "匯入 MIDI", "导入 MIDI"],
  "ui.outputMenu": ["게임", "복사", "게임에 넣기", "game", "copy", "paste into game", "ゲーム", "コピー", "遊戲", "複製", "游戏", "复制"],
  "ui.transpose": KEY_WORDS,
  "ui.keyMode": KEY_WORDS,
  "ui.soundMap": ["스펙트로그램", "스펙트럼", "주파수", "원곡 음 보기", "채보", "spectrogram", "spectrum", "スペクトログラム", "頻譜", "频谱"],
  "ui.keepPitch": ["느린 재생", "느리게 듣기", "음정 유지", "테이프", "피치", "slow playback", "preserve pitch", "tape", "スロー再生", "ピッチ維持", "テープ", "慢速播放", "变速不变调", "變速不變調"],
  "ui.keySuggestCommand": ["조표 추천", "조표 추정", "조 찾기", "키 찾기", "detect key", "find key", "key finder", "キー検出", "調を調べる", "偵測調性", "找調", "检测调性", "找调"],
  "ui.addTrackMenu": ["트랙 추가", "new track"],
  "ui.volumeSheet": ["악기별 볼륨", "악기마다", "악보 볼륨", "곡 볼륨", "전체 볼륨", "세기", "음량", "밸런스", "instrument volume", "score volume", "song volume", "balance", "楽器別", "バランス", "樂器", "平衡", "乐器"],
  // 여러 트랙은 "함께 선택"(1.1.5 전 이름 "볼륨 레인에 같이 그리기")으로 고르고 이 명령으로 바꾼다
  "cmd.track.volumeUp": TOGETHER,
  "cmd.track.volumeDown": TOGETHER,
  "ui.addScoreMenu": ["악보 추가", "new score"],
  "ui.bookTurnHere": ["넘어가는 방법", "박자 지키기", "소리 지키기", "쉬고 넘기기", "악보책 쉼", "끊어 쉬기", "keep in time", "keep the sound", "caesura", "タイミングを保つ", "音を保つ", "保持節拍", "保留聲音", "保持节拍", "保留声音"],
  "ui.cutMarkerHere": ["나눌 자리 마커", "악보책 자르기", "여기서 자르기", "book cut marker", "cut marker", "分割位置マーカー", "分割位置標記", "拆分位置标记"],
  "ui.compact": ["최적화", "글자 줄이기", "optimize", "最適化", "最佳化", "优化"],
  "ui.menuFitChars": ["최적화", "글자 줄이기", "optimize", "最適化", "最佳化", "优化"],
  "ui.snapNotes": ["퀀타이즈", "스윙", "셔플", "6-12", "12-24", "quantize", "swing", "shuffle", "クオンタイズ", "スウィング", "スイング", "シャッフル", "量化", "搖擺", "摇摆"],
  "ui.merge": ["화음 줄이기", "reduce chords", "和音を減らす", "減少和弦", "减少和弦"],
  "ui.fitPlan": ["한 번에 맞추기", "트랙 수 맞추기", "합주 트랙 수", "12트랙", "fit in one go", "track count", "一度に合わせる", "トラック数", "一次調整", "音軌數", "一次调整", "音轨数"],
  "ui.fitTrim": ["음 빼기", "음 줄이기", "한 장으로", "한 권으로", "악보책 한 권", "글자 수 초과", "drop notes", "one book", "over the limit", "音を減らす", "1冊", "減少音符", "一本", "减少音符"],
  "ui.labTranscribe": ["채보"],
  "ui.labKeyNames": ["조표", "임시표", "올림표", "내림표", "겹올림표", "겹내림표", "제자리표", "accidental", "sharp", "flat", "double sharp", "enharmonic", "key signature", "臨時記号", "シャープ", "フラット", "異名同音", "臨時記號", "升降記號", "临时记号", "升降号"],
  "cmd.event.printLine": PRINT_BREAK,
  "cmd.event.printPage": PRINT_BREAK,
  "cmd.event.printClear": PRINT_BREAK,
  "cmd.note.nameNext": ENHARMONIC,
  "cmd.note.namePrev": ENHARMONIC,
  "cmd.note.nameAuto": ENHARMONIC,
  "cmd.note.ottavaUp": OTTAVA,
  "cmd.note.ottavaDown": OTTAVA,
  "cmd.note.ottavaOff": OTTAVA,
  "ui.partOneStaff": ["파트보", "한 단", "바이올린", "류트", "기타", "첼로", "one staff", "strings", "パート譜", "1段", "分譜", "同一行", "分谱"],
  "ui.partSounding": ["실음", "이조", "옥타브", "concert pitch", "transpose", "octave", "実音", "オクターブ", "實音", "八度", "实音"],
  "ui.labDrumStaff": ["드럼 악보", "드럼 보기", "큰북", "심벌즈", "타악기", "drum notation", "drum score", "percussion", "cymbal", "bass drum", "ドラム", "打楽器", "バスドラム", "シンバル", "鼓譜", "打擊樂", "大鼓", "鼓谱", "打击乐"],
  "ui.labDrumNames": ["드럼", "소리 이름", "건반 이름", "킥", "스네어", "하이햇", "drum", "drum names", "kick", "snare", "hi-hat", "ドラム", "音の名前", "スネア", "ハイハット", "爵士鼓", "鼓", "架子鼓", "军鼓", "踩镲"],
  "ui.labDrumNamesShort": ["드럼", "약어", "BD", "SD", "drum", "abbreviation", "ドラム", "略号", "爵士鼓", "縮寫", "架子鼓", "缩写"],
  "ui.labEnsemble": ["역할표", "인원", "연주자", "맡을 사람", "role list", "players", "担当表", "人数", "演奏者", "分工表", "人數"],
  "ui.transcribeLoop": ["채보", "구간 채보", "구간 받아 적기", "transcribe section", "区間採譜", "區段採譜", "区段扒谱"],
  "ui.share": ["공유 링크", "링크", "보내기", "주소", "share link", "send", "url", "リンク", "送る", "链接", "連結", "发送", "傳送"],
  "ui.driveSave": ["구글", "클라우드", "동기화", "아이패드", "이어 쓰기", "google drive", "cloud", "sync", "クラウド", "同期", "云端", "雲端", "同步"],
  "ui.driveOpen": ["구글", "클라우드", "동기화", "아이패드", "이어 쓰기", "google drive", "cloud", "sync", "クラウド", "同期", "云端", "雲端", "同步"],
  "ui.labDriveAuto": ["구글", "클라우드", "동기화", "아이패드", "이어 쓰기", "google drive", "cloud", "sync", "クラウド", "同期", "云端", "雲端", "同步"],
  "ui.driveSyncNow": ["구글", "클라우드", "동기화", "아이패드", "이어 쓰기", "google drive", "cloud", "sync", "クラウド", "同期", "云端", "雲端", "同步"],
  "ui.labStemWav": ["스템", "분리 저장", "파트별", "stems", "stem export", "ステム", "パラデータ", "分轨导出", "分軌匯出"],
  "ui.backupSaveCommand": ["백업 받기", "압축", "backup", "export all songs", "バックアップ", "圧縮", "備份", "备份"],
  "ui.backupOpen": ["복원", "압축", "restore backup", "unzip", "復元", "還原備份", "还原备份"],
  // 끊겨 들리는 음을 고치려는 사람은 스타카토로도 찾는다 (받아 적은 빠른 음이 스타카토처럼 들려서)
  "ui.labLegato": ["레가토", "잇기", "이어 붙이기", "legato", "join notes", "レガート", "音をつなぐ", "圓滑奏", "圆滑奏", ...CHOPPY, ...STACCATO],
  "ui.labGate": STACCATO,
  "ui.recordTakesAgain": [...TAKES, "펀치 인", "punch in", "retake", "パンチイン", "插入录音", "插入錄音"],
  "ui.midiOut": ["신디사이저", "신디", "외부 음원", "가상 악기", "VST", "외부 MIDI", "synth", "midi out", "virtual instrument", "シンセ", "外部音源", "ソフト音源", "合成器", "虛擬樂器", "虚拟乐器"],
  "ui.tapEntry": ["청음", "받아 적기", "리듬 넣기", "리듬 입력", "탭 입력", "두드리기", "tap", "rhythm entry", "ear training", "transcribe", "タップ", "耳コピ", "リズム入力", "聽寫", "聽音", "節奏輸入", "听写", "扒谱", "节奏输入"],
  "ui.recordTakesPrev": TAKES,
  "ui.recordTakesNext": TAKES,
  "ui.recordTakesByBar": [...TAKES, "컴핑", "comping", "コンピング"],
  "ui.loopBars": ["루프", "펀치 인", "loop recording", "punch in", "パンチイン"],
  "ui.fastRunFix": ["음 씹힘", "틱밀기", "주선율 먼저 시작", "dropped notes"],
  "ui.tempoChange": ["템포 변경"],
  "ui.pickCommand": ["다른 소리로 듣기", "음색", "악기 변경", "sound pack", "listen with another sound", "サウンドパック", "別の音で聴く", "音色包", "用其他聲音試聽", "用其他声音试听"],
};

/** 화면 글(지금 언어)의 다른 언어 이름, 옛 이름, 비슷한 말. 되찾지 못하면 빈 목록 */
export function otherNames(label: string, locale: Locale): string[] {
  const own = trimLabel(label);
  const out = new Set<string>();
  for (const key of keysFor(locale, label)) {
    for (const l of LOCALES) {
      const text = trimLabel(translate(l, key));
      if (text && text !== own) out.add(text);
    }
    for (const old of OLD_BY_KEY[key] ?? []) out.add(old);
    for (const word of SAME_MEANING[key] ?? []) out.add(word);
  }
  for (const name of [own, ...out]) for (const [now, old] of OLD_BY_TEXT) if (now.test(name)) for (const o of old) out.add(o);
  for (const name of [own, ...out]) out.add(reword(name, OLD_WORDS_1_1));
  for (const name of [own, ...out]) out.add(oldWording(name));
  out.delete(own);
  return [...out];
}

export interface CommandListOptions {
  readonly locale: Locale;
  /** 흐린 명령 줄 아래 쓸 까닭 (없으면 흐리게만) */
  readonly reason?: string | undefined;
}

/** 메뉴 덩이들을 명령 목록으로 펼친다 (메뉴 차례 그대로) */
export function menuCommands(sources: readonly MenuSource[], options: CommandListOptions): CommandEntry[] {
  const out: CommandEntry[] = [];
  const names = new Map<string, string[]>();
  const aliases = (label: string) => {
    let got = names.get(label);
    if (!got) names.set(label, (got = otherNames(label, options.locale)));
    return got;
  };
  const push = (action: MenuAction, path: readonly string[], parentDisabled: boolean) => {
    const disabled = parentDisabled || !!action.disabled;
    out.push({
      id: `c${out.length}`,
      label: action.label,
      path,
      hint: action.hint,
      disabled,
      reason: disabled ? options.reason : undefined,
      checked: action.checked,
      title: action.title,
      keywords: aliases(action.label),
      pathKeywords: path.flatMap(aliases),
      run: action.run,
    });
  };
  for (const source of sources) {
    const top = source.label ? [source.label] : [];
    for (const item of source.items) {
      if ("separator" in item) continue;
      if ("items" in item) {
        for (const child of item.items) if (!("separator" in child)) push(child, [...top, item.label], !!item.disabled);
        continue;
      }
      push(item, top, false);
    }
  }
  return out;
}
