import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { mount } from '@dravenlee/domruler';
import { renderBoard } from '../skills/ui-design-board/scripts/render-board.mjs';

const demo = new URL('../demo/index.html', import.meta.url);
const selector = '#dom-ruler';
const ctrl = { modifiers: ['Control'] };
let browser;

before(async () => {
  const executablePath = process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
});
after(async () => browser?.close());

async function open(t) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(4000);
  return { page, ruler: page.locator(selector) };
}

test('SSR import and legacy script path', async () => {
  mount().destroy();
  await import('@dravenlee/domruler/auto');
  assert.deepEqual(await readFile('dist/ui-ruler.js'), await readFile('ui-ruler.js'));
});

test('standalone file, multi-level inheritance, variable chain, gap and exit', async t => {
  const { page, ruler } = await open(t);
  await page.goto(demo.href);
  await page.addScriptTag({ path: 'dist/ui-ruler.js' });
  assert.equal(await ruler.count(), 1);
  await page.locator('h2').first().click(ctrl);
  await ruler.locator('.outline').waitFor();
  assert.equal(await ruler.locator('.handle').count(), 4);
  await ruler.locator('[title^="color ·"]').click();
  const active = ruler.locator('.trace.active');
  await active.waitFor();
  const text = await active.innerText();
  assert.match(text, /rgb\(32, 33, 31\)/);
  assert.match(text, /h2 .*inherit[\s\S]*figcaption .*inherit[\s\S]*figure .*inherit/);
  assert.match(text, /--title: var\(--ink\)[\s\S]*--ink: #20211f/);
  await ruler.locator('[data-tab="design"]').click();
  const prints = page.locator('.print');
  await prints.first().click(ctrl);
  await ruler.locator('[title^="border-radius · 12px"]').waitFor();
  await page.keyboard.down('Alt');
  await prints.nth(1).hover();
  await ruler.locator('.distance').getByText('24', { exact: true }).waitFor();
  await page.keyboard.up('Alt');
  await page.keyboard.press('Escape');
  assert.equal(await ruler.locator('.outline').count(), 0);
  assert(await ruler.locator('.panel').isHidden());
});

test('Control context menu, normal clicks, parent selection and CSS view', async t => {
  const { page, ruler } = await open(t);
  await page.goto(demo.href);
  const sort = page.locator('#sort');
  await sort.click({ ...ctrl, button: 'right' });
  await ruler.locator('.panel').waitFor();
  assert.equal(await page.locator('h2').first().innerText(), '山谷落日');
  await ruler.locator('.close').click();
  await sort.click();
  assert.equal(await page.locator('h2').first().innerText(), '轨迹');
  await page.locator('h2').nth(1).click(ctrl);
  await ruler.locator('.handle').first().waitFor();
  await ruler.locator('.parent').click();
  await ruler.locator('.title').getByText('figcaption').waitFor();
  await ruler.locator('[data-tab="css"]').click();
  assert.match(await ruler.locator('.css-text').innerText(), /margin: 14px 0px 0px/);
});

test('ES module, idempotent mount and cleanup of shortcut listeners', async t => {
  const { page, ruler } = await open(t);
  await page.setContent('<button id="target">Pick me</button>');
  const js = await readFile('dist/index.js', 'utf8');
  await page.evaluate(async code => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const { mount } = await import(url);
    URL.revokeObjectURL(url);
    window.ruler = mount({ position: 'bottom' });
    if (mount() !== window.ruler) throw new Error('duplicate instance');
    window.clicks = 0;
    document.querySelector('#target').onpointerdown = () => window.clicks++;
  }, js);
  assert.equal(await ruler.locator('.panel').getAttribute('data-position'), 'bottom');
  const target = page.locator('#target');
  await target.click(ctrl);
  await ruler.locator('.outline').waitFor();
  assert.equal(await page.evaluate(() => window.clicks), 0);
  await page.evaluate(() => { window.ruler.destroy(); window.ruler.destroy(); });
  await target.click(ctrl);
  assert.equal(await ruler.count(), 0);
  assert.equal(await page.evaluate(() => window.clicks), 1);
});

