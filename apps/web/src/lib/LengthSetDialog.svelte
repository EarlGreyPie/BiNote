<script lang="ts">
  import DialogFrame from "./DialogFrame.svelte";
  import { cmp, type LengthLimit, type LengthSetMode, type LengthSetResult, type Rat } from "@mmlce/core";
  import { canWriteExactly } from "@mmlce/mml";
  import { t } from "./i18n.svelte";
  import { looseView } from "./looseView.svelte";
  import { lengthText, parseLength } from "./noteInfo";
  import { loadStored, saveStored } from "./persist";
  import { lengthParts, lengthsFor, noteLengthOf, NOTE_LENGTHS, type NoteLength } from "./roll";
  import { lengthLabel } from "./Toolbar.svelte";

  /**
   * 실험실 고른 음 길이 맞추기 창 (1.1.0-beta.7): 길이 하나와 자리 방식(시작 자리 그대로 / 첫 음부터 이어 놓기)을 고른다.
   * 길이 목록은 게임 길이 한도(GameProfile.length)로 거른다. 방식마다 바뀔 수를 미리 세어 보인다 (곡은 바꾸지 않는다)
   */
  interface Props {
    /** 고른 음 수 */
    count: number;
    /** 고를 수 있는 길이의 한도. 게임 밖 길이를 허용하면(실험실) 게임 한도보다 잘다 */
    limit: LengthLimit;
    /** 잇단음 창에서 정해 둔 잇단음 길이 ("20"). 게임이 받지 않으면 undefined */
    tuplet: NoteLength | undefined;
    /** 고른 소리가 지금 모두 같은 길이면 그 길이 */
    current: Rat | undefined;
    check: (dur: Rat, mode: LengthSetMode) => LengthSetResult | undefined;
    onapply: (dur: Rat, mode: LengthSetMode) => void;
    onclose: () => void;
  }
  let { count, limit, tuplet, current, check, onapply, onclose }: Props = $props();

  const MODE_KEY = "mmlce.lengthSet.mode";
  const TRIPLETS = ["3", "6", "12", "24", "48"];
  const shown = $derived(lengthsFor(limit, NOTE_LENGTHS.filter((l) => l !== "grid") as NoteLength[]));
  const rows = $derived([
    shown.filter((l) => !l.endsWith(".") && !TRIPLETS.includes(l)),
    shown.filter((l) => l.endsWith(".")),
    shown.filter((l) => TRIPLETS.includes(l)),
    tuplet && !shown.includes(tuplet) ? [tuplet] : [],
  ].filter((r) => r.length > 0));
  /** 창 안 숫자 키: 새 음 격자 키와 같은 표 (1-5 = 4분-64분, 6-8 = 8분·16분·32분 셋잇단) */
  const DIGITS: Readonly<Record<string, NoteLength>> = { "1": "4", "2": "8", "3": "16", "4": "32", "5": "64", "6": "12", "7": "24", "8": "48" };

  let dialog: HTMLDialogElement;
  let mode = $state<LengthSetMode>(loadStored(MODE_KEY, (raw) => (raw === "pack" ? "pack" : "keep")));
  /** 고른 단추 길이. 직접 넣기 칸에 글이 있으면 그쪽이 이긴다 */
  let picked = $state<NoteLength | undefined>(undefined);
  let typed = $state("");

  const typedDur = $derived(typed.trim() ? parseLength(typed) : undefined);
  const typedBad = $derived(!!typed.trim() && (!typedDur || !canWriteExactly(typedDur, limit)));
  const dur = $derived(typed.trim() ? (typedBad ? undefined : typedDur) : picked ? noteLengthOf(picked, 1) : undefined);
  const keep = $derived(dur ? check(dur, "keep") : undefined);
  const pack = $derived(dur ? check(dur, "pack") : undefined);
  const plan = $derived(mode === "keep" ? keep : pack);
  const canApply = $derived(!!plan && !plan.refused && plan.made > 0);

  $effect(() => {
    dialog.showModal();
  });

  function name(l: NoteLength): string {
    const p = lengthParts(l);
    if (!p) return lengthLabel(l);
    if (TRIPLETS.includes(l)) return `${t("ui.midiRecordGridTuplet", { n: (p.length * 2) / 3 })} (l${l})`;
    if (p.length === 1) return `${t(p.dots ? "ui.tupletBaseWholeDotted" : "ui.tupletBaseWhole")} (l${l})`;
    if ((p.length & (p.length - 1)) !== 0) return lengthLabel(l);
    return `${t(p.dots ? "ui.tupletBaseDotted" : "ui.tupletBaseName", { n: p.length })} (l${l})${looseView.outside(l) ? ` · ${t("ui.looseOutside")}` : ""}`;
  }

  function pick(l: NoteLength) {
    picked = l;
    typed = "";
  }

  function summary(r: LengthSetResult | undefined): string {
    if (!r) return "";
    if (r.refused === "between") return t("ui.lengthSetRefusedBetween");
    if (r.refused === "room") return t("ui.lengthSetRefusedRoom", { short: r.short ? lengthText(r.short) : "" });
    if (r.refused === "locked") return t("ui.lengthSetRefusedLocked");
    if (r.refused === "slide") return t("ui.lengthSetRefusedSlide");
    if (r.refused === "length") return t("ui.lengthSetBadLength");
    if (r.made === 0) return t("ui.lengthSetNoChange");
    const parts = [t("ui.lengthSetWillChange", { n: r.made })];
    if (r.capped > 0) parts.push(t("ui.lengthSetCapped", { n: r.capped }));
    if (r.restsDropped > 0) parts.push(t("ui.lengthSetRestsDropped", { n: r.restsDropped }));
    const skipped = r.skipped.locked + r.skipped.slide + r.skipped.unwritable;
    if (skipped > 0) parts.push(t("ui.lengthSetSkipped", { n: skipped }));
    return parts.join(", ");
  }

  function apply() {
    if (!canApply || !dur) return;
    saveStored(MODE_KEY, mode);
    onapply(dur, mode);
    dialog.close();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = (e.target as HTMLElement | null)?.closest?.("input[type=text]");
    if (e.key === "Enter") {
      e.preventDefault();
      apply();
      return;
    }
    if (typing) return;
    const l = DIGITS[e.key];
    if (l && shown.includes(l)) {
      e.preventDefault();
      pick(l);
    } else if (e.key === "." && picked) {
      // 점: 고른 길이에 점을 붙이거나 뗀다 (목록에 있을 때만)
      const next = (picked.endsWith(".") ? picked.slice(0, -1) : `${picked}.`) as NoteLength;
      if (shown.includes(next)) {
        e.preventDefault();
        pick(next);
      }
    }
  }
