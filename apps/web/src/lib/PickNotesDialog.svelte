<script lang="ts" module>
  /** 고르기 범위: 지금 고른 음 / 반복 구간 / 고른 트랙의 악보 / 곡 전체 */
  export type PickScope = "selection" | "loop" | "score" | "song";
</script>

<script lang="ts">
  import { pitchLabel } from "./chordTools";
  import { t } from "./i18n.svelte";
  import { parseJson, loadStored, saveStored } from "./persist";
  import { parsePickForm, PICK_FORM_KEY, PICK_LENGTHS, ruleOf, type PickForm, type PickRule } from "./notePick";

  interface Props {
    /** 고를 수 있는 범위와 이름 */
    scopes: readonly { readonly id: PickScope; readonly label: string }[];
    initialScope: PickScope;
    /** 볼륨 v 최대 (프로필) */
    volumeMax: number;
    /** 조건에 맞는 음 수 (곡은 바꾸지 않는다) */
    count: (scope: PickScope, rule: PickRule) => number;
    onpick: (scope: PickScope, rule: PickRule) => void;
    onclose: () => void;
  }

  let { scopes, initialScope, volumeMax, count, onpick, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let scope = $state<PickScope>(initialScope);
  // svelte-ignore state_referenced_locally
  let form = $state<{ -readonly [K in keyof PickForm]: PickForm[K] }>({ ...loadStored(PICK_FORM_KEY, (raw) => parsePickForm(parseJson(raw), volumeMax)) });
  const rule = $derived(ruleOf(form));
  const found = $derived(count(scope, rule));
  const empty = $derived(Object.keys(rule).length === 0);

  $effect(() => {
    dialog.showModal();
  });

  const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : min);

  function pick() {
    if (found === 0) return;
    saveStored(PICK_FORM_KEY, JSON.stringify(form));
    onpick(scope, rule);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.pickNotes")}</h2>
  <p class="muted">{t("ui.pickNotesHelp")}</p>
  <div class="row">
    {#each scopes as s (s.id)}
      <label><input type="radio" name="pick-scope" value={s.id} bind:group={scope} /> {s.label}</label>
    {/each}
  </div>
  <div class="grid">
    <label><input type="checkbox" bind:checked={form.pitchOn} /> {t("ui.pickPitch")}</label>
    <span class="row">
      <input type="number" min="0" max="127" disabled={!form.pitchOn} value={form.pitchLow} oninput={(e) => (form.pitchLow = clamp(Number(e.currentTarget.value), 0, 127))} aria-label={t("ui.pickFrom")} />
      <span class="muted">{pitchLabel(form.pitchLow)}</span>
      –
      <input type="number" min="0" max="127" disabled={!form.pitchOn} value={form.pitchHigh} oninput={(e) => (form.pitchHigh = clamp(Number(e.currentTarget.value), 0, 127))} aria-label={t("ui.pickTo")} />
      <span class="muted">{pitchLabel(form.pitchHigh)}</span>
    </span>

    <label><input type="checkbox" bind:checked={form.volOn} /> {t("ui.pickVolume")}</label>
    <span class="row">
      v<input type="number" min="0" max={volumeMax} disabled={!form.volOn} value={form.volLow} oninput={(e) => (form.volLow = clamp(Number(e.currentTarget.value), 0, volumeMax))} aria-label={t("ui.pickFrom")} />
      – v<input type="number" min="0" max={volumeMax} disabled={!form.volOn} value={form.volHigh} oninput={(e) => (form.volHigh = clamp(Number(e.currentTarget.value), 0, volumeMax))} aria-label={t("ui.pickTo")} />
    </span>

    <span>{t("ui.pickLength")}</span>
    <span class="row">
      <select bind:value={form.minLength} aria-label={t("ui.pickLengthMin")}>
        <option value={0}>{t("ui.pickLengthMinAny")}</option>
        {#each PICK_LENGTHS as n (n)}<option value={n}>{t("ui.pickLengthMinN", { n })}</option>{/each}
      </select>
      <select bind:value={form.maxLength} aria-label={t("ui.pickLengthMax")}>
        <option value={0}>{t("ui.pickLengthMaxAny")}</option>
        {#each PICK_LENGTHS as n (n)}<option value={n}>{t("ui.pickLengthMaxN", { n })}</option>{/each}
      </select>
    </span>

    <span>{t("ui.pickTie")}</span>
    <select bind:value={form.tie}>
      <option value="any">{t("ui.pickAny")}</option>
      <option value="tied">{t("ui.pickTied")}</option>
      <option value="untied">{t("ui.pickUntied")}</option>
    </select>

    <span>{t("ui.pickChord")}</span>
    <select bind:value={form.chord} title={t("ui.pickChordHelp")}>
      <option value="any">{t("ui.pickAny")}</option>
      <option value="top">{t("ui.pickChordTop")}</option>
      <option value="bottom">{t("ui.pickChordBottom")}</option>
      <option value="middle">{t("ui.pickChordMiddle")}</option>
    </select>

    <span>{t("ui.pickBeat")}</span>
    <select bind:value={form.beat}>
      <option value="any">{t("ui.pickAny")}</option>
      <option value="on">{t("ui.pickBeatOn")}</option>
      <option value="off">{t("ui.pickBeatOff")}</option>
    </select>
  </div>
  <p class="muted">{empty ? t("ui.pickNoRule", { count: found }) : t("ui.pickCount", { count: found })}</p>
  <footer>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={found === 0} onclick={pick}>{t("ui.pickApply")}</button>
  </footer>
</dialog>

<style>
  .grid {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.4rem 0.8rem;
    align-items: center;
    margin: 0.6rem 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  input[type="number"] {
    width: 4.5em;
  }
</style>
