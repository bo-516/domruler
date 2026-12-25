import { template } from './template.js';
import { parentOf, nameOf, fmt } from './dom.js';
import { box, compare, label } from './measure.js';
import { createPanel } from './panel.js';
import type { RulerOptions } from './index.js';

export function install(host: HTMLDivElement, position: RulerOptions['position']) {
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = template;
  const lifetime = new AbortController();
  const listen = { capture: true, signal: lifetime.signal };
  const view = createPanel(root, schedule);
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const marks = find('.marks'), panel = find('.panel');
  const positions = root.querySelectorAll<HTMLButtonElement>('[data-place]');
  function place(value?: string) {
    const side = value === 'left' || value === 'bottom' ? value : 'right';
    panel.dataset.position = side;
    for (const button of positions) {
      button.setAttribute('aria-pressed', String(button.dataset.place === side));
    }
  }
  place(position);
  for (const button of positions) button.onclick = () => place(button.dataset.place);

  let locked: Element | null = null;
  let point: {x:number; y:number} | null = null;
  let controlHeld = false, altHeld = false, frame = 0;
  let tracking: AbortController | null = null;
  const observer = new ResizeObserver(schedule);
  const mutations = new MutationObserver(schedule);
  let watched: Element[] = [];
  function watch(elements: Element[]) {
    if (elements.length === watched.length && elements.every((e,i) => e === watched[i])) return;
    observer.disconnect();
    watched = elements;
    for (const el of elements) observer.observe(el);
  }

  // Keep pointer coordinates even while idle so Control can preview a stationary target.
  // No page measurement or mutation observer runs until preview or selection starts.
  function pick(x:number,y:number) {
    return candidate(document.elementFromPoint(x,y));
  }
  function candidate(el: Element | null) {
    if (!el || el === host || el === document.documentElement || el === document.body) return null;
    return el.closest('svg') || el;
  }
  function hoveredElement() {
    if (point) return pick(point.x,point.y);
    const hovered = document.querySelectorAll(':hover');
    return candidate(hovered.item(hovered.length - 1));
  }
  function paint() {
    frame = 0;
    if (locked && (!locked.isConnected || !locked.getClientRects().length)) {
      close();
      return;
    }
    const hovered = controlHeld || (locked && altHeld) ? hoveredElement() : null;
    const target = locked || hovered;
    const peer = locked && hovered !== locked ? hovered : null;
    watch([target,peer].filter(e => e !== null));
    const layer = document.createDocumentFragment();
    if (target) {
      const rect = target.getBoundingClientRect();
      const visible = rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
      if (visible) {
        if (peer) {
          const other = peer.getBoundingClientRect();
          box(other,'peer',layer).style.borderRadius = getComputedStyle(peer).borderRadius;
          compare(layer,rect,other);
        }
        if (locked && !peer) {
          const outer = parentOf(target)?.getBoundingClientRect();
          if (outer && rect.left > outer.left) {
            box({left:outer.left,top:rect.top+rect.height/2,width:rect.left-outer.left,height:0},'guide horizontal',layer);
          }
          if (outer && rect.top > outer.top) {
            box({left:rect.left+rect.width/2,top:outer.top,width:0,height:rect.top-outer.top},'guide vertical',layer);
          }
          for (const left of [rect.left,rect.right]) for (const top of [rect.top,rect.bottom]) {
            box({left,top,width:7,height:7},'handle',layer);
          }
        }
        const outline = box(rect,locked ? 'outline' : 'outline preview',layer);
        if (!locked) outline.style.borderRadius = getComputedStyle(target).borderRadius;
        if (!peer) {
          const size = fmt(rect.width) + ' × ' + fmt(rect.height);
          const name = nameOf(target);
          const text = locked ? size : (name.length > 24 ? name.slice(0,23)+'…' : name) + '  ' + size;
          const y = locked && rect.bottom+33<innerHeight ? rect.bottom+20 : rect.top-19;
          label(layer,text,rect.left+rect.width/2,!locked && y < 12 ? rect.top+16 : y);
        }
      }
      if (locked) view.describe(locked,rect,getComputedStyle(locked));
    }
    marks.replaceChildren(layer);
  }
  function schedule() {
    if (tracking && !frame) frame = requestAnimationFrame(paint);
  }
  function sync() {
    if (!locked && !controlHeld) {
      tracking?.abort();
      tracking = null;
      mutations.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
      watch([]);
      marks.replaceChildren();
      return;
    }
    if (!tracking) {
      tracking = new AbortController();
      const opts = {capture:true, signal:tracking.signal};
      window.addEventListener('scroll',schedule,opts);
      window.addEventListener('resize',schedule,opts);
      mutations.observe(document.documentElement,{subtree:true,attributes:true,childList:true,characterData:true});
    }
    schedule();
  }
  function close() {
    locked = null;
    controlHeld = altHeld = false;
    panel.hidden = true;
    sync();
    view.reset();
  }
  function select(el: Element | null) {
    if (!el) return;
    locked = el;
    view.invalidate();
    panel.hidden = false;
    sync();
  }
  function modifier(event: KeyboardEvent) {
    if (event.repeat) return;
    if (event.key === 'Escape' && event.type === 'keydown' && tracking) {
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'Control') controlHeld = event.type === 'keydown';
    else if (event.key === 'Alt') altHeld = event.type === 'keydown';
    else return;
    sync();
  }
  window.addEventListener('keydown',modifier,listen);
  window.addEventListener('keyup',modifier,listen);
  window.addEventListener('pointermove',event => {
    if (event.pointerType === 'touch') return;
    point = {x:event.clientX,y:event.clientY};
    if (controlHeld || (locked && altHeld)) schedule();
  },listen);
  document.documentElement.addEventListener('pointerleave',() => {
    point = null;
    schedule();
  },{signal:lifetime.signal});

  // A macOS Control-click can emit button 2 or contextmenu without a click.
  let gesture: {el:Element;x:number;y:number;at:number;selected:boolean} | null = null;
  window.addEventListener('blur', () => {
    controlHeld = altHeld = false;
    gesture = point = null;
    sync();
  },listen);
  function intercept(event: MouseEvent) {
    const type = event.type;
    if (type === 'pointerdown') gesture = null;
    if (event.target === host) return;
    const shortcut = (event.ctrlKey || controlHeld) && !event.metaKey && (event.button === 0 || event.button === 2);
    const continuation = gesture && performance.now() - gesture.at < 1500 &&
      Math.abs(event.clientX-gesture.x)<8 && Math.abs(event.clientY-gesture.y)<8;
    if (!shortcut && !continuation) return;
    const el = continuation && gesture ? gesture.el : pick(event.clientX,event.clientY);
    if (!el) return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
    if (!continuation) {
      point = {x:event.clientX,y:event.clientY};
      gesture = {el,...point,at:performance.now(),selected:false};
    }
    // Wait for release so a panel opening over the target cannot steal the same click.
    const released = ['pointerup','mouseup','click','auxclick'].includes(type);
    if (gesture && !gesture.selected && (released || (type === 'contextmenu' && !continuation))) {
      gesture.selected = true;
      select(el);
    }
    if (type === 'click' || type === 'auxclick') gesture = null;
  }
  for (const type of ['pointerdown','pointerup','mousedown','mouseup','click','auxclick','dblclick','contextmenu'] as const) {
    window.addEventListener(type,intercept,{...listen,passive:false});
  }
  find('.close').onclick = close;
  find('.parent').onclick = () => select(view.parent());
  return () => {
    lifetime.abort();
    close();
  };
}