</script>

<dialog bind:this={dialog} {onclose} {onkeydown}>
<DialogFrame>
{#snippet head()}
  <h2>{t("ui.lengthSet")}</h2>
{/snippet}
  <p class="muted">{t("ui.lengthSetIntro", { count })}</p>
  {#each rows as row, i (i)}
    <div class="row" role="group">
      {#each row as l (l)}
        <button
          class:on={!typed.trim() && picked === l}
          class:now={current && cmp(noteLengthOf(l, 1), current) === 0}
          aria-pressed={!typed.trim() && picked === l}
          onclick={() => pick(l)}>{name(l)}</button
        >
      {/each}
    </div>
  {/each}
  <label class="row">
    {t("ui.lengthSetTyped")}
    <input type="text" size="8" placeholder="8. · 12 · 3/16" bind:value={typed} aria-invalid={typedBad} />
  </label>
  {#if typedBad}<p class="msg-error">{t("ui.lengthSetBadLength")}</p>{/if}

  <fieldset>
    <legend>{t("ui.lengthSetMode")}</legend>
    <label><input type="radio" name="length-set-mode" value="keep" bind:group={mode} /> {t("ui.lengthSetKeep")}</label>
    {#if dur}<span class="muted count">{summary(keep)}</span>{/if}
    <p class="muted help">{t("ui.lengthSetKeepHelp")}</p>
    <label><input type="radio" name="length-set-mode" value="pack" bind:group={mode} /> {t("ui.lengthSetPack")}</label>
    {#if dur}<span class="muted count">{summary(pack)}</span>{/if}
    <p class="muted help">{t("ui.lengthSetPackHelp")}</p>
  </fieldset>
  <p class="muted">{t("ui.lengthSetKeys")}</p>
{#snippet foot()}
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={!canApply} onclick={apply}>{t("ui.apply")}</button>
{/snippet}
</DialogFrame>
</dialog>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
    margin: 0.35rem 0;
  }
  .row button {
    min-height: 2.25rem;
  }
  .row button.on {
    outline: 2px solid var(--accent-focus);
    font-weight: 600;
  }
  .row button.now:not(.on) {
    text-decoration: underline;
  }
  fieldset {
    margin: 0.6rem 0;
    display: grid;
    gap: 0.2rem;
  }
  .count {
    margin-left: 1.6rem;
  }
  .help {
    margin: 0 0 0.4rem 1.6rem;
    font-size: var(--size-label);
  }
</style>
