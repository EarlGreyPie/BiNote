<script lang="ts" module>
  /** 조옮김 범위: 고른 음 / 고른 트랙 / 고른 트랙의 악보 / 곡 전체 */
  export type TransposeScope = "selection" | "track" | "score" | "song";

  /** 옮겨 보면 어떻게 되는지 (창에 미리 보여 준다) */
  export interface TransposeCheck {
    /** 옮길 음 수 */
    readonly count: number;
    /** MIDI 범위(0~127)를 넘어 옮길 수 없음 */
    readonly invalid: boolean;
    /** 악기 소리 범위 밖으로 나가 게임에서 옥타브째 접혀 날 음 수 */
    readonly folded: number;
    /** 범위 안에 있지만 옮기지 않는 드럼 음 수 (음마다 부위가 다르다) */
    readonly drums: number;
  }
</script>

<script lang="ts">
  import { parseBarList, type BarRange } from "@mmlce/core";
  import ApplyScope from "./ApplyScope.svelte";
  import { initialLoopMode } from "./BarTargetRow.svelte";
  import { t } from "./i18n.svelte";

  interface Props {
    /** 고를 수 있는 범위와 이름 */
    scopes: readonly { readonly id: TransposeScope; readonly label: string }[];
    initialScope: TransposeScope;
    /** 반복 구간이 걸친 마디 [첫, 끝]. 반복 구간이 없으면 undefined */
    loopBars?: BarRange | undefined;
    /** 곡에 조표가 있는지 (곡 전체를 옮길 때 조표도 함께 옮길지 묻는다) */
    hasKeys: boolean;
    /** bars: 옮길 마디 범위 (undefined면 모든 마디). 고른 음 범위에는 쓰지 않는다 */
    check: (scope: TransposeScope, semitones: number, bars: readonly BarRange[] | undefined) => TransposeCheck;
    onapply: (scope: TransposeScope, semitones: number, bars: readonly BarRange[] | undefined, withKeys: boolean) => void;
    onclose: () => void;
  }

  let { scopes, initialScope, loopBars, hasKeys, check, onapply, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  // svelte-ignore state_referenced_locally
  let scope = $state<TransposeScope>(initialScope);
  let semitones = $state(0);
  let withKeys = $state(true);
  // 마디: 모든 마디 / 선택 마디(반복 구간) / 적은 마디 (볼륨 일괄 조정과 같다)
  // svelte-ignore state_referenced_locally
  let barMode = $state<"all" | "loop" | "typed">(initialLoopMode(loopBars, scopes));
  let barText = $state("");
  const typedBars = $derived(parseBarList(barText));
  const bars = $derived<readonly BarRange[] | undefined>(
    scope === "selection" || barMode === "all" ? undefined : barMode === "loop" ? (loopBars ? [loopBars] : []) : (typedBars ?? []),
  );
  const barSpan = (b: BarRange) => (b[0] === b[1] ? `${b[0]}` : `${b[0]}-${b[1]}`);
  /** 적용 버튼 옆에 적을 마디 */
  const barsLabel = $derived(scope === "selection" ? undefined : barMode === "all" ? "all" : barMode === "loop" ? (loopBars ? barSpan(loopBars) : "") : typedBars ? barText.trim() : "");
  const result = $derived(check(scope, semitones, bars));

  $effect(() => {
    dialog.showModal();
  });

  function nudge(by: number) {
    semitones = Math.max(-48, Math.min(48, semitones + by));
  }

  function apply() {
    if (semitones === 0 || result.invalid || result.count === 0) return;
    onapply(scope, semitones, bars, scope === "song" && hasKeys && withKeys);
    dialog.close();
  }
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.transpose")}</h2>
  <div class="row">
    {#each scopes as s (s.id)}
      <label><input type="radio" name="scope" value={s.id} bind:group={scope} /> {s.label}</label>
    {/each}
  </div>
  {#if scope !== "selection"}
    <div class="row">
      <span>{t("ui.volumeBars")}</span>
      <label><input type="radio" name="transpose-bars" value="all" bind:group={barMode} /> {t("ui.volumeBarsAll")}</label>
      <label title={loopBars ? undefined : t("ui.volumeBarsNoLoop")}>
        <input type="radio" name="transpose-bars" value="loop" bind:group={barMode} disabled={!loopBars} />
        {loopBars ? t("ui.volumeBarsLoop", { bars: barSpan(loopBars) }) : t("ui.volumeBarsLoopNone")}
      </label>
      <label><input type="radio" name="transpose-bars" value="typed" bind:group={barMode} /> {t("ui.volumeBarsTyped")}</label>
      {#if barMode === "typed"}
        <input class="bars" type="text" inputmode="text" placeholder={t("ui.volumeBarsPlaceholder")} bind:value={barText} aria-label={t("ui.volumeBarsTyped")} />
      {/if}
    </div>
    {#if barMode === "typed" && barText.trim() !== "" && !typedBars}
      <p class="msg-error">{t("ui.volumeBarsInvalid")}</p>
    {:else if barMode !== "all"}
      <p class="muted">{t("ui.transposeBarsHelp")}</p>
    {/if}
  {/if}
  <div class="row">
    <button onclick={() => nudge(-12)}>{t("ui.octaveDown")}</button>
    <button onclick={() => nudge(-1)}>−1</button>
    <label>
      <input
        type="number"
        min="-48"
        max="48"
        value={semitones}
        oninput={(e) => {
          const v = Math.round(Number(e.currentTarget.value));
          if (Number.isFinite(v)) semitones = Math.max(-48, Math.min(48, v));
        }}
      />
      {t("ui.semitones")}
    </label>
    <button onclick={() => nudge(1)}>+1</button>
    <button onclick={() => nudge(12)}>{t("ui.octaveUp")}</button>
  </div>
  {#if scope === "song" && hasKeys}
    <div class="row"><label><input type="checkbox" bind:checked={withKeys} /> {t("ui.transposeKeys")}</label></div>
  {/if}
  <p class="muted">{t("ui.transposeCount", { count: result.count })}</p>
  {#if result.drums > 0}<p class="muted">{t("ui.drumNotesKept", { count: result.drums })}</p>{/if}
  {#if result.invalid}
    <p class="msg-error">{t("ui.transposeInvalid")}</p>
  {:else if result.folded > 0}
    <p class="msg-warn">{t("ui.transposeFolded", { count: result.folded })}</p>
  {/if}
  <footer class="actions">
    <ApplyScope scope={scopes.find((s) => s.id === scope)?.label} bars={barsLabel} />
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button class="primary" disabled={semitones === 0 || result.invalid || result.count === 0} onclick={apply}>{t("ui.apply")}</button>
  </footer>
</dialog>

<style>
  dialog {
    width: min(460px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    flex-wrap: wrap;
    margin: 8px 0;
  }
  input[type="number"] {
    width: 4.5em;
  }
  .bars {
    width: 9em;
  }
  .muted {
    color: var(--muted);
    margin: 4px 0;
  }
  .msg-error,
  .msg-warn {
    margin: 4px 0;
  }
</style>
