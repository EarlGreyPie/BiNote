<script lang="ts" module>
  import { parseBarBeatList, parseBarList, type BarBeatRange, type BarRange } from "@mmlce/core";

  /** 바꿀 자리: 곡 전체 · 선택 마디(반복 구간이 걸친 마디) · 반복 구간 그대로(마디선에 맞지 않을 때) · 적은 마디 */
  export type TempoTarget =
    | { readonly kind: "all" }
    | { readonly kind: "loopBars" }
    | { readonly kind: "loop" }
    | { readonly kind: "bars"; readonly bars: readonly BarRange[] };

  /** notes = 고른 음 구간 (점점 느리게·빠르게 창만) */
  export type BarMode = "all" | "loopBars" | "loop" | "notes" | "typed";

  /** 점점 느리게·빠르게 창의 자리: 모든 마디는 없고, 고른 음 구간과 박까지 적은 마디가 있다 */
  export type RampTarget =
    | { readonly kind: "loopBars" }
    | { readonly kind: "loop" }
    | { readonly kind: "notes" }
    | { readonly kind: "beats"; readonly ranges: readonly BarBeatRange[] };

  /** 점점 느리게·빠르게 창을 열 때 고를 칸: 반복 구간 그대로 → 선택 마디만 → 고른 음 구간 → 마디 적기 */
  export function initialRampMode(loopBars: BarRange | undefined, loopRange: string | undefined, notesRange: string | undefined): BarMode {
    return loopRange ? "loop" : loopBars ? "loopBars" : notesRange ? "notes" : "typed";
  }

  /** 점점 느리게·빠르게 창: 고른 칸과 적은 마디(박까지)를 자리로. 읽을 수 없으면 undefined */
  export function rampTarget(mode: BarMode, text: string): RampTarget | undefined {
    if (mode === "typed") {
      const ranges = parseBarBeatList(text);
      return ranges ? { kind: "beats", ranges } : undefined;
    }
    return mode === "all" ? undefined : { kind: mode };
  }

  /** 창을 열 때 고를 칸: 반복 구간이 있으면 그 마디만 (마디선에 맞지 않는 반복 구간은 구간 그대로) */
  export function initialBarMode(loopBars: BarRange | undefined, loopRange: string | undefined): Exclude<BarMode, "typed"> {
    return loopRange ? "loop" : loopBars ? "loopBars" : "all";
  }

  /**
   * 반복 구간이 걸친 마디까지만 고르는 창(조옮김, 볼륨 일괄 조정, 화음 감쇠, 장조·단조 바꾸기)을 열 때 고를 칸.
   * 고른 음이 있으면(범위 목록에 선택한 음이 있으면) 그 음이 먼저이므로 모든 마디로 둔다
   */
  export function initialLoopMode(loopBars: BarRange | undefined, scopes: readonly { readonly id: string }[]): "all" | "loop" {
    return initialBarMode(loopBars, undefined) === "loopBars" && !scopes.some((s) => s.id === "selection") ? "loop" : "all";
  }

  /** 고른 칸과 적은 마디를 바꿀 자리로. 적은 마디를 읽을 수 없으면 undefined */
  export function barTarget(mode: BarMode, text: string): TempoTarget | undefined {
    if (mode === "typed") {
      const bars = parseBarList(text);
      return bars ? { kind: "bars", bars } : undefined;
    }
    return mode === "all" ? { kind: "all" } : mode === "notes" ? undefined : { kind: mode };
  }
</script>

<script lang="ts">
  import { t } from "./i18n.svelte";

  /**
   * 마디 줄 (템포 한꺼번에 바꾸기 창, 음 시작을 원곡에 맞추기·템포 정리 창이 같이 쓴다):
   * 모든 마디 · 선택 마디만 · 반복 구간 그대로 · 마디 적기.
   * 점점 느리게·빠르게 창은 ramp로 모든 마디를 숨기고, 고른 음 구간 칸을 더하고, 마디 적기에 박까지 받는다 (16:3-17)
   */
  interface Props {
    /** 라디오 묶음 이름 (창마다 다르게) */
    name: string;
    /** 반복 구간이 걸친 마디 [첫, 끝]. 반복 구간이 없으면 undefined */
    loopBars?: BarRange | undefined;
    /** 반복 구간이 마디선에 맞지 않으면 그 구간 표시 (마디:박 - 마디:박). 맞으면 undefined */
    loopRange?: string | undefined;
    mode: BarMode;
    text: string;
    /** 칸을 바꾸거나 마디를 적을 때 */
    onpick?: () => void;
    /** 점점 느리게·빠르게 창: 모든 마디 없음, 박까지 적기 */
    ramp?: boolean;
    /** 고른 음 구간 표시 (마디:박 - 마디:박). ramp일 때 음을 골랐으면 칸이 생긴다 */
    notesRange?: string | undefined;
    /** 줄 이름과 모든 마디 칸의 이름 (받아 적기 창: 받아 적을 곳, 곡 전체) */
    label?: string | undefined;
    allLabel?: string | undefined;
    disabled?: boolean;
  }

  let { name, loopBars, loopRange, mode = $bindable(), text = $bindable(), onpick, ramp = false, notesRange, label, allLabel, disabled = false }: Props = $props();
  const invalid = $derived(mode === "typed" && text.trim() !== "" && !(ramp ? parseBarBeatList(text) : parseBarList(text)));
  const barSpan = (b: BarRange) => (b[0] === b[1] ? `${b[0]}` : `${b[0]}-${b[1]}`);
</script>

<div class="bars-row">
  <span>{label ?? t("ui.volumeBars")}</span>
  {#if !ramp}
    <label><input type="radio" {name} value="all" bind:group={mode} onchange={onpick} {disabled} /> {allLabel ?? t("ui.volumeBarsAll")}</label>
  {/if}
  <label title={loopBars ? undefined : t("ui.volumeBarsNoLoop")}>
    <input type="radio" {name} value="loopBars" bind:group={mode} onchange={onpick} disabled={disabled || !loopBars} />
    {loopBars ? t("ui.volumeBarsLoop", { bars: barSpan(loopBars) }) : t("ui.volumeBarsLoopNone")}
  </label>
  {#if loopRange}
    <label><input type="radio" {name} value="loop" bind:group={mode} onchange={onpick} {disabled} /> {t("ui.tempoBarsLoopExact", { range: loopRange })}</label>
  {/if}
  {#if ramp && notesRange}
    <label><input type="radio" {name} value="notes" bind:group={mode} onchange={onpick} /> {t("ui.tempoRampBarsNotes", { range: notesRange })}</label>
  {/if}
  <label><input type="radio" {name} value="typed" bind:group={mode} onchange={onpick} {disabled} /> {t("ui.volumeBarsTyped")}</label>
  {#if mode === "typed"}
    <input
      class="bars"
      type="text"
      inputmode="text"
      placeholder={t(ramp ? "ui.tempoRampBarsPlaceholder" : "ui.volumeBarsPlaceholder")}
      bind:value={text}
      oninput={onpick}
      {disabled}
      aria-label={t("ui.volumeBarsTyped")}
    />
  {/if}
</div>
{#if invalid}
  <p class="msg-error">{t(ramp ? "ui.tempoRampBarsInvalid" : "ui.volumeBarsInvalid")}</p>
{/if}

<style>
  .bars-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-bottom: 8px;
  }
  .bars-row .bars {
    width: 9em;
  }
  .msg-error {
    margin: 6px 0 0;
  }
</style>
