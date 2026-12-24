<script lang="ts">
  import type { MessageKey } from "@mmlce/i18n";
  import { commandRank } from "@mmlce/ui/commandSearch";
  import { ask } from "./ask.svelte";
  import { t } from "./i18n.svelte";
  import { fileAccept } from "./fileAccept";
  import { isApplePlatform } from "./applePlatform";
  import {
    bind,
    HIDDEN_COMMANDS,
    commandFor,
    conflicts,
    FIXED_ROWS,
    KEY_SCOPES,
    keysIn,
    scopeCommands,
    scopedKey,
    shadowedIn,
    isBrowserKey,
    keyLabel,
    isFixedKey,
    keyName,
    keysOf,
    PRESETS,
    resolve,
    STANDARD_KEYS,
    unbind,
    type CommandId,
    type KeyScope,
    type KeymapSettings,
    type PresetId,
  } from "./keymap";
  import {
    activeSettings,
    activeUser,
    editActive,
    exportFileName,
    exportText,
    importText,
    newKeymapId,
    remove,
    rename,
    resetActive,
    saveAs,
    select,
    sortedUser,
    USER_KEYMAP_LIMIT,
    type KeymapStore,
  } from "./keymapStore";

  interface Props {
    store: KeymapStore;
    /** 실험실 keymapPresets: ⋯ 메뉴와 찾기 칸 */
    presetsOn: boolean;
    /** 파일에 적을 앱 판 */
    appVersion: string;
    onchange: (next: KeymapStore) => void;
    /** 키 설정 파일을 저장한다 (지금 저장과 같은 길, 아이패드는 내려받기) */
    onexport: (text: string, fileName: string) => void;
    onclose: () => void;
  }

  let { store, presetsOn, appVersion, onchange, onexport, onclose }: Props = $props();

  let dialog: HTMLDialogElement;
  let fileInput = $state<HTMLInputElement | undefined>(undefined);
  /** 키를 기다리는 명령과 범위 (같은 명령도 범위마다 따로 건다) */
  let capturing = $state<{ command: CommandId; scope: KeyScope } | undefined>(undefined);
  /** 알림 줄. undo가 있으면 "되돌리기" 단추를 붙인다 (바로 앞 키 설정 묶음으로) */
  let notices = $state<string[]>([]);
  let undo = $state.raw<KeymapStore | undefined>(undefined);
  let error = $state("");
  /** ⋯ 메뉴 펼침 */
  let moreOpen = $state(false);
  /** 이름 칸: 다른 이름으로 저장 / 이름 바꾸기 */
  let naming = $state<"saveAs" | "rename" | undefined>(undefined);
  let nameText = $state("");
  let query = $state("");
  /** 겹치는 키가 있는 줄만 보기 */
  let onlyConflicts = $state(false);

  const settings: KeymapSettings = $derived(activeSettings(store));
  const bindings = $derived(resolve(settings));
  const mine = $derived(activeUser(store));
  const customized = $derived(!!mine && Object.keys(mine.overrides).length > 0);
  const full = $derived(store.user.length >= USER_KEYMAP_LIMIT);
  const users = $derived(sortedUser(store));
  const activeValue = $derived(store.active.kind === "builtin" ? `b:${store.active.id}` : `u:${store.active.id}`);
  /** 같은 키가 두 명령 이상에 걸린 것 (파일에서 가져온 키 설정에서 생길 수 있다). 명령 → 겹치는 다른 명령들 */
  const clashes = $derived(conflicts(bindings));
  const clashOf = $derived.by(() => {
    const m = new Map<CommandId, CommandId[]>();
    for (const [, cs] of clashes) for (const c of cs) m.set(c, [...(m.get(c) ?? []), ...cs.filter((x) => x !== c && !(m.get(c) ?? []).includes(x))]);
    return m;
  });
  /** 범위별 묶음 (공통 / 피아노롤 / 타브 / 오선보 / 높이만 다시 넣기 / 음 넣기 / 스텝 입력). 찾기는 묶음을 가로질러 찾는다 */
  const groups = $derived.by(() =>
    KEY_SCOPES.map((scope) => {
      let list: readonly CommandId[] = scopeCommands(scope).filter((c) => !HIDDEN_COMMANDS.has(c));
      if (onlyConflicts && clashOf.size > 0) list = list.filter((c) => clashOf.has(c));
      const q = presetsOn ? query.trim() : "";
      if (q) list = list.filter((c) => commandRank({ id: c, label: label(c), path: [scopeName(scope)], hint: keysIn(bindings, c, scope).join(" "), run: () => {} }, q) !== undefined);
      const fixed = onlyConflicts || q ? [] : FIXED_ROWS.filter((f) => f.scope === scope);
      return { scope, list, fixed };
    }).filter((g) => g.list.length > 0 || g.fixed.length > 0),
  );
  const shownCount = $derived(groups.reduce((n, g) => n + g.list.length + g.fixed.length, 0));

  $effect(() => {
    dialog.showModal();
  });

  const label = (c: CommandId) => t(`cmd.${c}` as MessageKey);
  /** 맥·아이패드면 ⌘·⌥ 로 적는다 (저장은 "Ctrl+" 그대로) */
  const mac = isApplePlatform();
  const scopeName = (sc: KeyScope) => t(`ui.keyScope.${sc}` as MessageKey);
  /** 공통 키가 보기 범위에서 가려지는 까닭 (타브 숫자 = 프렛 등) */
  function shadowNotes(c: CommandId): string[] {
    return keysIn(bindings, c, "common").flatMap((k) => {
      const where = shadowedIn(bindings, k);
      return where.length > 0 ? [t("ui.keymapShadowed", { key: keyLabel(k, mac), where: where.map(scopeName).join(", ") })] : [];
    });
  }
  const presetName = (p: PresetId) => t(`ui.preset.${p}` as MessageKey);
  const copyName = (base: PresetId) => t("ui.keymapCopyName", { name: presetName(base) });
  const newId = newKeymapId;

  function clearNotes() {
    notices = [];
    undo = undefined;
    error = "";
  }

  /** 지금 고른 키 설정을 고친다. 기본 제공이면 "… 고침" 사본에 (keymapStore.editActive) */
  function edit(change: (s: KeymapSettings) => KeymapSettings, extra: string[] = [], undoable = false) {
    const before = store;
    const r = editActive(store, change, copyName, newId);
    if (r.kind === "full") {
      notices = [];
      undo = undefined;
      error = t("ui.keymapFull", { count: USER_KEYMAP_LIMIT });
      return;
    }
    error = "";
    const lines = [...extra];
    if (r.kind === "copied" && r.created) lines.push(t("ui.keymapCopied", { name: r.name }));
    notices = lines;
    undo = undoable && r.kind !== "same" ? before : undefined;
    if (r.kind !== "same") onchange(r.store);
  }

  /** 걸거나 뺀 키에 붙이는 안내 (막지는 않는다) */
  function hintsFor(key: string): string[] {
    const out: string[] = [];
    if (STANDARD_KEYS.includes(key)) out.push(t("ui.keymapStandardKey", { key }));
    if (isBrowserKey(key, mac)) out.push(t("ui.keymapBrowserKey", { key: keyLabel(key, mac) }));
    return out;
  }

  function oncapture(e: KeyboardEvent) {
    if (!capturing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      capturing = undefined;
      return;
    }
    const pressed = keyName(e);
    if (!pressed) return;
    const { command, scope } = capturing;
    capturing = undefined;
    const key = scopedKey(scope, pressed);
    if (isFixedKey(key)) {
      clearNotes();
      error = t("ui.keymapFixedKey", { key: pressed });
      return;
    }
    const previous = commandFor(bindings, key);
    const moved = previous && previous !== command;
    edit((s) => bind(s, command, key), [...(moved ? [t("ui.keyMoved", { key: pressed, from: label(previous) })] : []), ...(scope === "common" ? hintsFor(key) : [])], !!moved);
  }

  function onunbind(c: CommandId, scope: KeyScope, k: string) {
    edit((s) => unbind(s, c, scopedKey(scope, k)), scope === "common" && STANDARD_KEYS.includes(k) ? [t("ui.keymapStandardKey", { key: k })] : [], true);
  }

  function onpreset(e: Event) {
    capturing = undefined;
    clearNotes();
    const v = (e.currentTarget as HTMLSelectElement).value;
    // 키 설정을 바꿔도 아무것도 지우지 않는다: 내 키 설정마다 자기 바꾼 키를 들고 있다
    onchange(select(store, v.startsWith("b:") ? { kind: "builtin", id: v.slice(2) as PresetId } : { kind: "user", id: v.slice(2) }));
  }

  async function onreset() {
    if (!mine) return;
    const count = Object.keys(mine.overrides).length;
    if (!(await ask({ title: t("ui.askKeymapReset", { count }), body: t("ui.askNoUndo"), action: t("ui.askRemove"), danger: true }))) return;
    clearNotes();
    onchange(resetActive(store));
  }

  function startNaming(kind: "saveAs" | "rename") {
    moreOpen = false;
    clearNotes();
    naming = kind;
    nameText = kind === "rename" && mine ? mine.name : mine ? mine.name : store.active.kind === "builtin" ? copyName(store.active.id) : "";
  }

  function commitName(e: SubmitEvent) {
    e.preventDefault();
    if (naming === "saveAs") {
      const next = saveAs(store, nameText, newId());
      if (!next) {
        if (full) error = t("ui.keymapFull", { count: USER_KEYMAP_LIMIT });
        return;
      }
      onchange(next);
    } else if (naming === "rename" && mine) {
      onchange(rename(store, mine.id, nameText));
    }
    naming = undefined;
  }

  async function onremove() {
    moreOpen = false;
    if (!mine || !(await ask({ title: t("ui.askKeymapRemove", { name: mine.name }), body: t("ui.askKeymapRemoveBody"), action: t("ui.askRemove"), danger: true }))) return;
    clearNotes();
    onchange(remove(store, mine.id));
  }

  function onexportClick() {
    moreOpen = false;
    const name = mine ? mine.name : store.active.kind === "builtin" ? presetName(store.active.id) : "keys";
    onexport(exportText(name, settings, appVersion), exportFileName(name));
  }

  async function onimportFile(file: File) {
    clearNotes();
    const r = importText(store, await file.text(), file.size, file.name.replace(/\.[^.]+$/, ""), newId());
    if (r.kind === "ok") {
      onchange(r.store);
      onlyConflicts = false;
      notices = [t("ui.keymapImported", { name: r.name }), ...(r.skippedCommands || r.skippedKeys ? [t("ui.keymapImportSkipped", { commands: r.skippedCommands, keys: r.skippedKeys })] : [])];
      return;
    }
    if (r.kind === "full") error = t("ui.keymapFull", { count: USER_KEYMAP_LIMIT });
    else if (r.kind === "tooBig") error = t("ui.keymapImportTooBig", { name: file.name });
    else if (r.kind === "newer") error = t("ui.keymapImportNewer", { name: file.name });
    else error = t("ui.keymapImportNotKeymap", { name: file.name });
  }
