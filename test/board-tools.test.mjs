import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import {
  capture, createStateMap, editScreen, readScreen, renderBoard, saveBoard, validateBoard,
} from '@dravenlee/domruler/board';

let browser, folder;
before(async () => {
  folder = await mkdtemp(join(tmpdir(),'domruler-tools-'));
  const executablePath = process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel:'chrome' });
});
after(async () => {
  await browser?.close();
  if (folder) await rm(folder,{recursive:true,force:true});
});

const viewport = {width:390,height:400};
async function open(t, options = {}) {
  const page = await browser.newPage({offline:true,viewport,...options});
  page.setDefaultTimeout(3000);
  t.after(()=>page.close());
  return page;
}
const css = `
.phone { width:390px;height:400px;background:white;color:#222;font:16px/20px sans-serif;padding:18px;box-sizing:border-box }
.phone h1 { margin:0 0 20px;font:600 24px/30px sans-serif }
.phone article { display:block;padding:10px;border:1px solid #abc;border-radius:8px }
.phone article+article { margin-top:14px }`;
const item = (id,html) => ({id,title:id,className:'phone',html});
const list = item('list','<h1>Appointments</h1><article>A</article><article>B</article>');
const confirm = item('confirm','<h1>Confirm</h1><button>Cancel</button>');
const retry = item('重试','<h1>Try again</h1><button>Retry</button>');
const board = (rows,stateMap,options = {})=>renderBoard({title:'Demo',css,rows,stateMap,...options});
const kinds = result => result.issues.map(i=>i.kind);

test('state decisions preserve branches, cycles and aliases and reject unreachable or ambiguous data', () => {
  const map = createStateMap({
    states:['list','confirm',{id:'retry',evidence:'observed'},
      {id:'clear',merge:'list',reason:'Same controls'},{id:'focus',screen:'fields',variant:'focus'}],
    edges:[['list','cancel','confirm'],['confirm','fail','retry'],['retry','back','clear'],
      ['confirm','dismiss','list'],['list','select','focus']],
  });
  assert.deepEqual(createStateMap(map),map);
  assert.deepEqual(map.start,['list']);
  assert.deepEqual(createStateMap({states:['a','b'],start:['a','b']}).start,['a','b']);
  assert.throws(()=>createStateMap({states:['list','list']}),/duplicate/);
  assert.throws(()=>createStateMap({states:['list'],edges:[['list','close','typo']]}),/Unknown/);
  assert.throws(()=>createStateMap({states:['list'],edges:[['list',' ','list']]}),/transition/);
  assert.throws(()=>createStateMap({states:['list',{id:'b',merge:'list'}]}),/reason/);
  assert.throws(()=>createStateMap({states:[{id:'loop',merge:'loop',reason:'cyclic'}]}),/directly/);
  assert.throws(()=>createStateMap({states:['list','lost']}),/Unreachable.*lost/);
  assert.throws(()=>createStateMap({states:[{id:'x',evidence:'guessed'}]}),/evidence/);
  assert.throws(()=>createStateMap({states:[{id:'focus',variant:'focus'}]}),/variant/);
  assert.throws(()=>board([[list]],map),/Missing board/);
  assert.throws(()=>board([[list]],{states:[{id:'list',screen:'list',variant:'v'}]}),/collides/);
});

