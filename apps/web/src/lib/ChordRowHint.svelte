<script lang="ts">
  import { chordMenu } from "./chordRow.svelte";
  import { t } from "./i18n.svelte";

  /** 화음 이름 줄 앞의 안내 단추: 멜로디 한 줄뿐인 곡처럼 이름이 거의 없을 때 까닭을 알리고 화음 반주 넣기로 잇는다 */
  let { style }: { style: string } = $props();
</script>

<button
  class="chord-hint"
  {style}
  title={t("ui.chordRowSparse")}
  aria-label={t("ui.chordRowSparse")}
  onclick={(e) => {
    const box = e.currentTarget.getBoundingClientRect();
    chordMenu.now = { x: box.left, y: box.bottom + 2, hint: true };
  }}>i</button
>

<style>
  .chord-hint {
    position: absolute;
    z-index: 2;
    width: 16px;
    height: 16px;
    min-width: 0;
    min-height: 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--panel);
    color: var(--muted);
    font-size: var(--size-caption);
    font-weight: 600;
    line-height: 14px;
    text-align: center;
  }
  /* 손가락으로도 눌리게 누르는 칸만 넓힌다 */
  .chord-hint::after {
    content: "";
    position: absolute;
    inset: -8px;
  }
</style>