</script>

<!-- 키를 누른 뒤 ＋ 버튼이 사라지면 초점이 창 밖으로 가므로 window에서 받는다 -->
<svelte:window onkeydowncapture={oncapture} />

<dialog bind:this={dialog} onclose={onclose}>
  <header>
    <h2>{t("ui.keymap")}</h2>
    <label>
      {t("ui.keymapPreset")}
      <select value={activeValue} onchange={onpreset} data-testid="keymap-select">
        <optgroup label={t("ui.keymapGroupBuiltin")}>
          {#each PRESETS as p (p)}<option value={`b:${p}`}>{presetName(p)}</option>{/each}
        </optgroup>
        {#if users.length > 0}
          <optgroup label={t("ui.keymapGroupUser")}>
            {#each users as u (u.id)}<option value={`u:${u.id}`}>{u.name}</option>{/each}
          </optgroup>
        {/if}
      </select>
    </label>
    {#if presetsOn}
      <button class="small" aria-label={t("ui.keymapMore")} title={t("ui.keymapMore")} aria-expanded={moreOpen} onclick={() => (moreOpen = !moreOpen)}>⋯</button>
    {/if}
    {#if customized}
      <span class="muted">{t("ui.keymapCustomized")}</span>
      <button class="small" onclick={onreset}>{t("ui.keymapReset")}</button>
    {/if}
    <span class="spacer"></span>
    {#if presetsOn}
      <input class="search" type="search" placeholder={t("ui.keymapSearch")} aria-label={t("ui.keymapSearch")} bind:value={query} />
    {/if}
    <button onclick={() => dialog.close()}>{t("ui.close")}</button>
  </header>
  {#if presetsOn && moreOpen}
    <div class="more" role="group" aria-label={t("ui.keymapMore")}>
      <button class="small" disabled={full} onclick={() => startNaming("saveAs")}>{t("ui.keymapSaveAs")}</button>
      <button class="small" disabled={!mine} onclick={() => startNaming("rename")}>{t("ui.keymapRename")}</button>
      <button class="small" disabled={!mine} onclick={onremove}>{t("ui.keymapRemove")}</button>
      <button class="small" onclick={onexportClick}>{t("ui.keymapExport")}</button>
      <button class="small" disabled={full} onclick={() => ((moreOpen = false), fileInput?.click())}>{t("ui.keymapImport")}</button>
      {#if full}<span class="muted">{t("ui.keymapFull", { count: USER_KEYMAP_LIMIT })}</span>{/if}
    </div>
  {/if}
  {#if presetsOn}
    <input
      bind:this={fileInput}
      type="file"
      accept={fileAccept(".json")}
      hidden
      onchange={(e) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        input.value = "";
        if (file) void onimportFile(file);
      }}
    />
  {/if}
  {#if naming}
    <form class="naming" onsubmit={commitName}>
      <label>
        {t("ui.keymapName")}
        <!-- svelte-ignore a11y_autofocus -->
        <input type="text" maxlength="40" required bind:value={nameText} autofocus />
      </label>
      <button class="small primary" type="submit">{t("ui.keymapNameSave")}</button>
      <button class="small" type="button" onclick={() => (naming = undefined)}>{t("ui.cancel")}</button>
    </form>
  {/if}
  <p class="muted">{t("ui.keymapHelp")}</p>
  <p class="muted">{t("ui.keymapPresetHelp")}</p>
  <!-- 브라우저 탭에서는 F1을 크롬·엣지 도움말이 먼저 받는다 (공통 UI 규격 2판 덧붙임 7-8, 실기 2026-12-19) -->
  <p class="muted">{t("ui.keymapF1Help")}</p>
  {#if settings.preset === "binote2"}<p class="muted" data-testid="keymap-v2-help">{t("ui.keymapV2Help")}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#each notices as n, i (i)}
    <p class="notice">
      {n}
      {#if i === 0 && undo}
        <button
          class="small"
          onclick={() => {
            if (undo) onchange(undo);
            clearNotes();
          }}>{t("ui.keymapUndo")}</button
        >
      {/if}
    </p>
  {/each}
  {#if clashes.length > 0}
    <p class="clash">
      <button class="small" aria-pressed={onlyConflicts} onclick={() => (onlyConflicts = !onlyConflicts)}>
        {onlyConflicts ? t("ui.keymapShowAll") : t("ui.keymapConflicts", { count: clashes.length })}
      </button>
      <span class="muted">{t("ui.keymapConflictsHelp")}</span>
    </p>
  {/if}
  <p class="muted">{t("ui.keymapScopeHelp")}</p>
  {#each groups as g (g.scope)}
    <h3>{scopeName(g.scope)}</h3>
    <table data-scope={g.scope}>
      <tbody>
        {#each g.list as c (c)}
          {@const notes = g.scope === "common" ? shadowNotes(c) : []}
          <tr class:clashing={clashOf.has(c)}>
            <th>
              {label(c)}
              {#if clashOf.has(c)}
                <span class="clash-note">{t("ui.keymapConflictWith", { other: (clashOf.get(c) ?? []).map(label).join(", ") })}</span>
              {/if}
              {#each notes as n (n)}<span class="shadow-note">{n}</span>{/each}
            </th>
            <td>
              {#each keysIn(bindings, c, g.scope) as k (k)}
                <span class="key">
                  <kbd>{keyLabel(k, mac)}</kbd>
                  <button class="x" aria-label={t("ui.remove")} onclick={() => onunbind(c, g.scope, k)}>×</button>
                </span>
              {/each}
              {#if capturing?.command === c && capturing.scope === g.scope}
                <span class="waiting">{t("ui.keyWaiting")}</span>
              {:else}
                <button class="small" onclick={() => ((capturing = { command: c, scope: g.scope }), clearNotes())}>+ {t("ui.keyAdd")}</button>
              {/if}
            </td>
          </tr>
        {/each}
        {#each g.fixed as f (f.keys)}
          <tr class="fixed">
            <th>{t(f.what as MessageKey)}</th>
            <td><kbd>{f.keys}</kbd> <span class="muted">{t("ui.keymapFixedRow")}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/each}
  {#if shownCount === 0}<p class="muted">{t("ui.keymapNoMatch")}</p>{/if}
</dialog>

<style>
  dialog {
    width: min(640px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
  }
  .spacer {
    flex: 1;
  }
  .search {
    width: min(200px, 100%);
  }
  .more,
  .naming,
  .clash {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin: 8px 0 0;
  }
  .naming label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .error {
    color: var(--danger, #c33);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    text-align: left;
    font-weight: normal;
    padding: 4px 8px 4px 0;
    white-space: nowrap;
  }
  /* 폰: 긴 이름이 키 칸을 창 밖으로 밀지 않게 두 줄로 접는다 */
  @media (max-width: 560px) {
    th {
      width: 50%;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
  h3 {
    margin: 12px 0 2px;
    font-size: var(--size-label);
    color: var(--muted);
  }
  .shadow-note {
    display: block;
    color: var(--muted);
    font-size: var(--size-label);
    white-space: normal;
  }
  .fixed th,
  .fixed kbd {
    color: var(--muted);
  }
  .fixed kbd {
    border-radius: var(--radius-check);
  }
  .clash-note {
    display: block;
    color: var(--danger, #c33);
    font-size: var(--size-label);
    white-space: normal;
  }
  td {
    padding: 4px 0;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }
  tr + tr {
    border-top: 1px solid var(--line);
  }
  .key {
    display: inline-flex;
    align-items: center;
  }
  kbd {
    font-family: "D2Coding", ui-monospace, Consolas, monospace;
    font-size: var(--size-label);
    border: 1px solid var(--line);
    border-radius: var(--radius-check) 0 0 var(--radius-check);
    padding: 1px 6px;
  }
  .clashing kbd {
    border-color: var(--danger, #c33);
  }
  .x {
    border: 1px solid var(--line);
    border-left: none;
    border-radius: 0 var(--radius-check) var(--radius-check) 0;
    padding: 1px 5px;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .waiting {
    color: var(--accent-text);
  }
</style>
