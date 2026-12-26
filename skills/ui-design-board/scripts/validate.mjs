import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sample } from './capture.mjs';
import { createStateMap, stateTargets } from './state-map.mjs';

const audit = readFileSync(new URL('./audit-board.js',import.meta.url),'utf8');

// Run in an empty, offline tab. Neither image is added to the board or the report.
async function compareImages({before,after,channelTolerance}) {
  async function decode(data) {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,canvas.width,canvas.height);
  }
  const [a,b] = await Promise.all([decode(before),decode(after)]);
  if (a.width !== b.width || a.height !== b.height) {
    return {kind:'image-size',expected:[a.width,a.height],actual:[b.width,b.height]};
  }
  let pixels = 0, maxDelta = 0, left = a.width, top = a.height, right = 0, bottom = 0;
  for (let i=0; i<a.data.length; i+=4) {
    let d = 0;
    for (let c=0; c<4; c++) d = Math.max(d,Math.abs(a.data[i+c]-b.data[i+c]));
    maxDelta = Math.max(maxDelta,d);
    if (d <= channelTolerance) continue;
    pixels++;
    const x = (i/4)%a.width, y = Math.floor(i/4/a.width);
    left = Math.min(left,x);
    right = Math.max(right,x);
    top = Math.min(top,y);
    bottom = Math.max(bottom,y);
  }
  return pixels ? {kind:'pixel-diff',pixels,maxDelta,bounds:[left,top,right-left+1,bottom-top+1]} : null;
}

function compareLayout(expected,actual,tolerance,add) {
  for (const property of ['width','height']) {
    if (Math.abs(expected[property]-actual[property])>tolerance) {
      add({kind:'screen-size',property,expected:expected[property],actual:actual[property]});
    }
  }
  for (const {from,to,axis,px} of expected.distances) {
    const a = actual.elements[from], b = actual.elements[to];
    if (!a || !b) continue;
    const gap = b[axis]-a[axis]-a[axis === 'x' ? 'width' : 'height'];
    if (Math.abs(gap-px)>tolerance) add({kind:'gap',from,to,axis,expected:px,actual:gap});
  }
  for (const [node,metrics] of Object.entries(expected.elements)) {
    const measured = actual.elements[node];
    if (!measured) {
      add({kind:'missing-node',node});
      continue;
    }
    for (const [property,value] of Object.entries(metrics)) {
      const layout = typeof value === 'number';
      if (layout ? Math.abs(measured[property]-value)>tolerance : measured[property] !== value) {
        add({kind:layout?'geometry':'style',node,property,expected:value,actual:measured[property]});
      }
    }
  }
}

