<script lang="ts">
  import { untrack } from "svelte";
  import { cmp, duoPlays, barBeatAt, positionToSeconds, sectionMarkers, toFloat, type GameProfile, type Rat, type Song } from "@mmlce/core";
  import { cutPlaces, frontSeats, playerScores, scoreChunks, type BookSpread, type FewerBooks, type SplitChoice, type SplitResult, type BookFit, type UnwritableSpot } from "@mmlce/mml";
  import BlockedNote from "./BlockedNote.svelte";
  import Icon from "./Icon.svelte";
  import { t } from "./i18n.svelte";
  import { duoPlayerText } from "./duoPlay";
  import BookTurnSelect from "./BookTurnSelect.svelte";
  import { pasteTitle } from "./pasteTitle";
  import { lostText, waitText } from "./splitView";
  import TitleCopy from "./TitleCopy.svelte";

  interface Props {
    /** 나눈 곡 (화음을 고르게 나눴으면 옮긴 곡) */
    song: Song;
    /** 악보 제목으로 복사할 곡 이름 (songTitle) */
    title: string;
    result: SplitResult;
    profile: GameProfile;
    /** 나누기 전에 화음을 고르게 나눠 권이 줄었으면 그 내용 */
    spread?: BookSpread | undefined;
    /** 나누기 방식: 화음 고르게 나눈 뒤 나누기, 꼼꼼히 나누기. 바꾸면 다시 나눈다 */
    spreadOn: boolean;
    thoroughOn: boolean;
    onspread: (on: boolean) => void;
    onthorough: (on: boolean) => void;
    limit: number;
    /** 악보 하나에 넣을 수 있는 트랙 수 (profile.maxChordsPerPlayer) */
    maxChords: number | ((playerId: string) => number);
    /** 게임 악보 하나의 트랙 한도 (profile.maxChordsPerPlayer). 오르골·축음기 악보에 소리 없는 나머지 트랙을 붙인다 */
    pasteLimit?: number;
    /** 트랙 사이 음을 고르게 옮기면 권이 줄어드는지 (checking: 계산 중) */
    fewer?: FewerBooks | "checking" | undefined;
    /** 고르게 옮기고 다시 나누기·편집 중인 곡에도 적용 (distributeChords에 줄 채널 글자 수) */
    /** 음을 옮겨 적용 (fit: 악보책 몇 권에 맞출 채널 길이, 없으면 한 권) */
    onfewer: (fit: BookFit | undefined) => void;
    /** 닫기 단추 (글자 수 맞추기 창 안이면 없다) */
    onclose?: (() => void) | undefined;
    /** 고정한 자르는 자리 */
    fixed?: readonly Rat[];
    /** 지금 커서 자리 (여기서 자르기) */
    cursor?: Rat | undefined;
    /** 자르는 자리를 고정하거나 풀고 다시 나눈다 */
    onfix?: ((at: Rat, on: boolean) => void) | undefined;
    onunfixall?: (() => void) | undefined;
    /** 실험실 cutMarker: 고정이 곡의 나눌 자리 마커로 저장된다 (없으면 곡을 여는 동안만 고정) */
    saved?: boolean;
    /** saved일 때 자르는 자리를 다른 곳으로 옮긴다 */
    onmove?: ((from: Rat, to: Rat) => void) | undefined;
    /** 넘어가는 방법을 바꾼다 (실험실 cutMarker, 없으면 선택란을 두지 않는다). 자동으로 나눈 자리면 나눌 자리 마커도 생긴다 */
    onpause?: ((at: Rat, pause: boolean) => void) | undefined;
    /** 넘어가는 자리 들어 보기: 그 자리 앞뒤 두 권을 게임처럼 이어 듣는다. 듣는 중에 다시 누르면 멈춘다 */
    onturn?: ((song: Song, result: SplitResult, index: number) => void) | undefined;
    /** 지금 듣는 넘어가는 자리 (권 차례) */
    turning?: number | undefined;
    /** 원곡이나 영상이 열려 있어, 소리 지키기 자리부터 어긋난다는 안내를 경고로 보인다 */
    against?: boolean;
    /** 곡 위치로 커서와 피아노롤을 옮긴다 */
    onseek?: ((at: Rat) => void) | undefined;
    /** 게임이 읽는 가장 짧은 음길이 숫자 (GameProfile.length.max) */
    maxLength: number;
    /** 게임 길이로 쓸 수 없는 조각 자리로 (그 음을 고른다) */
    onspot: (trackId: string, spot: UnwritableSpot) => void;
    /** 막힌 트랙의 게임 밖 길이를 고치러 간다 (고치면 이 칸으로 돌아온다) */
    onfixlengths: (trackIds: readonly string[]) => void;
    /** 악보책 하나에 담는 권 수 한도 (profile.scoreBook.maxScores). 넘으면 경고 */
    maxBooks?: number | undefined;
    /** 먼저 보일 자르는 자리 (온음표 단위, 보기에서 누른 이름표). 그 줄을 보인 뒤 onshowncut */
    showCut?: number | undefined;
    onshowncut?: (() => void) | undefined;
  }

  let { song, title, result, profile, spread, spreadOn, thoroughOn, onspread, onthorough, limit, maxChords, pasteLimit, fewer, onfewer, onclose, fixed = [], cursor, onfix, onunfixall, saved = false, onmove, onpause, onturn, turning, against = false, onseek, maxLength, onspot, onfixlengths, maxBooks, showCut, onshowncut }: Props = $props();

  /** 마디·박 자리 글 */
  const place = (at: Rat) => {
    const b = barBeatAt(song.timeSig, at);
    return t("ui.checkPlace", { bar: b.bar, beat: b.beat });
  };
  /** 자르는 자리 상태 글: 빠지는 소리 없음, 이 권의 코드에서 빠지는 소리, 지연을 못 메움. 목록에서는 짧게 쓴다 */
  const pauses = $derived(result.parts.filter((p) => p.pause));
  /** 소리 지키기 자리의 글: 쉬는 시간과, 걸친 음 때문에 길어졌으면 그 몫 */
  const pauseText = (x: SplitResult["parts"][number]) =>
    x.ring >= 0.05 ? t("ui.splitPauseRing", { seconds: waitText(x.wait), ring: waitText(x.ring) }) : t("ui.splitPause", { seconds: waitText(x.wait) });
  const costText = (x: Pick<SplitChoice, "clean" | "lost" | "gone" | "cut">, short = false) =>
    x.clean ? t("ui.splitClean") : x.lost === Infinity ? t("ui.splitNoGap") : t(short ? "ui.splitLostShort" : "ui.splitLost", { seconds: lostText(x.gone), count: x.cut });
  const choiceText = (c: SplitChoice) => `${place(c.at)} · ${costText(c, true)}`;
  /** 보기에서 누른 자르는 자리의 줄을 보이고 잠깐 강조한다. 미리 보기와 창의 결과가 다르면 가장 가까운 자리 */
  let section: HTMLElement;
  let shownCut = $state<number | undefined>(undefined);
  $effect(() => {
    const at = showCut;
    if (at === undefined) return;
    untrack(() => {
      const ends = result.parts.slice(0, -1).map((p) => Math.abs(toFloat(p.end) - at));
      if (ends.length > 0) {
        shownCut = ends.indexOf(Math.min(...ends));
        section.querySelectorAll(".cut-row")[shownCut]?.scrollIntoView({ block: "center" });
      }
      onshowncut?.();
    });
  });
  /** 곡 끝 (띠 너비) */
  const total = $derived(Math.max(1e-9, toFloat(result.parts[result.parts.length - 1]?.end ?? { n: 1, d: 1 })));
  const xOf = (at: Rat | number) => ((typeof at === "number" ? at : toFloat(at)) / total) * 1000;
  /** 커서 자리가 자를 수 있는 곳인지 (곡 처음·끝이 아닌 곳) */
  const cursorOk = $derived(cursor !== undefined && toFloat(cursor) > 0 && toFloat(cursor) < total);
  /** 자르는 자리가 있는지: 글자 수가 넘쳤거나, 한 권에 들어가도 나눌 자리 마커가 있다 */
  const divided = $derived(result.needed || result.forced);
  const cuts = $derived(cutPlaces(song));
  const unusable = $derived(cuts.filter((c) => c.trouble));
  /** 그 자리 나눌 자리 마커의 이름 */
  const cutNameAt = (at: Rat) => cuts.find((c) => cmp(c.marker.at, at) === 0)?.marker.label;
  let copied = $state("");
  /** 복사한 권에 빠진 소리가 있으면 그 권 번호와 초 (버튼 옆 알림) */
  let copiedLost = $state<{ part: number; seconds: number } | undefined>(undefined);

  function clock(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  async function copy(id: string, text: string, part: number) {
    copiedLost = undefined;
    try {
      await navigator.clipboard.writeText(text);
      copied = id;
      const gone = result.parts[part]?.gone ?? 0;
      if (gone > 0) copiedLost = { part, seconds: gone };
    } catch {
      copied = "";
    }
  }

  type Part = SplitResult["parts"][number];
  /** 게임이 못 읽는 길이가 든 트랙의 글은 복사하지 않는다 (그대로 넣으면 음이 빠진다) */
  const blockedIn = (part: Part, trackId: string) => part.blocked.some((b) => b.trackId === trackId);
  const scoreBlocked = (part: Part, score: ReturnType<typeof scoresOf>[number]) =>
    part.blocked.some((b) => score.trackIds.includes(b.trackId) || (score.silent > 0 && song.tracks.find((tr) => tr.id === b.trackId)?.playerId === score.playerId));

  /** 게임에 그대로 넣을 수 없는 트랙 이름 (까닭마다) */
  const stuckNames = (why: "length" | "other") => result.stuck.filter((s) => s.why === why).map((s) => nameOf(s.trackId)).join(", ");
  const nameOf = (trackId: string) => song.tracks.find((tr) => tr.id === trackId)?.name ?? trackId;

  /** 이름이 같은 연주자도 구분되게 순번을 붙인다 */
  const playerName = (playerId: string) => {
    const k = song.players.findIndex((p) => p.id === playerId);
    return k < 0 ? playerId : `${k + 1}. ${song.players[k]!.name}`;
  };

  /** 게임 붙여넣기 단위: 권마다 연주자별 악보 하나 (MML@트랙1,트랙2,...;) */
  const scoresOf = (part: SplitResult["parts"][number]) => playerScores(song, part.texts, maxChords, pasteLimit, part.tempoTracks, profile);
  /** 곡 안 악보 차례 (MML로 내보내기의 악보 번호와 같다) */
  const chunks = $derived(scoreChunks(song, maxChords));
  function titleOf(score: ReturnType<typeof scoresOf>[number], part: number): string {
    const duo = duoPlays(song, score.playerId, profile);
    const number = chunks.findIndex((c) => c.playerId === score.playerId && (duo || c.index === score.index)) + 1;
    return pasteTitle(title, { score: number, scores: chunks.length, person: duo ? score.index + 1 : undefined, part: result.parts.length > 1 ? t("ui.splitPart", { n: part + 1 }) : undefined }, t);
  }
</script>

<section class="split" bind:this={section}>
  <header>
    <!-- 글자 수 맞추기 창 안에서는 칸 이름이 제목이다 -->
    {#if onclose}<h2>{t("ui.split")}</h2>{/if}
    <span class="muted">
      {result.needed && result.parts.length === 1 && result.stuck.length > 0 ? t("ui.splitStuckOver") : result.needed ? t("ui.splitCount", { count: result.parts.length }) : result.forced ? t("ui.splitForced", { markers: result.parts.length - 1, count: result.parts.length }) : spread ? t("ui.splitNotNeededSpread") : t("ui.splitNotNeeded")}
    </span>
    <span class="spacer"></span>
    {#if onclose}<button class="small" onclick={onclose}>{t("ui.close")}</button>{/if}
  </header>
  {#if stuckNames("length")}<p class="msg-warn" role="alert">{t("ui.splitStuckLength", { list: stuckNames("length") })}</p>{/if}
  {#if stuckNames("other")}<p class="msg-warn" role="alert">{t("ui.splitStuckOther", { list: stuckNames("other") })}</p>{/if}
  <div class="modes">
    <label title={t("ui.splitSpreadHint")}>
      <input type="checkbox" checked={spreadOn} onchange={(e) => onspread(e.currentTarget.checked)} />
      {t("ui.splitSpread")}
    </label>
    <label title={t("ui.splitThoroughHint")}>
      <input type="checkbox" checked={thoroughOn} onchange={(e) => onthorough(e.currentTarget.checked)} />
      {t("ui.splitThorough")}
    </label>
  </div>
  {#if maxBooks !== undefined && result.parts.length > maxBooks}<p class="msg-warn">{t("ui.splitOverMax", { max: maxBooks, count: result.parts.length })}</p>{/if}
  {#if spread}
    <p class="fewer">
      {spread.from === undefined ? t("ui.splitSpreadOne", { moved: spread.moved }) : t("ui.splitSpreadDone", { from: spread.from, to: spread.to, moved: spread.moved })}
      {#if spread.toBack > 0}<span class="to-back msg-warn">{t("ui.spreadToBack", { count: spread.toBack, seat: frontSeats(profile) + 1 })}</span>{/if}
      <button class="small" onclick={() => onfewer(spread.fit)}>{t("ui.splitSpreadApply")}</button>
    </p>
  {/if}
  {#if fewer === "checking"}
    <p class="muted help">{t("ui.splitFewerChecking")}</p>
  {:else if fewer}
    <p class="fewer">
      {t("ui.splitFewer", { from: fewer.from, to: fewer.to, moved: fewer.moved })}
      {#if fewer.toBack > 0}<span class="to-back msg-warn">{t("ui.spreadToBack", { count: fewer.toBack, seat: frontSeats(profile) + 1 })}</span>{/if}
      <button class="small" onclick={() => onfewer(fewer.fit)}>{t("ui.splitFewerApply")}</button>
    </p>
  {/if}
  <p class="muted help">{t("ui.splitHelp")}</p>
  {#if pauses.length > 0}
    <p class={against ? "msg-warn" : "muted"}>{t("ui.splitPauseTotal", { count: pauses.length, seconds: waitText(pauses.reduce((s, x) => s + x.wait, 0)) })}</p>
  {/if}
  {#if unusable.length > 0}
    <p class="msg-warn">
      {t("ui.cutMarkerUnusable", { list: unusable.map(({ marker, trouble }) => t("ui.cutMarkerUnusableItem", { name: marker.label, place: place(marker.at), reason: t(trouble === "front" ? "ui.cutMarkerFront" : "ui.cutMarkerEnd") })).join(", ") })}
    </p>
  {/if}
  {#if divided}
    <!-- 곡 전체 띠: 권마다 칸, 자르는 자리 앞 지연 구간(쉬면 회색 빗금, 소리가 빠지면 빨간 빗금), 고정한 자리는 굵은 선 -->
    <svg class="strip" viewBox="0 0 1000 30" preserveAspectRatio="none" role="img" aria-label={t("ui.splitStrip")}>
      <defs>
        {#each ["lost", "clean"] as const as kind (kind)}
          <pattern id="split-hatch-{kind}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="1" y1="0" x2="1" y2="4" stroke-width="2" class="hatch-{kind}" /></pattern>
        {/each}
      </defs>
      {#each result.parts as part, i (i)}
        <rect x={xOf(part.start)} y="4" width={Math.max(1, xOf(part.end) - xOf(part.start))} height="22" class={i % 2 === 0 ? "book even" : "book odd"} />
        {#if i < result.parts.length - 1}
          {@const from = toFloat(part.end) - toFloat(part.trim)}
          {#if !part.pause}<rect x={xOf(from)} y="4" width={Math.max(2, xOf(part.end) - xOf(from))} height="22" class={part.clean ? "gap clean" : "gap lost"} />{/if}
          {#if part.pause}<path d="M{xOf(part.end) + 5} 9v12M{xOf(part.end) + 10} 9v12" class="pause" />{/if}
          <rect x={xOf(part.end) - (part.fixed ? 2 : 1)} y="0" width={part.fixed ? 4 : 2} height="30" class={part.fixed ? "cut fixed" : "cut"} />
        {/if}
      {/each}
      {#each sectionMarkers(song.markers) as m (m.id)}
        <rect x={xOf(m.at) - 0.5} y="26" width="1" height="4" class="marker" />
      {/each}
    </svg>
    <p class="legend muted">
      <span><svg class="key" viewBox="0 0 16 10" aria-hidden="true"><rect width="16" height="10" class="gap lost" /></svg>{t("ui.splitLegendLost")}</span>
      <span><svg class="key" viewBox="0 0 16 10" aria-hidden="true"><rect width="16" height="10" class="gap clean" /></svg>{t("ui.splitLegendClean")}</span>
      {#if pauses.length > 0}<span><Icon name="pause" size={12} />{t("ui.splitLegendPause")}</span>{/if}
    </p>
  {/if}
  {#if divided || saved}
    <div class="row">
      {#if onfix}
        <button class="small" disabled={!cursorOk} onclick={() => cursor && onfix(cursor, true)} title={t(saved ? "ui.splitCutHereSavedHint" : "ui.splitCutHereHint")}>{t("ui.splitCutHere")}</button>
      {/if}
      {#if onunfixall && fixed.length > 0}
        <button class="small" onclick={onunfixall}>{t("ui.splitUnfixAll", { count: fixed.length })}</button>
      {/if}
    </div>
  {/if}
  {#each result.parts as part, i (i)}
    {@const from = positionToSeconds(song.tempo, part.start)}
    {@const to = positionToSeconds(song.tempo, part.end)}
    <div class="part">
      <div class="part-head">
        <strong>{t("ui.splitPart", { n: i + 1 })}</strong>
        <span class="muted">{clock(from)} – {clock(to)} · {place(part.start)}</span>
        {#if part.lossy.length > 0}<span class="msg-warn">{t("ui.splitLossy", { list: part.lossy.map(nameOf).join(", ") })}</span>{/if}
        {#if part.moved > 0}<span class="muted">{t("ui.outputTempoMoved", { count: part.moved })}</span>{/if}
        {#each scoresOf(part) as score (`${score.playerId}:${score.index}`)}
          {@const id = `score:${i}:${score.playerId}:${score.index}`}
          {@const duo = duoPlays(song, score.playerId, profile)}
          {@const name = duo ? `${playerName(score.playerId)} · ${duoPlayerText(score.index + 1, t)}` : score.index > 0 ? `${playerName(score.playerId)} (${score.index + 1})` : playerName(score.playerId)}
          <button class="small" disabled={scoreBlocked(part, score)} onclick={() => copy(id, score.text, i)} title={t("ui.copyScoreHint", { count: score.trackIds.length }) + (score.silent > 0 ? `\n${t("ui.pasteSilent", { count: score.silent })}: ${t(duo ? "ui.duoSilentHint" : "ui.pasteSilentHint")}` : "")}>
            {copied === id ? t("ui.copied") : t("ui.copyScore", { name })}
          </button>
          <TitleCopy title={titleOf(score, i)} name={`${t("ui.splitPart", { n: i + 1 })} ${name}`} />
        {/each}
        {#if copiedLost?.part === i}<span class="msg-warn" role="status">{t("ui.splitCopiedLost", { seconds: lostText(copiedLost.seconds) })}</span>{/if}
      </div>
      <BlockedNote {song} blocked={part.blocked} max={maxLength} ongo={onspot} onfix={() => onfixlengths([...new Set(result.parts.flatMap((x) => x.blocked.map((b) => b.trackId)))])} />
      {#if i < result.parts.length - 1}
        <!-- 이 권 끝 자르는 자리: 상태, 그 자리로, 고정·풀기, 다른 자리로 옮기기 -->
        <div class="cut-row" class:shown={shownCut === i}>
          <span>{t("ui.splitCutAt", { place: place(part.end) })}</span>
          <span class={part.clean ? "muted" : "warn"}>{part.pause ? pauseText(part) : costText(part)}</span>
          {#if part.fixed}<span class="badge">{t("ui.splitFixed")}</span>{#if cutNameAt(part.end)}<span class="muted">{cutNameAt(part.end)}</span>{/if}{/if}
          {#if onseek}<button class="small link" onclick={() => onseek(part.end)}>{t("ui.outputTempoGo")}</button>{/if}
          {#if onfix}
            {#if part.fixed}
              <button class="small" onclick={() => onfix(part.end, false)}>{t("ui.splitUnfix")}</button>
            {:else}
              <button class="small" onclick={() => onfix(part.end, true)} title={t(saved ? "ui.splitFixSavedHint" : "ui.splitFixHint")}>{t("ui.splitFix")}</button>
            {/if}
            {#if part.choices.length > 0}
              <select
                aria-label={t("ui.splitMove")}
                onchange={(e) => {
                  const k = Number(e.currentTarget.value);
                  const c = part.choices[k];
                  e.currentTarget.value = "";
                  if (!c) return;
                  if (saved && onmove) onmove(part.end, c.at);
                  else onfix(c.at, true);
                }}
              >
                <option value="">{t("ui.splitMove")}</option>
                {#each part.choices as c, k (k)}
                  <option value={k}>{choiceText(c)}</option>
                {/each}
              </select>
            {/if}
          {/if}
          {#if onturn}<button class="small listen" aria-pressed={turning === i} title={t("ui.bookTurnListenHelp")} onclick={() => onturn(song, result, i)}><Icon name={turning === i ? "stop" : "play"} size={12} />{t("ui.bookTurnListen")}</button>{/if}
          {#if onpause}<div class="turn"><BookTurnSelect pause={part.pause} onchange={(on) => onpause(part.end, on)} /></div>{/if}
        </div>
      {/if}
      <ul>
        {#each part.texts as { trackId, text } (trackId)}
          {@const id = `${i}:${trackId}`}
          <li>
            <span class="name">{nameOf(trackId)}</span>
            <span class={text.length > limit ? "over" : "muted"}>{t("ui.chars", { count: text.length })} / {limit}</span>
            <button class="small" onclick={() => copy(id, text, i)} disabled={text.length === 0 || blockedIn(part, trackId)}>
              {copied === id ? t("ui.copied") : t("ui.copy")}
            </button>
          </li>
        {/each}
        {#each part.tempoTracks as [first, text] (first)}
          {@const id = `${i}:tempo:${first}`}
          <li class="tempo-track" title={t("ui.tempoTrackHint")}>
            <span class="name">{t("ui.tempoTrack")}</span>
            <span class="muted">{t("ui.chars", { count: text.length })} / {limit}</span>
            <button class="small" onclick={() => copy(id, text, i)}>{copied === id ? t("ui.copied") : t("ui.copy")}</button>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</section>

<style>
  .strip {
    width: 100%;
    height: 30px;
    display: block;
    margin: 4px 0;
  }
  .book.even {
    fill: color-mix(in srgb, var(--accent) 22%, transparent);
  }
  .book.odd {
    fill: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  /* 빗금: 세 보기와 같은 뜻 (빨강 = 소리가 빠지는 구간, 회색 = 모두 쉬는 구간) */
  .gap.clean {
    fill: url(#split-hatch-clean);
  }
  .gap.lost {
    fill: url(#split-hatch-lost);
  }
  .hatch-clean {
    stroke: var(--muted);
  }
  .hatch-lost {
    stroke: var(--danger);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    margin: 0 0 4px;
    font-size: var(--size-label);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .key {
    width: 16px;
    height: 10px;
  }
  .cut-row.shown {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .cut {
    fill: var(--text);
  }
  .cut.fixed {
    fill: var(--accent);
  }
  .pause {
    fill: none;
    stroke: var(--text);
    stroke-width: 2.5;
  }
  .listen {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .turn {
    flex: 1 1 100%;
  }
  .marker {
    fill: var(--ev-marker, var(--muted));
  }
  .row,
  .cut-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-size: var(--size-body);
  }
  .cut-row {
    margin: 2px 0;
  }
  .cut-row select {
    max-width: 100%;
  }
  .badge {
    padding: 0 6px;
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--accent) 25%, transparent);
    font-size: var(--size-label);
  }
  .modes {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 4px 0;
    font-size: var(--size-body);
  }
  .modes label {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .to-back {
    display: block;
  }

  .fewer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 4px 0;
    padding: 6px 8px;
    border-radius: var(--radius-inner);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    font-size: var(--size-body);
  }
  .split {
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    padding: 8px 12px;
    margin: 8px 0;
    background: var(--panel);
  }
  header,
  .part-head {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
  }
  .spacer {
    flex: 1;
  }
  .part + .part {
    border-top: 1px solid var(--line);
    margin-top: 6px;
    padding-top: 6px;
  }
  ul {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .warn {
    color: var(--danger);
  }
</style>