test('Control shows rendered size, corners and computed typography beside the hovered element', async t => {
  const {page,ruler} = await open(t);
  await page.setViewportSize({width:390,height:600});
  await page.setContent(`
    <style>
      body { margin:0; font:600 17px/23px "Test Family",sans-serif; letter-spacing:1px }
      #first { width:100px; height:32px; padding:4px; border-radius:4px 8px 12px 16px; color:rgba(32,33,31,.7) }
      #last { position:fixed; bottom:0; right:0; width:56px; height:44px; border-radius:50% }
    </style>
    <div id="first">First</div><div id="last">Last</div><p class="example-class">Example</p>
  `);
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  const tip = ruler.locator('.tooltip');
  await page.locator('#first').hover();
  assert(await tip.isHidden());
  await page.keyboard.down('Control');
  await tip.waitFor();
  assert.doesNotMatch(await tip.innerText(),/div|#first/);
  assert.deepEqual(await tip.locator('span').allTextContents(),[
    '108 × 40 px','4px 8px 12px 16px','Test Family','17px','600','23px','1px'
  ]);
  assert.equal(await tip.locator('.ink').textContent(),'#20211F 70%');
  const first = await tip.boundingBox();
  assert(first.x >= 0 && first.y > 40);
  assert.equal(await tip.evaluate(el => getComputedStyle(el).pointerEvents),'none');
  assert(await ruler.locator('.panel').isHidden());
  await page.locator('#first').evaluate(el => el.style.fontSize = '20px');
  await tip.getByText('20px',{exact:true}).waitFor();
  await page.locator('#last').hover();
  await tip.getByText('50%',{exact:true}).waitFor();
  assert.equal(await tip.locator('.radius').textContent(),'50%');
  assert.equal(await tip.locator('.ink').textContent(),'#000000');
  const last = await tip.boundingBox();
  assert(last.x + last.width <= 390 && last.y + last.height < 556);
  await page.locator('.example-class').hover();
  await tip.getByText('0px',{exact:true}).waitFor();
  assert.doesNotMatch(await tip.innerText(),/example-class/);
  await page.mouse.move(200,300);
  await tip.waitFor({state:'hidden'});
  await page.locator('#last').hover();
  await tip.waitFor();
  await page.keyboard.up('Control');
  assert(await tip.isHidden());
});

test('stationary preview refreshes after CSS transitions and animations finish', async t => {
  const {page,ruler} = await open(t);
  await page.setContent(`<!doctype html>
    <style>
      section { margin:80px; width:300px; height:100px; font-size:12px; transition:font-size 60s }
      section:hover { font-size:24px }
      @keyframes round { from { border-radius:0 } to { border-radius:16px } }
      section.round { animation:round 60s forwards }
    </style>
    <section>Text</section>
  `);
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  const section = page.locator('section');
  const tip = ruler.locator('.tooltip');
  await page.keyboard.down('Control');
  await section.hover();
  await tip.waitFor();
  const finish = () => section.evaluate(el => el.getAnimations()[0].finish());
  await finish();
  await tip.getByText('24px',{exact:true}).waitFor();
  await section.evaluate(el => el.classList.add('round'));
  await page.waitForFunction(() => document.querySelector('section').getAnimations()[0]?.currentTime > 50);
  await finish();
  await tip.getByText('16px',{exact:true}).waitFor();
  assert.equal(await ruler.locator('.preview').evaluate(el => el.style.borderRadius),'16px');
});

test('tooltip leaves all four parent-child distances visible', async t => {
  const {page,ruler} = await open(t);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setContent(`<!doctype html>
    <section style="margin:100px;width:400px;height:300px;display:grid;place-items:center">
      <span style="width:150px;height:60px">Text</span>
    </section>
  `);
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  await page.locator('section').click({...ctrl,position:{x:10,y:10}});
  await page.locator('section > span').hover();
  await page.keyboard.down('Control');
  await ruler.locator('.distance').nth(3).waitFor();
  const tip = await ruler.locator('.tooltip').boundingBox();
  assert(tip);
  for (const label of await ruler.locator('.distance').all()) {
    const box = await label.boundingBox();
    assert(box.x >= tip.x+tip.width || box.x+box.width <= tip.x ||
      box.y >= tip.y+tip.height || box.y+box.height <= tip.y, 'tooltip covers a distance');
  }
});

test('full viewport preview paints inside the viewport', async t => {
  const {page,ruler} = await open(t);
  await page.setContent('<!doctype html><style>body{margin:0}</style><section style="height:100vh"></section>');
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  await page.mouse.move(720,470);
  const edge = () => page.screenshot({clip:{x:700,y:0,width:40,height:4}});
  const before = await edge();
  await page.keyboard.down('Control');
  await ruler.locator('.preview').waitFor();
  assert(!(await edge()).equals(before), 'top edge should show the preview outline');
});

test('outline and tooltip commit the same hover together and cancel on release', async t => {
  const {page,ruler} = await open(t);
  const now = Date.now();
  await page.clock.install({time:now});
  await page.clock.pauseAt(now+1000);
  await page.setContent(`<!doctype html>
    <style>body{margin:0;display:flex;gap:10px}section{height:80px}</style>
    <section style="width:100px"></section><section style="width:200px"></section>
    <section style="width:300px"></section>
  `);
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  const tip = ruler.locator('.tooltip');
  const preview = ruler.locator('.preview');
  const widths = () => ruler.evaluate(host => {
    const root = host.shadowRoot;
    const card = root.querySelector('.tooltip');
    return [
      root.querySelector('.preview')?.getBoundingClientRect().width ?? null,
      card.hidden ? null : Number(card.querySelector('.width').textContent)
    ];
  });
  const move = async (x,ms) => {
    await page.mouse.move(x,40);
    await page.clock.runFor(ms);
  };
  await page.keyboard.down('Control');
  await move(20,32);
  assert.deepEqual(await widths(),[null,null]);
  await move(70,44);
  assert.deepEqual(await widths(),[100,100]);
  const first = await tip.elementHandle();
  const firstOutline = await preview.elementHandle();
  const position = await tip.boundingBox();
  await move(105,32);
  assert.deepEqual(await widths(),[100,100]);
  await move(160,32);
  assert.deepEqual(await widths(),[100,100]);
  await move(400,32);
  assert.deepEqual(await widths(),[100,100]);
  assert(await firstOutline.evaluate(el => el.isConnected));
  assert.deepEqual(await tip.boundingBox(),position);
  await page.clock.runFor(44);
  assert.deepEqual(await widths(),[300,300]);
  assert(await first.evaluate(el => el.isConnected));
  assert.equal(await tip.count(),1);
  await move(20,32);
  await page.keyboard.up('Control');
  assert.deepEqual(await widths(),[null,null]);
  await page.clock.runFor(120);
  assert.deepEqual(await widths(),[null,null]);
});

test('marks preserve page geometry, scroll bounds and hover at the viewport edge', async t => {
  const {page,ruler} = await open(t);
  await page.setContent(`<!doctype html>
    <style>
      body { margin:0; display:grid; grid-template-columns:2fr 1fr; height:100vh }
      section:hover { background:#eee }
    </style>
    <section id="left"></section><section id="right"></section>
  `);
  await page.evaluate(() => {
    const sections = [...document.querySelectorAll('section')];
    const root = document.documentElement;
    window.layouts = new Set();
    function sample() {
      window.layouts.add(JSON.stringify([
        root.scrollWidth,root.scrollHeight,scrollX,scrollY,
        ...sections.map(el => el.getBoundingClientRect())
      ]));
      requestAnimationFrame(sample);
    }
    sample();
  });
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  await page.mouse.move(1438,938);
  await page.keyboard.down('Control');
  const preview = ruler.locator('.preview');
  await preview.waitFor();
  const original = await preview.elementHandle();
  await page.mouse.move(1160,640,{steps:12});
  assert(await original.evaluate(el => el.isConnected));
  assert(await page.locator('#right').evaluate(el => el.matches(':hover')));
  await page.mouse.move(250,300);
  await ruler.locator('.tooltip .width').getByText('960',{exact:true}).waitFor();
  await page.mouse.click(250,300);
  await ruler.locator('.panel').waitFor();
  await page.mouse.move(1000,300);
  await ruler.locator('.peer').waitFor();
  await page.keyboard.up('Control');
  await ruler.locator('.handle').first().waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.layouts.size),1);
});

