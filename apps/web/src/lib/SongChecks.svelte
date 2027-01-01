<script lang="ts">
  import { barBeatAt, songProfile, timbreTies, trackInstrument, usesTicks, type Note, type Song, type Track } from "@mmlce/core";
  import type { SongDiagnostic } from "@mmlce/mml";
  import { diag, t } from "./i18n.svelte";
  import { levelClass } from "./levelClass";

  /**
   * 곡 검사 목록 (상태줄의 "검사 N" 패널 안). 같은 경고(같은 트랙·같은 내용)는 한 줄로 묶고,
   * 음을 짚는 경고에는 "n마디 m박" 단추를 단다.
   */
  interface Props {
    song: Song;
    diagnostics: readonly SongDiagnostic[];
    /** 경고 위치로 가기 */
    ongo: (track: Track, note: Note) => void;
    /** 음색 경계를 넘는 &를 모두 끊기 (실행 취소 한 칸) */
    onbreaktimbre?: () => void;
    /** 접힘 검토 창 열기 */
    onfoldreview?: () => void;
    /** 연주 누락음 고치기 창 열기 */
    onfastrun?: () => void;
    /** 게임 밖 길이 창 (length-unwritable 줄의 단추) */
    onloose?: () => void;
    /** 잇단음 되살리기 창을 곡 전체로 연다 (tuplet-floored 줄의 버튼) */
    ontuplets?: () => void;
    /** 다른 게임용으로 옮기기 창을 연다 (이 게임에 없는 악기, 소리가 나지 않는 음 줄의 버튼). 없으면 버튼을 두지 않는다 */
    onmove?: (() => void) | undefined;
    /** 곡 교정 창 열기 (실험실). 주면 목록 맨 아래에 단추 */
    onsongfix?: (() => void) | undefined;
  }

  let { song, diagnostics, ongo, onbreaktimbre, onfoldreview, onfastrun, onloose, ontuplets, onmove, onsongfix }: Props = $props();

  /** 한 트랙이 아니라 악보(연주자)의 여러 트랙에 걸친 진단: 악보 이름으로 묶어 보인다 (짚는 음은 빠질 첫 음. 여러 연주자에 걸치면 이름 없이) */
  const voiceCode = (code: string) => code === "voice-drop" || code === "voice-near";
  const scoreWide = (d: SongDiagnostic) => voiceCode(d.code);
  /** 실측 전 기준으로 내는 진단 (실측 전 표시를 단다) */
  const pendingHelp = (code: string) =>
    code === "tie-across-boundary" ? t("ui.tieCrossPendingHelp") : voiceCode(code) ? t("ui.fastRunPendingHelp", { voices: songProfile(song).voiceLimit?.voices ?? 0, hold: (songProfile(song).voiceLimit?.holdMs ?? 0) / 1000 }) : undefined;
  /** &가 음색 경계를 넘는 자리: 낮게 나는 자리, 높게 나는 자리, 실측 전 자리. "모두 끊기"는 함께 끊는다 */
  const crossCode = (code: string) => code === "tie-wrong-pitch" || code === "tie-high-pitch" || code === "tie-across-boundary";
  /** "모두 끊기"가 끊는 수. 경계를 넘었다가 돌아오는 &는 알리지 않지만 함께 끊으므로 진단 수와 다를 수 있다 (timbreTies) */
  const timbreCount = $derived.by(() => {
    if (!diagnostics.some((d) => crossCode(d.code))) return 0;
    const canonical = new Map(song.tracks.map((tr) => [tr.id, trackInstrument(song, tr).canonical]));
    return timbreTies(song, songProfile(song), (id) => canonical.get(id)).length;
  });

  function noteOf(d: SongDiagnostic): { track: Track; note: Note } | undefined {
    const track = song.tracks.find((tr) => tr.id === d.trackId);
    const note = track?.notes.find((n) => n.id === d.noteId);
    return track && note ? { track, note } : undefined;
  }

  function whereOf(d: SongDiagnostic): string {
    if (scoreWide(d)) return song.players.find((p) => p.id === d.playerId)?.name ?? "";
    if (d.trackId) return song.tracks.find((tr) => tr.id === d.trackId)?.name ?? "";
    if (d.playerId) return song.players.find((p) => p.id === d.playerId)?.name ?? "";
    return "";
  }

  const groups = $derived.by(() => {
    const out = new Map<string, { key: string; level: string; code: string; where: string; text: string; items: { d: SongDiagnostic; label: string }[] }>();
    for (const d of diagnostics) {
      const text = diag(d);
      const key = `${d.level}|${(scoreWide(d) ? (d.playerId ?? "") : undefined) ?? d.trackId ?? d.playerId ?? ""}|${text}`;
      let g = out.get(key);
      if (!g) out.set(key, (g = { key, level: d.level, code: d.code, where: whereOf(d), text, items: [] }));
      const hit = noteOf(d);
      const at = hit ? barBeatAt(song.timeSig, hit.note.start) : undefined;
      g.items.push({ d, label: at ? t("ui.checkPlace", { bar: at.bar, beat: at.beat }) : "" });
    }
    // 오류 → 경고 → 정보 순
    const rank: Record<string, number> = { error: 0, warning: 1, info: 2 };
    return [...out.values()].sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3));
  });

  /** 자리 단추를 모두 펼친 묶음 (처음엔 12개까지만) */
  let expanded = $state<ReadonlySet<string>>(new Set());
  const SHOWN = 12;

  function go(d: SongDiagnostic) {
    const hit = noteOf(d);
    if (hit) ongo(hit.track, hit.note);
  }
