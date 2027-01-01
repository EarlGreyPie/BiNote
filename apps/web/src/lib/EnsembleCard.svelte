<script lang="ts">
  import { roleOf, type GameProfile, type Song } from "@mmlce/core";
  import { cutPlaces, type EnsembleNotice, type EnsembleSeat, type EnsembleSummary } from "@mmlce/mml";
  import { ensembleLine, lengthText, ROLE_TABLE_LIMIT, roleTable, seatName } from "./ensembleText";
  import { instrumentName, t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";

  /**
   * 합주 안내 카드 (실험실 ensembleCard, 1.1.5, 설계_합주안내_카드와_공유링크.md 4장): 자리마다 악기, 맡을 사람, 글자 수.
   * MML로 내보내기 창의 접는 띠(brief)와 따로 여는 창이 같은 부품을 쓴다. 값은 ensembleSummary 한 곳에서 센다.
   * 맡을 사람 칸은 "역할표 만들기"를 눌러야 나온다 (코드만 복사할 때는 자리만 차지한다). 접혀 있어도 적어 둔 이름은 보인다.
   * 곡을 바꾸는 것은 맡을 사람뿐이고, 듣기는 뮤트·솔로를 건드리지 않는다
   */
  interface Props {
    song: Song;
    summary: EnsembleSummary;
    profile: GameProfile;
    /** 내보내기 창 안: 바로 아래 목록에 있는 글자 수와, 그 창이 따로 알리는 것(글자 수·템포·게임 밖 길이)을 뺀다 */
    brief?: boolean;
    /** 자리 줄만 보인다: 요약 줄과 알림 없이 (악보책 연주 방법 선택) */
    rows?: boolean;
    /** 듣고 있는 자리 id ("all"이면 모두, 없으면 안 듣는 중) */
    listening: string | undefined;
    /** 듣기·멈추기. trackIds가 없으면 모든 트랙 */
    onlisten: (key: string, trackIds: readonly string[] | undefined) => void;
    /** 맡을 사람을 적는다. 주지 않으면 칸을 두지 않는다 (아직 열지 않은 공유받은 곡) */
    onrole?: ((seat: string, who: string) => void) | undefined;
    /** 트랙으로 가기 (창을 닫는다). 주지 않으면 트랙과 알림에 버튼을 두지 않는다 (아직 열지 않은 공유받은 곡) */
    ontrack?: ((trackId: string) => void) | undefined;
    /** 알림의 버튼 가운데 트랙으로 가기가 아닌 것 */
    onfix?: ((notice: EnsembleNotice) => void) | undefined;
  }

  let { song, summary, profile, brief = false, rows = false, listening, onlisten, onrole, ontrack, onfix }: Props = $props();

  /** 소리 지키기로 넘어가는 악보책 자리: 다른 도구로 만든 악보와 함께 연주하면 그 자리부터 어긋난다 */
  const pauses = $derived(profile.scoreBook.perPart ? 0 : cutPlaces(song).filter((c) => c.marker.pause && !c.trouble).length);
  const words = { say: t, instrument: instrumentName };
  const notices = $derived(brief ? summary.notices.filter((n) => n.kind !== "chars" && n.kind !== "tempo" && n.kind !== "blocked") : summary.notices);
  const nameOf = (id: string) => song.tracks.find((tr) => tr.id === id)?.name ?? id;
  const names = (seat: EnsembleSeat) => seat.tracks.map((x) => nameOf(x.id)).join(", ");

  const scoreNames = (numbers: readonly number[]) => numbers.map((n) => t("ui.scoreN", { n })).join(", ");

  function noticeText(n: EnsembleNotice): string {
    switch (n.kind) {
      case "blocked":
        return t("ui.ensembleBlocked", { count: n.trackIds.length });
      case "chars":
        return t("ui.ensembleChars", { count: n.trackIds.length });
      case "tempo":
        return t("ui.ensembleTempo", { count: n.count, min: profile.tempo.min, max: profile.tempo.max });
      case "tracks":
        return t("ui.ensembleTooMany", { count: n.count, limit: n.limit });
      case "solo":
        return t("ui.ensembleSolo", { count: n.trackIds.length });
      case "short":
        return t("ui.ensembleShort", { list: scoreNames(n.scores) });
    }
  }
  /** 알림마다 버튼: 고치는 창이 있으면 그 창, 없으면 그 트랙·악보로 */
  function noticeButton(n: EnsembleNotice): { label: string; run: () => void } {
    switch (n.kind) {
      case "blocked":
        return { label: t("ui.looseFix"), run: () => onfix?.(n) };
      case "chars":
        return { label: `${t("ui.menuFitChars")}…`, run: () => onfix?.(n) };
      case "tempo":
        return { label: `${t("ui.exportMml")}…`, run: () => onfix?.(n) };
      case "solo":
        return { label: t("ui.outputTrackGo"), run: () => ontrack?.(n.trackIds[0]!) };
      default:
        return { label: t("ui.ensembleGoScore"), run: () => ontrack?.(n.trackId) };
    }
  }

  /** 역할표를 만드는 중: 맡을 사람 칸과 복사 버튼이 보인다 (기억하지 않는다) */
  let making = $state(false);
  const writing = $derived(onrole !== undefined && making);
  function toggleMaking() {
    making = !making;
    copied = undefined;
  }

  let copied = $state<{ readonly text: string; readonly bad: boolean } | undefined>(undefined);
  async function copy() {
    const text = roleTable(song, summary, words);
    if (text === undefined) {
      copied = { text: t("ui.ensembleCopyLong", { limit: ROLE_TABLE_LIMIT }), bad: true };
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      copied = { text: t("ui.ensembleCopied", { count: text.length }), bad: false };
    } catch {
      copied = { text: t("ui.ensembleCopyFailed"), bad: true };
    }
  }
</script>

{#snippet listen(key: string, label: string, trackIds: readonly string[] | undefined)}
  {@const on = listening === key}
  <button class="icon" class:on aria-pressed={on} title={trackIds ? `${label}. ${t("ui.ensembleListenHelp")}` : label} aria-label={label} onclick={() => onlisten(key, trackIds)}>
    <Icon name={on ? "stop" : "play"} size={14} />
  </button>
{/snippet}

{#if summary.seats.length === 0}
  <p class="muted">{t("ui.ensembleEmpty")}</p>
{:else}
  <div class="card" class:brief class:plain={!writing}>
    {#if pauses > 0}<p class="note muted">{t("ui.ensemblePauses", { count: pauses })}</p>{/if}
    {#if !rows}<div class="top">
      {@render listen("all", t("ui.ensembleListenAll"), undefined)}
      <strong class="line">{ensembleLine(summary, words, true)}</strong>
      <span class="acts">
        {#if writing || !onrole}<button class="small" title={t("ui.ensembleCopyHelp")} onclick={copy}>{t("ui.ensembleCopy")}</button>{/if}
        {#if onrole}<button class="small" aria-expanded={making} title={t("ui.ensembleMakeHelp")} onclick={toggleMaking}><Icon name={making ? "chevron-down" : "chevron-right"} size={12} />{t("ui.ensembleMake")}</button>{/if}
      </span>
    </div>{/if}
    {#if copied}<p class="note" class:msg-error={copied.bad} role="status">{copied.text}</p>{/if}

    {#each summary.scores as score (score.number)}
      <section aria-label={t("ui.scoreN", { n: score.number })}>
        <h3>{t("ui.scoreN", { n: score.number })} <span class="muted">{lengthText(score.seconds, words)}</span></h3>
        {#if score.duo}<p class="note muted">{t("ui.duoStart")}</p>{/if}
        <ul>
          {#each score.seats as seat (seat.id)}
            {@const where = { score: t("ui.scoreN", { n: score.number }), tracks: seatName(score, seat, words) }}
            {@const who = roleOf(song, seat.id)}
            {@const over = seat.tracks.some((x) => x.chars > x.limit)}
            <li>
              {@render listen(seat.id, t("ui.ensembleListen", where), seat.tracks.map((x) => x.id))}
              {#if ontrack}
                <button class="track" title={`${names(seat)} · ${t("ui.outputTrackGo")}`} onclick={() => ontrack(seat.tracks[0]!.id)}>{where.tracks}</button>
              {:else}
                <span class="track" title={names(seat)}>{where.tracks}</span>
              {/if}
              <span class="instrument">{instrumentName(seat.instrument)}{#if !writing && who}<span class="muted">{" · "}{who}</span>{/if}</span>
              {#if writing && onrole}
                <input
                  type="text"
                  maxlength="40"
                  value={who ?? ""}
                  placeholder={t("ui.ensembleWho")}
                  aria-label={t("ui.ensembleWhoOf", where)}
                  onchange={(e) => {
                    onrole(seat.id, e.currentTarget.value);
                    // 빈칸만 적었거나 앞뒤 빈칸을 뗀 이름이 지금과 같으면 곡이 그대로라 칸을 직접 맞춘다
                    e.currentTarget.value = roleOf(song, seat.id) ?? "";
                  }}
                />
              {/if}
              {#if !brief}
                <span class="chars" class:over>{seat.tracks.map((x) => x.chars).join(" · ")} / {Math.max(...seat.tracks.map((x) => x.limit))}{#if over}&nbsp;{t("ui.ensembleOverMark")}{/if}</span>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    {#if summary.filled.length > 0 && !rows}<p class="note muted">{t("ui.ensembleFilled", { list: scoreNames(summary.filled) })}</p>{/if}
    {#if notices.length > 0 && !rows}
      <section aria-label={t("ui.ensembleNotices")}>
        <h3>{t("ui.ensembleNotices")}</h3>
        <ul class="notices">
          {#each notices as n, i (i)}
            {@const act = noticeButton(n)}
            <li><span class="text msg-warn">{noticeText(n)}</span>{#if ontrack}<button class="small" onclick={act.run}>{act.label}</button>{/if}</li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
{/if}

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .acts {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
  }
  .acts button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .line {
    flex: 1;
    min-width: 0;
    font-variant-numeric: tabular-nums;
  }
  h3 {
    margin: var(--space-2) 0 0;
    font-size: var(--size-label);
    font-weight: 600;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: auto minmax(5.5em, auto) minmax(5em, 1fr) minmax(7em, 1.4fr) minmax(0, 1.6fr);
    align-items: center;
    gap: var(--space-2) var(--space-3);
    padding: 2px 0;
  }
  .brief li {
    grid-template-columns: auto minmax(5.5em, auto) minmax(5em, 1fr) minmax(7em, 1.4fr);
  }
  .plain li {
    grid-template-columns: auto minmax(5.5em, auto) minmax(5em, 1fr) minmax(0, 1.6fr);
  }
  .track {
    padding: 0 var(--space-1);
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
    white-space: nowrap;
  }
  button.track {
    cursor: pointer;
  }
  button.track:hover {
    text-decoration: underline;
  }
  .instrument {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  input {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .chars {
    text-align: right;
    font-size: var(--size-label);
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .over {
    color: var(--danger);
  }
  .notices li {
    display: flex;
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .notices button {
    flex: none;
  }
  .note {
    margin: 0;
  }
  /* 폰: 이름 칸은 한 줄 전체, 글자 수는 그 아래 */
  @media (max-width: 599px) {
    li,
    .brief li,
    .plain li {
      grid-template-columns: auto auto minmax(0, 1fr);
    }
    li:not(.notices li) input,
    .chars {
      grid-column: 1 / -1;
    }
    .chars {
      text-align: left;
    }
  }
</style>
