<script lang="ts">
  import type { Track } from "@mmlce/core";
  import type { Snippet } from "svelte";
  import { t } from "./i18n.svelte";
  import LinePicker from "./LinePicker.svelte";
  import type { VoiceFixMoreChoice } from "./voiceFixOptions";

  interface Props {
    tracks: readonly Pick<Track, "id" | "name" | "color">[];
    melody: ReadonlySet<string>;
    colors?: ReadonlyMap<string, string> | undefined;
    more: VoiceFixMoreChoice;
    onchange: (more: VoiceFixMoreChoice) => void;
    /** 이 창에만 있는 옵션 */
    children?: Snippet;
  }
  let { tracks, melody, colors, more, onchange, children }: Props = $props();

  const CHECKS = [
    { key: "endHalf", label: "ui.voiceFixEndHalf" },
    { key: "keepSupportEnds", label: "ui.voiceFixKeepSupportEnds" },
    { key: "keepTop", label: "ui.voiceFixKeepTop" },
    { key: "keepOnlyTone", label: "ui.voiceFixKeepTone" },
    { key: "melodyPlacesOnly", label: "ui.voiceFixMelodyOnly" },
  ] as const;
  const except = (picked: ReadonlySet<string>) => new Set(tracks.filter((x) => !picked.has(x.id)).map((x) => x.id));
</script>

<details>
  <summary>{t("ui.voiceFixMore")}</summary>
  <LinePicker tracks={tracks.filter((x) => !melody.has(x.id))} excluded={except(more.support)} {colors} label={t("ui.voiceFixSupport")} help={t("ui.voiceFixSupportHelp")} onchange={(x) => onchange({ ...more, support: except(x) })} />
  {#each CHECKS as c (c.key)}
    <label><input type="checkbox" checked={more[c.key]} disabled={melody.size === 0} onchange={(e) => onchange({ ...more, [c.key]: e.currentTarget.checked })} /> {t(c.label)}</label>
  {/each}
  {@render children?.()}
</details>

<style>
  details {
    margin: 6px 0;
  }
  label {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0;
  }
</style>
