// Evaluate in a trusted, rendered board after fonts and images have settled.
// Report possible defects only. Never change the page or return product text.
(() => {
  const screens = document.querySelectorAll('[data-screen]');
  const variants = document.querySelectorAll('[data-variant]');
  const issues = [];
  let issueCount = 0;
  const visible = node => node.getClientRects().length &&
    (node.checkVisibility?.({opacityProperty:true, visibilityProperty:true}) ?? getComputedStyle(node).visibility === 'visible');

  function flag(kind, node, target) {
    issueCount++;
    if (issues.length === 12) return;
    const screen = node?.closest('[data-screen]')?.dataset.screen;
    const element = node?.id ? '#' + node.id : node?.localName;
    const issue = { kind, screen: screen?.slice(0, 64), element: element?.slice(0, 64) };
    if (target) issue.target = String(target).slice(0,64);
    issues.push(issue);
  }

  if (!screens.length) flag('no-screens', document.body);
  const names = new Set();
  for (const screen of screens) {
    const name = screen.dataset.screen;
    if (!name || name.trim() !== name) flag('invalid-screen-name', screen);
    else if (names.has(name)) flag('duplicate-screen', screen);
    else if (!document.getElementById(name)?.contains(screen)) flag('missing-anchor', screen);
    names.add(name);

    const box = screen.getBoundingClientRect();
    if (!box.width || !box.height || !visible(screen)) {
      flag('hidden-screen', screen);
      continue;
    }
    const style = getComputedStyle(screen);
    const media = 'img,svg,canvas,iframe,video,object,embed';
    const flat = screen.matches(media) || [...screen.querySelectorAll(media)].some(node => {
      const rect = node.getBoundingClientRect();
      return rect.width >= box.width - 1 && rect.height >= box.height - 1;
    });
    if (flat || (!screen.innerText?.trim() && style.backgroundImage.includes('url('))) {
      flag('check-flat-media', screen);
    } else if (!screen.childElementCount && !screen.textContent.trim()) flag('empty-screen', screen);
    if (Math.abs(box.width - screen.offsetWidth) > 1 || Math.abs(box.height - screen.offsetHeight) > 1) {
      flag('transformed-screen', screen);
    }
    if (screen.scrollWidth > screen.clientWidth + 1 && !['auto','scroll'].includes(style.overflowX)) flag('overflow-x', screen);
    if (screen.scrollHeight > screen.clientHeight + 1 && !['auto','scroll'].includes(style.overflowY)) flag('overflow-y', screen);
    // A clipped child may not contribute to its parent's scroll size.
    for (const node of screen.querySelectorAll('*')) {
      if (!node.clientWidth || !node.clientHeight || node.matches('input,textarea,select,[data-allow-clip]')) continue;
      const x = node.scrollWidth > node.clientWidth + 1, y = node.scrollHeight > node.clientHeight + 1;
      if ((!x && !y) || !visible(node) || !node.textContent.trim()) continue;
      const s = getComputedStyle(node);
      if (s.textOverflow === 'ellipsis' || Number.parseInt(s.webkitLineClamp,10) > 0) continue;
      if ((x && ['hidden','clip'].includes(s.overflowX)) || (y && ['hidden','clip'].includes(s.overflowY))) {
        flag('clipped-text',node);
      }
    }
  }
  for (const node of variants) {
    if (!node.dataset.variant.trim()) flag('unnamed-variant', node);
    if (!visible(node)) flag('hidden-variant', node);
  }

  // Read the inventory emitted before rendering. Never infer business states
  // from captions, which may be translated or edited by hand.
  const manifest = document.getElementById('board-manifest');
  if (manifest) {
    try {
      const { screens:expected, stateMap, components } = JSON.parse(manifest.textContent);
      const boards = new Map([...screens].map(node=>[node.dataset.screen,node]));
      for (const id of expected) {
        if (!boards.has(id)) flag('missing-screen',manifest,id);
      }
      if (stateMap) {
        const states = new Map(stateMap.states.map(s=>[s.id,s]));
        function destination(id) {
          const state = states.get(states.get(id)?.merge ?? id);
          return state?.screen ?? state?.id;
        }
        for (const [from,,to] of stateMap.edges) {
          if (!states.has(from) || !states.has(to)) {
            flag('broken-transition',manifest,from+' → '+to);
            continue;
          }
          const source = destination(from), target = destination(to);
          if (source === target || !boards.has(source) || !boards.has(target)) continue;
          const links = document.getElementById(source)?.querySelectorAll('.board-links a') ?? [];
          if (![...links].some(link=>link.getAttribute('href') === '#'+encodeURIComponent(target))) {
            flag('missing-transition-link',boards.get(source),target);
          }
        }
        for (const state of states.values()) {
          if (state.merge) {
            if (!states.has(state.merge)) flag('broken-merge',manifest,state.id);
            continue;
          }
          const screen = boards.get(state.screen ?? state.id);
          if (!screen) {
            flag('missing-state',manifest,state.id);
          } else if (state.variant && ![...screen.querySelectorAll('[data-variant]')].some(node=>
            node.dataset.variant === state.variant && (!state.component || node.dataset.component === state.component))) {
            flag('missing-variant',screen,state.id);
          }
        }
      }
      for (const node of document.querySelectorAll('[data-screen] [data-component]')) {
        const name = node.dataset.component;
        if (!Object.hasOwn(components,name)) continue;
        const def = components[name];
        if (!def.variants.includes(node.dataset.variant)) flag('unknown-variant',node,name);
        const style = getComputedStyle(node);
        for (const token of Object.values(def.tokens)) {
          if (!style.getPropertyValue(token).trim()) flag('missing-token',node,token);
        }
      }
    } catch { flag('invalid-manifest',manifest); }
  }

  for (const node of document.querySelectorAll('[id]')) {
    if (node.id && document.getElementById(node.id) !== node) flag('duplicate-id', node);
  }
  for (const attr of ['for','aria-labelledby','aria-describedby','aria-controls','aria-errormessage','list']) {
    for (const node of document.querySelectorAll('[' + attr + ']')) {
      const targets = node.getAttribute(attr).trim().split(/\s+/).map(id => document.getElementById(id));
      const owner = node.closest('[data-screen]');
      if (targets.includes(null)) flag('broken-' + attr, node);
      else if (owner && targets.some(target => target.closest('[data-screen]') && !owner.contains(target))) {
        flag('cross-screen-' + attr, node);
      }
    }
  }
  for (const node of document.querySelectorAll('[href^="#"]')) {
    const hash = node.getAttribute('href').slice(1);
    if (!hash) continue;
    let id = hash;
    try { id = decodeURIComponent(hash); } catch { /* Literal percent in an ID. */ }
    if (!document.getElementById(id)) flag('broken-link', node);
  }
  for (const node of document.images) {
    if (!node.complete || !node.naturalWidth) flag('image-unavailable', node);
  }
  for (const node of document.querySelectorAll('[src],link[rel~="stylesheet"][href],image[href],use[href]')) {
    const url = node.getAttribute('src') ?? node.getAttribute('href');
    if (/^(?:https?:)?\/\//i.test(url.trim())) flag('remote-resource', node);
  }
  return { screens: screens.length, variants: variants.length, issueCount, issues };
})()
