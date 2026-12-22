<script lang="ts">
  import { rangeFill } from "@mmlce/ui/rangeFill";
  import Icon from "./Icon.svelte";

  /**
   * 맨 위 재생 묶음의 전체 음량 (아이콘 + 슬라이더).
   * 위 띠가 한 줄에 들어가지 않으면 위 띠 접기(App.svelte fitTopbar) 1단계에서 재생 선택 판으로 옮겨 간다
   */
  interface Props {
    value: number;
    max: number;
    title: string;
    onchange: (value: number) => void;
  }
  let { value, max, title, onchange }: Props = $props();
</script>

<label class="master-volume" {title}>
  <Icon name="volume" />
  <input type="range" use:rangeFill min="0" {max} step="0.05" {value} aria-label={title} oninput={(e) => onchange(Number(e.currentTarget.value))} />
</label>

<style>
  .master-volume {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin-left: var(--space-2);
  }
  input {
    width: 90px;
  }
</style>
