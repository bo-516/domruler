import { mount } from './index.js';

if (typeof document !== 'undefined') {
  const script = document.currentScript;
  const side = script instanceof HTMLScriptElement ? script.dataset.position : undefined;
  mount({ position: side === 'left' || side === 'bottom' ? side : 'right' });
}
