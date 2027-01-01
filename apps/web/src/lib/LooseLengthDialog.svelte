<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import { add, cmp, rat, sub, tempoClock, type Command, type Rat, type Song } from "@mmlce/core";
  import { floatWindow } from "./floatWindow";
  import { looseFixCommand, planLoose, type LooseFixKind, type LoosePick, type LooseRow, type UnwritableSpot } from "@mmlce/mml";
  import { t } from "./i18n.svelte";
  import Icon from "./Icon.svelte";
  import { audible, listenState } from "./listenState";
  import { fixText, spotPlace, spotText, type LooseResume } from "./looseLength";

  /**
   * 게임 밖 길이 창 (실험실 looseLength): 1/64보다 짧은 조각처럼 게임 길이로 쓸 수 없는 음·쉼표를 모아 보이고 고친다.
   * 음 끝만 맞추면 되는 곳과 음 시작이 움직이는 곳을 나누고, 뒤의 것은 자리마다 방법을 고른다. 저절로 고치는 것은 없다.
   * 내보내기에서 막혀 왔으면(resume) 다 고친 뒤 그 내보내기로 돌아간다. 이 관문은 실험실을 꺼도 뜬다.
   * 곡을 보며 고칠 수 있게 화면을 막지 않는다
   */
  interface Props {
    song: Song;
    /** 볼 트랙 (내보내다 막힌 트랙). 없으면 모두 */
    trackIds?: ReadonlySet<string> | undefined;
    locked: ReadonlySet<string>;
    resume?: LooseResume | undefined;
    ongo: (trackId: string, spot: UnwritableSpot) => void;
    onlisten: (target: Song, from: Rat, to: Rat) => void;
    onfix: (command: Command) => void;
    /** 하려던 내보내기로 돌아간다 */
    onresume: () => void;
    /** 틱 게임에서 온 길이는 원래 박자를 되찾는 창이 더 정확하다 */
    onopen: (kind: "offgrid" | "tuplet") => void;
    onclose: () => void;
  }
  let { song, trackIds, locked, resume, ongo, onlisten, onfix, onresume, onopen, onclose }: Props = $props();

  let dialog: HTMLDialogElement;

  /** 한 묶음에 한 번에 보이는 줄 수. 고치면 뒤 줄이 올라온다 */
  const SHOWN = 100;

  let picks = $state.raw<ReadonlyMap<string, LoosePick>>(new Map());
  const plan = $derived(planLoose(song, { trackIds, locked, picks }));
  const ends = $derived(plan.rows.filter((r) => r.group === "end"));
  const starts = $derived(plan.rows.filter((r) => r.group === "start"));
  const usable = (rows: readonly LooseRow[]) => rows.filter((r) => r.pick !== "hand").length;

  // 틱 게임에서 온 길이인지는 셈이 무거워 창을 띄운 뒤 한 번만 본다
  let ticks = $state.raw<ReadonlySet<NonNullable<LooseRow["ticks"]>>>(new Set());
  $effect(() => {
    const timer = setTimeout(() => {
      ticks = new Set(planLoose(song, { trackIds, locked, ticks: true }).rows.flatMap((r) => (r.ticks ? [r.ticks] : [])));
    }, 60);
    return () => clearTimeout(timer);
  });

  const KIND = {
    end: "ui.looseKind_end",
    next: "ui.looseKind_next",
    prev: "ui.looseKind_prev",
    spread: "ui.looseKind_spread",
    pull: "ui.looseKind_pull",
    push: "ui.looseKind_push",
  } as const satisfies Record<LooseFixKind, string>;

  const trackName = (id: string) => song.tracks.find((tr) => tr.id === id)?.name ?? "";
  const fixOf = (row: LooseRow) => row.fixes.find((f) => f.kind === row.pick);

  function choose(id: string, pick: LoosePick) {
    picks = new Map([...picks, [id, pick]]);
  }
  function apply(only: (row: LooseRow) => boolean) {
    const command = looseFixCommand(song, planLoose(song, { trackIds, locked, picks, only }).after, t("ui.looseLength"));
    if (command) onfix(command);
  }
  /** 그 자리 앞뒤 한 박씩을 지금대로 또는 고른 대로 고쳐서 (이 줄만) 듣는다 */
  function listen(row: LooseRow, fixed: boolean) {
    const places = [...row.spots.flatMap((s) => [s.at, add(s.at, s.len)]), ...(fixOf(row)?.moves.flatMap((m) => [m.from, m.to]) ?? [])].sort(cmp);
    const beat = rat(1, 4);
    const first = places[0]!;
    onlisten(
      fixed ? planLoose(song, { trackIds, locked, picks, only: (r) => r.id === row.id }).after : song,
      cmp(first, beat) > 0 ? sub(first, beat) : rat(0),
      add(places[places.length - 1]!, beat),
    );
  }

  const heard = $derived(listenState(song, (n) => t("ui.newTrackName", { n })));
  const listenNote = $derived(
    [
      t("ui.offgridListenAll"),
      ...(heard.solo.length > 0 ? [t("ui.offgridListenSolo", { names: heard.solo.join(", ") })] : []),
      ...(heard.muted.length > 0 ? [t("ui.offgridListenMuted", { names: heard.muted.join(", ") })] : []),
    ].join(" · "),
  );

  /** 게임 밖 조각의 실제 시간 (초). 대개 귀로 가를 수 없을 만큼 짧다는 것을 보인다 */
  function seconds(spot: UnwritableSpot): string {
    const clock = tempoClock(song.tempo);
    return (clock(add(spot.at, spot.len)) - clock(spot.at)).toFixed(3);
  }

