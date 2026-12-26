import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { saveBoard } from '../skills/ui-design-board/scripts/render-board.mjs';

const skill = 'skills/ui-design-board/';
const read = path => readFile(skill + path,'utf8');

test('new drafts use the source stem and a positive suffix only when needed', async t => {
  const root = await mkdtemp(join(tmpdir(),'domruler-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const source = join(root,'我的 页面.v2-7.HTML');
  await writeFile(source,'source');
  const base = join(root,'design','我的 页面.v2-7.html');
  const second = join(root,'design','我的 页面.v2-7-2.html');
  assert.equal(saveBoard(pathToFileURL(source),'base',0),base);
  assert.equal(saveBoard(source,'second',2),second);
  assert.throws(() => saveBoard(source,'conflict',-1),{code:'EEXIST'});
  assert.throws(() => saveBoard(source,'conflict',2),{code:'EEXIST'});
  assert.equal(saveBoard(source,'first'),join(root,'design','我的 页面.v2-7-1.html'));
  assert.equal(saveBoard(source,'third'),join(root,'design','我的 页面.v2-7-3.html'));
  assert.equal(await readFile(base,'utf8'),'base');
  assert.equal(await readFile(second,'utf8'),'second');
  assert.equal(await readFile(source,'utf8'),'source');
  assert.equal(saveBoard(join(root,'cart.html'),'cart',-3),join(root,'design','cart.html'));
  assert.equal(saveBoard(join(root,'invoice.html'),'invoice'),join(root,'design','invoice.html'));
});

test('the npm package contains the Skill and every relative resource an agent may request', async () => {
  const [pack] = JSON.parse(execFileSync('npm',['pack','--dry-run','--json','--ignore-scripts','--offline'],{encoding:'utf8'}));
  const files = new Set(pack.files.map(file => file.path));
  const entry = skill + 'SKILL.md';
  assert(files.has(entry));
  assert(files.has('dist/ui-ruler.js'));
  assert(files.has('dist/agent-prompt.txt'));
  const url = new URL('https://cdn.jsdelivr.net/npm/' + pack.name + '@' + pack.version + '/');
  const links = [...(await read('SKILL.md')).matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]);
  const resources = new Set(links);
  assert.equal(resources.size, links.length);
  for (const link of resources) {
    const target = new URL(link, new URL(entry, url));
    assert(target.href.startsWith(url.href + skill),link);
    assert(files.has(target.href.slice(url.href.length)),link);
  }
  for (const dir of ['references','scripts']) {
    for (const file of await readdir(skill+dir)) {
      if (/\.(md|m?js)$/.test(file)) assert(resources.has(dir + '/' + file),file);
    }
  }
});

test('offline prompt inlines the core, each short guide summary and the actual template', async () => {
  const prompt = (await readFile('dist/agent-prompt.txt','utf8')).trim();
  const core = (await read('SKILL.md')).split(/^---\s*$/m)[2].split('<!-- resources -->')[0].trim();
  assert(prompt.startsWith(core));
  assert.doesNotMatch(prompt,/<!-- resources -->|\]\((?:references|assets|scripts)\//);
  for (const file of await readdir(skill + 'references')) {
    if (!file.endsWith('.md')) continue;
    const [, summary, ...details] = (await read('references/' + file)).trim().split(/\r?\n\r?\n/);
    assert.equal(prompt.split(summary).length,2,file);
    assert(details.length && !prompt.includes(details.join('\n\n')),file);
  }
  const board = (await read('assets/board.html')).trim();
  assert(prompt.endsWith('```html\n' + board + '\n```'));
});
