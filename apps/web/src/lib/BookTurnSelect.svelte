<script lang="ts">
  import { t } from "./i18n.svelte";

  /**
   * 악보책이 넘어가는 방법 선택란: 박자 지키기 / 소리 지키기. 이름만으로는 박자표와 헷갈릴 수 있어 고른 방법의 설명을 늘 함께 보인다.
   * 템포·박자·마커 창, 마커 목록, 악보책 나누기 칸이 같은 것을 쓴다
   */
  interface Props {
    pause: boolean;
    onchange: (pause: boolean) => void;
  }
  let { pause, onchange }: Props = $props();
  const id = $props.id();
</script>

<div class="turn">
  <label>{t("ui.bookTurn")}
    <select value={pause ? "sound" : "time"} aria-describedby="{id}-help" onchange={(e) => onchange(e.currentTarget.value === "sound")}>
      <option value="time">{t("ui.bookTurnTime")}</option>
      <option value="sound">{t("ui.bookTurnSound")}</option>
    </select>
  </label>
  <span class="muted" id="{id}-help">{t(pause ? "ui.bookTurnSoundHelp" : "ui.bookTurnTimeHelp")}</span>
</div>

<style>
  .turn {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
    min-width: 0;
    font-size: var(--size-body);
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .muted {
    margin: 0;
    font-size: var(--size-label);
  }
</style>
