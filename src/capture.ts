// Only collect structural hints at the moment the user opens the handoff.
// Page copy, control values, selectors, screenshots and navigation history stay local.
export function captureContext() {
  const result: Record<string, string | number | number[]> = {};
  const key = document.documentElement.getAttribute('data-domruler-state');
  if (key && /^[a-z][a-z0-9_-]{0,39}$/i.test(key)) result.state = key;

  function visible(node: Element) {
    const r = node.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
    if (node.closest('[aria-hidden="true"]')) return false;
    return node.checkVisibility?.({ opacityProperty:true, visibilityProperty:true }) ??
      getComputedStyle(node).visibility === 'visible';
  }

  const layers = document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]');
  const dialogs = Array.from(layers).filter(visible);
  const dialog = dialogs.find(node => node.contains(document.activeElement)) ?? dialogs.at(-1);
  if (dialog) {
    const { x, y, width, height } = dialog.getBoundingClientRect();
    result.dialog = [x, y, width, height].map(Math.round);
    if (dialog.matches('[role=alertdialog]')) result.alertDialog = 1;
  }
  const root = dialog ?? document;
  const selectors = {
    alerts:'[role=alert],[aria-invalid=true]',
    busy:'[aria-busy=true],[role=progressbar],progress',
    expanded:'[aria-expanded=true],details[open]',
    buttons:'button,[role=button]',
    items:'article,[role=listitem],main li,tbody tr',
  };
  for (const [name, selector] of Object.entries(selectors)) {
    const matches = root.querySelectorAll(selector);
    let count = 0;
    // Bound layout reads on long lists. These counts are clues, not a full inventory.
    for (let i = 0; i < Math.min(matches.length, 128); i++) {
      if (visible(matches[i])) count++;
    }
    if (count) result[name] = count;
  }
  const tab = Array.from(root.querySelectorAll('[role=tab][aria-selected=true]')).find(visible);
  if (tab) {
    const group = tab.closest('[role=tablist]') ?? root;
    result.tab = Array.from(group.querySelectorAll('[role=tab]')).indexOf(tab) + 1;
  }
  if (scrollX || scrollY) result.scroll = [Math.round(scrollX),Math.round(scrollY)];
  return JSON.stringify(result);
}