test('Control measures a stationary peer, preserves selection and follows pointer and layout changes', async t => {
  const { page, ruler } = await open(t);
  await page.setContent(`
    <style>
      body { margin:0; height:1800px }
      div { position:absolute; left:80px; top:200px; width:343px; height:58px }
      #text { left:131px; top:278px; width:64px; height:22px }
      #row { top:340px }
      #next { left:447px; top:210px; height:30px }
      #diagonal { left:455px; top:300px }
      #parent { left:64px; top:184px; width:375px; height:90px }
    </style>
    <div id="parent"></div><div id="selected"></div><div id="text"></div>
    <div id="row"></div><div id="next"></div><div id="diagonal"></div>
  `);
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  const values = ruler.locator('.distance');
  async function check(expected) {
    await page.waitForFunction(numbers => {
      const nodes = document.getElementById('dom-ruler').shadowRoot.querySelectorAll('.distance');
      return [...nodes].map(el => el.textContent).join(',') === numbers;
    }, expected.join(','));
  }
  await page.locator('#selected').click(ctrl);
  await page.locator('#text').hover();
  assert.equal(await ruler.locator('.peer').count(),0);
  assert.equal(await values.count(),0);
  await page.keyboard.down('Control');
  await check([20,51,228]);
  const tip = ruler.locator('.tooltip');
  await tip.waitFor();
  assert.doesNotMatch(await tip.innerText(),/#text/);
  assert.equal(await tip.locator('.size').innerText(),'64 × 22 px');
  assert.equal(await ruler.locator('.projection').count(),2);
  assert.equal(await ruler.locator('.title').innerText(),'div#selected');
  assert.equal(await ruler.locator('.handle').count(),0);
  await page.keyboard.up('Control');
  await check([]);
  assert.equal(await ruler.locator('.handle').count(),4);
  await page.keyboard.down('Control');
  await page.locator('#row').hover();
  await check([82]);
  await page.locator('#next').hover();
  await check([24,10,18]);
  await page.locator('#diagonal').hover();
  await check([32,42]);
  await page.mouse.move(70,220);
  await check([16,16,16,16]);
  await page.locator('#text').hover();
  await check([20,51,228]);
  await page.locator('#text').evaluate(el => el.style.top = '282px');
  await check([24,51,228]);
  await page.keyboard.down('Alt');
  await page.keyboard.up('Control');
  await tip.waitFor({state:'hidden'});
  await check([24,51,228]);
  await page.keyboard.up('Alt');
  await check([]);
  await page.keyboard.down('Control');
  await check([24,51,228]);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await check([]);
  assert(await tip.isHidden());
  await page.keyboard.up('Control');
});

test('keeping Control down after selecting measures without clicking another element', async t => {
  const {page,ruler} = await open(t);
  await page.goto(demo.href);
  const prints = page.locator('.print');
  await page.keyboard.down('Control');
  await prints.first().click();
  await prints.nth(1).hover();
  await ruler.locator('.distance').getByText('24',{exact:true}).waitFor();
  const outline = await ruler.locator('.outline').boundingBox();
  assert.equal(outline.x, (await prints.first().boundingBox()).x);
  await page.keyboard.up('Control');
  await ruler.locator('.distance').waitFor({state:'detached'});
  await ruler.locator('.handle').first().waitFor();
});

test('Control previews before click, release clears preview, selected panel stays docked', async t => {
  const {page,ruler} = await open(t);
  await page.goto(demo.href);
  const panel = ruler.locator('.panel');
  const preview = ruler.locator('.preview');
  const first = page.locator('h2').first(), second = page.locator('h2').nth(1);
  // Read both boxes in the same frame.
  const waitForPreview = index => page.waitForFunction(({selector,index}) => {
    const mark = document.querySelector(selector).shadowRoot.querySelector('.preview');
    const target = document.querySelectorAll('h2')[index];
    return mark && mark.getBoundingClientRect().x === target.getBoundingClientRect().x;
  }, {selector,index});
  assert.equal(await ruler.locator('.toggle,.dock').count(),0);
  assert(await panel.isHidden());
  await first.hover();
  assert.equal(await ruler.locator('.outline').count(),0);
  await page.keyboard.down('Control');
  await waitForPreview(0);
  assert(await panel.isHidden());
  await second.hover();
  await waitForPreview(1);
  await page.keyboard.up('Control');
  await preview.waitFor({state:'detached'});
  assert(await panel.isHidden());

  await first.click(ctrl);
  await panel.waitFor();
  const side = async position => {
    const {x,y,width,height} = await panel.boundingBox();
    const viewport = page.viewportSize();
    assert.equal(await panel.getAttribute('data-position'),position);
    assert.equal(await ruler.locator('[data-place="'+position+'"]').getAttribute('aria-pressed'),'true');
    if (position === 'bottom') {
      assert.equal(width,viewport.width);
      assert.equal(y+height,viewport.height);
      assert(height < viewport.height);
    } else {
      assert.equal(height,viewport.height);
      assert.equal(x,position === 'left' ? 0 : viewport.width-width);
    }
  };
  await side('right');
  await ruler.locator('[data-place=left]').click();
  await side('left');
  await second.click(ctrl);
  await side('left');
  await ruler.locator('[data-place=bottom]').click();
  await side('bottom');
  await page.keyboard.press('Escape');
  assert(await panel.isHidden());
  assert.equal(await ruler.locator('.marks > *').count(),0);
  await first.click(ctrl);
  await side('bottom');
  await ruler.locator('[data-place=right]').click();
  await side('right');
  await ruler.locator('.close').click();
  await first.hover();
  await page.keyboard.down('Control');
  await preview.waitFor();
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await preview.waitFor({state:'detached'});
  await page.keyboard.up('Control');
});

test('offline handoff passes the standalone board prompt and current page to desktop agents', async t => {
  const { page, ruler } = await open(t);
  await page.goto(demo.href + '?token=private#secret');
  const dialog = ruler.locator('dialog');
  const shortcut = 'Alt+Shift+KeyD';
  const prompt = (await readFile('dist/agent-prompt.txt','utf8')).trim();
  await page.locator('h2').first().click(ctrl);
  await page.keyboard.press(shortcut);
  await dialog.waitFor();
  assert.equal(await dialog.locator('textarea,input,[contenteditable]').count(),0);
  assert(await dialog.locator('.send').evaluate(el=>el.matches(':focus')));
  await dialog.locator('.preview-toggle').click();
  await dialog.locator('[data-prompt=offline]').click();
  const demoPath = fileURLToPath(demo).split(sep).join('/');
  const expected = '目标页面：' + JSON.stringify(demoPath) +
    '\n视口：1440 × 940 CSS px\n触发时的结构线索：{"buttons":2}\n\n' + prompt;
  assert.equal(await dialog.locator('pre').textContent(),expected);
  // Inspect the actual link dispatched by Enter, without launching a desktop app in CI.
  await dialog.evaluate(el => {
    el.addEventListener('click', event => {
      if (event.target.tagName === 'A') {
        event.preventDefault();
        el.dataset.sent = event.target.href;
      }
    });
  });
  for (const [name,scheme,param,folder] of [
    ['Codex','codex://new','prompt','path'], ['Claude','claude://code/new','q','folder'],
    ['Cursor','cursor://anysphere.cursor-deeplink/prompt','text']
  ]) {
    await dialog.locator('.choose').click();
    await dialog.getByRole('menuitemradio',{name}).click();
    await page.keyboard.press('Enter');
    const link = new URL(await dialog.getAttribute('data-sent'));
    assert.equal(link.href.split('?')[0],scheme);
    assert.equal(link.searchParams.get(param),expected + '\n');
    if (folder) assert.equal(link.searchParams.get(folder),posix.dirname(demoPath));
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert(await ruler.locator('.panel').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('#design').click();
  await dialog.locator('.dismiss').click();
  await page.evaluate(() => document.body.appendChild(document.createElement('input')).focus());
  await page.keyboard.press(shortcut);
  assert(await dialog.isHidden());
});

test('online handoff delegates version resolution to the agent and only sends page context to the chosen app', async t => {
  const { page, ruler } = await open(t);
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.route('https://example.test/**',route => route.fulfill({contentType:'text/html',body:'<main>Store</main>'}));
  await page.goto('https://example.test/shop?token=private#secret');
  await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{
    value: { writeText(text) { window.copied = text; } }
  }));
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  await page.keyboard.press('Alt+Shift+KeyD');
  const dialog = ruler.locator('dialog');
  const url = new URL(await dialog.locator('a').getAttribute('href'));
  assert.equal(url.searchParams.has('path'),false);
  await dialog.locator('.agent-copy').click();
  const copied = await page.evaluate(() => window.copied);
  assert.equal(copied,await dialog.locator('pre').textContent());
  assert.equal(copied+'\n',url.searchParams.get('prompt'));
  assert.match(copied,/^目标页面："https:\/\/example.test\/shop"/);
  assert.doesNotMatch(copied,/private|secret|<!doctype/i);
  const offline = (await readFile('dist/agent-prompt.txt','utf8')).trim();
  assert(copied.includes(offline.split(/\r?\n\r?\n/,1)[0]));
  assert(copied.includes('https://registry.npmjs.org/@dravenlee%2fdomruler/latest'));
  assert(copied.includes('https://cdn.jsdelivr.net/npm/@dravenlee/domruler@{V}/skills/ui-design-board/SKILL.md'));
  assert(url.href.length < 3000);
  await dialog.locator('.preview-toggle').click();
  await dialog.locator('[data-prompt=offline]').click();
  await dialog.locator('.agent-copy').click();
  assert((await page.evaluate(() => window.copied)).endsWith(offline));
  await dialog.locator('[data-prompt=online]').click();
  assert.equal(await dialog.locator('a').getAttribute('href'),url.href);
  assert.deepEqual(requests,['https://example.test/shop?token=private']);

});

test('each handoff samples the visible state before opening and omits private contents', async t => {
  const {page,ruler} = await open(t);
  const requests = [];
  page.on('request',r => requests.push(r.url()));
  await page.route('https://example.test/**',r=>r.fulfill({contentType:'text/html',body:`
    <main><article>private customer</article><article>private order</article></main>
    <input value="secret-query"><input type="password" value="secret-password">
    <dialog id="private-modal"><p role="alert" hidden>private-error</p><button>secret-action</button></dialog>
    <div aria-hidden="true"><button>hidden</button></div>
    <div role="tablist"><div role="tab">one</div><div role="tab" aria-selected="true">two</div></div>`}));
  await page.goto('https://example.test/app?secret=1#/private');
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  const modal = ruler.locator('dialog');
  async function inspect() {
    await page.keyboard.press('Alt+Shift+KeyD');
    await modal.locator('.preview-toggle').click();
    const snapshots = [];
    for (const mode of ['online','offline']) {
      await modal.locator('[data-prompt='+mode+']').click();
      const link = new URL(await modal.locator('.send').getAttribute('href'));
      const text = link.searchParams.get('prompt');
      assert.doesNotMatch(text,/secret|private/);
      snapshots.push(JSON.parse(text.match(/触发时的结构线索：(.*)/)[1]));
    }
    await modal.locator('.dismiss').click();
    assert.deepEqual(snapshots[0],snapshots[1]);
    return snapshots[0];
  }
  assert.deepEqual(await inspect(),{items:2,tab:2});
  await page.evaluate(()=>document.querySelector('dialog').showModal());
  const opened = await inspect();
  assert.equal(opened.buttons,1);
  assert.equal(opened.dialog.length,4);
  assert.equal(opened.alerts,undefined);
  await page.evaluate(()=>{
    document.querySelector('dialog').setAttribute('role','alertdialog');
    document.querySelector('[role=alert]').hidden=false;
  });
  const alert = await inspect();
  assert.equal(alert.alertDialog,1);
  assert.equal(alert.alerts,1);
  await page.evaluate(()=>{
    document.querySelector('dialog').close();
    document.querySelector('main').innerHTML='<button>secret-clear</button>';
    document.documentElement.dataset.domrulerState='no-matches';
  });
  assert.deepEqual(await inspect(),{state:'no-matches',tab:2,buttons:1});
  await page.evaluate(()=>document.documentElement.dataset.domrulerState='secret@private');
  assert.deepEqual(await inspect(),{tab:2,buttons:1});
  assert.equal(requests.length,1);
});

test('Windows file handoff preserves the drive letter and decodes the containing folder', async t => {
  const { page, ruler } = await open(t);
  await page.route('file:///**', route => route.fulfill({contentType:'text/html',body:'<main>Demo</main>'}));
  await page.goto('file:///C:/Users/Example/My%20Project/index.html');
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  await page.keyboard.press('Alt+Shift+KeyD');
  const link = new URL(await ruler.locator('.send').getAttribute('href'));
  assert.equal(link.searchParams.get('prompt').split('\n')[0],'目标页面："C:/Users/Example/My Project/index.html"');
  assert.equal(link.searchParams.get('path'),'C:/Users/Example/My Project');
});

test('handoff omits data URLs from both prompt modes and desktop links', async t => {
  const { page, ruler } = await open(t);
  await page.goto('data:text/html,' + encodeURIComponent('<input value="private-record">'));
  await page.addScriptTag({path:'dist/ui-ruler.js'});
  await page.keyboard.press('Alt+Shift+KeyD');
  const dialog = ruler.locator('dialog');
  await dialog.locator('.preview-toggle').click();
  for (const mode of ['online','offline']) {
    await dialog.locator('[data-prompt=' + mode + ']').click();
    const prompt = await dialog.locator('pre').textContent();
    assert.doesNotMatch(prompt,/private-record|data:text\/html/);
    assert.match(prompt,/视口：1440 × 940 CSS px/);
    const link = new URL(await dialog.locator('.send').getAttribute('href'));
    assert.equal(link.searchParams.get('prompt'),prompt + '\n');
    assert.equal(link.searchParams.has('path'),false);
  }
});

test('the HTML in the handoff renders independent, navigable boards without the Skill', async t => {
  const { page, ruler } = await open(t);
  await page.goto(demo.href);
  await page.keyboard.press('Alt+Shift+KeyD');
  await ruler.locator('.preview-toggle').click();
  await ruler.locator('[data-prompt=offline]').click();
  const link = new URL(await ruler.locator('.send').getAttribute('href'));
  const html = link.searchParams.get('prompt').match(/```html\n([\s\S]+?)\n```/)[1];
  await page.goto('about:blank');
  await page.setViewportSize({width:390,height:760});
  await page.setContent(html);
  const items = page.locator('.board-item');
  const ids = await items.evaluateAll(nodes => nodes.map(node => node.id));
  assert(ids.length > 1 && new Set(ids).size === ids.length);
  assert(await page.locator('[data-variant]').count() > 1);
  const audit = await readFile('skills/ui-design-board/scripts/audit-board.js','utf8');
  assert.deepEqual(await page.evaluate(audit), {
    screens:ids.length, variants:await page.locator('[data-variant]').count(), issueCount:0, issues:[]
  });
  for (const id of ids) {
    await page.locator('#board-bar select').selectOption(id);
    const board = page.locator('#' + id);
    const {x,width,height} = await board.locator('[data-screen]').boundingBox();
    assert(x >= 0 && x + width <= 390);
    await board.getByText(width + ' × ' + height,{exact:true}).waitFor();
  }
});

test('the local renderer creates inspectable screens without leaking the sample or interpreting labels', async t => {
  const { page } = await open(t);
  const audit = await readFile('skills/ui-design-board/scripts/audit-board.js','utf8');
  const css = '.phone { width:390px; height:844px } .tablet { width:980px; height:720px }';
  const small = {id:'预约',title:'<预约> & $&',note:'<img src="missing">',className:'phone',html:'<button>预约 $&</button>'};
  const large = {id:'done',title:'完成',className:'tablet',html:'<p data-variant="ok">已预约</p>'};
  const options = {title:'课程 & 预约',css,rows:[[small],[large]]};
  const html = renderBoard(options);
  assert.equal(renderBoard(options),html);
  assert.throws(()=>renderBoard({...options,rows:[[small],[small]]}),/ID/);
  assert.equal(renderBoard({...options,ruler:true}).split('src="./ui-ruler.js"').length,2);
  await page.context().setOffline(true);
  await page.setContent(html);
  assert.equal(await page.title(),options.title);
  assert.equal(await page.locator('img,script[src],.weekly').count(),0);
  assert.equal(await page.locator('.board-flow').count(),2);
  assert.equal(await page.locator('.board-label a').first().textContent(),small.title);
  assert.equal(await page.locator('.board-label small').first().textContent(),small.note);
  assert.equal(await page.locator('[data-screen] button').textContent(),'预约 $&');
  await page.locator('.board-label output').getByText('980 × 720').waitFor();
  await page.locator('.tablet').evaluate(el => { el.style.width='972.5px'; el.style.height='700.25px'; });
  await page.locator('.board-label output').getByText('972.5 × 700.3').waitFor();
  await page.locator('#board-bar select').selectOption(small.id);
  assert.equal(decodeURIComponent(await page.evaluate(()=>location.hash)),'#预约');
  assert.deepEqual(await page.evaluate(audit),{screens:2,variants:1,issueCount:0,issues:[]});
  // A link opened in a fresh tab can scroll before the first ResizeObserver callback.
  await page.setViewportSize({width:390,height:640});
  await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(html) + '#done');
  const bar = await page.locator('#board-bar').boundingBox();
  const label = await page.locator('#done .board-label').boundingBox();
  assert(label.y >= bar.height && label.y < 640);
});

