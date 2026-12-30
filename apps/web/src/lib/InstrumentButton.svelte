<script lang="ts">
  import { tick } from "svelte";
  import { instrumentName, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { useInstrumentPick, type InstrumentTarget } from "./instrumentPick";
  import { instrumentPickPrefs } from "./instrumentPickPrefs.svelte";

  /**
   * 악기 버튼: 지금 악기와 소리를 보이고, 누르면 "악기와 소리" 창을 연다 (설계_악기와_소리_선택창 3.1·3.3).
   * 설정 → 화면 → 악기 선택 방식이 "목록"이면 게임 악기 목록을 바로 펼치고, 맨 아래 항목으로 같은 창을 연다 (8장)
   */
  interface Props {
    target: InstrumentTarget;
    /** 접근성 이름 앞머리: "트랙 악기", "악기" */
    label: string;
    title?: string | undefined;
    /** 자리마다 모양: 편집기 머리, 트랙·악보 줄의 알약, 옆 칸 악보 머리(글처럼), 살펴보기 */
    look: "head" | "pill" | "plain" | "inspector";
    /** 악보 악기와 다른 트랙 악기 (강조색 테두리) */
    own?: boolean;
    disabled?: boolean;
  }

  let { target, label, title, look, own = false, disabled = false }: Props = $props();

  const pick = useInstrumentPick();
  const instruments = $derived(pick.instruments());
  const text = $derived(pick.textOf(target));
  const canonical = $derived(pick.canonicalOf(target));
  const full = $derived(text.tail ? `${text.name} · ${text.tail}` : text.name);

  /** 목록 방식: 지금 글이 악기 이름만이 아니면(팩 번호, 고른 팩, 다른 소리) 맨 위 항목으로 따로 보인다 */
  const CURRENT = "@current";
  const MORE = "@more";
  const special = $derived(full !== instrumentName(canonical) || !instruments.some((i) => i.id === canonical));
  const value = $derived(special ? CURRENT : canonical);

  let el = $state<HTMLElement | undefined>(undefined);
  const open = () => pick.open(target, el?.getBoundingClientRect());

  async function onchange(e: Event & { currentTarget: HTMLSelectElement }) {
    const select = e.currentTarget;
    const raw = select.value;
    if (raw === MORE) open();
    else if (raw !== CURRENT) pick.choose(target, raw);
    // 창만 열었거나 악기가 바뀌지 않았으면 목록을 지금 값으로 되돌린다
    await tick();
    select.value = value;
  }
</script>

<!-- 줄 안에 있을 때 줄 선택·끌기·길게 누르기로 새지 않게 막는다 -->
{#if instrumentPickPrefs.now.mode === "list"}
  <select
    bind:this={el}
    class="inst-button {look}"
    class:own
    {disabled}
    {title}
    aria-label={label}
    {value}
    onclick={(e) => e.stopPropagation()}
    onpointerdown={(e) => e.stopPropagation()}
    onkeydown={(e) => e.stopPropagation()}
    {onchange}
  >
    {#if special}<option value={CURRENT}>{full}</option>{/if}
    {#each instruments as inst (inst.id)}<option value={inst.id}>{instrumentName(inst.id)}</option>{/each}
    <hr />
    <option value={MORE}>{target.kind === "track" ? t("ui.pickSoundMore") : t("ui.pickSoundMoreScore")}</option>
  </select>
{:else}
  <button
    bind:this={el}
    type="button"
    class="inst-button {look}"
    class:own
    {disabled}
    title={title ? `${full}\n${title}` : full}
    aria-label={`${label}: ${full}`}
    aria-haspopup="dialog"
    onpointerdown={(e) => e.stopPropagation()}
    onclick={(e) => (e.stopPropagation(), open())}
  >
    <span class="text"
      ><span class="name">{text.name}</span>{#if text.tail}<span class="tail"> · {text.tail}</span>{/if}{#if text.shortTail}<span class="short"> {text.shortTail}</span>{/if}</span
    >
    <Icon name="chevron-down" size={12} />
  </button>
{/if}

<style>
  .inst-button {
    min-width: 0;
    min-height: 0;
    font-size: var(--size-label);
    color: var(--muted);
  }
  button.inst-button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 400;
  }
  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .short {
    display: none;
  }
  .own {
    border-color: var(--accent-focus);
    color: var(--text);
  }
  .head {
    flex: 0 1 auto;
    max-width: 18em;
    height: 24px;
    padding: 0 4px 0 8px;
  }
  .pill {
    flex: none;
    max-width: 16em;
    height: 22px;
    padding: 0 4px 0 8px;
    border-radius: var(--radius-pill);
  }
  /* 옆 칸 악보 머리: 글처럼 보이고 올리면 버튼 모양 */
  .plain {
    max-width: 12em;
    height: 22px;
    padding: 0 2px;
    border: 1px solid transparent;
    border-radius: var(--radius-inner);
    background: transparent;
  }
  .plain:hover {
    border-color: var(--line);
    color: var(--text);
  }
  .inspector {
    max-width: 65%;
    margin-left: auto;
    padding: 0 6px 0 8px;
    font-size: inherit;
    color: var(--text);
  }
  :global([data-density="roomy"]) .head,
  :global([data-density="roomy"]) .pill,
  :global([data-density="roomy"]) .plain {
    height: 28px;
  }
  /* 폰 트랙 줄처럼 좁은 목록: 뒤 글 대신 ♪만 */
  @container (max-width: 480px) {
    .pill {
      flex: 0 1 auto;
      min-width: 4.5em;
      max-width: 7em;
    }
    .pill .tail {
      display: none;
    }
    .pill .short {
      display: inline;
    }
  }
</style>