test('flow links resolve to actual boards and manifest text cannot close its script', async t => {
  const page = await open(t);
  const action = '</script><img src="not-real"> $&';
  const stateMap = createStateMap({
    states:['list','confirm','重试',{id:'clear',merge:'list',reason:'Same layout'}],
    edges:[['list','cancel','confirm'],['confirm',action,'重试'],['重试','close','clear']],
  });
  const html = board([[list,confirm,retry]],stateMap);
  const save = code=>saveBoard(join(folder,'flow.html'),code);
  const path = save(html);
  await page.goto(pathToFileURL(path).href);
  assert.equal(await page.locator('img, [data-screen] .board-links').count(),0);
  assert.equal(await page.locator('#confirm nav a').textContent(),action+' → 重试');
  await page.locator('#confirm nav a').click();
  assert.equal(decodeURIComponent(new URL(page.url()).hash),'#重试');
  await page.locator('#重试 nav a').click();
  assert.equal(new URL(page.url()).hash,'#list');
  const result = await validateBoard(browser,path,{stateMap});
  assert.equal(result.status,'partial');
  assert.equal(result.issueCount,0);
  assert.equal(result.states,4);
  assert.deepEqual(result.unverified,['list','confirm','重试']);
  const removed = await page.evaluate(()=>{
    document.getElementById('重试').remove();
    return document.documentElement.outerHTML;
  });
  const broken = await validateBoard(browser,save(removed),{stateMap});
  assert.equal(broken.status,'failed');
  assert(kinds(broken).includes('missing-state'));
  assert(broken.issues.some(i=>i.kind==='missing-destination' && i.from==='confirm' && i.to==='重试'));
  const deletedLink = html.replace('<nav class="board-links"','<nav class="gone"');
  assert(kinds(await validateBoard(browser,save(deletedLink))).includes('missing-transition-link'));
  const altered = html.replace('Same layout','Different');
  assert(kinds(await validateBoard(browser,save(altered),{stateMap})).includes('state-map-changed'));
});

test('edits require one literal match inside a known screen and preserve all other bytes', () => {
  const original = board([[list,{...list,id:'副本'}]]).replace('</body>','<!-- handwritten note -->\n</body>');
  assert.equal(readScreen(original,'副本'),list.html);
  const edited = editScreen(original,'副本','<article>A</article>','<article>$& &lt;</article>');
  assert.equal(readScreen(edited,'list'),list.html);
  assert.equal(edited.replace('$& &lt;','A'),original);
  assert.throws(()=>editScreen(edited,'副本','<article>A</article>','bad'),/exact match/);
  assert.throws(()=>editScreen(edited,'list','<article>','bad'),/exact match/);
  assert.throws(()=>editScreen(original,'missing','A','test'),/markers/);
  assert.throws(()=>readScreen(original+original,'list'),/markers/);
  assert.throws(()=>editScreen(original,'list','<article>A</article>','<!--domruler:end:list-->'),/exact match/);
});

test('several triggers to one board share a short link with its full accessible description',async t => {
  const page = await open(t);
  const map = createStateMap({
    states:['list',{id:'confirm',reason:'The next action changes'}],
    edges:[['list','mouse','confirm'],['list','keyboard','confirm']],
  });
  await page.setContent(board([[{...list,actions:{confirm:'open'}},{...confirm,title:'02　Confirm'}]],map));
  assert.equal(await page.locator('#list nav a').count(),1);
  const link = page.getByRole('link',{name:'mouse / keyboard → 02　Confirm'});
  assert.equal(await link.textContent(),'open → 02');
  assert.equal((await page.locator('[data-screen=list]').boundingBox()).x,0);
  await link.click();
  assert.equal(new URL(page.url()).hash,'#confirm');
});

