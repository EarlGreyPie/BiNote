<script lang="ts" module>
  /** 롤에 그릴 트랙: 고른 트랙만 / 고른 트랙의 악보 / 곡 전체 */
  /** part = 선택한 트랙이 든 파트 (같은 악보에서 같은 악기, scoreParts). 실험실에서만 */
  export type RollLayer = "track" | "part" | "score" | "all";

  /** 박자표 위 숫자로 고를 수 있는 값 (박자 넣기 창·changeMeter와 같은 1-32) */
  const METER_BEATS = Array.from({ length: 32 }, (_, b) => b + 1);

  /** 새 음 길이 이름 (타브 숫자판도 쓴다) */
  export function lengthLabel(l: LengthName): string {
    if (l === "grid") return t("ui.noteLengthGrid");
    if (looseView.outside(l)) return `l${l} · ${t("ui.looseOutside")}`;
    if (["3", "6", "12", "24", "48"].includes(l)) return t("ui.noteLengthTriplet", { n: l });
    // 2의 거듭제곱이 아닌 길이 숫자는 잇단음. 정해 둔 잇단음이면 몇 분 몇 잇단인지 붙인다
    const p = lengthNumber(l);
    if (p === undefined || (p.length & (p.length - 1)) === 0) return `l${l}`;
    const tp = tupletPrefs.tuplet;
    return tupletName(tp) === l ? t("ui.noteLengthTuplet", { n: l, base: tupletBaseLabel(tp.base, tp.dotted), count: tp.count }) : t("ui.noteLengthTupletPlain", { n: l });
  }

  /** 잇단음 바탕 음표 이름 ("4분", "점4분") */
  export function tupletBaseLabel(base: number, dotted: boolean): string {
    if (base === 1) return t(dotted ? "ui.tupletBaseWholeDotted" : "ui.tupletBaseWhole");
    return t(dotted ? "ui.tupletBaseDotted" : "ui.tupletBaseName", { n: base });
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { flushSync } from "svelte";
  import { KEY_FIFTHS, type KeySuggestion, METER_UNITS } from "@mmlce/core";
  import { keyOptionLabel, keySuggestOptions } from "./keyLabel";
  import { pickedFifths } from "./keySuggest";
  import { t } from "./i18n.svelte";
  import { mediaAccept } from "./fileAccept";
  import Icon from "./Icon.svelte";
  import { buttonNamesOn, labs } from "./labs.svelte";
  import { buttonName } from "./buttonName";
  import Menu, { type MenuItem } from "./Menu.svelte";
  import VolumeBox from "./VolumeBox.svelte";
  import { lengthNumber, tupletName, TUPLET_PICK } from "./tuplet";
  import { looseView } from "./looseView.svelte";
  import { tupletPrefs } from "./tupletPrefs.svelte";
  import { CUSTOM_TUNING, stringsLetters, TUNINGS, type TuningChoice, type TuningName } from "./tunings";
  import TuningDialog from "./TuningDialog.svelte";
  import { type LengthName, type NoteLength, type Orientation, type RollTool } from "./roll";
  import type { ViewMode } from "./viewRules";
  import type { StaffTap, StaffTools } from "./staffSelect";

  /** 보기별 도구줄: 피아노롤이면 입력 도구·박자·격자·줌·마디·레이어, 타브면 튜닝·카포·격자 */
  interface Props {
    viewMode: ViewMode;
    onview: (mode: ViewMode) => void;
    /** 단축키 안내 (툴팁에 붙인다) */
    tabHint: string;
    tool: RollTool;
    /** 고르기 도구로 고른 음을 끌어 옮길 수 있는지 (자물쇠를 풀면 true) */
    selectMove: boolean;
    onselectmove: (on: boolean) => void;
    meter: { beats: number; unit: number };
    onmeter: (beats: number, unit: number) => void;
    /** 조표 맞춤 입력 (피아노롤) */
    keyLock: boolean;
    onkeylock: (on: boolean) => void;
    /** 재생 커서 자리의 조표와, 고르면 그 조표 구간의 값을 바꾼다 */
    keyFifths: number;
    onkeyfifths: (fifths: number) => void;
    /** 조표가 없는 곡의 조표 제안 (실험실 keySuggest). 조표 칸을 열 때 부른다 */
    keySuggest?: (() => KeySuggestion | undefined) | undefined;
    division: number;
    /** 고를 수 있는 격자 (목록 칸 + 잇단음 칸) */
    divisions: readonly number[];
    /** 새 음 → 잇단음…: 잇단음 정하기 창을 연다 */
    ontuplet: () => void;
    /** 새 음 길이 */
    noteLength: NoteLength;
    /** 고를 수 있는 새 음 길이 (게임 한도로 거른 목록, lengthsFor) */
    noteLengths: readonly NoteLength[];
    inputVolume: number | undefined;
    volumeMin: number;
    volumeMax: number;
    /** 고른 음 v의 [가장 작은 값, 가장 큰 값] (같으면 둘이 같다). 고른 음이 없으면 undefined */
    selectedVolume: readonly [number, number] | undefined;
    /** 고른 음을 모두 한 값으로 (목록) */
    onselectedvolume: (vol: number) => void;
    /** 고른 음을 음마다 ±by (−/+ 단추, 차이를 지킨다) */
    onselectedvolumestep: (by: number) => void;
    /** 피아노롤 도구 단축키 (단추 풀이와 이름표에 붙인다). 키가 없으면 undefined */
    toolKeys?: { readonly pen: string | undefined; readonly select: string | undefined; readonly eraser: string | undefined; readonly split: string | undefined };
    /** 마디 넣기·빼기 단축키 (메뉴 옆에 보이고 단추 풀이에 붙인다). 키가 없으면 undefined */
    barKeys: { readonly insert: string | undefined; readonly delete: string | undefined };
    /** 마디 넣기·빼기. 커서가 없으면 앱이 곡 처음에서 한다 (곡이 열려 있으면 늘 켜져 있다) */
    onbar: (kind: "insert" | "delete") => void;
    /** 전체 보기 (피아노롤 기본 배치. 타브 확대는 타브 아래 띠에 있다) */
    onfit: () => void;
    /** 확대·축소 (피아노롤 기본 배치) */
    onzoom: (axis: "time" | "pitch", factor: number) => void;
    layer: RollLayer;
    /** 레이어 "파트"를 보인다 (실험실) */
    partLayer?: boolean;
    /** 좁은 화면(세로·1700px 이하): 피아노롤 기본 배치의 높이 확대 단추를 ⋯ 메뉴로 넘긴다 (단추 자리·모양은 바꾸지 않는다) */
    compact: boolean;
    tuningName: TuningChoice;
    /** 지금 튜닝의 줄 높이 (튜닝 칩 줄임 표기 "EADGBE") */
    strings: readonly number[];
    /** 직접 입력 튜닝의 줄임 표기 (지금 튜닝이 직접 입력일 때) */
    customLabel?: string | undefined;
    capo: number;
    showEvents: boolean;
    orientation: Orientation;
    sideBySide: boolean;
    /** 나란히가 뜻이 있는지 (가로 화면 · 패널 옆일 때만) */
    canSide: boolean;
    loadingReference: boolean;
    onreference: (event: Event) => void;
    onvideo: (event: Event) => void;
    ontool: (tool: RollTool) => void;
    ondivision: (division: number) => void;
    onnotelength: (length: NoteLength) => void;
    onlayer: (layer: RollLayer) => void;
    ontuning: (name: TuningName) => void;
    /** 직접 입력 창 열기 (악보가 없으면 없다) */
    oncustomtuning?: (() => void) | undefined;
    oncapo: (capo: number) => void;
    /** 타브 그대로 튜닝 바꾸기 창 열기. 없으면 단추를 숨긴다 (고른 트랙이 없을 때) */
    onretune?: (() => void) | undefined;
    ontoggleevents: () => void;
    ontoggleorientation: () => void;
    /** 트랙 패널 자리: 옆(가로) / 아래(세로). 세로 화면에서는 늘 아래라 단추를 숨긴다 */
    dock: "right" | "bottom";
    canDock: boolean;
    ondock: (dock: "right" | "bottom") => void;
    /**
     * 고른 배치 (설계_창배치_새로짜기 15-2). 있으면 배치 단추가 [가로 | 세로 | 새 배치] 세 칸이 된다 (1.1.0-beta.12부터 늘 넘긴다).
     * 없으면 두 칸만
     */
    layoutChoice?: "classic" | "new" | undefined;
    onlayout?: ((layout: "classic" | "new") => void) | undefined;
    ontoggleside: () => void;
    /** 새 배치: 박자는 위 띠 숫자판으로, 확대는 롤 안 단추만 (도구 줄을 덜어낸다) */
    newLayout?: boolean;
    /** 보기 전환을 도구 줄에 둘지 (새 배치는 위 띠로 올리고, 위 띠가 좁아 접히면 여기로 내린다) */
    viewSwitch?: boolean;
    /** 도구 줄 맨 앞에 둘 것 (새 배치: 접힌 트랙 목록 칸을 펴는 › 단추. 칸 바로 옆 자리) */
    lead?: Snippet | undefined;
    /** 도구 줄 맨 끝(⋯ 오른쪽)에 둘 것 (새 배치: 접힌 살펴보기 칸을 펴는 ‹ 단추) */
    trail?: Snippet | undefined;
    /** 타브 도구 묶음 (숫자판의 고르기·화음·잇기와 같은 값·함수) */
    tabSelecting?: boolean;
    ontabselect?: ((on: boolean) => void) | undefined;
    tabChord?: boolean;
    ontabchord?: ((on: boolean) => void) | undefined;
    ontabtie?: (() => void) | undefined;
    /** 오선보 편집 도구 상태 (오선보 탭이 알린 값). 없거나 편집이 아니면 도구 묶음을 그리지 않는다 */
    staffTools?: StaffTools | undefined;
    onstafftool?: ((kind: "select" | "entry" | "repitch" | "add" | "pad") => void) | undefined;
    onstafftap?: ((tap: StaffTap) => void) | undefined;
    /** ⋯ 메뉴의 "다른 트랙 진하기 ▸" (지금 보기 값만 바꾼다. 앱이 만들어 넘긴다) */
    otherTracksMenu?: MenuItem | undefined;
    /** ⋯ 메뉴의 "오선보 표기 ▸" (실험실 staffPolish). 세 보기에서 같다 */
    notationMenu?: MenuItem | undefined;
  }

  let {
    otherTracksMenu,
    notationMenu,
    lead,
    trail,
    viewMode,
    onview,
    tabHint,
    tool,
    selectMove,
    onselectmove,
    meter,
    onmeter,
    keyLock,
    onkeylock,
    keyFifths,
    onkeyfifths,
    keySuggest,
    division,
    divisions,
    ontuplet,
    noteLength,
    noteLengths,
    inputVolume = $bindable(),
    volumeMin,
    volumeMax,
    selectedVolume,
    onselectedvolume,
    onselectedvolumestep,
    toolKeys,
    barKeys,
    onbar,
    onfit,
    onzoom,
    layer,
    partLayer = false,
    compact,
    tuningName,
    strings,
    capo,
    showEvents,
    orientation,
    sideBySide,
    canSide,
    loadingReference,
    onreference,
    onvideo,
    ontool,
    ondivision,
    onnotelength,
    onlayer,
    ontuning,
    customLabel,
    oncustomtuning,
    oncapo,
    onretune,
    ontoggleevents,
    ontoggleorientation,
    dock,
    canDock,
    ondock,
    layoutChoice,
    onlayout,
    ontoggleside,
    newLayout = false,
    viewSwitch = true,
    tabSelecting = false,
    ontabselect,
    tabChord = false,
    ontabchord,
    ontabtie,
    staffTools,
    onstafftool,
    onstafftap,
  }: Props = $props();

  /** 새 음 길이 고르기. 잇단음…이면 창을 열고 고르기 칸은 지금 길이로 되돌린다 */
  function pickLength(e: Event & { currentTarget: HTMLSelectElement }) {
    const value = e.currentTarget.value;
    if (value !== TUPLET_PICK) return onnotelength(value as NoteLength);
    e.currentTarget.value = noteLength;
    ontuplet();
  }

  /**
   * 조표 칸의 추천 줄 (실험실 keySuggest). 칸을 열 때만 계산해 넣고 닫으면 뺀다.
   * 추천 줄은 목록보다 길어 칸이 넓어지므로, 여는 동안 폭을 묶어 도구 줄이 밀리지 않게 한다
   */
  let keyPicks = $state.raw<ReturnType<typeof keySuggestOptions>>([]);
  let keyWidth = $state<number | undefined>(undefined);
  function openKeyPicks(e: Event & { currentTarget: HTMLSelectElement }) {
    const picks = keySuggestOptions(keySuggest?.());
    if (picks.length > 0 && keyWidth === undefined) keyWidth = e.currentTarget.getBoundingClientRect().width;
    keyPicks = picks;
  }
  function closeKeyPicks() {
    keyPicks = [];
    keyWidth = undefined;
  }
  function pickKey(e: Event & { currentTarget: HTMLSelectElement }) {
    const fifths = pickedFifths(e.currentTarget.value);
    // 추천 줄을 빼기 전에 목록의 같은 조표로 옮긴다 (0을 선택하면 keyFifths가 그대로라 저절로 옮겨지지 않는다)
    e.currentTarget.value = String(fifths);
    closeKeyPicks();
    onkeyfifths(fifths);
  }

  let referenceInput: HTMLInputElement;
  let videoInput: HTMLInputElement;

  /** 원곡 고르기 창을 연다 (원곡을 아직 안 불러온 곡의 원곡 줄 단추가 쓴다) */
  export function pickReference(): void {
    referenceInput.click();
  }

  /** 배경 영상 고르기 창을 연다 (파일 → 가져오기 ▸ 가 쓴다. 피아노롤에서만) */
  export function pickVideo(): void {
    videoInput.click();
  }

  /** 단추 풀이 뒤에 붙이는 단축키 (" (Alt+I)"). 키가 없으면 빈 글 */
  const keyNote = (key: string | undefined) => (key ? ` (${key})` : "");
  const LAYERS = $derived<readonly RollLayer[]>(partLayer ? ["track", "part", "score", "all"] : ["track", "score", "all"]);
  const layerLabel = (l: RollLayer) => t(l === "track" ? "ui.layerTrack" : l === "part" ? "ui.layerPart" : l === "score" ? "ui.layerScore" : "ui.layerAll");

  /** 실험실: 아이콘 단추에 올리면 이름표 */
  const names = $derived(buttonNamesOn());

  /** 튜닝·카포 창 (튜닝 칩이나 ⋯ 메뉴가 연다) */
  let tuningOpen = $state(false);
  /** 튜닝 칩 글: 넓으면 "표준 (EADGBE) · 카포 0", 좁으면(tight) "EADGBE · 카포 0" */
  const tuningChip = $derived.by(() => {
    const letters = stringsLetters(strings);
    const name = tight ? letters : tuningName === CUSTOM_TUNING ? `${t("ui.tuningCustom")} (${letters})` : t(TUNINGS[tuningName].key);
    return `${name} · ${t("ui.capoN", { n: capo })}`;
  });

  /**
   * 도구줄이 한 줄에 안 들어가면 실제로 넘치는지 재서 정한 차례대로 접는다 (폭 숫자로 정하지 않는다).
   * 단추 자리는 접어도 바뀌지 않고 모양만 줄거나 ⋯ 메뉴로 간다 (설계_타브_상단_배치 3장 "자리는 하나"):
   * 1. 마디 넣기·빼기 글 떼기(barIcons) 2. 칸 이름을 떼어 값 안에 넣기(tight, "새 음: 격자대로") 3. 그 선택 칸 폭 줄이기(narrow, 끝나고 자리가 남으면 되돌린다)
   * 4. 가로·세로 전환 → ⋯(dockFolded) 5. 피아노롤·오선보 레이어 / 타브 튜닝 칩 → ⋯(layerFolded / tuningFolded)
   * 6. 피아노롤 기본 배치 확대 묶음(실험실 "파트" 레이어가 있으면 4보다 먼저) / 타브 화음·잇기 → ⋯(zoomFolded / tabExtrasFolded)
   * 7. 조표 맞춤 → ⋯(keyLockFolded) 8. 마디 넣기·빼기 → ⋯(barsFolded) 9. 오선보 더해 선택·입력판 → ⋯(staffExtrasFolded)
   * 10. 볼륨 −/+ → ⋯(volumeStepsFolded) 11. 격자 이름 빼기(gridNameless) 12. 폭 한 번 더 줄이기(slim) 13. 값 안의 이름 모두 빼기(nameless).
   * 7부터는 아이패드 세로처럼 트랙 목록까지 연 좁은 화면에서 버튼이 ⋯ 밑에 깔리지 않게 하는 마지막 단계다.
   * 그래도 넘치면(700px 안팎) 폰처럼 옆으로 민다(scrolls)
   */
  let bar = $state<HTMLDivElement | undefined>(undefined);
  let barIcons = $state(false);
  let tight = $state(false);
  let dockFolded = $state(false);
  let layerFolded = $state(false);
  let tuningFolded = $state(false);
  let zoomFolded = $state(false);
  /** 타브 화음·잇기 단추를 뺀다 (⋯ 메뉴로 가고, 숫자판에도 같은 단추가 있다). 좁은 터치 화면에서 입력 칸이 ⋯ 밑에 깔리지 않게 */
  let tabExtrasFolded = $state(false);
  let keyLockFolded = $state(false);
  let barsFolded = $state(false);
  let staffExtrasFolded = $state(false);
  let volumeStepsFolded = $state(false);
  /** 선택 칸 폭을 한 번 더 줄인다 */
  let narrow = $state(false);
  /** 그래도 넘치면 값 안의 이름도 뺀다 (600px 안팎. 이름은 풍선말·화면 낭독기에 남는다) */
  let nameless = $state(false);
  /** 격자 이름만 먼저 뺀다 (1/16은 이름 없이도 알아보기 쉽다) */
  let gridNameless = $state(false);
  const valueNames = $derived(tight && !nameless);
  /** 이름은 남기고 폭을 한 번 더 줄인다 ("새 음: 격…") */
  let slim = $state(false);
  /** 다 접고도 넘쳐 옆으로 미는 도구줄 (폰) */
  let scrolls = $state(false);
  function fitBar() {
    const el = bar;
    if (!el) return;
    barIcons = false;
    tight = false;
    dockFolded = false;
    layerFolded = false;
    tuningFolded = false;
    zoomFolded = false;
    tabExtrasFolded = false;
    keyLockFolded = false;
    barsFolded = false;
    staffExtrasFolded = false;
    volumeStepsFolded = false;
    narrow = false;
    gridNameless = false;
    slim = false;
    nameless = false;
    scrolls = false;
    flushSync();
    const over = () => el.scrollWidth > el.clientWidth + 1;
    const fits = (change: () => void) => {
      change();
      flushSync();
      return !over();
    };
    const steps: (() => void)[] = [
      () => (barIcons = true),
      () => (tight = true),
      () => (narrow = true),
      // 레이어가 넷이면(실험실 "파트") 확대 묶음부터: 같은 버튼이 롤 오른쪽 아래에 늘 있어, 배치 단추를 감추는 것보다 낫다
      ...(viewMode === "roll" && partLayer ? [() => (zoomFolded = true)] : []),
      () => (dockFolded = true),
      () => {
        if (viewMode === "tab") tuningFolded = true;
        else layerFolded = true;
      },
      () => {
        if (viewMode === "tab") tabExtrasFolded = true;
        else zoomFolded = true;
      },
    ];
    // 폰 폭은 더 접어도 한 줄에 다 들어가지 않아 지금처럼 옆으로 민다. 그보다 넓으면 남은 버튼까지 접어 한 줄에 맞춘다
    if (el.clientWidth >= 600)
      steps.push(
        () => (keyLockFolded = true),
        () => (barsFolded = true),
        () => (staffExtrasFolded = true),
        () => (volumeStepsFolded = true),
        () => (gridNameless = true),
        () => (slim = true),
        () => {
          slim = false;
          nameless = true;
        },
      );
    for (const step of steps) {
      if (!over()) break;
      step();
      flushSync();
    }
    scrolls = over();
    // 그래도 넘치면 어차피 옆으로 민다: 읽히지 않게 눌러 둘 까닭이 없으므로 이름과 폭을 되돌린다
    if (scrolls) {
      narrow = gridNameless = slim = nameless = false;
      return;
    }
    // 뒤에서 접은 버튼 덕에 자리가 남으면 줄였던 선택 칸을 다시 편다
    if (slim && !fits(() => (slim = false))) slim = true;
    else if (narrow && !fits(() => (narrow = false))) narrow = true;
  }
  $effect(() => {
    const el = bar;
    if (!el) return;
    const observer = new ResizeObserver(() => fitBar());
    observer.observe(el);
    return () => observer.disconnect();
  });
  // 도구줄 내용이 바뀌면 다시 잰다 (보기, 좁은 도구줄, 실험실, 언어, 도구, 조표 맞춤 칸, 폭이 값을 따라가는 격자·새 음·입력 v)
  $effect(() => {
    void [viewMode, compact, staffTools?.editing, labs.on, canDock, layoutChoice, t("ui.dockSide"), tuningName, capo, newLayout, viewSwitch, tool, keyLock, selectedVolume?.join(), inputVolume, division, noteLength, !!lead, !!trail, partLayer];
    queueMicrotask(fitBar);
  });

  /** 격자·새 음 항목 글. 이름을 뺀 좁은 도구줄에서는 지금 값 앞에 이름을 넣는다 ("격자 1/16", "새 음: 격자대로") */
  const gridText = (d: number) => (valueNames && !gridNameless && d === division ? t("ui.gridValue", { value: `1/${d}` }) : `1/${d}`);
  function lengthOption(l: NoteLength): string {
    const text = looseView.outside(l) ? `l${l}` : lengthLabel(l);
    if (!valueNames || l !== noteLength) return text;
    return l === "grid" ? t("ui.noteLengthGridValue") : t("ui.noteLengthValue", { value: text });
  }

  /** 새 배치를 골라 둔 채 가로·세로를 누르면 기본 배치로 돌아가 그 자리로 둔다 */
  const inNew = $derived(layoutChoice === "new");
  function pickDock(d: "right" | "bottom") {
    if (inNew) onlayout?.("classic");
    ondock(d);
  }
  /**
   * ⋯ 메뉴의 배치 항목. 이전 배치에서 도구 줄이 좁아 배치 단추를 접었을 때는 "배치 ▸" 묶음(가로 · 세로 · 새 배치).
   * 새 배치(1.1.0-beta.12부터 처음 값, 배치 단추를 도구 줄에서 뺌)에서는 맨 아래에 "이전 배치로 바꾸기" 한 줄을 둔다 (classicItem).
   * 다른 길은 보기 → 화면 배치 ▸ 와 명령 찾기다
   */
  const layoutGroup: MenuItem[] = $derived(
    !newLayout && canDock && dockFolded
      ? [
          {
            label: t("ui.menuShellLayout"),
            title: t("ui.dockSwitchHelp"),
            items: [
              { label: t("ui.dockSide"), title: t("ui.dockSideHelp"), checked: !inNew && dock === "right", run: () => pickDock("right") },
              { label: t("ui.dockStack"), title: t("ui.dockStackHelp"), checked: !inNew && dock === "bottom", run: () => pickDock("bottom") },
              ...(layoutChoice !== undefined ? [{ label: t("ui.layoutNew"), title: t("ui.layoutNewSegHelp"), checked: inNew, run: () => onlayout?.("new") }] : []),
            ],
          },
          { separator: true } as const,
        ]
      : [],
  );

  const classicItem: MenuItem[] = $derived(
    newLayout ? [{ separator: true } as const, { label: t("ui.layoutToClassic"), title: t("ui.layoutClassicHelp"), run: () => onlayout?.("classic") }] : [],
  );

  /** 이 보기의 도구 줄에 입력 칸(조표 맞춤 등)이 있는지. 편집을 끈 오선보에는 없다 */
  const hasInputs = $derived(viewMode !== "staff" || !!staffTools?.editing);
  /** 볼륨 −/+ 한 번: 선택한 음이 있으면 음마다 ±1, 없으면 새 음의 v (VolumeBox와 같다) */
  function stepVolume(by: number) {
    if (selectedVolume) return onselectedvolumestep(by);
    inputVolume = Math.min(volumeMax, Math.max(volumeMin, (inputVolume ?? Math.round((volumeMin + volumeMax) / 2)) + by));
  }
  /** 좁아서 도구 줄에서 뺀 마디·입력 버튼 (도구 줄 차례대로) */
  const foldedInputs: MenuItem[] = $derived.by(() => {
    const items: MenuItem[] = [];
    if (staffExtrasFolded && viewMode === "staff" && staffTools?.editing && onstafftool) {
      const st = staffTools;
      items.push(
        { label: t("ui.staffAddPick"), title: t("ui.staffAddPickHelp"), checked: st.add, run: () => onstafftool("add") },
        { label: t("ui.staffPad"), title: t("ui.staffPadHelp"), checked: st.pad, run: () => onstafftool("pad") },
      );
    }
    if (barsFolded)
      items.push(
        { label: t("ui.insertBar"), title: t("ui.barHelp") + keyNote(barKeys.insert), run: () => onbar("insert") },
        { label: t("ui.deleteBar"), title: t("ui.barHelp") + keyNote(barKeys.delete), run: () => onbar("delete") },
      );
    if (volumeStepsFolded && hasInputs && (viewMode !== "staff" || selectedVolume)) {
      const name = t(selectedVolume ? "ui.volumeSelected" : "ui.volumeInput");
      items.push({ label: `${name} +1`, run: () => stepVolume(1) }, { label: `${name} −1`, run: () => stepVolume(-1) });
    }
    if (keyLockFolded && hasInputs) {
      items.push({ label: t("ui.keyLock"), title: t("ui.keyLockHelp"), checked: keyLock, run: () => onkeylock(!keyLock) });
      if (keyLock) items.push({ label: t("ui.event.key"), items: [...keySuggestOptions(keySuggest?.()).map((p) => ({ label: p.label, run: () => onkeyfifths(p.fifths) })), ...KEY_FIFTHS.map((f) => ({ label: keyOptionLabel(f), checked: keyFifths === f, run: () => onkeyfifths(f) }))] });
    }
    return items.length > 0 ? [...items, { separator: true } as const] : [];
  });
  /** 접은 레이어 (피아노롤·오선보) */
  const layerItems = $derived(LAYERS.map((l) => ({ label: `${t("ui.layer")}: ${layerLabel(l)}`, checked: layer === l, run: () => onlayer(l) })));

  const moreMenu: MenuItem[] = $derived([
    ...layoutGroup,
    ...foldedInputs,
    ...(viewMode === "tab" && tabExtrasFolded
      ? [
          { label: t("ui.fretPadChord"), title: t("ui.fretPadChordHelp"), checked: tabChord, run: () => ontabchord?.(!tabChord) },
          { label: t("ui.fretPadTie"), title: t("ui.fretPadTieHelp"), run: () => ontabtie?.() },
        ]
      : []),
    ...(viewMode === "tab" && tuningFolded
      ? [{ label: t("ui.tuningCapoMenu") + "…", title: t("ui.tuningChipHelp"), run: () => (tuningOpen = true) }, { separator: true } as const]
      : []),
    ...(viewMode === "staff" && staffTools?.editing && onstafftap
      ? [
          ...(["select", "roll"] as const).map((tap) => ({
            label: `${t("ui.staffTap")}: ${t(tap === "select" ? "ui.staffTapSelect" : "ui.staffTapRoll")}`,
            title: t("ui.staffTapHelp"),
            checked: staffTools.tap === tap,
            run: () => onstafftap(tap),
          })),
          { separator: true } as const,
        ]
      : []),
    ...(viewMode === "roll"
      ? [
          { label: t("ui.events"), title: t("ui.eventsHelp"), checked: showEvents, run: ontoggleevents },
          { label: t("ui.verticalRoll"), title: t("ui.verticalRollHelp"), checked: orientation === "vertical", run: ontoggleorientation },
          { label: t("ui.sideBySide"), title: t("ui.sideBySideHelp"), checked: canSide && sideBySide, disabled: !canSide, run: ontoggleside },
          ...(layerFolded
            ? [{ separator: true } as const, ...layerItems]
            : []),
          ...(zoomFolded && !newLayout
            ? [
                { separator: true } as const,
                { label: t("ui.fitAll"), title: t("ui.fitAllHelp"), run: onfit },
                { label: t("ui.zoomOutTime"), run: () => onzoom("time", 1 / 1.25) },
                { label: t("ui.zoomInTime"), run: () => onzoom("time", 1.25) },
              ]
            : []),
          ...(compact || (zoomFolded && !newLayout)
            ? [
                { separator: true } as const,
                { label: t("ui.zoomPitchIn"), run: () => onzoom("pitch", 1.25) },
                { label: t("ui.zoomPitchOut"), run: () => onzoom("pitch", 1 / 1.25) },
              ]
            : []),
          { separator: true } as const,
        ]
      : []),
    ...(viewMode === "staff" && layerFolded ? [...layerItems, { separator: true } as const] : []),
    // 다른 트랙 진하기: 세 보기 같은 자리 (설계_고른트랙_시인성 6장)
    ...(notationMenu ? [notationMenu, { separator: true } as const] : []),
    ...(otherTracksMenu ? [otherTracksMenu, { separator: true } as const] : []),
    { label: loadingReference ? t("ui.referenceLoading") : t("ui.reference") + "…", title: t("ui.referenceHelp"), run: () => referenceInput.click() },
    ...(viewMode === "roll" ? [{ label: t("ui.video") + "…", run: () => videoInput.click() }] : []),
    ...classicItem,
  ]);
</script>

{#snippet dockSwitch()}
  {#if canDock && !dockFolded}
    <!-- 배치 단추 (설계_창배치_새로짜기 15-2): "배치" 이름표 + 칸마다 배치 그림. 새 배치가 셋째 칸 (1.1.0-beta.12부터 실험실 없이 늘) -->
    <span class="field dock-field" title={t("ui.dockSwitchHelp")}>
      <!-- 이 이름표는 좁아져도 떼지 않고, 대신 칸 글을 떼고 배치 그림만 남긴다 (무슨 단추인지 알리는 것이 15-2의 목적). 더 좁으면 단추째 ⋯ → 배치 ▸ 로 간다 -->
      <span class="muted" aria-hidden="true">{t("ui.menuShellLayout")}</span>
      <span class="seg dock" role="group" aria-label={t("ui.menuShellLayout")}>
        <button class:on={!inNew && dock === "right"} aria-pressed={!inNew && dock === "right"} aria-label={t("ui.dockSide")} title={t("ui.dockSideHelp")} onclick={() => pickDock("right")}>
          <Icon name="panel-right" size={14} />{#if !tight}{t("ui.dockSide")}{/if}
        </button>
        <button class:on={!inNew && dock === "bottom"} aria-pressed={!inNew && dock === "bottom"} aria-label={t("ui.dockStack")} title={t("ui.dockStackHelp")} onclick={() => pickDock("bottom")}>
          <Icon name="panel-bottom" size={14} />{#if !tight}{t("ui.dockStack")}{/if}
        </button>
        {#if layoutChoice !== undefined}
          <button class:on={inNew} aria-pressed={inNew} aria-label={t("ui.layoutNew")} title={t("ui.layoutNewSegHelp")} onclick={() => onlayout?.("new")}>
            <Icon name="panel-sides" size={14} />{#if !tight}{t("ui.layoutNew")}{/if}
          </button>
        {/if}
      </span>
    </span>
  {/if}
{/snippet}

{#snippet meterField()}
  <!-- 박자 칸: 피아노롤은 재생 커서, 타브는 타브 커서가 든 마디부터 바꾼다 -->
  <span class="field" title={t("ui.meterHelp")}>
    <span class="muted">{t("ui.meter")}</span>
    <!-- 글 칸이 아니라 고르기 칸으로 둔다: 아이패드에서 애플펜슬로 보기(롤·타브) 위쪽을 누르면 손글씨 입력(Scribble)이
         바로 위의 글 칸을 잡아 ".4" 같은 글을 써넣었다. 웹에서는 그 기능을 끌 방법이 없어, 받아 적을 글 칸을 두지 않는다 -->
    <select value={meter.beats} aria-label={t("ui.meter")} onchange={(e) => onmeter(Number(e.currentTarget.value), meter.unit)}>
      {#each METER_BEATS as b (b)}<option value={b}>{b}</option>{/each}
    </select>
    /
    <select value={meter.unit} onchange={(e) => onmeter(meter.beats, Number(e.currentTarget.value))}>
      {#each METER_UNITS as u (u)}<option value={u}>{u}</option>{/each}
    </select>
  </span>
{/snippet}

{#snippet keyLockField()}
  <!-- 조표 맞춤: 피아노롤 입력·MML 편집기 타이핑·MML 키판이 함께 쓴다 (타브 보기에서도 편집기 타이핑에 쓰려고 둘 다 둔다) -->
  <span class="field" title={t("ui.keyLockHelp")}>
    <button class:on={keyLock} aria-pressed={keyLock} onclick={() => onkeylock(!keyLock)}>{t("ui.keyLock")}</button>
    {#if keyLock}
      <select
        value={String(keyFifths)}
        aria-label={t("ui.event.key")}
        style:width={keyWidth === undefined ? undefined : `${keyWidth}px`}
        onpointerdown={openKeyPicks}
        onfocus={openKeyPicks}
        onblur={closeKeyPicks}
        onchange={pickKey}
      >
        {#each keyPicks as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
        {#each KEY_FIFTHS as f (f)}<option value={String(f)}>{keyOptionLabel(f)}</option>{/each}
      </select>
    {/if}
  </span>
{/snippet}

<!-- 마디 넣기·빼기: 세 보기 모두 같은 자리(도구 묶음 바로 뒤) 하나. 넘치면 글만 떼고 아이콘으로(이름 보기 설정이면 이름표) -->
{#snippet barButtons()}
  <span class="group bar-buttons">
    <button class="icon" title={names && barIcons ? undefined : t("ui.insertBar") + ": " + t("ui.barHelp") + keyNote(barKeys.insert)} aria-label={t("ui.insertBar")} use:buttonName={{ on: names && barIcons, name: t("ui.insertBar") }} onclick={() => onbar("insert")}>
      <Icon name="bar-plus" size={barIcons ? 16 : 14} />{#if !barIcons}{t("ui.insertBar")}{/if}
    </button>
    <button class="icon" title={names && barIcons ? undefined : t("ui.deleteBar") + ": " + t("ui.barHelp") + keyNote(barKeys.delete)} aria-label={t("ui.deleteBar")} use:buttonName={{ on: names && barIcons, name: t("ui.deleteBar") }} onclick={() => onbar("delete")}>
      <Icon name="bar-minus" size={barIcons ? 16 : 14} />{#if !barIcons}{t("ui.deleteBar")}{/if}
    </button>
  </span>
  <span class="sep"></span>
{/snippet}

<!-- 입력 칸: 피아노롤·타브가 같은 차례 (격자 → 새 음 → 입력 v → 조표 맞춤). 조표 맞춤은 켜면 칸이 하나 늘어 끝에 둔다 -->
{#snippet inputFields(selectedVol: readonly [number, number] | undefined, staffOnly = false)}
  {#if !staffOnly}
  <label class="field">
    <span class="muted">{t("ui.grid")}</span>
    <span class:value-fit={tight}>
    {#if tight}<span class="now" aria-hidden="true">{gridText(division)}</span>{/if}
    <select value={division} aria-label={t("ui.grid")} class:grouped={divisions.some((d) => looseView.outside(d))} onchange={(e) => ondivision(Number(e.currentTarget.value))}>
      {#each divisions.filter((d) => !looseView.outside(d)) as d (d)}<option value={d}>{gridText(d)}</option>{/each}
      {#if divisions.some((d) => looseView.outside(d))}
        <!-- 이름 뒤에 붙이면 고르기 칸이 넓어져 도구 줄이 넘친다: 묶음 제목으로 두고, 묶음 들여쓰기만큼 넓어지는 것도 막는다 (.grouped) -->
        <optgroup label={t("ui.looseOutside")}>
          {#each divisions.filter((d) => looseView.outside(d)) as d (d)}<option value={d}>{gridText(d)}</option>{/each}
        </optgroup>
      {/if}
    </select>
    </span>
  </label>
  {/if}
  <label class="field" title={t("ui.noteLengthHelp")}>
    <span class="muted">{t("ui.noteLength")}</span>
    <span class:value-fit={tight}>
    {#if tight}<span class="now" aria-hidden="true">{lengthOption(noteLength)}</span>{/if}
    <select value={noteLength} aria-label={t("ui.noteLength")} data-guide="toolbar.noteLength" onchange={pickLength}>
      {#each noteLengths.filter((l) => !looseView.outside(l)) as l (l)}<option value={l}>{lengthOption(l)}</option>{/each}
      {#if noteLengths.some((l) => looseView.outside(l))}
        <optgroup label={t("ui.looseOutside")}>
          {#each noteLengths.filter((l) => looseView.outside(l)) as l (l)}<option value={l}>{lengthOption(l)}</option>{/each}
        </optgroup>
      {/if}
      <option value={TUPLET_PICK}>{t("ui.noteLengthTupletPick")}</option>
    </select>
    </span>
  </label>
  {#if selectedVol}
    <!-- 고른 음 v: 세 보기 같음. 목록 = 한 값으로, −/+ = 음마다 ±1 (차이를 지킨다) -->
    <VolumeBox bind:value={inputVolume} min={volumeMin} max={volumeMax} selected={selectedVol} steps={!volumeStepsFolded} fit={tight} named={valueNames} onselected={onselectedvolume} onstep={onselectedvolumestep} />
  {:else if staffOnly}
    <!-- 오선보: 새 음 · 조표 맞춤만 (입력 v는 오선보 입력이 쓰지 않는다) -->
  {:else}
    <VolumeBox bind:value={inputVolume} min={volumeMin} max={volumeMax} selected={undefined} steps={!volumeStepsFolded} fit={tight} named={valueNames} />
  {/if}
  {#if !keyLockFolded}{@render keyLockField()}{/if}
{/snippet}

{#snippet layerField()}
  <span class="field layer" title={t("ui.layerHelp")}>
    <span class="muted">{t("ui.layer")}</span>
    <span class="seg">
      {#each LAYERS as l (l)}
        <button class:on={layer === l} title={l === "part" ? t("ui.layerPartHelp") : undefined} onclick={() => onlayer(l)}>{layerLabel(l)}</button>
      {/each}
    </span>
  </span>
{/snippet}

<div class="toolbar" class:tight class:narrow class:slim class:nameless={nameless && narrow} class:scrolls role="toolbar" bind:this={bar}>
  {@render lead?.()}
  {#if viewSwitch}
  <span class="seg">
    <button class:on={viewMode === "roll"} aria-pressed={viewMode === "roll"} onclick={() => onview("roll")}>{t("ui.pianoRoll")}</button>
    <button class:on={viewMode === "tab"} aria-pressed={viewMode === "tab"} title={t("ui.tabView") + tabHint} aria-label={t("ui.tabView")} onclick={() => onview("tab")}>{t(tight ? "ui.tabViewShort" : "ui.tabView")}</button>
    <button class:on={viewMode === "staff"} aria-pressed={viewMode === "staff"} title={t("ui.staffTabHelp")} onclick={() => onview("staff")}>{t("ui.staffView")}</button>
  </span>
  <span class="sep"></span>
  {/if}

  <!-- ① 도구 (보기마다 내용만 다르다) -->
  {#if viewMode === "roll"}
    <button class="icon" class:on={tool === "pen"} title={names ? undefined : t("ui.toolPenHelp") + keyNote(toolKeys?.pen)} aria-label={t("ui.toolPen")} use:buttonName={{ on: names, name: t("ui.toolPen") + keyNote(toolKeys?.pen) }} aria-pressed={tool === "pen"} onclick={() => ontool("pen")}>
      <Icon name="pencil" />
    </button>
    <button class="icon" data-guide="toolbar.select" class:on={tool === "select"} title={names ? undefined : t("ui.toolSelectHelp") + keyNote(toolKeys?.select)} aria-label={t("ui.toolSelect")} use:buttonName={{ on: names, name: t("ui.toolSelect") + keyNote(toolKeys?.select) }} aria-pressed={tool === "select"} onclick={() => ontool("select")}>
      <Icon name="pointer" />
    </button>
    {#if tool === "select"}
      <button
        class="icon lockbtn"
        class:on={selectMove}
        title={names ? undefined : selectMove ? t("ui.selectMoveOnHelp") : t("ui.selectMoveOffHelp")}
        aria-label={t("ui.selectMove")} use:buttonName={{ on: names, name: t("ui.selectMove") }}
        aria-pressed={selectMove}
        onclick={() => onselectmove(!selectMove)}
      >
        <Icon name={selectMove ? "lock-open" : "lock"} />
      </button>
    {/if}
    <button class="icon" class:on={tool === "eraser"} title={names ? undefined : t("ui.eraserHelp") + keyNote(toolKeys?.eraser)} aria-label={t("ui.eraser")} use:buttonName={{ on: names, name: t("ui.eraser") + keyNote(toolKeys?.eraser) }} aria-pressed={tool === "eraser"} onclick={() => ontool("eraser")}>
      <Icon name="eraser" />
    </button>
    <button class="icon" class:on={tool === "split"} title={names ? undefined : t("ui.toolSplitHelp") + keyNote(toolKeys?.split)} aria-label={t("ui.toolSplit")} use:buttonName={{ on: names, name: t("ui.toolSplit") + keyNote(toolKeys?.split) }} aria-pressed={tool === "split"} onclick={() => ontool("split")}>
      <Icon name="scissors" />
    </button>
    {#if labs.on}
      <button class="icon" class:on={tool === "reverb"} title={names ? undefined : t("ui.toolReverbHelp")} aria-label={t("ui.toolReverb")} use:buttonName={{ on: names, name: t("ui.toolReverb") }} aria-pressed={tool === "reverb"} onclick={() => ontool("reverb")}>
        <Icon name="reverb" />
      </button>
    {/if}
    <span class="sep"></span>
  {:else if viewMode === "tab" && ontabselect}
    <!-- 타브: 넣기·고르기(숫자판 고르기와 같은 값) · 화음 · 잇기 -->
    <span class="seg edit-tools tab-tools">
      <button class="icon" class:on={!tabSelecting} aria-pressed={!tabSelecting} title={names ? undefined : t("ui.tabToolPenHelp")} aria-label={t("ui.toolPen")} use:buttonName={{ on: names, name: t("ui.toolPen") }} onclick={() => ontabselect(false)}>
        <Icon name="pencil" />
      </button>
      <button class="icon" data-guide="toolbar.tabSelect" class:on={tabSelecting} aria-pressed={tabSelecting} title={names ? undefined : t("ui.fretPadSelectHelp")} aria-label={t("ui.toolSelect")} use:buttonName={{ on: names, name: t("ui.toolSelect") }} onclick={() => ontabselect(true)}>
        <Icon name="pointer" />
      </button>
    </span>
    {#if !tabExtrasFolded}
      <span class="seg flow" role="group" aria-label={t("ui.inputFlow")}><button class:on={!(tabChord)} aria-pressed={!(tabChord)} title={t("ui.inputNextHelp")} onclick={() => ontabchord?.(false)}>{t("ui.inputNext")}</button><button class:on={tabChord} aria-pressed={tabChord} title={t("ui.fretPadChordHelp")} onclick={() => ontabchord?.(true)}>{t("ui.fretPadChord")}</button></span>
      <button data-guide="toolbar.tabTie" title={t("ui.fretPadTieHelp")} aria-label={t("ui.fretPadTie")} onclick={() => ontabtie?.()}>&amp;</button>
    {/if}
    <span class="sep"></span>
  {:else if viewMode === "staff" && staffTools?.editing && onstafftool}
    {@const st = staffTools}
    <!-- 오선보: 음 넣기 · 고르기 · 높이만 다시 넣기는 셋 중 하나 (서로 끄는 사이), 더해 고르기, 입력판(늘 같은 자리. 선택 도구일 때 누르면 음 넣기로 바꾸고 연다) -->
    <span class="seg edit-tools staff-tools">
      <button class="icon" data-guide="toolbar.staffEntry" class:on={st.entry} aria-pressed={st.entry} title={t("ui.staffInputHelp")} aria-label={t("ui.staffInput")} onclick={() => onstafftool("entry")}>
        <Icon name="pencil" size={barIcons ? 16 : 14} />{#if !barIcons}{t("ui.staffInput")}{/if}
      </button>
      <button class="icon" class:on={!st.entry && !st.repitch} aria-pressed={!st.entry && !st.repitch} title={t("ui.staffToolSelectHelp")} aria-label={t("ui.toolSelect")} onclick={() => onstafftool("select")}>
        <Icon name="pointer" size={barIcons ? 16 : 14} />{#if !barIcons}{t("ui.toolSelect")}{/if}
      </button>
      <button class="icon" class:on={st.repitch} aria-pressed={st.repitch} title={t("ui.staffRepitchHelp")} aria-label={t("ui.staffRepitch")} onclick={() => onstafftool("repitch")}>
        <Icon name="arrows-v" size={barIcons ? 16 : 14} />{#if !barIcons}{t("ui.staffRepitch")}{/if}
      </button>
    </span>
    {#if !staffExtrasFolded}
    <button class:on={st.add} aria-pressed={st.add} title={t("ui.staffAddPickHelp")} onclick={() => onstafftool("add")}>{t("ui.staffAddPick")}</button>
    <button class:on={st.pad} aria-pressed={st.pad} title={t("ui.staffPadHelp")} onclick={() => onstafftool("pad")}>{t("ui.staffPad")}</button>
    {/if}
    <span class="sep"></span>
  {/if}

  <!-- ② 마디 -->
  {#if !barsFolded}{@render barButtons()}{/if}

  <!-- ③ 입력 칸 (박자는 기본 배치만. 새 배치는 위 띠 숫자판) -->
  {#if !newLayout}{@render meterField()}{/if}
  {#if viewMode === "roll"}
    {@render inputFields(selectedVolume)}
    {#if !newLayout && !zoomFolded}
    <span class="sep"></span>
    <span class="group" title={t("ui.zoomHelp")}>
      <button class="icon" title={names ? undefined : t("ui.fitAllHelp")} aria-label={t("ui.fitAll")} use:buttonName={{ on: names, name: t("ui.fitAll") }} onclick={onfit}><Icon name="maximize" /></button>
      <button class="icon" title={names ? undefined : t("ui.zoomTimeOut")} aria-label={t("ui.zoomTimeOut")} use:buttonName={{ on: names, name: t("ui.zoomOutTime") }} onclick={() => onzoom("time", 1 / 1.25)}>
        <Icon name="arrows-h" size={14} /><Icon name="minus" size={12} />
      </button>
      <button class="icon" title={names ? undefined : t("ui.zoomTimeIn")} aria-label={t("ui.zoomTimeIn")} use:buttonName={{ on: names, name: t("ui.zoomInTime") }} onclick={() => onzoom("time", 1.25)}>
        <Icon name="arrows-h" size={14} /><Icon name="plus" size={12} />
      </button>
      {#if !compact}
        <button class="icon" title={names ? undefined : t("ui.zoomPitchOut")} aria-label={t("ui.zoomPitchOut")} use:buttonName={{ on: names, name: t("ui.keysSmaller") }} onclick={() => onzoom("pitch", 1 / 1.25)}>
          <Icon name="arrows-v" size={14} /><Icon name="minus" size={12} />
        </button>
        <button class="icon" title={names ? undefined : t("ui.zoomPitchIn")} aria-label={t("ui.zoomPitchIn")} use:buttonName={{ on: names, name: t("ui.keysBigger") }} onclick={() => onzoom("pitch", 1.25)}>
          <Icon name="arrows-v" size={14} /><Icon name="plus" size={12} />
        </button>
      {/if}
    </span>
    {/if}
  {:else if viewMode === "tab"}
    {@render inputFields(selectedVolume)}
  {:else if viewMode === "staff" && staffTools?.editing}
    {@render inputFields(selectedVolume, true)}
  {/if}

  <span class="spacer"></span>

  <!-- ④ 이 보기만의 설정 (오른쪽) -->
  {#if viewMode === "tab"}
    {#if !tuningFolded}
      <!-- 튜닝 칩: 튜닝·카포를 늘 한눈에. 표준이 아니면 강조색 테두리 (드롭 D로 둔 채 잊는 실수 막기) -->
      <button class="tuning-chip" class:custom={tuningName !== "standard"} title={t("ui.tuningChipHelp")} aria-haspopup="dialog" onclick={() => (tuningOpen = true)}>
        {tuningChip} <span aria-hidden="true">▾</span>
      </button>
    {/if}
    {@render dockSwitch()}
  {:else}
    {@render dockSwitch()}
    {#if !layerFolded}{@render layerField()}{/if}
  {/if}
  <!-- ⋯ 메뉴는 도구줄이 넘쳐 옆으로 밀려도 오른쪽 끝에 남는다 -->
  <span class="more-end"><Menu icon="ellipsis" title={t("ui.more")} align="right" items={moreMenu} />{@render trail?.()}</span>
  <input type="file" accept={mediaAccept("audio/*,video/*")} onchange={onreference} hidden bind:this={referenceInput} />
  <input type="file" accept={mediaAccept("video/*")} onchange={onvideo} hidden bind:this={videoInput} />
</div>

{#if tuningOpen}
  <TuningDialog {tuningName} {customLabel} {capo} {ontuning} {oncustomtuning} {oncapo} {onretune} onclose={() => (tuningOpen = false)} />
{/if}
