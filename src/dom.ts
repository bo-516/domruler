export function parentOf(el: Element | null): Element | null {
  if (!el || el.parentElement) return el?.parentElement ?? null;
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}
export const fmt = (value: number) => String(Math.round(value * 10) / 10);
export function colorParts(value: string) {
  const m = value.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
  if (!m) return {hex:value, opacity:''};
  const hex = '#' + m.slice(1,4).map(c => Number(c).toString(16).padStart(2,'0')).join('').toUpperCase();
  return {hex, opacity:fmt(Number(m[4] ?? 1)*100)+'%'};
}
export const primaryFont = (css: CSSStyleDeclaration) => css.fontFamily.split(',')[0].replace(/["']/g,'');
export const nameOf = (el: Element) => el.localName + (el.id ? '#' + el.id : [...el.classList].slice(0,2).map(c => '.' + c).join(''));
export const node = <T extends keyof HTMLElementTagNameMap>(tag: T, cls: string, text?: string) => {
  const el = document.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
