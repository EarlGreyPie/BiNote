<script lang="ts">
  import { barAt, type Song } from "@mmlce/core";
  import { t } from "../i18n.svelte";
  import { barLabel } from "./barLabel";
  import { BASE, basePerBar, notesPerBar, type RecordTakeGroup } from "./takes";

  /** 마디마다 다른 녹음을 선택하는 표. 칸을 누르면 바로 곡에 들어간다 (실행 취소는 묶음 전체가 한 칸) */
  interface Props {
    group: RecordTakeGroup;
    edited: boolean;
    song: Song;
    busy: boolean;
    onchoose: (id: string) => void;
    onbar: (bar: number, id: string) => void;
    onclose: () => void;
  }
  let { group, edited, song, busy, onchoose, onbar, onclose }: Props = $props();
  let dialog: HTMLDialogElement;
  $effect(() => {
    dialog.showModal();
  });
  const rows = $derived([
    { id: BASE, name: t("ui.recordTakesBase"), counts: basePerBar(group) as readonly (number | undefined)[] },
    ...group.takes.map((take) => ({ id: take.id, name: t("ui.recordTakeN", { n: take.n }), counts: notesPerBar(group, take) })),
  ]);
  const bars = $derived(group.bars.map((at) => barAt(song.timeSig, at)));
</script>

<dialog bind:this={dialog} {onclose}>
  <h2>{t("ui.recordTakesByBar")} · {barLabel(song.timeSig, group.range)}</h2>
  <p class="muted small">{t("ui.recordTakesByBarHelp")}</p>
  {#if edited}<p class="msg-warn">{t("ui.recordTakesEditedHelp")}</p>{/if}
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th></th>
          {#each bars as bar (bar)}<th scope="col">{t("ui.recordTakesBar", { n: bar })}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.id)}
          <tr>
            <th scope="row"><button class="small" disabled={busy} title={t("ui.recordTakesWholeRow")} onclick={() => onchoose(row.id)}>{row.name}</button></th>
            {#each row.counts as count, k (k)}
              {@const picked = !edited && group.pick[k] === row.id}
              <td>
                <button
                  class="small cell"
                  class:on={picked}
                  aria-pressed={picked}
                  aria-label={t("ui.recordTakesCell", { bar: bars[k]!, name: row.name, n: count ?? 0 })}
                  disabled={busy || count === undefined}
                  onclick={() => onbar(k, row.id)}>{count === undefined ? "-" : count}</button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <footer class="actions">
    <span class="spacer"></span>
    <button class="primary" onclick={() => dialog.close()}>{t("ui.close")}</button>
  </footer>
</dialog>

<style>
  dialog {
    width: fit-content;
    max-width: calc(100vw - 32px);
  }
  h2 {
    margin: 0 0 8px;
  }
  .scroll {
    overflow: auto;
    max-height: 60dvh;
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    padding: 2px;
    text-align: center;
    white-space: nowrap;
  }
  /* 마디가 많아 옆으로 넘겨도 어느 녹음인지 보이게 */
  tbody th {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--panel);
  }
  .cell {
    width: 100%;
    min-width: 3em;
    font-variant-numeric: tabular-nums;
  }
</style>
