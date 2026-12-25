import { fmt } from './dom.js';

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
const px = (n: number) => n + 'px';
export const box = (rect: Rect, name: string, parent: DocumentFragment) => {
  const node = document.createElement('div');
  node.className = name;
  Object.assign(node.style, {left:px(rect.left), top:px(rect.top), width:px(rect.width), height:px(rect.height)});
  parent.append(node);
  return node;
};
export function label(parent: DocumentFragment, text: string, x: number, y: number, distance = false) {
  const node = document.createElement('div');
  node.className = distance ? 'tag distance' : 'tag';
  node.textContent = text;
  const width = text.length * 7.25 + (distance ? 8 : 12);
  node.style.left = px(Math.max(4, Math.min(x - width / 2, innerWidth - width - 5)));
  node.style.top = px(Math.max(4, Math.min(y - 11, innerHeight - 26)));
  parent.append(node);
}
// Use CSS pixels and the visible border boxes. The values do not depend on how
// the page created the spacing (margin, flex, grid, or absolute positioning).
function guide(parent: DocumentFragment, vertical: boolean, a: number, b: number, at: number) {
  const start = Math.min(a,b), length = Math.abs(a-b);
  if (length < 0.05) return;
  const rect = vertical ? {left:at,top:start,width:0,height:length} : {left:start,top:at,width:length,height:0};
  box(rect, vertical ? 'projection y' : 'projection', parent);
}

function line(parent: DocumentFragment, vertical: boolean, a: number, b: number, at: number, side = 0) {
  const start = Math.min(a,b), length = Math.abs(a-b);
  if (length < 0.05) return;
  const rect = vertical ? {left:at,top:start,width:1,height:length} : {left:start,top:at,width:length,height:1};
  box(rect, vertical ? 'measure y' : 'measure', parent);
  const mid = start + length/2;
  const text = fmt(length);
  const halfWidth = 5 + text.length * 3.65;
  // Center a value on a long segment. Short gaps need the label beside the line.
  const shift = vertical ? halfWidth+7 : 16;
  const offset = side || (length < (vertical ? 32 : 2*halfWidth+10) ? (vertical ? 1 : -1) : 0);
  label(parent,text,vertical ? at + offset*shift : mid,vertical ? mid : at + offset*shift,true);
}

// Once the boxes separate on one axis, show the main gap plus differences
// between matching edges on the other axis. Swap x/y for side-by-side boxes.
function separated(parent: DocumentFragment, a: DOMRect, b: DOMRect, vertical: boolean) {
  const [start,end,min,max] = vertical
    ? ['top','bottom','left','right'] as const
    : ['left','right','top','bottom'] as const;
  const direction = b[start] >= a[end] ? 1 : -1;
  const from = direction > 0 ? a[end] : a[start];
  const to = direction > 0 ? b[start] : b[end];
  const low = Math.max(a[min],b[min]), high = Math.min(a[max],b[max]);
  line(parent,vertical,from,to,(low+high)/2);
  for (const edge of [min,max]) {
    if (Math.abs(a[edge]-b[edge]) < 0.05) continue;
    const aOutside = edge === min ? a[min] < b[min] : a[max] > b[max];
    const baseline = aOutside ? to : from;
    guide(parent,vertical,from,to,aOutside ? a[edge] : b[edge]);
    line(parent,!vertical,a[edge],b[edge],baseline,aOutside ? direction : -direction);
  }
}

export function compare(parent: DocumentFragment, a: DOMRect, b: DOMRect) {
  const left = Math.max(a.left,b.left), right = Math.min(a.right,b.right);
  const top = Math.max(a.top,b.top), bottom = Math.min(a.bottom,b.bottom);
  const x = (left + right) / 2, y = (top + bottom) / 2;
  if (left > right && top > bottom) {
    // Diagonally separated: align the two nearest corners with an L-shaped ruler.
    const ax = a.right < b.left ? a.right : a.left;
    const bx = a.right < b.left ? b.left : b.right;
    const ay = a.bottom < b.top ? a.bottom : a.top;
    const by = a.bottom < b.top ? b.top : b.bottom;
    guide(parent,true,ay,by,ax);
    guide(parent,false,ax,bx,by);
    line(parent,false,ax,bx,ay,Math.sign(ay-by));
    line(parent,true,ay,by,bx,Math.sign(bx-ax));
    return;
  }
  if (top >= bottom) return separated(parent,a,b,true);
  if (left >= right) return separated(parent,a,b,false);
  // A parent and child (or overlapping boxes) share both projections.
  line(parent,false,Math.min(a.left,b.left),left,y);
  line(parent,false,right,Math.max(a.right,b.right),y);
  line(parent,true,Math.min(a.top,b.top),top,x);
  line(parent,true,bottom,Math.max(a.bottom,b.bottom),x);
}
