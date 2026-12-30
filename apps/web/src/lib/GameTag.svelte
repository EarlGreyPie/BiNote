<script lang="ts">
  import { gameKind, gameName, gameShort } from "./gameLook";

  /** 게임 이름표 (누르지 않는 것): 지난 작업 줄, 불러오기 창. 색은 그 게임의 색이고 게임은 글자로 알린다 */
  let { profileId }: { profileId: string } = $props();
  const kind = $derived(gameKind(profileId));
</script>

<span class="game-tag" data-game={kind} title={gameName(kind)} aria-label={gameName(kind)} role="img">{gameShort(kind)}</span>
