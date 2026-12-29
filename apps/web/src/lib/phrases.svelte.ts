import { loadPhrases, NO_PHRASES, storePhrases, type PhraseStore } from "./phrases";

/** 화면이 함께 보는 악구 보관함. 바꿀 때마다 저장 칸을 다시 읽어, 다른 탭에서 담은 악구를 덮지 않는다 */
class PhraseShelf {
  store = $state.raw<PhraseStore>(NO_PHRASES);
  reload(): void {
    this.store = loadPhrases();
  }
  /** 저장한 목록에 change를 적용해 적는다. 적지 못하면 아무것도 바꾸지 않고 false */
  change(change: (now: PhraseStore) => PhraseStore): boolean {
    const now = loadPhrases();
    const next = change(now);
    if (next !== now && !storePhrases(next)) return false;
    this.store = next;
    return true;
  }
}
export const phraseShelf = new PhraseShelf();
