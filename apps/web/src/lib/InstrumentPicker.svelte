<script lang="ts">
  import { DRUM_KIT, DRUM_KIT_KEY, DRUM_PARTS, gmDrumKey, type InstrumentInfo } from "@mmlce/core";
  import { sameVoice } from "@mmlce/audio/browser";
  import { onDestroy, onMount, tick } from "svelte";
  import { BASIC_SOUND_LABEL } from "./basicSound";
  import { instrumentName, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { findPresets, moveIndex, type PackState, type PickAnchor } from "./instrumentPick";
  import { instrumentPickPrefs, setInstrumentPickPrefs } from "./instrumentPickPrefs.svelte";
  import MidiVoicePanel from "./MidiVoicePanel.svelte";
  import { bankText, kitKeyText, oneKitKey, presetText, voiceOfPreset, withKitKey, type ListenPreset, type ListenVoiceField, type MidiVoiceField } from "./listenVoice";

  /**
   * 악기와 소리 창 (1.1.5-beta.1, 설계_악기와_소리_선택창). 세 영역: 게임 악기, 사운드팩, 다른 소리로 듣기(앱에서만).
   * 고르면 바로 적용하고 창은 열어 둔다. PC·아이패드는 악기 버튼에 붙는 팝오버, 폰(폭 600 미만)과 낮은 화면은 하단 시트.
   * 모달로 열어 초점과 Esc가 창 안에 머물고 편집 단축키가 새지 않는다
   */
  interface Props {
    /** 붙일 자리. 없으면 가운데 */
    anchor?: PickAnchor | undefined;
    /** "악보1 · 1 연주자 1-1" */
    place: string;
    color: string | undefined;
    canonical: string;
    /** 지금 악기의 글. 이름과 다르면(.2·.3 팩 번호, 번호로만 아는 악기) 맨 앞에 칩 하나로 따로 보인다 */
    instrumentLabel: string;
    /** 이 곡의 게임에 있는 악기 */
    instruments: readonly InstrumentInfo[];
    /** 이 악기의 게임 값이 실측 전인지 */
    pendingOf: (canonical: string) => boolean;
    pack: PackState;
    /** 트랙에서 열었을 때만 (다른 소리는 트랙마다 고른다) */
    voice?: ListenVoiceField | undefined;
    /** 외부 MIDI (실험실 midiOut). 악보에서 열어도 있다 (그 악보의 모든 트랙) */
    midi?: MidiVoiceField | undefined;
    basic: { state: "none" | "getting" | "on" | "off" | "lost" | "failed"; stored: boolean };
    oninstrument: (canonical: string) => void;
    onpack: (pack: string | undefined) => void;
    onaddpack: () => void;
    ongetbasic: () => void;
    onclose: () => void;
  }

  let { anchor, place, color, canonical, instrumentLabel, instruments, pendingOf, pack, voice, midi, basic, oninstrument, onpack, onaddpack, ongetbasic, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let width = $state(innerWidth);
  let height = $state(innerHeight);
  /** 화면 키보드가 가린 높이 (검색란을 쓸 때 시트를 그 위로) */
  let covered = $state(0);

  /** 낮은 화면: 시트가 높이를 모두 쓰고 악기를 6열로 */
  const low = $derived(height < 480);
  const phone = $derived(width < 600);
  const sheet = $derived(phone || low);
  const columns = $derived(low && !phone ? 6 : 4);

  // ───── 접기: 기억한 상태로 열되, 지금 봐야 할 것이 있으면 펼친다 (기억은 바꾸지 않는다) ─────
  // svelte-ignore state_referenced_locally
  let packOpen = $state(instrumentPickPrefs.now.packOpen || pack.missing);
  // svelte-ignore state_referenced_locally
  let voiceOpen = $state(instrumentPickPrefs.now.voiceOpen || !!voice?.value || !!midi?.value);
  /** 시트에서 다른 소리로 듣기를 펼치면 게임 악기는 한 줄로 접는다. 그 줄을 누르면 다시 펼친다 */
  let gameOpen = $state(false);
  const showVoice = $derived(!!midi || (!!voice && (voice.groups.length > 0 || !!voice.value)));
  const gameFolded = $derived(sheet && showVoice && voiceOpen && !gameOpen);

  function togglePack() {
    packOpen = !packOpen;
    setInstrumentPickPrefs({ packOpen });
  }
  function toggleVoice() {
    voiceOpen = !voiceOpen;
    gameOpen = false;
    setInstrumentPickPrefs({ voiceOpen });
  }

  // ───── 게임 악기 ─────
  const extra = $derived(!instruments.some((i) => i.id === canonical) || instrumentLabel !== instrumentName(canonical));

  // ───── 사운드팩 ─────
  const packName = (label: string) => (label === BASIC_SOUND_LABEL ? t("ui.basicSoundName") : label);
  /** 고를 것이 둘 이상이거나 고른 팩이 지금 없으면 목록, 아니면 한 줄 */
  const packList = $derived(pack.choices.length > 1 || (pack.missing && pack.choices.length > 0));
  const missingName = $derived(pack.missing && pack.chosen !== undefined ? `${packName(pack.chosen)} ${t("ui.trackPackMissing")}` : undefined);
  const packNow = $derived(
    missingName ?? (pack.chosen !== undefined ? packName(pack.chosen) : pack.auto !== undefined ? t("ui.pickPackAutoNow", { pack: packName(pack.auto) }) : t("ui.pickPackAuto")),
  );
  const autoNote = $derived(pack.auto !== undefined ? t("ui.pickPackAutoHelp", { pack: packName(pack.auto) }) : t("ui.pickPackNoInstrument"));
  /** 고른 팩에 이 악기가 없을 때: 지금 실제로 들리는 팩까지 */
  const emptyNote = (label: string) =>
    pack.chosen === label && pack.heard !== undefined ? t("ui.pickPackNoInstrumentNow", { pack: packName(pack.heard) }) : t("ui.pickPackNoInstrument");

  // ───── 다른 소리로 듣기 ─────
  const groups = $derived(voice?.groups ?? []);
  // svelte-ignore state_referenced_locally
  let voicePack = $state(voice?.value?.pack);
  const group = $derived(groups.find((g) => g.pack === voicePack) ?? groups[0]);
  let query = $state("");
  /** 타악기 트랙이면 드럼 키트를 위에, 그 밖의 트랙이면 악기 소리를 위에. 키트가 없는 팩은 나누지 않는다 */
  const sections = $derived.by(() => {
    const kits = { name: t("ui.pickVoiceKits"), rows: findPresets(group?.kits ?? [], query) };
    const plain = { name: t("ui.pickVoicePlain"), rows: findPresets(group?.presets ?? [], query) };
    return (gmDrumKey(canonical, {}) ? [kits, plain] : [plain, kits]).filter((s) => s.rows.length > 0);
  });
  const found = $derived(sections.reduce((n, s) => n + s.rows.length, 0));
  /** 고른 드럼 키트 (팩에 있을 때만) */
  const kit = $derived.by(() => {
    const v = voice?.value;
    if (!v?.kit || voice?.state === "missing") return undefined;
    return groups.find((g) => g.pack === v.pack)?.kits.find((p) => sameVoice(p, v));
  });
  /** 큰북·심벌즈·작은북: 키트에서 낼 소리. 지금 값이 키트에 없어도 목록에 보인다 */
  const kitKey = $derived(voice?.value && kit ? oneKitKey(canonical, voice.value) : undefined);
  const kitKeys = $derived(kitKey === undefined ? [] : [...new Set([...(kit?.keys ?? []), kitKey])].sort((a, b) => a - b));
  const kitKeyLabel = (key: number) => (kit?.keys?.includes(key) ? kitKeyText(key) : `${kitKeyText(key)} (${t("ui.kitNoSound")})`);
  const midiOn = $derived(!!midi?.value);
  /** 외부 MIDI를 고르기 전에 쓰던 소리로 되돌리지 않고 게임 악기 소리로 돌아간다 */
  const leaveMidi = () => midiOn && midi?.onchange(undefined);
  const voiceNow = $derived.by(() => {
    if (midi?.value) return midi.ready && midi.channel !== undefined ? `${t("ui.midiVoice")} · ${t("ui.midiOutChannelN", { n: midi.channel })}` : `${t("ui.midiVoice")} (${t(midi.unsupported ? "ui.midiVoiceCannot" : midi.ready ? "ui.midiVoiceNoChannel" : "ui.midiOutOffShort")})`;
    const v = voice?.value;
    if (!v) return t("ui.pickVoiceOff");
    const mark = voice.state === "missing" ? ` ${t("ui.trackPackMissing")}` : voice.state === "renamed" ? ` ${t("ui.listenVoiceRenamed")}` : "";
    return (v.kit ? v.name || presetText(v.program, v.name) : presetText(v.program, v.name)) + mark;
  });
  const voiceNotice = $derived.by(() => {
    const v = voice?.value;
    if (!v) return undefined;
    if (voice.state === "missing") return t("ui.listenVoiceMissingHelp");
    if (voice.gameLike) return t("ui.listenVoiceGameLikeHelp");
    return voice.state === "renamed" ? t("ui.listenVoiceRenamedHelp", { name: v.name }) : undefined;
  });
  const isOn = (p: ListenPreset) => !!voice?.value && voice.value.pack === group?.pack && sameVoice(p, voice.value);

  // ───── 자리 ─────
  let pos = $state({ left: 0, top: 0 });
  let placed = $state(false);
  function placeNear() {
    if (!dialog || sheet) {
      placed = true;
      return;
    }
    const margin = 8;
    const gap = 4;
    const w = dialog.offsetWidth;
    const h = dialog.offsetHeight;
    let left = (width - w) / 2;
    let top = (height - h) / 2;
    if (anchor) {
      left = anchor.left;
      // 아래, 위 차례로 들어가는 쪽에. 둘 다 모자라면 화면 안에 맞춘다 (버튼을 가릴 수 있다)
      if (anchor.bottom + gap + h <= height - margin) top = anchor.bottom + gap;
      else if (anchor.top - gap - h >= margin) top = anchor.top - gap - h;
      else top = height - margin - h;
    }
    pos = { left: Math.max(margin, Math.min(left, width - w - margin)), top: Math.max(margin, top) };
    placed = true;
  }
  $effect(() => {
    void [sheet, width, height, anchor];
    placeNear();
  });

  let before: Element | null = null;
  onMount(() => {
    before = document.activeElement;
    dialog.showModal();
    const watch = new ResizeObserver(placeNear);
    watch.observe(dialog);
    const view = window.visualViewport;
    const onview = () => (covered = view ? Math.max(0, Math.round(innerHeight - view.height - view.offsetTop)) : 0);
    view?.addEventListener("resize", onview);
    void tick().then(() => {
      (dialog.querySelector<HTMLElement>('.chip[aria-pressed="true"]') ?? dialog.querySelector<HTMLElement>("section button"))?.focus({ preventScroll: true });
      showPicked();
    });
    return () => {
      watch.disconnect();
      view?.removeEventListener("resize", onview);
    };
  });
  onDestroy(() => {
    const now = document.activeElement;
    if ((!now || now === document.body || dialog?.contains(now)) && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
  });

  /** 고른 소리가 목록 안에 보이게 (창 전체는 굴리지 않는다) */
  let list = $state<HTMLDivElement | undefined>(undefined);
  function showPicked() {
    const row = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (list && row) list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2);
  }
  $effect(() => {
    void [list, group?.pack];
    showPicked();
  });

  /** 화살표로 칩·줄 사이를 옮긴다 (고르기는 Enter·Space: 옮길 때마다 실행 취소가 쌓이지 않게) */
  function rove(e: KeyboardEvent, cols: number) {
    const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>("button")];
    const i = items.indexOf(e.target as HTMLButtonElement);
    const next = i < 0 ? undefined : moveIndex(e.key, i, items.length, cols);
    if (next === undefined) return;
    e.preventDefault();
    items[next]!.focus();
  }
  /** 묶음마다 Tab으로 들어가는 자리 하나: 고른 것, 없으면 첫째 */
  const stop = (on: boolean, first: boolean, any: boolean) => (on || (!any && first) ? 0 : -1);

  /** 바깥(가림막)을 누르면 닫는다. 창 안에서 누르기 시작해 밖에서 뗀 것은 아니다 */
  let downOutside = false;
  const outside = (e: MouseEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };

  // ───── 시트 손잡이: 아래로 끌어 닫기 ─────
  let grab = $state<{ id: number; y: number; by: number } | undefined>(undefined);
  function grabEnd(cancel: boolean) {
    const by = grab?.by ?? 0;
    grab = undefined;
    if (!cancel && by > 80) dialog.close();
  }
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#snippet foldHead(name: string, open: boolean, now: string, toggle: () => void, badge?: string)}
  <button type="button" class="fold-head" aria-expanded={open} onclick={toggle}>
    <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
    <span class="fold-name">{name}</span>
    {#if badge}<span class="badge">{badge}</span>{/if}
    <span class="now">{now}</span>
  </button>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class="inst-picker"
  class:sheet
  class:low
  class:placed
  style:left={sheet ? undefined : `${pos.left}px`}
  style:top={sheet ? undefined : `${pos.top}px`}
  style:bottom={sheet ? `${covered}px` : undefined}
  style:max-height={covered > 0 ? `${height - covered}px` : undefined}
  style:transform={grab && grab.by > 0 ? `translateY(${grab.by}px)` : undefined}
  aria-labelledby="inst-picker-title"
  onpointerdown={(e) => (downOutside = outside(e))}
  onclick={(e) => downOutside && outside(e) && dialog.close()}
  {onclose}
>
  {#if sheet && !low}
    <div
      class="grab"
      aria-hidden="true"
      onpointerdown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        grab = { id: e.pointerId, y: e.clientY, by: 0 };
      }}
      onpointermove={(e) => grab?.id === e.pointerId && (grab = { ...grab, by: e.clientY - grab.y })}
      onpointerup={() => grabEnd(false)}
      onpointercancel={() => grabEnd(true)}
    ><span></span></div>
  {/if}
  <header>
    <h2 id="inst-picker-title">{t("ui.pickTitle")}</h2>
    <span class="who" title={place}>{#if color}<span class="dot" style:background={color}></span>{/if}<span class="ellipsis">{place}</span></span>
    <button type="button" class="icon close" title={t("ui.close")} aria-label={t("ui.close")} onclick={() => dialog.close()}><Icon name="x" /></button>
  </header>

  <div class="body">
    {#if gameFolded}
      <section class="fold">{@render foldHead(t("ui.pickGame"), false, instrumentLabel, () => (gameOpen = true))}</section>
    {:else}
      <section>
        <p class="label" id="inst-picker-game">{t("ui.pickGame")} <small>{t("ui.pickGameHelp")}</small></p>
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="grid" role="toolbar" aria-labelledby="inst-picker-game" style:--cols={columns} onkeydown={(e) => rove(e, columns)}>
          {#if extra}<button type="button" class="chip" aria-pressed="true" title={instrumentLabel}><span class="ellipsis">{instrumentLabel}</span></button>{/if}
          {#each instruments as inst, i (inst.id)}
            {@const on = !extra && inst.id === canonical}
            <button type="button" class="chip" aria-pressed={on} tabindex={stop(on, i === 0, true)} title={instrumentName(inst.id)} onclick={() => !on && oninstrument(inst.id)}>
              <span class="ellipsis">{instrumentName(inst.id)}</span>{#if pendingOf(inst.id)}<small class="pending state-name">{t("ui.pickPending")}</small>{/if}
            </button>
          {/each}
        </div>
      </section>
    {/if}

    {#if packList}
      <section class="fold">
        {@render foldHead(t("ui.trackPack"), packOpen, packNow, togglePack)}
        {#if packOpen}
          <!-- svelte-ignore a11y_interactive_supports_focus -->
          <div class="rows" role="toolbar" aria-orientation="vertical" aria-label={t("ui.trackPack")} onkeydown={(e) => rove(e, 1)}>
            <button type="button" class="row" aria-pressed={pack.chosen === undefined} tabindex={stop(pack.chosen === undefined, false, true)} onclick={() => pack.chosen !== undefined && onpack(undefined)}>
              <span class="radio"></span><span class="row-name">{t("ui.pickPackAuto")}</span><span class="sub">{autoNote}</span>
            </button>
            {#if missingName}
              <button type="button" class="row missing" aria-pressed="true" title={t("ui.pickPackMissingHelp")}><span class="radio"></span><span class="row-name">{missingName}</span></button>
            {/if}
            {#each pack.choices as choice (choice.label)}
              {@const on = pack.chosen === choice.label}
              <button type="button" class="row" class:off={!choice.has} aria-pressed={on} tabindex={stop(on, false, true)} title={packName(choice.label)} onclick={() => !on && onpack(choice.label)}>
                <span class="radio"></span><span class="row-name">{packName(choice.label)}</span>{#if !choice.has}<span class="sub">{emptyNote(choice.label)}</span>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </section>
    {:else}
      <section>
        <p class="label">{t("ui.trackPack")} <small>{t("ui.pickPackHelp")}</small></p>
        <div class="card">
          {#if pack.choices[0]}
            <span class="row-name" title={packName(pack.choices[0].label)}>{packName(pack.choices[0].label)}</span>
            {#if !pack.choices[0].has}<span class="sub">{t("ui.pickPackNoInstrument")}</span>{/if}
          {:else}
            <span class="row-name" class:gone={!!missingName} title={missingName && t("ui.pickPackMissingHelp")}>{missingName ?? t("ui.pickPackNone")}</span>
            <!-- 팩이 하나도 없어도, 사라진 팩을 고른 것은 풀 수 있게 (목록이 있으면 목록의 "자동"이 한다) -->
            {#if missingName}<button type="button" onclick={() => onpack(undefined)}>{t("ui.pickPackToAuto")}</button>{/if}
            <button type="button" class="primary" disabled={basic.state === "getting"} onclick={ongetbasic}
              >{basic.state === "getting" ? t("ui.basicSoundGetting") : basic.stored ? t("ui.basicSoundUse") : t("ui.pickGetBasic")}</button
            >
          {/if}
          <button type="button" onclick={onaddpack}>{t("ui.addPack")}…</button>
        </div>
        {#if pack.choices.length === 0 && basic.state === "failed"}<p class="msg-error" role="alert">{t("ui.basicSoundFailed")}</p>{/if}
      </section>
    {/if}

    {#if showVoice}
      <section class="fold">
        {@render foldHead(t("ui.listenVoice"), voiceOpen, voiceNow, toggleVoice, t("ui.pickAppOnly"))}
        {#if voiceOpen}
          <div class="voice">
            {#if !midiOn}<p class="note">{t(voice ? "ui.listenVoiceHelp" : "ui.listenVoiceScoreHelp")}</p>{/if}
            {#if !midiOn && voiceNotice}<p class="note msg-warn" role="status">{voiceNotice}</p>{/if}
            {#if groups.length > 1 || midi}
              <!-- svelte-ignore a11y_interactive_supports_focus -->
              <div class="packs" role="toolbar" aria-label={midi ? t("ui.listenVoiceKinds") : t("ui.trackPack")} onkeydown={(e) => rove(e, 1)}>
                {#if midi && groups.length === 0}
                  <button type="button" class="pack-chip" aria-pressed={!midiOn} tabindex={stop(!midiOn, false, true)} onclick={leaveMidi}>{t("ui.listenVoiceGame")}</button>
                {/if}
                {#each groups as g (g.pack)}
                  {@const on = !midiOn && g === group}
                  <button type="button" class="pack-chip" aria-pressed={on} tabindex={stop(on, false, true)} title={packName(g.pack)} onclick={() => ((voicePack = g.pack), leaveMidi())}>{packName(g.pack)}</button>
                {/each}
                {#if midi}
                  <button type="button" class="pack-chip" class:off={midi.unsupported} aria-pressed={midiOn} aria-disabled={midi.unsupported && !midiOn} tabindex={stop(midiOn, false, true)} title={t(midi.unsupported ? "ui.midiOutUnsupported" : "ui.midiVoiceChipHelp")} onclick={() => !midiOn && !midi.unsupported && midi.onchange({ out: "midi" })}>↗ {t("ui.midiVoice")}</button>
                {/if}
              </div>
            {/if}
            {#if midi?.unsupported && !midiOn}<p class="note">{t("ui.midiOutUnsupported")}</p>{/if}
            {#if midi?.value}<MidiVoicePanel field={midi} value={midi.value} />
            {:else if voice}
            {#if group}<input type="search" placeholder={t("ui.pickVoiceSearch")} aria-label={t("ui.pickVoiceSearch")} bind:value={query} enterkeyhint="search" autocomplete="off" />{/if}
            <!-- svelte-ignore a11y_interactive_supports_focus -->
            <div class="rows list" role="toolbar" aria-orientation="vertical" aria-label={t("ui.listenVoice")} bind:this={list} onkeydown={(e) => rove(e, 1)}>
              <button type="button" class="row" aria-pressed={!voice.value} tabindex="0" onclick={() => voice.value && voice.onchange(undefined)}>
                <span class="radio"></span><span class="row-name">{t("ui.listenVoiceGame")}</span>
              </button>
              {#each sections as section (section.name)}
                {#if group && group.kits.length > 0}<p class="list-head">{section.name}</p>{/if}
                {#each section.rows as p (`${p.program}/${p.bank ?? 0}/${p.lsb ?? 0}`)}
                  {@const on = isOn(p)}
                  {@const bank = bankText(p)}
                  <button
                    type="button"
                    class="row"
                    class:off={p.off}
                    aria-pressed={on}
                    aria-disabled={p.off}
                    tabindex={on ? 0 : -1}
                    title={p.off ? t("ui.pickVoiceNoSeatHelp") : p.name}
                    onclick={() => group && !p.off && voice.onchange(voiceOfPreset(group.pack, p, voice.value))}
                  >
                    <span class="radio"></span><span class="prog">{String(p.program).padStart(3, "0")}</span><span class="row-name">{p.name}</span>
                    {#if p.off}<span class="sub">{t("ui.pickVoiceNoSeat")}</span>{:else if bank}<span class="sub">{t("ui.pickVoiceBank", { bank })}</span>{/if}
                  </button>
                {/each}
              {/each}
            </div>
            {#if group}
              <p class="count" role="status">{found === 0 ? t("ui.pickVoiceNone") : t("ui.pickVoiceCount", { count: found })}</p>
            {/if}
            {#if kit && voice.value}
              {@const value = voice.value}
              {#if kitKey !== undefined}
                <label class="kit-key">
                  <span>{t("ui.kitKey")}</span>
                  <select value={String(kitKey)} onchange={(e) => voice.onchange(withKitKey(canonical, value, Number(e.currentTarget.value)))}>
                    {#each kitKeys as key (key)}<option value={String(key)}>{kitKeyLabel(key)}</option>{/each}
                  </select>
                </label>
                <p class="note">{t("ui.kitKeyHelp", { instrument: instrumentName(canonical) })}</p>
              {:else if canonical === DRUM_KIT}
                <div class="kit-parts">
                  <p class="list-head" id="inst-picker-parts">{t("ui.kitParts", { count: DRUM_PARTS.length })}</p>
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                  <ul aria-labelledby="inst-picker-parts" tabindex="0">
                    {#each DRUM_PARTS as { part } (part)}
                      {@const key = DRUM_KIT_KEY[part]}
                      <li><span>{t(`drum.${part}`)}</span><span class="sub">{kit.keys?.includes(key) ? kitKeyText(key) : t("ui.kitNoSound")}</span></li>
                    {/each}
                  </ul>
                </div>
                <p class="note">{t("ui.kitPartsHelp")}</p>
              {:else}
                <p class="note">{t("ui.kitPitchHelp")}</p>
              {/if}
            {/if}
            {/if}
          </div>
        {/if}
      </section>
    {/if}
  </div>
</dialog>

<style>
  .inst-picker {
    position: fixed;
    inset: auto;
    width: 360px;
    max-width: calc(100vw - 16px);
    max-height: calc(100dvh - 16px);
    margin: 0;
    padding: 0;
    /* 자리를 재기 전에는 숨긴다 (왼쪽 위에 번쩍이지 않게). visibility로 숨기면 초점을 줄 수 없다 */
    opacity: 0;
    overflow: hidden;
    flex-direction: column;
    font-size: var(--size-body);
    user-select: none;
    -webkit-user-select: none;
  }
  .inst-picker[open] {
    display: flex;
  }
  .inst-picker.placed {
    opacity: 1;
  }
  /* 팝오버는 뒤를 어둡게 하지 않는다 */
  .inst-picker:not(.sheet)::backdrop {
    background: transparent;
  }
  .inst-picker.sheet::backdrop {
    background: var(--scrim);
  }
  .sheet {
    left: 0;
    right: 0;
    width: auto;
    max-width: none;
    max-height: 85dvh;
    border-width: 1px 0 0;
    border-radius: var(--radius-panel) var(--radius-panel) 0 0;
  }
  .sheet.low {
    height: 100dvh;
    max-height: none;
    border: none;
    border-radius: 0;
  }
  .grab {
    flex: none;
    display: flex;
    justify-content: center;
    padding: 8px 0 4px;
    touch-action: none;
    cursor: grab;
  }
  .grab span {
    width: 36px;
    height: 4px;
    border-radius: var(--radius-pill);
    background: var(--line-strong);
  }
  header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px 6px;
  }
  h2 {
    margin: 0;
    font-size: var(--size-title);
    font-weight: 600;
    white-space: nowrap;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    color: var(--muted);
    font-size: var(--size-label);
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .ellipsis {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .close {
    flex: none;
    margin-left: auto;
  }
  .body {
    flex: 0 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 8px 12px 12px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  section {
    flex: none;
  }
  p {
    margin: 0;
  }
  .label {
    margin-bottom: 6px;
    font-size: var(--size-label);
    font-weight: 600;
    color: var(--muted);
  }
  .label small {
    margin-left: 2px;
    font-size: var(--size-caption);
    font-weight: 400;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 4px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 0;
    min-height: var(--ctl-h);
    padding: 0 4px;
    background: var(--panel);
    font-weight: 400;
  }
  .pending {
    flex: none;
    font-size: var(--size-caption);
  }
  .chip[aria-pressed="true"],
  .pack-chip[aria-pressed="true"] {
    border-color: var(--accent-focus);
    background: color-mix(in srgb, var(--accent) 14%, var(--panel));
    font-weight: 600;
  }
  .fold,
  .card {
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
    overflow: hidden;
  }
  .card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
  }
  .card .row-name {
    flex: 1 1 4em;
  }
  /* 사라진 팩: 단추가 셋이라 이름은 제 줄을 쓴다 */
  .card .gone {
    flex-basis: 100%;
    color: var(--danger);
  }
  .fold-head,
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 4px 10px;
    border: none;
    border-radius: 0;
    background: transparent;
    font-weight: 400;
    text-align: left;
  }
  .fold-head {
    min-height: 36px;
  }
  /* 터치에서는 누른 자리에 호버 색이 남으므로 마우스에서만 */
  @media (hover: hover) {
    .fold-head:hover,
    .row:not([aria-pressed="true"]):hover {
      background: var(--bg-hover);
    }
  }
  .fold-head:focus-visible,
  .row:focus-visible {
    outline-offset: -2px;
  }
  .fold-name {
    flex: none;
  }
  .badge {
    flex: none;
    padding: 0 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    background: var(--bg-raised);
    color: var(--muted);
    font-size: var(--size-caption);
  }
  .now,
  .sub {
    min-width: 0;
    margin-left: auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--muted);
    font-size: var(--size-label);
  }
  .rows {
    border-top: 1px solid var(--line-faint);
  }
  .row {
    min-height: 32px;
  }
  .row + .row {
    border-top: 1px solid var(--line-faint);
  }
  .row[aria-pressed="true"] {
    background: color-mix(in srgb, var(--accent) 14%, var(--panel));
  }
  .row.off {
    color: var(--muted);
  }
  .row.missing .row-name {
    color: var(--danger);
  }
  .row-name {
    min-width: 3em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row .sub {
    flex: 0 1 auto;
  }
  .radio {
    flex: none;
    width: 14px;
    height: 14px;
    border: 1.5px solid var(--line-strong);
    border-radius: 50%;
  }
  .row[aria-pressed="true"] > .radio {
    border: 4px solid var(--accent);
  }
  .voice {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 10px;
    border-top: 1px solid var(--line-faint);
  }
  .note {
    font-size: var(--size-label);
    color: var(--muted);
  }
  .packs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .pack-chip {
    max-width: 100%;
    min-height: 26px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    background: var(--panel);
    font-size: var(--size-label);
    font-weight: 400;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pack-chip.off {
    color: var(--muted);
    border-style: dashed;
  }
  input[type="search"] {
    width: 100%;
    min-height: var(--ctl-h);
    padding: 0 8px;
    border: 1px solid var(--line-control);
    border-radius: var(--radius-control);
    background: var(--panel);
    color: var(--text);
  }
  .list {
    position: relative;
    max-height: 176px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .list .row {
    min-height: 28px;
  }
  .list-head {
    padding: 4px 10px;
    background: var(--bg-raised);
    font-size: var(--size-caption);
    font-weight: 600;
    color: var(--muted);
  }
  .list > .list-head {
    border-top: 1px solid var(--line-faint);
    border-bottom: 1px solid var(--line-faint);
  }
  .kit-key {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--size-label);
  }
  .kit-key span {
    flex: none;
  }
  .kit-key select {
    flex: 1 1 0;
    min-width: 0;
    min-height: var(--ctl-h);
  }
  .kit-parts {
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    overflow: hidden;
  }
  .kit-parts ul {
    max-height: 132px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  .kit-parts li {
    display: flex;
    gap: 8px;
    padding: 4px 10px;
    border-top: 1px solid var(--line-faint);
    font-size: var(--size-label);
  }
  .prog {
    flex: none;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .count {
    text-align: center;
    font-size: var(--size-caption);
    color: var(--muted);
  }
  .msg-error,
  .msg-warn {
    margin-top: 6px;
    font-size: var(--size-label);
  }
  .sheet header,
  .sheet .body {
    padding-left: max(16px, env(safe-area-inset-left));
    padding-right: max(16px, env(safe-area-inset-right));
  }
  .sheet .body {
    padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
  .sheet .list {
    max-height: 240px;
  }
  .sheet.low header {
    padding-top: max(6px, env(safe-area-inset-top));
    padding-bottom: 2px;
  }
  .sheet.low .body {
    gap: 8px;
  }
  /* 넓은 화면 간격 */
  :global([data-density="roomy"]) .inst-picker:not(.sheet) {
    width: 400px;
  }
  :global([data-density="roomy"]) .grid {
    gap: 6px;
  }
  :global([data-density="roomy"]) .fold-head {
    min-height: 44px;
  }
  :global([data-density="roomy"]) .row {
    min-height: 42px;
  }
  :global([data-density="roomy"]) .list .row,
  :global([data-density="roomy"]) .pack-chip {
    min-height: 36px;
  }
</style>
