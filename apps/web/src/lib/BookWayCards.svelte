<script lang="ts">
  import type { GameProfile } from "@mmlce/core";
  import type { BookWay } from "@mmlce/mml";
  import EnsembleCard from "./EnsembleCard.svelte";
  import { numberRanges } from "./ensembleText";
  import { t } from "./i18n.svelte";
  import { lostText } from "./splitView";
  import { wayKey } from "./bookWaysView.svelte";

  /**
   * 연주 방법 선택 (실험실 bookPeople, 글자 수 맞추기 → 악보책 나누기 맨 위): "혼자 2권", "둘이 1권" 카드를 인원이 적은 것부터 나란히 둔다.
   * 선택한 방법의 자리는 합주 안내 카드와 같은 줄로 보이고, 아래 권 목록도 그 방법의 결과로 바뀐다. 곡은 적용 버튼을 눌러야 바뀐다
   */
  interface Props {
    ways: readonly BookWay[];
    chosen: BookWay;
    profile: GameProfile;
    /** 첫 연주자가 맡는 트랙 수와, 게임 규칙의 최대값 */
    firstSeat: number;
    firstMax: number;
    /** 찾는 중이면 더해 보고 있는 트랙 수 */
    adding: number | undefined;
    listening: string | undefined;
    onpick: (way: BookWay) => void;
    onfirstseat: (count: number) => void;
    onlisten: (key: string, trackIds: readonly string[] | undefined) => void;
    onapply: (way: BookWay) => void;
    /** 화음 병합 칸으로 (목표 트랙 수를 채운 채). 줄일 트랙이 없으면 주지 않는다 */
    onreduce?: (() => void) | undefined;
  }
  let { ways, chosen, profile, firstSeat, firstMax, adding, listening, onpick, onfirstseat, onlisten, onapply, onreduce }: Props = $props();

  const PEOPLE = ["ui.bookWaySolo", "ui.bookWayTwo", "ui.bookWayThree", "ui.bookWayFour"] as const;
  const nameOf = (way: BookWay) => {
    const key = PEOPLE[way.people - 1];
    return key ? t(key, { books: way.books }) : t("ui.bookWayMany", { people: way.people, books: way.books });
  };
  const cutText = (way: BookWay) =>
    way.lost === Infinity ? t("ui.splitNoGap") : way.cut === 0 ? t("ui.bookWayNoCut") : t("ui.bookWayCut", { count: way.cut, seconds: lostText(way.lost) });
  const movedOf = (way: BookWay) => way.plan.spread?.moved ?? 0;
  const changeText = (way: BookWay) => {
    const moved = movedOf(way);
    const notes = way.added.length > 0 ? t("ui.bookWayAdded", { numbers: numberRanges([...new Set(way.added.map((x) => x.number))]), count: moved }) : moved > 0 ? t("ui.bookWayMoved", { count: moved }) : undefined;
    return [notes, way.duo ? t("ui.bookWayDuoOn") : undefined].filter((x) => x !== undefined).join(" · ") || t("ui.bookWaySame");
  };
  /** 두 사람이 한 장씩 붙여넣는 악보가 든 방법 (지금 곡에 이미 켜 둔 것도) */
  const shared = (way: BookWay) => way.summary.scores.some((s) => s.duo);
  /** 나눠 연주로 바꾸지 않은 방법들 (나눠 연주는 같은 나누기라 뺀다). 트랙을 가장 많이 더한 것이 last */
  const plain = $derived(ways.filter((w) => !w.duo));
  const last = $derived(plain.reduce((a, b) => (b.added.length > a.added.length ? b : a)));
  /** 켜 둔 나눠 연주는 첫 연주자가 늘 게임 규칙만큼 맡는다 */
  const seatFixed = $derived(plain.some((w) => w.added.length === 0 && shared(w)));
</script>

<section class="ways" aria-label={t("ui.bookWay")}>
  <div class="head">
    <h3>{t("ui.bookWay")}</h3>
    <label>
      {t("ui.bookWayFirst")}
      <select value={firstSeat} disabled={seatFixed} onchange={(e) => onfirstseat(Number(e.currentTarget.value))}>
        {#each Array.from({ length: firstMax }, (_, k) => firstMax - k) as n (n)}<option value={n}>{n}</option>{/each}
      </select>
    </label>
  </div>
  <p class="muted">{t("ui.bookWayHelp")}{#if ways.some(shared)}&nbsp;{t("ui.bookWayDuoHelp", { count: firstMax })}{/if}</p>

  <div class="cards" role="radiogroup" aria-label={t("ui.bookWay")}>
    {#each ways as way (wayKey(way))}
      <label class="way" class:on={way === chosen}>
        <span class="name">
          <input type="radio" name="book-way" checked={way === chosen} onchange={() => onpick(way)} />
          <strong>{nameOf(way)}</strong>
          {#if way.added.length === 0 && !way.duo}<span class="badge">{t("ui.bookWayNow")}</span>{/if}
          {#if shared(way)}<span class="badge">{t("ui.bookWayDuo")}</span>{/if}
        </span>
        <span class="row"><span class="muted">{t("ui.bookWayPeople")}</span><span>{t("ui.bookWayPeopleN", { count: way.people })}</span></span>
        <span class="row"><span class="muted">{t("ui.bookWayBooks")}</span><span>{t("ui.bookWayBooksN", { count: way.books })}</span></span>
        <span class="row"><span class="muted">{t("ui.bookWayCuts")}</span><span class:warn={way.cut > 0 || way.lost > 0}>{cutText(way)}</span></span>
        <span class="row"><span class="muted">{t("ui.bookWayChange")}</span><span>{changeText(way)}</span></span>
      </label>
    {/each}
  </div>
  {#if adding !== undefined}
    <p class="muted" role="status">{t("ui.bookWaySearching", { count: adding })}</p>
  {:else}
    <p class="muted">{plain.length === 1 ? t("ui.bookWayNoMore") : t("ui.bookWayOmitted", { name: nameOf(last) })}</p>
  {/if}

  <EnsembleCard song={chosen.plan.song} summary={chosen.summary} {profile} rows {listening} {onlisten} />

  {#if chosen.added.length > 0 || chosen.duo}
    {#if chosen.toBack > 0}<p class="msg-warn">{t("ui.bookWaySilent", { first: firstSeat + 1, count: chosen.toBack })}</p>{/if}
    <div class="apply">
      <button class="primary" onclick={() => onapply(chosen)}>{t("ui.bookWayApply", { name: nameOf(chosen) })}</button>
      <span class="muted">{t("ui.bookWayApplyHelp")}</span>
    </div>
  {/if}
  {#if onreduce}<button class="small reduce" onclick={onreduce}>{t("ui.bookWayReduce")}…</button>{/if}
</section>

<style>
  .ways {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 8px 0;
  }
  .head,
  .apply {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
  }
  .head {
    justify-content: space-between;
  }
  .head label {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  h3,
  p {
    margin: 0;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
    gap: var(--space-3);
  }
  .way {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    padding: var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--panel);
    cursor: pointer;
  }
  .way.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, var(--panel));
  }
  .name {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .name input {
    margin: 0;
  }
  .name strong {
    font-size: var(--size-title);
  }
  .badge {
    padding: 0 6px;
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--muted) 18%, transparent);
    font-size: var(--size-label);
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .row span:last-child {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .row .muted {
    white-space: nowrap;
  }
  .warn {
    color: var(--danger);
  }
  .reduce {
    align-self: flex-start;
  }
</style>
