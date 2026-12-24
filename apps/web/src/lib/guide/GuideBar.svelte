<script lang="ts">
  import type { MessageKey } from "@mmlce/i18n";
  import Menu, { type MenuItem } from "../Menu.svelte";
  import { t } from "../i18n.svelte";
  import type { GuideActionId } from "./actions";
  import type { GuideNeed, GuidePart, GuideStep, GuideTopic } from "./types";
  import type { GuideKeyHint } from "./keys";
  import type { ViewMode } from "../viewRules";

  /**
   * 걸음 줄: 따라 하기 주제의 지금 걸음을 한 줄로. 글은 한 문장, 까닭은 ▾로 펼친다.
   * 글쇠 초점을 갖지 않는다(단추를 눌러도 초점이 편집기에 남아 Space·Ctrl+Z가 그대로 먹는다). 화면을 덮지 않는다.
   * [주제 · 3/7] 글 ✓ [대신 열기] [◀] [다음/건너뛰기] [⋯] [×]
   */
  interface Props {
    topic: GuideTopic;
    part: GuidePart;
    step: GuideStep | undefined;
    at: number;
    of: number;
    /** 지금 걸음이 확인됨 (✓, 잠깐 뒤 저절로 다음) */
    done: boolean;
    /** 들어설 때 이미 되어 있었음 */
    already: boolean;
    finished: boolean;
    skipped: number;
    need: GuideNeed | undefined;
    /** 걸음이 가리키는 명령을 명령 찾기에서 찾을 이름 (있으면 펼친 글 끝에 붙인다) */
    finderName: string | undefined;
    /** 기본 조각이 끝났을 때 고를 수 있는 "더 해 보기" 조각 */
    more: readonly GuidePart[];
    frame: boolean;
    /** 걸음 글에 끼우는 값 (예: {limit} = 고른 트랙 악보의 화음 한도, GameProfile에서) */
    params: Readonly<Record<string, string | number>>;
    /** 걸음 글 옆에 붙일 단축키 (지금 키 설정과 보기로 셈한 것, keys.ts). 글쇠판이 없을 법한 기기면 빈 목록 */
    keyHints?: readonly GuideKeyHint[];
    /** 보고 있는 보기 (걸음 글이 보기마다 다르면 그 글) */
    view?: ViewMode;
    /** 펼친 글 끝에 붙이는 한 줄 (예: 예제 첫 걸음의 "기본 기능 써 보기를 먼저"). 있으면 ▾가 생긴다 */
    tail?: string | undefined;
    /** 주제를 끝냈을 때 같은 묶음의 다음 주제 이름 ("다음: …" 단추. 저절로 넘어가지 않는다) */
    nextName?: string | undefined;
    onnexttopic?: () => void;
    onnext: () => void;
    onback: () => void;
    onaction: () => void;
    onneed: (stepId: string) => void;
    /** 앞 조건을 바로 고치는 동작 (돌아갈 걸음이 이 조각에 없을 때) */
    onneedaction: (command: GuideActionId) => void;
    onpart: (partId: string) => void;
    onrestart: () => void;
    onlist: () => void;
    onframe: (on: boolean) => void;
    onclose: () => void;
  }

  let { topic, part, step, at, of, done, already, finished, skipped, need, finderName, more, frame, params, keyHints = [], view = "roll", tail, nextName, onnexttopic, onnext, onback, onaction, onneed, onneedaction, onpart, onrestart, onlist, onframe, onclose }: Props = $props();

  let open = $state(false);
  $effect(() => {
    void step?.id;
    open = false;
  });

  const title = $derived(part.core ? t(topic.title) : `${t(topic.title)} · ${t(part.title)}`);
  const menu: MenuItem[] = $derived([
    { label: t("guide.restart"), run: onrestart },
    { label: t("guide.list") + "…", run: onlist },
    { label: t("guide.frame"), checked: frame, run: () => onframe(!frame) },
  ]);
  // 단추를 눌러도 초점을 옮기지 않는다 (걸음 줄은 글쇠 초점을 갖지 않음)
  const keep = (e: MouseEvent) => e.preventDefault();

  /**
   * 열린 모달 창이 있으면 걸음 줄을 그 창 안으로 옮겨 화면 맨 위에 띄운다. 모달 창은 맨 위 층이고 바깥을 누를 수 없게 하므로
   * (가져오기 창 안에서 하는 걸음 등) 그대로 두면 "다음"을 못 누른다. 창이 닫히면 제자리로 돌린다
   */
  function followDialog(node: HTMLElement) {
    const home = document.createComment("guide-bar");
    node.before(home);
    let raf = 0;
    const tick = () => {
      const open = [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal"));
      const host = open[open.length - 1];
      if (host && node.parentNode !== host) {
        host.appendChild(node);
        node.classList.add("floating");
      } else if (!host && node.parentNode !== home.parentNode) {
        home.after(node);
        node.classList.remove("floating");
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return {
      destroy() {
        cancelAnimationFrame(raf);
        home.remove();
        node.remove();
      },
    };
  }
  const text = (key: MessageKey) => t(key, params);
  /** 지금 보기의 걸음 글·펼친 글 */
  const stepText = $derived(step ? (step.textBy?.[view] ?? step.text) : undefined);
  const stepMore = $derived(step ? (step.moreBy?.[view] ?? step.more) : undefined);
</script>

<div class="guide-bar" role="status" aria-live="polite" use:followDialog>
  <span class="where">{title} · {finished ? `${of}/${of}` : `${at}/${of}`}</span>
  <span class="text">
    {#if finished}
      {t(part.core ? "guide.finishedCore" : "guide.finishedPart")}
      {#if skipped > 0}<span class="muted"> {t("guide.skippedCount", { n: skipped })}</span>{/if}
      {#if more.length > 0}
        <span class="more-parts">
          {t("guide.moreParts")}
          {#each more as p (p.id)}<button class="part" tabindex="-1" onmousedown={keep} onclick={() => onpart(p.id)}>{t(p.title)}</button>{/each}
        </span>
      {/if}
      {#if nextName && onnexttopic}
        <button class="part" data-guide="guide.nextTopic" tabindex="-1" onmousedown={keep} onclick={onnexttopic}>{t("guide.nextTopic", { name: nextName })} ▶</button>
      {/if}
    {:else if step}
      {#if need}
        <span class="need">{text(need.text)}</span>
        {#if need.back}
          {@const back = need.back}
          <button class="link" tabindex="-1" onmousedown={keep} onclick={() => onneed(back)}>{t("guide.needBack")}</button>
        {:else if need.command}
          {@const command = need.command}
          <button class="link" tabindex="-1" onmousedown={keep} onclick={() => onneedaction(command)}>{t("guide.doIt")}</button>
        {/if}
      {:else}
        {text(stepText ?? step.text)}
        {#if keyHints.length > 0}
          <span class="keys" title={t("guide.keys.title")}>
            {#each keyHints as h, i (i)}<span class="hint"><span class="kl">{h.label}</span>{#each h.keys as k (k)}<kbd>{k}</kbd>{/each}</span>{/each}
          </span>
        {/if}
        {#if done}<span class="ok" aria-label={t("guide.done")}> ✓{already ? ` ${t("guide.already")}` : ""}</span>{/if}
      {/if}
      {#if stepMore || finderName || tail}
        <button class="icon fold" tabindex="-1" onmousedown={keep} onclick={() => (open = !open)} aria-expanded={open} title={t("guide.moreText")}>{open ? "▴" : "▾"}</button>
      {/if}
      {#if open}
        <span class="more-text">
          {#if stepMore}{text(stepMore)}{/if}
          {#if finderName}{t("guide.finderHint", { name: finderName })}{/if}
          {#if tail}{tail}{/if}
        </span>
      {/if}
    {/if}
  </span>
  <span class="actions">
    {#if step?.command && !finished}
      <button tabindex="-1" onmousedown={keep} onclick={onaction}>{t(step.actionLabel ?? "guide.doIt")}</button>
    {/if}
    <button class="icon" tabindex="-1" onmousedown={keep} onclick={onback} disabled={at <= 1 && !finished} title={t("guide.back")} aria-label={t("guide.back")}>◀</button>
    {#if !finished}
      <button tabindex="-1" onmousedown={keep} onclick={onnext} class:primary={done || !step?.done}>{step?.done && !done ? t("guide.skip") : t("guide.next")} ▶</button>
    {/if}
    <Menu icon="ellipsis" title={t("guide.menu")} align="right" items={menu} />
    <button class="icon" tabindex="-1" onmousedown={keep} onclick={onclose} title={t("guide.close")} aria-label={t("guide.close")}>×</button>
  </span>
</div>

<style>
  .guide-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    padding: 4px 12px;
    border-bottom: 1px solid var(--line);
    background: color-mix(in srgb, var(--accent) 8%, var(--panel));
  }
  /* 모달 창 안으로 옮겨 화면 맨 위에 띄운 걸음 줄 */
  .guide-bar:global(.floating) {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 1001;
    box-shadow: var(--elevation-2);
  }
  .where {
    font-weight: 600;
    white-space: nowrap;
  }
  .text {
    flex: 1 1 20em;
    min-width: 0;
  }
  .more-text {
    display: block;
    color: var(--muted);
  }
  .ok {
    color: var(--accent-text);
    font-weight: 600;
  }
  .need {
    color: var(--state-stale);
  }
  .more-parts {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin-left: 4px;
  }
  .link {
    color: var(--accent-text);
    text-decoration: underline;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
  }
  /* 펼치기 ▾: 아이콘 단추 크기 (PC 28px, 터치 44px) */
  .fold {
    margin-left: 2px;
    min-width: 28px;
    min-height: 28px;
  }
  /* 더 해 보기 조각·다음 주제: 글자 링크가 아니라 컨트롤 높이 단추 (누르기 쉽게) */
  .part {
    min-height: 28px;
    padding: 0 10px;
    color: var(--accent-text);
  }
  :global([data-density="roomy"]) .fold,
  :global([data-density="roomy"]) .part {
    min-width: 44px;
    min-height: 44px;
  }
  /* 단축키: 걸음 글 바로 뒤 (좁으면 다음 줄로) */
  .keys {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    margin-left: 8px;
    color: var(--muted);
    font-size: var(--size-label);
  }
  .hint {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 3px;
  }
  .kl::after {
    content: ":";
  }
  kbd {
    font-family: inherit;
    padding: 0 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-inner);
    background: var(--panel);
    color: var(--text);
    white-space: nowrap;
  }
</style>