</script>

{#snippet line(row: LooseRow)}
  {@const spot = row.spots[0]!}
  {@const fix = fixOf(row)}
  <li data-row={row.id}>
    <div class="top">
      <span class="where"><span class="muted">{trackName(row.trackId)}{row.locked ? " 🔒" : ""}</span> {spotPlace(song, spot.at, t)}</span>
      <span title={t("ui.looseSeconds", { seconds: seconds(spot) })}>{spotText(spot, t)}{row.spots.length > 1 ? ` ${t("ui.looseMore", { n: row.spots.length - 1 })}` : ""}</span>
      {#if !audible(song, row.trackId)}<span class="silent">{t("ui.offgridSilent")}</span>{/if}
    </div>
    {#if row.locked}
      <p class="muted">{t("ui.looseLocked")}</p>
    {:else if row.fixes.length === 0}
      <p class="muted">{t("ui.looseHandOnly")}</p>
    {:else if row.group === "end"}
      <p>{fixText(song, row.fixes[0]!, t)}</p>
    {:else}
      <div class="ways" role="radiogroup" aria-label={t("ui.looseWay")}>
        {#each row.fixes as f, k (f.kind)}
          <label>
            <input type="radio" name={`loose-${row.id}`} checked={row.pick === f.kind} onchange={() => choose(row.id, f.kind)} />
            <span>{t(KIND[f.kind])}{k === 0 ? ` ${t("ui.looseBest")}` : ""} <span class="muted">{fixText(song, f, t)}</span></span>
          </label>
        {/each}
        <label>
          <input type="radio" name={`loose-${row.id}`} checked={row.pick === "hand"} onchange={() => choose(row.id, "hand")} />
          <span>{t("ui.looseKind_hand")}</span>
        </label>
      </div>
    {/if}
    <span class="buttons">
      <button class="small" onclick={() => ongo(row.trackId, spot)}>{t("ui.unwritableGo")}</button>
      <button class="small" onclick={() => listen(row, false)}>{t("ui.offgridListenBefore")}</button>
      <button class="small" disabled={!fix} onclick={() => listen(row, true)}>{t("ui.offgridListenAfter")}</button>
      <button class="small" disabled={!fix} onclick={() => apply((r) => r.id === row.id)}>{t("ui.offgridFix")}</button>
    </span>
  </li>
{/snippet}

{#snippet group(rows: readonly LooseRow[], title: string, help: string, all: string)}
  {#if rows.length > 0}
    <section>
      <div class="head">
        <strong>{title}</strong>
        <span class="spacer"></span>
        <button class="small primary" disabled={usable(rows) === 0} onclick={() => apply((r) => r.group === rows[0]!.group)}>{all}</button>
      </div>
      <p class="muted">{help}</p>
      <ul>
        {#each rows.slice(0, SHOWN) as row (row.id)}{@render line(row)}{/each}
      </ul>
      {#if rows.length > SHOWN}<p class="muted">{t("ui.looseHidden", { n: rows.length - SHOWN })}</p>{/if}
    </section>
  {/if}
{/snippet}

<dialog class="loose-dialog" bind:this={dialog} use:floatWindow={{ id: "loose" }} {onclose} aria-labelledby="loose-title">
<DialogFrame>
{#snippet head()}
  <h2 id="loose-title"><Icon name="alert-triangle" size={16} /> {t("ui.looseLength")}</h2>
{/snippet}
  {#if plan.rows.length === 0}
    <p>{t("ui.looseNone")}</p>
  {:else}
    <p class="muted">{t("ui.looseIntro")}</p>
    {#each [...ticks] as kind (kind)}
      <p class="ticks">
        {t("ui.looseTicks")}
        <button class="small" onclick={() => onopen(kind)}>{kind === "offgrid" ? `${t("ui.offgrid")}…` : t("ui.menuRestoreTuplets")}</button>
      </p>
    {/each}
    <p class="muted listen">{listenNote}</p>
    {@render group(ends, t("ui.looseGroupEnd", { n: ends.length }), t("ui.looseGroupEndHelp"), t("ui.looseEndAll", { n: usable(ends) }))}
    {@render group(starts, t("ui.looseGroupStart", { n: starts.length }), t("ui.looseGroupStartHelp"), t("ui.looseStartAll", { n: usable(starts) }))}
  {/if}
{#snippet foot()}
    {#if resume?.kind === "file" && plan.rows.length > 0}
      <button title={t("ui.looseSaveAsIsHelp")} onclick={() => {
        const { save } = resume;
        dialog.close();
        save();
      }}>{t("ui.looseSaveAsIs")}</button>
    {/if}
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
    {#if resume && plan.rows.length === 0}<button class="primary" onclick={onresume}>{t("ui.looseResume")}</button>{/if}
{/snippet}
</DialogFrame>
</dialog>

<style>
  dialog {
    position: fixed;
    inset: auto 16px 16px auto;
    margin: 0 var(--float-x, 0) var(--float-y, 0) 0;
    width: min(560px, calc(100vw - 32px));
    max-height: min(70vh, 680px);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 6px;
  }
  p {
    margin: 4px 0;
  }
  .listen,
  .silent {
    font-size: var(--size-label);
  }
  .silent {
    color: var(--danger);
  }
  section {
    margin-top: 10px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  ul {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }
  li {
    padding: 6px 0;
    border-top: 1px solid var(--line);
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  .where {
    min-width: 9em;
  }
  .ways {
    display: grid;
    gap: 2px;
    margin: 4px 0;
  }
  .ways label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
  }
  .spacer {
    flex: 1;
  }
</style>
