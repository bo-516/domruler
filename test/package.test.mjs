import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { mount } from '@dravenlee/domruler';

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
  await check([24,51,228]);
  await page.keyboard.up('Alt');
  await check([]);
  await page.keyboard.down('Control');
  await check([24,51,228]);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await check([]);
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
  // The overlay is replaced on repaint. Read both boxes in the same frame.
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
