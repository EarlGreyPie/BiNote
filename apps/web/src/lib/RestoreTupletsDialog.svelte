<script lang="ts">
  import type { Song } from "@mmlce/core";
  import { planTuplets, type TupletChoices, type TupletOptions } from "@mmlce/mml";
  import { t } from "./i18n.svelte";
  import TupletRuns from "./TupletRuns.svelte";

  /**
   * 잇단음 되살리기 창 (곡 메뉴, 곡 검사 줄, 게임을 바꿔 왔을 때 권함). 세 보기에서 같은 창이다.
   * 옮기기 창의 "길이"와 같은 계산(planTuplets)을 쓰고, 적용은 실행 취소 한 칸
   */
  type Scope = "selection" | "track" | "song";
  interface Props {
    song: Song;
    locked: ReadonlySet<string>;
    /** 선택한 음 (없으면 빈 집합) */
    picked: ReadonlySet<string>;
    /** 지금 트랙 */
    trackId: string | undefined;
    /** 처음 범위. 없으면 선택한 음, 선택한 음이 없으면 지금 트랙 */
    scope?: Scope | undefined;
    /** 게임을 바꾼 뒤 권하는 것이면 true (첫 줄에 묻는 글) */
    offer?: boolean;
    trackLabel: (id: string) => string;
    onapply: (options: TupletOptions) => void;
    /** 게임 밖 길이 창으로 (되살릴 수 없는 길이가 남았을 때) */
    onloose: () => void;
    onclose: () => void;
  }
  let { song, locked, picked, trackId, scope: first, offer = false, trackLabel, onapply, onloose, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });
  // svelte-ignore state_referenced_locally
  let scope = $state<Scope>(first ?? (picked.size > 0 ? "selection" : trackId ? "track" : "song"));
  let choose = $state.raw<TupletChoices>({});
  const options = $derived<TupletOptions>({
    locked,
    choose,
    ...(scope === "selection" ? { notes: picked } : scope === "track" && trackId ? { tracks: new Set([trackId]) } : {}),
  });
  const plan = $derived(planTuplets(song, options));
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="restore-tuplets-title">
  <h2 id="restore-tuplets-title">{t("ui.menuRestoreTuplets").replace(/…$/, "")}</h2>
  {#if offer}<p>{t("ui.restoreTupletsOffer")}</p>{/if}
  <p class="muted help">{t("ui.restoreTupletsHelp")}</p>
  <label class="scope">
    {t("ui.restoreTupletsScope")}
    <select bind:value={scope}>
      {#if picked.size > 0}<option value="selection">{t("ui.restoreTupletsScopeSelection")}</option>{/if}
      {#if trackId}<option value="track">{t("ui.restoreTupletsScopeTrack", { name: trackLabel(trackId) })}</option>{/if}
      <option value="song">{t("ui.restoreTupletsScopeSong")}</option>
    </select>
  </label>
  {#if plan.runs.length === 0}
    <p class="muted">{t("ui.restoreTupletsNone")}</p>
  {:else}
    <TupletRuns {song} {plan} {choose} onchoose={(c) => (choose = c)} {trackLabel} />
  {/if}
  {#if plan.left > 0}
    <p class="msg-warn">
      {t("ui.restoreTupletsLeft", { count: plan.left })}
      <button
        class="small"
        onclick={() => {
          dialog.close();
          onloose();
        }}>{t("ui.looseLength")}…</button
      >
    </p>
  {/if}
  <footer class="actions">
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>{t("ui.cancel")}</button>
    <button
      class="primary"
      disabled={plan.tracks.length === 0}
      onclick={() => {
        onapply(options);
        dialog.close();
      }}>{t("ui.apply")}</button
    >
  </footer>
</dialog>

<style>
  dialog {
    width: min(560px, calc(100vw - 32px));
  }
  h2 {
    margin: 0 0 8px;
  }
  .spacer {
    flex: 1;
  }
  .help {
    font-size: var(--size-label);
    margin: 0;
  }
  .scope {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    margin: var(--space-5) 0;
  }
  .scope select {
    min-width: 0;
  }
</style>