test('compare real CSS geometry, gaps, text, screenshots and failed offline requests', async t => {
  const page = await open(t,{deviceScaleFactor:2});
  await page.setContent('<style>body{margin:0}'+css+'</style><main class="phone">'+list.html+'</main>');
  const shot = await capture(page);
  assert.equal(shot.elements['h1[1]']['font-size'],'24px');
  assert.equal(shot.distances[0].px,14);
  assert.equal(shot.deviceScaleFactor,2);
  assert(Buffer.isBuffer(shot.png));
  assert.doesNotMatch(JSON.stringify(shot),/Appointments|png|data:image/);
  const stateMap = createStateMap({states:['list']});
  const html = board([[list]],stateMap);
  const verify = (code,options={})=>validateBoard(browser,saveBoard(join(folder,'list.html'),code),
    {stateMap,baselines:{list:shot},...options});
  const good = await verify(html);
  assert.equal(good.status,'passed',JSON.stringify(good));
  assert.equal(good.images,1);
  assert.equal(good.compared,1);
  const noMap = await verify(board([[list]]),{stateMap:undefined});
  assert.equal(noMap.status,'partial');
  const noPixels = await verify(html,{baselines:{list:JSON.parse(JSON.stringify(shot))}});
  assert.equal(noPixels.status,'partial');
  assert.deepEqual(noPixels.unverified,['list']);
  const failed = await verify(html.replace('margin-top:14px','margin-top:34px')
    .replace('24px/30px','22px/30px')
    .replace('</head>','<style>.phone h1{overflow:hidden;white-space:nowrap;width:45px}'+
      '.phone{background-image:url("./absent-local-asset.svg")}</style></head>'));
  assert.equal(failed.status,'failed');
  for (const kind of ['geometry','style','clipped-text','resource-load','pixel-diff']) {
    assert(kinds(failed).includes(kind),JSON.stringify(failed));
  }
  assert.deepEqual(failed.issues.find(i=>i.kind==='gap'),{
    kind:'gap',from:'article[1]',to:'article[2]',axis:'y',expected:14,actual:34,screen:'list',
  });
  assert.equal(failed.issues.find(i=>i.kind==='resource-load').file,'absent-local-asset.svg');
  assert.equal(failed.issues.find(i=>i.kind==='resource-load').screen,'list');
  assert.equal(failed.issues.find(i=>i.kind==='style' && i.property==='font-size').actual,'22px');
  assert.equal(failed.issues.find(i=>i.kind==='pixel-diff').bounds.length,4);
  const hidden = await verify(html.replace('class="phone"','class="phone" hidden'));
  assert(kinds(hidden).includes('hidden-screen'));
  assert(kinds(hidden).includes('missing-baseline-target'));
  const smaller = await verify(html.replace('width:390px','width:388px'));
  assert(kinds(smaller).includes('image-size'));
  assert(kinds(smaller).includes('screen-size'));
  assert.equal(browser.contexts().length,1);
});

test('named measurements can be remapped across different markup and fail on missing evidence', async t => {
  const page = await open(t);
  await page.setContent('<style>body{margin:0}'+css+'</style><main class="phone">'+list.html+
    '<input hidden value="private"><button style="opacity:0">Hidden</button></main>');
  const auto = await capture(page,{pixels:false});
  assert.deepEqual(Object.keys(auto.elements),['h1[1]','article[1]','article[2]']);
  const nodes = {title:'main.phone h1',a:'article',b:'article+article'};
  const ref = await capture(page,{nodes,gaps:[['a','b','y']]});
  assert.equal(ref.distances[0].px,14);
  await assert.rejects(capture(page,{nodes:{hidden:'input'},pixels:false}),/hidden/);
  await assert.rejects(capture(page,{nodes,gaps:[['a','missing']],pixels:false}),/Unknown/);
  const path = saveBoard(join(folder,'named.html'),board([[list]],{states:['list']}));
  const baselines = {list:ref};
  const bad = await validateBoard(browser,path,{baselines});
  assert(bad.issues.some(i=>i.kind==='missing-node' && i.node==='title'));
  const result = await validateBoard(browser,pathToFileURL(path),{baselines,selectors:{list:{...nodes,title:'h1'}}});
  assert.equal(result.status,'passed',JSON.stringify(result));
  await assert.rejects(validateBoard(browser,new URL('https://example.invalid/')),/local/);
  await assert.rejects(validateBoard(browser,path,{channelTolerance:-1}),/tolerance/);
});

