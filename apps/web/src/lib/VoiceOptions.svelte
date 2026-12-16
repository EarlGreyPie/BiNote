<script lang="ts">
  import { BASIC_SOUND_LABEL } from "./basicSound";
  import { t } from "./i18n.svelte";
  import { presetText, voiceOptionValue, VOICE_OFF, type ListenVoiceField } from "./listenVoice";

  /**
   * 악기 고르기 목록(<select>) 아래에 붙이는 실험실 듣기 소리 묶음 (1.1.0-beta.11). 트랙 목록 줄·트랙 편집기·속성 칸이 같이 쓴다.
   * 고르면 게임 악기는 그대로 두고 앱에서 들리는 소리만 바뀐다 (applyVoicePick)
   */
  interface Props {
    field: ListenVoiceField;
  }
  let { field }: Props = $props();
  const on = (pack: string, program: number) => field.value?.pack === pack && field.value.program === program;
</script>

{#if field.value}
  <optgroup label={t("ui.listenVoiceGroupOff")}>
    <option value={VOICE_OFF}>{t("ui.listenVoiceGame")}</option>
  </optgroup>
{/if}
{#each field.groups as group (group.pack)}
  <optgroup label={t("ui.listenVoiceGroup", { pack: group.pack === BASIC_SOUND_LABEL ? t("ui.basicSoundName") : group.pack })}>
    {#each group.presets as preset (preset.program)}
      <option value={voiceOptionValue(group.pack, preset.program)}>{on(group.pack, preset.program) ? "✓ " : ""}{presetText(preset.program, preset.name)}</option>
    {/each}
  </optgroup>
{/each}