test('board navigation keeps a wide screen’s origin and the directory visible in a narrow window', async t => {
  const { page } = await open(t);
  await page.setViewportSize({width:390,height:700});
  await page.goto(new URL('../skills/ui-design-board/assets/board.html',import.meta.url).href);
  const boards = page.locator('[data-screen]');
  const ids = await boards.evaluateAll(nodes => nodes.map((node,i) => {
    node.style.width = (i === 1 ? 980 : 390) + 'px';
    node.style.minHeight = '844px';
    if (i === 1) node.parentElement.querySelector('small').textContent = 'A long description. '.repeat(8);
    return node.dataset.screen;
  }));
  await page.locator('.board-label output').getByText('980 × 844').waitFor();
  const tops = await boards.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
  assert.equal(new Set(tops).size,1);
  for (const id of ids.reverse()) {
    await page.locator('#board-bar select').selectOption(id);
    const directory = await page.locator('#board-bar').boundingBox();
    const screen = await page.locator('#' + id).boundingBox();
    assert.equal(directory.y,0);
    assert(screen.y >= directory.height);
    assert(Math.abs(screen.x) < 1);
  }
});

test('board audit localizes broken references, scaling and clipping while allowing internal scrolling', async t => {
  const { page } = await open(t);
  const audit = await readFile('skills/ui-design-board/scripts/audit-board.js','utf8');
  await page.context().setOffline(true);
  await page.setContent(`
    <div id="ok" data-screen="ok" style="height:40px;overflow:auto">
      <div style="height:120px"><label for="field">Email</label><input id="field"></div>
    </div>
    <div id="review" data-screen="review" style="width:80px;overflow:hidden;transform:scale(.5)">
      <div style="width:180px"><label for="missing">Name</label><input id="field"></div>
      <span aria-describedby="detail absent" id="detail">Private user text</span>
      <a href="#nowhere">Next</a><img alt="" src="https://example.invalid/image.png">
    </div>
    <div data-screen="absent" hidden><button data-variant="pressed">Press</button></div>
    <div data-screen="review">Review again</div>`);
  const before = await page.content();
  const result = await page.evaluate(audit);
  assert.equal(await page.content(), before);
  assert.equal(result.screens,4);
  assert.equal(result.variants,1);
  assert.equal(result.issues.some(issue => issue.screen === 'ok'),false);
  assert.deepEqual(result.issues.map(issue => issue.kind).sort(), [
    'broken-aria-describedby','broken-for','broken-link','duplicate-id','duplicate-screen',
    'hidden-screen','hidden-variant','image-unavailable','missing-anchor','overflow-x',
    'remote-resource','transformed-screen'
  ]);
  assert(!JSON.stringify(result).includes('Private user text'));
  await page.setContent(`
    <section id="one" data-screen="one"><label for="a">First</label><input id="a"></section>
    <section id="two" data-screen="two"><label for="a">Second</label><input id="b"></section>`);
  assert.deepEqual((await page.evaluate(audit)).issues,[
    {kind:'cross-screen-for',screen:'two',element:'label'}
  ]);
  await page.setContent('<a href="#missing">missing</a>'.repeat(60));
  const many = await page.evaluate(audit);
  assert.equal(many.issues.length,12);
  assert.equal(many.issueCount,61);
});