</script>

{#if groups.length > 0}
  <div class="checks">
    <strong>{t("ui.songChecks")} <span class="muted">{t("ui.checkCount", { count: diagnostics.length })}</span></strong>
    <ul class="notices">
      {#each groups as g (g.key)}
        <li class="msg-row {levelClass(g.level)}">
          <span class="muted">{g.where}</span>
          {#if pendingHelp(g.code)}<span class="pending" title={pendingHelp(g.code)}>{t("ui.pendingTag")}</span>{/if}
          {g.text}
          {#if g.items.length > 1}<span class="muted">×{g.items.length}</span>{/if}
          {#each expanded.has(g.key) ? g.items : g.items.slice(0, SHOWN) as item, k (k)}
            {#if item.label}<button class="small place" title={t("ui.checkGo")} onclick={() => go(item.d)}>{item.label}</button>{/if}
          {/each}
          {#if g.items.length > SHOWN && !expanded.has(g.key)}
            <button class="small" onclick={() => (expanded = new Set([...expanded, g.key]))}>{t("ui.checkMore", { count: g.items.length - SHOWN })}</button>
          {/if}
          {#if g.code === "pitch-fold" && onfoldreview}
            <button class="small" title={t("ui.foldReviewHelp")} onclick={onfoldreview}>{t("ui.foldReview")}…</button>
          {/if}
          {#if voiceCode(g.code) && onfastrun}
            <button class="small" title={t("ui.labNoteDropHelp")} onclick={onfastrun}>{t("ui.fastRunFix")}…</button>
          {/if}
          {#if g.code === "length-unwritable" && onloose && !usesTicks(songProfile(song).length)}
            <button class="small" title={t("ui.looseLengthHelp")} onclick={onloose}>{t("ui.looseLength")}…</button>
          {/if}
          {#if g.code === "tuplet-floored" && ontuplets}
            <button class="small" title={t("ui.restoreTupletsHelp")} onclick={ontuplets}>{t("ui.menuRestoreTuplets")}</button>
          {/if}
          {#if (g.code === "instrument-not-in-game" || g.code === "silent-pitch") && onmove}
            <button class="small" title={t("ui.labGameMoveHelp")} onclick={onmove}>{t("ui.gameMove")}…</button>
          {/if}
          {#if crossCode(g.code) && onbreaktimbre}
            <button class="small" title={t("ui.breakTimbreTiesHelp")} onclick={onbreaktimbre}>{t("ui.breakTimbreTiesAll", { n: timbreCount })}</button>
          {/if}
        </li>
      {/each}
    </ul>
    {#if onsongfix}<p class="fix"><button class="small" title={t("ui.songFixHelp")} onclick={onsongfix}>{t("ui.songFix")}…</button></p>{/if}
  </div>
{/if}