test('component roots, unique label references, CSS bindings and separate variant baselines', async t => {
  const page = await open(t);
  const styles = css + `
    .phone { --ink:#183434 }
    .field { display:block;width:270px;height:64px;font:16px/20px sans-serif }
    .field input { box-sizing:border-box;display:block;width:100%;padding:6px;font:inherit;color:inherit;border:2px solid #ccc }
    .active input { border-color:#258 }`;
  const label = 'Price & <tax>';
  const components = {
    field:{source:'Field.vue',variants:['idle','focus'],tokens:{color:'--ink'},
      render:({attrs,id,variant,escape},props)=>
        '<label class="field '+(variant==='focus'?'active':'')+'" '+attrs+' for="'+id+'">'+escape(props.name)+
        '<input id="'+id+'"></label>'},
  };
  const states = ['idle','focus'].map(id=>({id,variant:id,screen:'fields',component:'field'}));
  const stateMap = createStateMap({states,edges:[['idle','focus','focus']]});
  const data = item('fields',ui=>states.map(s=>ui('field',s.id,{name:label})).join(''));
  const html = board([[data]],stateMap,{css:styles,components});
  const source = '<label class="field" style="color:#183434">Price &amp; &lt;tax&gt;<input></label>';
  await page.setContent('<style>'+styles+'</style><main class="phone">'+source+'</main>');
  const options = {root:'label',nodes:{label:':scope',input:'input'}};
  const idle = await capture(page,options);
  await page.locator('label').evaluate(n=>n.classList.add('active'));
  const focus = await capture(page,options);
  const verify = (code,baselines = {})=>validateBoard(browser,saveBoard(join(folder,'field.html'),code),
    {baselines,stateMap});
  const partial = await verify(html,{idle});
  assert.equal(partial.status,'partial',JSON.stringify(partial));
  assert.deepEqual(partial.unverified,['focus']);
  const checked = await verify(html,{idle,focus});
  assert.equal(checked.status,'passed',JSON.stringify(checked));
  assert.equal(checked.variants,2);
  assert.equal(checked.images,2);
  await page.setContent(html);
  const pairs = await page.locator('.phone > label').evaluateAll(labels=>labels.map(l=>[l.htmlFor,l.control.id,l.textContent]));
  assert.deepEqual(pairs,[['fields-field-1','fields-field-1',label],['fields-field-2','fields-field-2',label]]);
  assert.equal(JSON.parse(await page.locator('#board-manifest').textContent()).components.field.source,'Field.vue');
  const manual = html.replace('</head>','<style>#fields .field{color:#183434}</style></head>');
  const hardcoded = await verify(manual,{idle,focus});
  assert.equal(hardcoded.status,'failed');
  assert.deepEqual(kinds(hardcoded),['inactive-binding','inactive-binding']);
  assert(kinds(await verify(html.replace('--ink:#183434','--other:#183434'))).includes('missing-token'));
  const wrong = await verify(html.replace('data-variant="focus"','data-variant="other"'));
  assert(kinds(wrong).includes('unknown-variant'));
  assert(kinds(wrong).includes('missing-variant'));
  assert.throws(()=>board([[item('bad',ui=>ui('field','wrong'))]],undefined,{components}),/Unknown variant/);
  assert.throws(()=>board([[data]],stateMap,{components:{field:{...components.field,tokens:{color:'--bad;}'}}}}),/binding/);
  assert.throws(()=>board([[data]],stateMap,{components:{field:{...components.field,render:()=>'<div></div>'}}}),/attrs/);
});

test('an offline report does not disclose failed remote paths and leaves the file untouched',async () => {
  const code = board([[list]],{states:['list']}).replace('</head>',
    '<style>.phone{background-image:url("https://example.invalid/private?secret=1")}</style></head>');
  const file = saveBoard(join(folder,'offline.html'),code);
  const result = await validateBoard(browser,file);
  assert(kinds(result).includes('resource-load'));
  assert.doesNotMatch(JSON.stringify(result),/example\.invalid|private|secret/);
  assert.equal(await readFile(file,'utf8'),code);
});

test('the documented agent example runs unmodified from a portable copy of the Skill',async t => {
  const copy = join(folder,'portable');
  await cp('skills/ui-design-board',copy,{recursive:true});
  const guide = await readFile(join(copy,'references/tools.md'),'utf8');
  const snippet = guide.match(/```js\n([\s\S]*?)\n```/)[1];
  const script = join(copy,'example.mjs');
  await writeFile(script,snippet);
  const {build} = await import(pathToFileURL(script));
  const source = join(folder,'example.html');
  const styles = css + '.phone dialog{position:static;width:310px;margin:16px auto;padding:12px;border:1px solid #abc;box-sizing:border-box}';
  const listHTML = '<article>Course<button>Read</button></article><dialog>Details</dialog>';
  const detailHTML = listHTML.replace('<dialog>','<dialog open>');
  await writeFile(source,'<!doctype html><style>body{margin:0}'+styles+'</style><div class="phone">'+listHTML+
    '</div><script>document.querySelector("button").onclick=()=>document.querySelector("dialog").open=true</script>');
  const page = await open(t);
  await page.goto(pathToFileURL(source).href);
  const {file,result} = await build({browser,page,source,css:styles,listHTML,detailHTML});
  assert.equal(file,join(folder,'design','example.html'));
  assert.equal(result.status,'passed',JSON.stringify(result));
  assert.equal(result.images,2);
});
