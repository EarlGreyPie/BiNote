/**
 * 미는 손잡이(input type="range")의 채운 길이(--range-fill)를 값에 맞춘다 (controls.css가 읽는다).
 * 손으로 밀 때(input)뿐 아니라 화면 코드가 value를 바꿀 때(되돌리기 등)도 따라가도록 그 칸의 value 쓰기를 감싼다.
 * 칸에 ui-range를 붙여 규격 모양(controls.css)을 입힌다.
 * Svelte: <input type="range" use:rangeFill ... />
 */
export function rangeFill(node: HTMLInputElement): { destroy(): void } {
  node.classList.add("ui-range");
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const update = () => {
    const min = Number(node.min || 0);
    const max = Number(node.max || 100);
    const value = Number(proto?.get?.call(node) ?? node.value);
    node.style.setProperty("--range-fill", `${fillPercent(value, min, max)}%`);
  };
  if (proto?.get && proto.set) {
    const { get, set } = proto;
    Object.defineProperty(node, "value", {
      configurable: true,
      get() {
        return get.call(node);
      },
      set(v: string) {
        set.call(node, v);
        update();
      },
    });
  }
  const observer = typeof MutationObserver === "undefined" ? undefined : new MutationObserver(update);
  observer?.observe(node, { attributes: true, attributeFilter: ["min", "max", "value", "step"] });
  node.addEventListener("input", update);
  update();
  return {
    destroy() {
      node.removeEventListener("input", update);
      observer?.disconnect();
      delete (node as unknown as Record<string, unknown>).value;
    },
  };
}

/** 값이 min-max 사이 어디쯤인지 (0-100, 벗어나면 끝에 붙인다) */
export function fillPercent(value: number, min: number, max: number): number {
  if (!(max > min) || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
}
