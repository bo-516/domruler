import { template } from './template.js';
import { createAgentDialog } from './agent.js';
import { parentOf, fmt } from './dom.js';
import { box, compare, label } from './measure.js';
import { createPanel } from './panel.js';
import { showTooltip, type Point } from './tooltip.js';
import type { RulerOptions } from './index.js';

const hoverDelay = 40;

export function install(host: HTMLDivElement, position: RulerOptions['position']) {
  // Keep overlay layout, painting and overflow independent of the inspected document.
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;display:block!important;' +
    'contain:strict!important;overflow:clip!important;z-index:2147483647!important;pointer-events:none!important';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = template;
  const lifetime = new AbortController();
  const listen = { capture: true, signal: lifetime.signal };
  const view = createPanel(root, schedule);
  const agent = createAgentDialog(root);
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const marks = find('.marks'), panel = find('.panel'), tooltip = find('.tooltip');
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
  let point: Point | null = null, previewPoint: Point | null = null;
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
  let pending: Element | null = null, displayed: Element | null = null;
  let hoverTimer = 0;
  function resetHover() {
    clearTimeout(hoverTimer);
    hoverTimer = 0;
    pending = displayed = null;
    previewPoint = null;
    tooltip.hidden = true;
  }
  // Commit one target and cursor position for both the marks and the card.
  function stableHover(el: Element | null) {
    if (displayed && displayed !== el && (!displayed.isConnected || !displayed.getClientRects().length)) {
      resetHover();
    }
    if (pending !== el) {
      clearTimeout(hoverTimer);
      pending = el;
      hoverTimer = el === displayed ? 0 : window.setTimeout(() => {
        hoverTimer = 0;
        schedule();
      },hoverDelay);
    }
    if (!hoverTimer) {
      displayed = el;
      previewPoint = point;
      if (!el) tooltip.hidden = true;
    }
    return displayed;
  }
  let markKey = '';
  function clearMarks() {
    if (!markKey) return;
    markKey = '';
    marks.replaceChildren();
  }
  function paint() {
    frame = 0;
    if (locked && (!locked.isConnected || !locked.getClientRects().length)) {
      close();
      return;
    }
    const hovered = controlHeld ? stableHover(hoveredElement()) : locked && altHeld ? hoveredElement() : null;
    const target = locked || hovered;
    const peer = locked && hovered !== locked ? hovered : null;
    watch([target,peer].filter(e => e !== null));
    if (!target) {
      clearMarks();
      return;
    }

    const rect = target.getBoundingClientRect();
    const css = getComputedStyle(target);
    const other = peer?.getBoundingClientRect();
    const peerCss = peer && getComputedStyle(peer);
    const outer = locked && !peer ? parentOf(target)?.getBoundingClientRect() : null;
    const radius = locked ? '' : css.borderRadius;
    const peerRadius = peerCss?.borderRadius;
    if (locked) view.describe(locked,rect,css);

    // Cursor motion can move the tooltip without changing any of the marks.
    const showTip = controlHeld && hovered;
    const showSize = locked && !peer && !showTip;
    const key = JSON.stringify([rect,other,outer,radius,peerRadius,!!locked,controlHeld,!!showSize,innerWidth,innerHeight]);
    if (markKey !== key) {
      markKey = key;
      const layer = document.createDocumentFragment();
      if (other) {
        box(other,controlHeld ? 'peer preview' : 'peer',layer).style.borderRadius = peerRadius ?? '';
      }
      const visible = rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
      if (visible) {
        if (other) compare(layer,rect,other);
        if (locked && !peer) {
          if (outer && rect.left > outer.left) {
            box({left:outer.left,top:rect.top+rect.height/2,width:rect.left-outer.left,height:0},'guide horizontal',layer);
          }
          if (outer && rect.top > outer.top) {
            box({left:rect.left+rect.width/2,top:outer.top,width:0,height:rect.top-outer.top},'guide vertical',layer);
          }
          for (const left of [rect.left,rect.right]) for (const top of [rect.top,rect.bottom]) {
            box({left,top,width:7,height:7},'handle',layer);
          }
          if (showSize) {
            const size = fmt(rect.width) + ' × ' + fmt(rect.height);
            const y = rect.bottom+33<innerHeight ? rect.bottom+20 : rect.top-19;
            label(layer,size,rect.left+rect.width/2,y);
          }
        }
        box(rect,locked ? 'outline' : 'outline preview',layer).style.borderRadius = radius;
      }
      marks.replaceChildren(layer);
    }
    if (showTip) {
      showTooltip(tooltip,other ?? rect,peerCss ?? css,previewPoint,panel,marks,other ? rect : undefined);
    }
  }
  function schedule() {
    if (tracking && !frame) frame = requestAnimationFrame(paint);
  }
  function onMotionEnd(event: Event) {
    // An ancestor can animate inherited styles without resizing the hovered element.
    const source = event.target;
    if (source instanceof Element && watched.some(el => source.contains(el))) schedule();
  }
  function sync() {
    if (!controlHeld) resetHover();
    if (!locked && !controlHeld) {
      tracking?.abort();
      tracking = null;
      mutations.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
      watch([]);
      clearMarks();
      return;
    }
    if (!tracking) {
      tracking = new AbortController();
      const opts = {capture:true, signal:tracking.signal};
      window.addEventListener('scroll',schedule,opts);
      window.addEventListener('resize',schedule,opts);
      for (const type of ['transitionend','transitioncancel','animationend','animationcancel']) {
        window.addEventListener(type,onMotionEnd,opts);
      }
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
    if (displayed && displayed !== el) resetHover();
    locked = el;
    view.invalidate();
    panel.hidden = false;
    sync();
  }
  function openAgent() {
    controlHeld = altHeld = false;
    sync();
    agent.open();
  }
  document.addEventListener('domruler:design', openAgent, {signal:lifetime.signal});
  function modifier(event: KeyboardEvent) {
    if (agent.dialog.open) return;
    if (event.type === 'keydown' && event.code === 'KeyD' && event.altKey && event.shiftKey &&
        !event.ctrlKey && !event.metaKey && !event.isComposing && !event.defaultPrevented) {
      const target = event.composedPath()[0];
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input,textarea,select'))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) openAgent();
      return;
    }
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
    resetHover();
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
    agent.dialog.close();
    close();
  };
}
