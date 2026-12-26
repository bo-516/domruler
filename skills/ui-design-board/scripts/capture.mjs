// Accept an existing Playwright Page. The caller controls state transitions.
// Screenshots stay in this process and are excluded from JSON serialization.
export async function capture(page, options = {}) {
  const snapshot = await sample(page,options);
  if (options.nodes) {
    const missing = Object.keys(options.nodes).filter(key=>!Object.hasOwn(snapshot.elements,key));
    if (missing.length) throw new Error('Missing or hidden reference nodes: ' + missing.join(', '));
    snapshot.nodes = options.nodes;
  }
  if (snapshot.distances.some(g=>g.px === null)) throw new Error('Unknown reference node in gap');
  return snapshot;
}

// Comparing against an existing reference must also work if a node vanished.
export async function sample(page, {root, nodes, gaps = [], pixels = true} = {}) {
  const element = page.locator(root ?? 'html');
  await element.waitFor({state:root?'visible':'attached',timeout:5000});
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });

  const snapshot = await element.evaluate((scope,{viewport,nodes,gaps})=>{
    const base = viewport ? {x:0,y:0,width:innerWidth,height:innerHeight} : scope.getBoundingClientRect();
    const rect = node=>node.getBoundingClientRect();
    function visible(node) {
      if (!node || !node.getClientRects().length) return false;
      if (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
      const box = rect(node);
      return box.width && box.height && getComputedStyle(node).visibility === 'visible' &&
        box.right > base.x && box.bottom > base.y && box.left < base.x+base.width && box.top < base.y+base.height;
    }
    const selected = new Map();
    if (nodes) {
      for (const [name,selector] of Object.entries(nodes)) {
        const node = selector === ':scope' ? scope : scope.querySelector(selector);
        if (visible(node)) selected.set(name,node);
      }
    } else {
      // Match by visible ordinal within each element type, not volatile DOM IDs.
      const counts = new Map();
      for (const node of scope.querySelectorAll('h1,h2,h3,article,button,label,input,select,textarea,img,[role=alert],[role=button],[role=tab]')) {
        if (!visible(node)) continue;
        const tag = node.localName;
        const ordinal = (counts.get(tag) || 0) + 1;
        counts.set(tag,ordinal);
        selected.set(tag+'['+ordinal+']',node);
        if (selected.size === 40) break;
      }
      const names = new Map([...selected].map(([key,node])=>[node,key]));
      for (const [key,node] of selected) {
        const other = node.nextElementSibling;
        if (names.has(other) && node.localName === other.localName) {
          gaps.push([key,names.get(other),rect(other).top >= rect(node).bottom ? 'y':'x']);
        }
      }
    }
    const properties = ['font-family','font-size','font-weight','line-height','letter-spacing','color',
      'background-color','border-radius','border-width','border-color','border-style','box-shadow',
      'padding','text-align','opacity'];
    const elements = Object.create(null);
    for (const [key,node] of selected) {
      const {x,y,width,height} = rect(node);
      const computed = getComputedStyle(node);
      const metrics = elements[key] = {x:x-base.x,y:y-base.y,width,height};
      for (const property of properties) metrics[property] = computed.getPropertyValue(property);
    }
    const distances = gaps.map(([from,to,axis='y'])=>{
      const a = elements[from], b = elements[to];
      if (!['x','y'].includes(axis)) throw new Error('Gap axis must be x or y');
      return {from,to,axis,px: a && b ? b[axis]-a[axis]-a[axis === 'x' ? 'width' : 'height'] : null};
    });
    const colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return {width:base.width,height:base.height,deviceScaleFactor:devicePixelRatio,colorScheme,elements,distances};
  },{viewport:!root,nodes,gaps});

  if (pixels) {
    const options = {scale:'css',animations:'disabled',caret:'hide',timeout:7000,
      style:'#dom-ruler{visibility:hidden!important}'};
    const png = root ? await element.screenshot(options) : await page.screenshot(options);
    Object.defineProperty(snapshot,'png',{value:png});
  }
  return snapshot;
}
