<script lang="ts">
  import { untrack } from "svelte";
  import { barBeatAt, bpmAt, keyAt, keyNames, type PlayerTab, type Rat, type Song } from "@mmlce/core";
  import { phraseOf, phraseShape, PHRASE_LIMITS } from "@mmlce/mml";
  import { instrumentName, t } from "./i18n.svelte";
  import PhraseMini from "./PhraseMini.svelte";
  import { PHRASE_STORE, phraseName } from "./phrases";

  /** 악구로 담기 (실험실 phraseBank): 이름을 정하고 담을 음을 확인한다. 보기와 상관없이 같은 창이다 */
  interface Props {
    song: Song;
    ids: ReadonlySet<string>;
    tab: PlayerTab | undefined;
    listening: boolean;
    onlisten: (song: Song, from: Rat, to: Rat) => void;
    onstop: () => void;
    /** 담지 못했으면 까닭 */
    onsave: (name: string, song: Song) => string | undefined;
    onclose: () => void;
  }
  let { song, ids, tab, listening, onlisten, onstop, onsave, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let keepOffset = $state(true);
  let problem = $state("");
  const made = $derived(phraseOf(song, ids, { keepOffset, tab }));
  const shape = $derived(made.ok ? phraseShape(made.song) : undefined);
  /** 처음 이름: 곡 제목이 있으면 제목과 길이, 없으면 악기와 길이 */
  let name = $state(
    untrack(() => {
      if (!shape) return "";
      const bars = ` ${t("ui.phraseBars", { count: shape.bars })}`;
      return `${phraseName(song.meta.title || instrumentName(shape.instrument)).slice(0, PHRASE_STORE.name - bars.length)}${bars}`;
    }),
  );
  const PROBLEM = { "no-notes": "ui.phraseNoNotes", "many-scores": "ui.phraseManyScores", "too-many-tracks": "ui.phraseManyTracks", "too-many-notes": "ui.phraseManyNotes" } as const;
  const LIMIT = { "no-notes": 0, "many-scores": 0, "too-many-tracks": PHRASE_LIMITS.tracks, "too-many-notes": PHRASE_LIMITS.notes };
  const where = $derived.by(() => {
    if (!made.ok) return "";
    const { bar, beat } = barBeatAt(song.timeSig, made.from);
    return t("ui.checkPlace", { bar, beat: Number.isInteger(beat) ? beat : beat.toFixed(2).replace(/0+$/, "") });
  });
  const strings = $derived(made.ok && made.song.tracks.some((x) => x.notes.some((n) => n.tabString !== undefined)));

  $effect(() => {
    dialog.showModal();
  });
  function save(e: SubmitEvent) {
    e.preventDefault();
    if (!made.ok || !phraseName(name)) return;
    problem = onsave(name, made.song) ?? "";
    if (!problem) dialog.close();
  }
</script>

<dialog bind:this={dialog} aria-labelledby="phrase-save-title" onclose={() => {
  if (listening) onstop();
  onclose();
}}>
  <h2 id="phrase-save-title">{t("ui.labPhraseSave")} <small class="muted">{t("ui.labBadge")}</small></h2>
  <form onsubmit={save}>
    {#if made.ok && shape}
      <div class="facts">
        <label for="phrase-name">{t("ui.phraseName")}</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input id="phrase-name" type="text" autocomplete="off" autofocus maxlength={PHRASE_STORE.name} bind:value={name} />
        <span class="muted">{t("ui.phraseWhat")}</span>
        <span>{t("ui.phraseWhatText", { tracks: shape.tracks, notes: shape.notes, place: where, bars: shape.bars })}</span>
        <span class="muted">{t("ui.phraseWith")}</span>
        <span>{t(strings ? "ui.phraseWithStrings" : "ui.phraseWithText")}</span>
        <span class="muted">{t("ui.phraseNoted")}</span>
        <span>{[instrumentName(shape.instrument), t("ui.phraseTempo", { bpm: bpmAt(song.tempo, made.from) }), shape.meter.join("/"), ...(song.keys?.length ? [t("ui.keyModeMajorName", { name: keyNames(keyAt(song.keys, made.from)).major })] : [])].join(" · ")}</span>
      </div>
      <PhraseMini song={made.song} />
      {#if made.offset}<label class="check"><input type="checkbox" bind:checked={keepOffset} /> {t("ui.phraseOffset")}</label>{/if}
      <p class="muted">{t("ui.phraseStoreHelp")}</p>
    {:else if !made.ok}
      <p>{t(PROBLEM[made.problem], { max: LIMIT[made.problem].toLocaleString() })}</p>
    {/if}
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    <footer>
      {#if made.ok && shape}
        <button type="button" onclick={() => (listening ? onstop() : onlisten(made.song, shape.first, shape.end))}>{listening ? `■ ${t("ui.stop")}` : `▶ ${t("ui.spansListen")}`}</button>
      {/if}
      <span class="grow"></span>
      <button type="button" onclick={() => dialog.close()}>{t(made.ok ? "ui.cancel" : "ui.close")}</button>
      {#if made.ok}<button class="primary" disabled={!phraseName(name)}>{t("ui.phraseSave")}</button>{/if}
    </footer>
  </form>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
    word-break: keep-all;
  }
  h2 {
    margin: 0 0 8px;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  p {
    margin: 0;
  }
  .facts {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 6px 12px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .problem {
    color: var(--danger);
  }
  .grow {
    flex: 1;
  }
  footer {
    display: flex;
    gap: 8px;
  }
</style>