// A failed request may be a shared asset or a CSS background. Return board
// identifiers for the failed URLs, never the resources themselves.
function assetOwners(urls) {
  const uses = new Map(urls.map(url=>[url,new Set()]));
  const images = ['backgroundImage','maskImage','borderImageSource','listStyleImage','content'];
  for (const node of document.querySelectorAll('[data-screen], [data-screen] *')) {
    const screen = node.closest('[data-screen]').dataset.screen;
    for (const url of [node.currentSrc,node.src,node.poster]) uses.get(url)?.add(screen);
    for (const pseudo of [null,'::before','::after']) {
      const style = getComputedStyle(node,pseudo);
      if (pseudo && style.content==='none') continue;
      for (const property of images) {
        const value = style[property];
        if (!value?.includes('url(')) continue;
        for (const match of value.matchAll(/url\("([^"]+)"\)/g)) uses.get(match[1])?.add(screen);
      }
    }
  }
  return [...uses.values()].map(ids=>[...ids].slice(0,12));
}

// In a disposable view, verify a token actually controls the declared property.
// Checking only its current value would accept a hard-coded lookalike.
function probeBindings() {
  const defs = JSON.parse(document.getElementById('board-manifest')?.textContent || '{}').components || {};
  const broken = [];
  for (const node of document.querySelectorAll('[data-screen] [data-component]')) {
    const {component,variant} = node.dataset;
    if (!Object.hasOwn(defs,component)) continue;
    const screen = node.closest('[data-screen]').dataset.screen;
    for (const [property,token] of Object.entries(defs[component].tokens)) {
      const before = node.getAttribute('style');
      try {
        node.style.setProperty('transition','none','important');
        const style = getComputedStyle(node);
        if (!style.getPropertyValue(token).trim()) continue;
        const initial = style.getPropertyValue(property);
        const sample = ['rgb(23, 91, 163)','rgb(201, 37, 63)','37px','23px','0.37','0.51','600','400',
          'monospace','serif','dashed','solid','0 1px 4px black','block','flex','center','left','hidden','auto','none']
          .find(v=>v!==initial && CSS.supports(property,v));
        if (!sample) {
          broken.push({kind:'unverified-binding',screen,component,variant,property,token});
          continue;
        }
        node.style.setProperty(token,sample,'important');
        if (style.getPropertyValue(property)===initial) {
          broken.push({kind:'inactive-binding',screen,component,variant,property,token});
        }
      } finally {
        if (before === null) node.removeAttribute('style');
        else node.setAttribute('style',before);
      }
    }
  }
  return broken;
}

// Open a trusted local file in a fresh Playwright context. No dependency on a
// server, an installed app, a particular npm Playwright package or image codec.
export async function validateBoard(browser,file,{
  baselines = {}, selectors = {}, stateMap, tolerance = .5, channelTolerance = 2,
  deviceScaleFactor = Object.values(baselines)[0]?.deviceScaleFactor,
  colorScheme = Object.values(baselines)[0]?.colorScheme,
  viewport = {width:1440,height:1100},
} = {}) {
  const url = file instanceof URL ? file : pathToFileURL(file);
  if (url.protocol !== 'file:') throw new Error('Use a local board file');
  if (!Number.isFinite(tolerance) || tolerance<0 || !Number.isFinite(channelTolerance) ||
      channelTolerance<0 || channelTolerance>255) throw new Error('Invalid tolerance');
  const expectedMap = stateMap && createStateMap(stateMap);
  const context = await browser.newContext({offline:true,serviceWorkers:'block',viewport,deviceScaleFactor,colorScheme});
  const issues = [];
  let issueCount = 0, compared = 0, images = 0;
  function add(issue) {
    issueCount++;
    if (issues.length < 24) issues.push(issue);
  }
  try {
    const page = await context.newPage();
    const failures = new Map();
    function failed(request) {
      if (failures.has(request.url())) return;
      const url = new URL(request.url());
      const issue = {kind:'resource-load',type:request.resourceType(),
        file:url.protocol==='file:' ? basename(url.pathname).slice(0,96) : url.protocol};
      failures.set(request.url(),issue);
      add(issue);
    }
    page.on('requestfailed',failed);
    page.on('pageerror',error=>add({kind:'page-error',type:error.name}));
    await context.route(/^https?:/i,route=>route.abort());
    await page.goto(url.href,{waitUntil:'load',timeout:15000});
    await page.evaluate(async ()=>{
      const images = [...document.images];
      for (const image of images) image.loading = 'eager';
      await Promise.allSettled(images.map(image=>image.decode()));
      await document.fonts.ready;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    });
    const initial = await page.evaluate(audit);
    for (const issue of initial.issues) add(issue);
    issueCount += initial.issueCount-initial.issues.length;
    const boards = await page.locator('[data-screen]').evaluateAll(nodes=>nodes.map(n=>({
      id:n.dataset.screen,
      variants:[...n.querySelectorAll('[data-variant]')].map(v=>({
        variant:v.dataset.variant, component:v.dataset.component,
      })),
    })));
    const ids = new Set(boards.map(b=>b.id));
    let map;
    if (await page.locator('#board-manifest').count() === 1) {
      try {
        const manifest = JSON.parse(await page.locator('#board-manifest').textContent());
        if (manifest.stateMap) map = createStateMap(manifest.stateMap);
      } catch { add({kind:'invalid-state-map'}); }
    }
    if (expectedMap && JSON.stringify(expectedMap) !== JSON.stringify(map)) add({kind:'state-map-changed'});
    if (map) {
      const targets = stateTargets(map);
      for (const [from,,to] of map.edges) {
        if (!ids.has(targets.get(to))) add({kind:'missing-destination',from,to});
      }
    }

    // A component gallery can be checked one variant at a time, directly
    // against its original controls. Never compare the captions or toolbar.
    await page.addStyleTag({content:'#board-bar{visibility:hidden!important}'});
    const states = new Map(map?.states.map(s=>[s.id,s]));
    const verified = new Set();
    let scratch;
    for (const [screen,baseline] of Object.entries(baselines)) {
      const report = issue=>add({...issue,screen});
      const state = states.get(screen);
      let root = '[data-screen=' + JSON.stringify(state?.screen ?? screen) + ']';
      if (state?.variant) {
        root += ' [data-variant=' + JSON.stringify(state.variant) + ']';
        if (state.component) root += '[data-component=' + JSON.stringify(state.component) + ']';
      }
      const count = await page.locator(root).count();
      if (count !== 1 || !(await page.locator(root).isVisible())) {
        report({kind:count>1?'ambiguous-baseline-target':'missing-baseline-target'});
        continue;
      }
      let actual;
      try {
        actual = await sample(page,{
          root,
          nodes:selectors[screen] ?? baseline.nodes,
          pixels:!!baseline.png,
        });
      } catch (error) {
        report({kind:'measurement-failed',type:error.name});
        continue;
      }
      compareLayout(baseline,actual,tolerance,report);
      compared++;
      if (baseline.png) {
        scratch ??= await context.newPage();
        const delta = await scratch.evaluate(compareImages,{
          before:baseline.png.toString('base64'),after:actual.png.toString('base64'),channelTolerance,
        });
        if (delta) report(delta);
        images++;
        verified.add(screen);
      }
    }
    if (failures.size) {
      const keys = [...failures.keys()].slice(0,24);
      const owners = await page.evaluate(assetOwners,keys);
      for (const [i,screens] of owners.entries()) {
        const issue = failures.get(keys[i]);
        if (screens.length === 1) issue.screen = screens[0];
        else if (screens.length) issue.screens = screens;
      }
    }
    const unchecked = [];
    try {
      for (const issue of await page.evaluate(probeBindings)) {
        if (issue.kind==='unverified-binding') unchecked.push(issue);
        else add(issue);
      }
    } catch { add({kind:'invalid-bindings'}); }
    const pending = [];
    for (const {id,variants} of boards) {
      if (verified.has(id)) continue;
      const gallery = [...states.values()].filter(s=>s.screen===id);
      if (states.has(id) || !gallery.length || !variants.every(v=>gallery.some(s=>
        s.variant===v.variant && (!s.component || s.component===v.component)))) {
        pending.push(id);
      } else {
        for (const state of gallery) if (!verified.has(state.id)) pending.push(state.id);
      }
    }
    const partial = pending.length || images !== compared || !map || unchecked.length;
    return {status:issueCount?'failed':partial?'partial':'passed',
      screens:initial.screens,variants:initial.variants,states:map?.states.length ?? 0,
      compared,images,unverified:pending.slice(0,12),uncheckedBindings:unchecked.slice(0,12),issueCount,issues};
  } finally {
    await context.close();
  }
}
