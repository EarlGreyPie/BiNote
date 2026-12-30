<script lang="ts" module>
  import type { Rat } from "@mmlce/core";

  /** 짧은 조각이 생기는 편집의 알림 세 줄과 그 자리 (막은 편집과 받아들인 편집이 같은 모양) */
  export interface LoosePlace {
    readonly message: string;
    readonly head: string;
    readonly where: string;
    readonly hint: string;
    readonly trackId: string;
    readonly playerId: string | undefined;
    readonly at: Rat;
    readonly len: Rat;
    readonly kind: "n" | "r";
  }
</script>

<script lang="ts">
  import { t } from "./i18n.svelte";

  interface Props {
    place: LoosePlace;
    ongo: () => void;
    /** 받아들인 편집(실험실 looseLength)이면 고치기 창과 알림 끄기 */
    onfix?: (() => void) | undefined;
    onmute?: (() => void) | undefined;
  }
  let { place, ongo, onfix, onmute }: Props = $props();
</script>

<div class={onfix ? "edit-accepted msg-warn" : "edit-refusal msg-error"} role={onfix ? "status" : undefined}>
  <p class="refusal-head">{place.head}</p>
  <p class="refusal-where">
    <button class="small" title={t(onfix ? "ui.looseGoHelp" : "ui.unwritableGoHelp")} onclick={ongo}>{t("ui.unwritableGo")}</button>
    {place.where}
  </p>
  <p class="muted">
    {place.hint}
    {#if onfix}<button class="small" onclick={onfix}>{t("ui.looseFix")}</button>{/if}
    {#if onmute}<button class="link" onclick={onmute}>{t("ui.looseMute")}</button>{/if}
  </p>
</div>
