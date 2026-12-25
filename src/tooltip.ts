import { colorParts, fmt, primaryFont } from './dom.js';

export type Point = { x: number; y: number };

export function showTooltip(
  tip: HTMLElement, rect: DOMRect, css: CSSStyleDeclaration,
  point: Point | null, panel: HTMLElement, marks: HTMLElement, selection?: DOMRect
) {
  function set(selector: string, value: string) {
    const field = tip.querySelector(selector)!;
    if (field.textContent !== value) field.textContent = value;
  }
  set('.width',fmt(rect.width));
  set('.height',fmt(rect.height));
  set('.radius',css.borderRadius);
  set('.family',primaryFont(css));
  const {hex,opacity} = colorParts(css.color);
  set('.ink b',opacity && opacity !== '100%' ? hex + ' ' + opacity : hex);
  tip.querySelector<HTMLElement>('.ink i')!.style.backgroundColor = css.color;
  set('.font-size',css.fontSize);
  set('.weight',css.fontWeight);
  set('.line-height',css.lineHeight);
  set('.spacing',css.letterSpacing);

  // Only animate moves between visible positions, never from the origin on first show.
  tip.classList.toggle('moving',!tip.hidden);
  tip.hidden = false;
  const {width,height} = tip.getBoundingClientRect();
  const gap = 12, margin = 8;
  let left = margin, right = innerWidth - margin, bottom = innerHeight - margin;
  if (!panel.hidden) {
    const dock = panel.getBoundingClientRect();
    if (dock.right + margin + width <= right) left = dock.right + margin;
    else if (dock.left - margin - width >= left) right = dock.left - margin;
    else if (dock.top - margin - height >= margin) bottom = dock.top - margin;
  }
  const clampX = (x: number) => Math.max(left,Math.min(x,right-width));
  const clampY = (y: number) => Math.max(margin,Math.min(y,bottom-height));
  const x = clampX(rect.left + (rect.width-width)/2);
  const y = clampY(rect.top + (rect.height-height)/2);

  // Stay on one edge for small targets. Avoid placing the card between measured elements.
  const sides = [
    {x, y:rect.bottom+gap, clear:!selection || selection.top < rect.bottom},
    {x, y:rect.top-gap-height, clear:!selection || selection.bottom > rect.top},
    {x:rect.right+gap, y, clear:!selection || selection.left < rect.right},
    {x:rect.left-gap-width, y, clear:!selection || selection.right > rect.left},
  ];
  // Follow the cursor when the element fills the viewport or its edges are far away.
  const cursor = point ?? {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  const candidates: Point[] = sides.filter(p => p.clear && p.x >= left && p.x+width <= right &&
    p.y >= margin && p.y+height <= bottom &&
    Math.abs(p.x+width/2-cursor.x) <= 2*width && Math.abs(p.y+height/2-cursor.y) <= 2*height
  );
  candidates.push({
    x:clampX(cursor.x+gap+width <= right ? cursor.x+gap : cursor.x-gap-width),
    y:clampY(cursor.y+gap+height <= bottom ? cursor.y+gap : cursor.y-gap-height),
  });

  const labels = selection ? Array.from(marks.querySelectorAll('.distance'),el => el.getBoundingClientRect()) : [];
  const clear = (p: Point) => labels.every(r => p.x+width <= r.left || p.x >= r.right ||
    p.y+height <= r.top || p.y >= r.bottom);
  let pos = candidates.find(clear);
  if (!pos) {
    // Nested boxes can have labels on all four sides. Try the nearest free
    // position along their edges (at most four labels).
    const preferred = candidates[0];
    const xs = [preferred.x], ys = [preferred.y];
    for (const r of labels) {
      xs.push(clampX(r.left-gap-width),clampX(r.right+gap));
      ys.push(clampY(r.top-gap-height),clampY(r.bottom+gap));
    }
    const distance = (p: Point) => Math.hypot(p.x-preferred.x,p.y-preferred.y);
    pos = xs.flatMap(x => ys.map(y => ({x,y})))
      .filter(clear).sort((a,b) => distance(a)-distance(b))[0] ?? preferred;
  }
  tip.style.transform = 'translate(' + pos.x + 'px,' + pos.y + 'px)';
}
