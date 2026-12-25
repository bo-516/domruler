import { install } from './inspector.js';

export interface RulerOptions {
  /** Initial panel placement. Defaults to right. */
  position?: 'right' | 'left' | 'bottom';
}

export interface Ruler {
  /** Remove the overlay, observers and gesture listeners. Safe to call repeatedly. */
  destroy(): void;
}

const instance = Symbol.for('html2design.ruler');
type RulerHost = HTMLDivElement & { [instance]?: Ruler };

/** Mount one inspector per document. Import is safe during SSR. */
export function mount(options: RulerOptions = {}): Ruler {
  if (typeof document === 'undefined') return { destroy() {} };
  const id = 'html2design-ruler';
  const current = document.getElementById(id) as RulerHost | null;
  if (current?.[instance]) return current[instance];
  if (current) throw new Error('html2design: #' + id + ' is already in use');
  const host: RulerHost = document.createElement('div');
  host.id = id;
  const dispose = install(host, options.position);
  const api: Ruler = {
    destroy() {
      if (!host[instance]) return;
      delete host[instance];
      dispose();
      host.remove();
    }
  };
  host[instance] = api;
  document.documentElement.append(host);
  return api;
}
