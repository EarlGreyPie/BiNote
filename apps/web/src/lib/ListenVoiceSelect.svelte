<script lang="ts">
  import { BASIC_SOUND_LABEL } from "./basicSound";
  import { t } from "./i18n.svelte";
  import { listenVoiceKey, presetText, type ListenVoiceField } from "./listenVoice";

  /**
   * 실험실 듣기 소리 고르기 칸 (트랙 편집기 머리 줄과 속성 칸이 같이 쓴다). 처음 값은 "게임 악기 그대로",
   * 올린 팩마다 뱅크 0 프리셋을 묶어 보인다. 고른 팩·번호가 지금 없으면 그 값을 "(없음)"으로 남겨 보인다
   */
  interface Props {
    field: ListenVoiceField;
    /** 겉모양 class (트랙 편집기 머리 줄, 속성 칸) */
    klass?: string;
    disabled?: boolean;
  }
  let { field, klass = "", disabled = false }: Props = $props();

  const GAME = "";
  const value = $derived(field.value ? listenVoiceKey(field.value.pack, field.value.program) : GAME);
  const listed = $derived(!!field.value && field.groups.some((g) => g.pack === field.value!.pack && g.presets.some((p) => p.program === field.value!.program)));
  const title = $derived(
    [t("ui.listenVoiceHelp"), field.state === "missing" ? t("ui.listenVoiceMissingHelp") : "", field.state === "renamed" ? t("ui.listenVoiceRenamedHelp", { name: field.value?.name ?? "" }) : "", field.value && field.gameLike ? t("ui.listenVoiceGameLikeHelp") : ""]
      .filter(Boolean)
      .join("\n"),
  );

  function pick(raw: string) {
    if (raw === GAME) return field.onchange(undefined);
    const [pack, num] = raw.split("\n");
    const program = Number(num);
    const preset = field.groups.find((g) => g.pack === pack)?.presets.find((p) => p.program === program);
    if (pack === undefined || !preset) return;
    field.onchange({ pack, program, name: preset.name });
  }
</script>

<select
  class="{klass} listen-voice"
  class:own={!!field.value}
  class:missing={field.state === "missing" || field.state === "renamed"}
  class:paused={!!field.value && field.gameLike}
  {title}
  aria-label={t("ui.listenVoice")}
  {disabled}
  {value}
  onchange={(e) => pick(e.currentTarget.value)}
>
  <option value={GAME}>{t("ui.listenVoiceGame")}</option>
  {#if field.value && !listed}
    <option value={value}>{presetText(field.value.program, field.value.name)} {t("ui.trackPackMissing")}</option>
  {/if}
  {#each field.groups as group (group.pack)}
    <optgroup label={group.pack === BASIC_SOUND_LABEL ? t("ui.basicSoundName") : group.pack}>
      {#each group.presets as preset (preset.program)}
        <option value={listenVoiceKey(group.pack, preset.program)}>
          {presetText(preset.program, preset.name)}{field.value && field.state === "renamed" && field.value.pack === group.pack && field.value.program === preset.program ? ` ${t("ui.listenVoiceRenamed")}` : ""}
        </option>
      {/each}
    </optgroup>
  {/each}
</select>

<style>
  .listen-voice {
    max-width: 180px;
    text-overflow: ellipsis;
  }
  .listen-voice.missing {
    border-color: var(--danger);
  }
  .listen-voice.paused {
    opacity: 0.6;
  }
</style>
