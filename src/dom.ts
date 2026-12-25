export function parentOf(el: Element | null): Element | null {
  if (!el || el.parentElement) return el?.parentElement ?? null;
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}
export const fmt = (value: number) => String(Math.round(value * 10) / 10);
export const nameOf = (el: Element) => el.localName + (el.id ? '#' + el.id : [...el.classList].slice(0,2).map(c => '.' + c).join(''));
export const node = <T extends keyof HTMLElementTagNameMap>(tag: T, cls: string, text?: string) => {
  const el = document.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