test('board audit distinguishes a full-frame graphic from an independent asset', async t => {
  const { page } = await open(t);
  const audit = await readFile('skills/ui-design-board/scripts/audit-board.js','utf8');
  await page.setContent(`
    <section id="real" data-screen="real" style="width:390px;height:600px">
      <svg width="20" height="20"></svg><span>Buy</span>
    </section>
    <section id="flat" data-screen="flat" style="width:390px;height:600px">
      <canvas width="390" height="600"></canvas>
    </section>`);
  await page.addStyleTag({content:'canvas { display:block }'});
  const {issues} = await page.evaluate(audit);
  assert.deepEqual(issues,[{kind:'check-flat-media',screen:'flat',element:'#flat'}]);
});

test('design confirmation supports menu keys, preview and outside dismissal', async t => {
  const { page, ruler } = await open(t);
  await page.setViewportSize({width:360,height:590});
  await page.goto(demo.href);
  const dialog = ruler.locator('dialog'), send = dialog.locator('.send');
  const menu = dialog.getByRole('menu');
  await page.keyboard.press('Alt+Shift+KeyD');
  await dialog.locator('.choose').click();
  await menu.waitFor();
  await page.keyboard.press('Escape');
  await menu.waitFor({state:'hidden'});
  assert(await dialog.isVisible());
  assert(await send.evaluate(el=>el.matches(':focus')));
  await dialog.locator('.choose').click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await dialog.locator('.choose').innerText(),'Claude App');
  assert(await send.evaluate(el=>el.matches(':focus')));
  await dialog.locator('.preview-toggle').click();
  assert(await dialog.locator('pre').isVisible());
  assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(new URL(await send.getAttribute('href')).searchParams.get('q'),await dialog.locator('pre').textContent()+'\n');
  await page.mouse.click(4,5);
  await dialog.waitFor({state:'hidden'});
  await page.reload();
  await page.keyboard.press('Alt+Shift+KeyD');
  assert.equal(await dialog.locator('.choose').innerText(),'Claude App');
  assert(await send.evaluate(el=>el.matches(':focus')));
});
