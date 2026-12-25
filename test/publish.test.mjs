import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { release } from '../scripts/publish.mjs';

beforeEach(t => {
  // Keep simulated publish messages out of real release logs.
  for (const method of ['log','warn','error']) t.mock.method(console,method,() => {});
});

// Use a private manifest and replace every external command, including npm publish.
function fixture(t, replies = {}) {
  const cwd = mkdtempSync(join(tmpdir(),'domruler-release-'));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  const file = join(cwd,'package.json');
  const pkg = {name:'@example/ruler',version:'0.1.0',publishConfig:{registry:'https://registry.npmjs.org/'}};
  writeFileSync(file,JSON.stringify(pkg));
  const calls = [];
  const responses = {
    'git branch':{stdout:'main\n'},
    'git remote':{stdout:'origin\n'},
    'npm view':{status:1,stderr:'npm error code E404'},
    ...replies,
  };
  function spawn(command,args,options) {
    const key = command + ' ' + args[0];
    calls.push({key,args,otp:options.env.npm_config_otp});
    if (key === 'npm version') writeFileSync(file,JSON.stringify({...pkg,version:args[1]}));
    return {status:0,stdout:'',stderr:'',...responses[key]};
  }
  return {
    run:(...args) => release(args,{cwd,spawn}),
    steps:() => calls.map(c => c.key),
    call:key => calls.find(c => c.key === key),
    version:() => JSON.parse(readFileSync(file,'utf8')).version,
  };
}

test('dry run only checks the local tree, tests and previews files', t => {
  const f = fixture(t);
  f.run('--dry-run','minor');
  assert.deepEqual(f.steps(),['git branch','git status','pnpm typecheck','pnpm test','npm pack']);
  assert(f.call('npm pack').args.includes('--dry-run'));
  assert.equal(f.version(),'0.1.0');
});

test('reject invalid versions and options before running any commands', t => {
  const f = fixture(t);
  for (const arg of ['0.1.0','0.0.9','1.2','bogus','--unknown','--otp','--branch','--tag']) {
    assert.throws(() => f.run(arg));
  }
  assert.throws(() => f.run('patch','major'));
  assert.throws(() => f.run('--tag','1.2.3'));
  assert.deepEqual(f.steps(),[]);
});

test('Git preflight fails before contacting npm', t => {
  for (const [step,stdout] of [['git branch','other'],['git status',' M src/dom.ts'],
    ['git remote',''],['git tag','v0.1.1'],['git ls-remote','hash refs/tags/v0.1.1']]) {
    const f = fixture(t,{[step]:{stdout}});
    assert.throws(() => f.run('patch'));
    assert(!f.call('npm whoami'));
  }
});

test('auth, duplicate version, registry and test failures stop before version changes', t => {
  for (const replies of [
    {'npm whoami':{status:1}},
    {'npm view':{status:0,stdout:'0.1.1'}},
    {'npm view':{status:1,stderr:'ENOTFOUND registry.npmjs.org'}},
    {'pnpm test':{status:1}},
  ]) {
    const f = fixture(t,replies);
    assert.throws(() => f.run('patch'));
    assert.equal(f.version(),'0.1.0');
    assert(!f.call('npm publish'));
  }
});

test('current tags HEAD without bumping or committing', t => {
  const f = fixture(t);
  f.run();
  assert(!f.call('npm version'));
  assert(!f.call('git commit'));
  assert.deepEqual(f.call('git push').args,['push','--atomic','origin','refs/tags/v0.1.0']);
  assert.equal(f.call('gh release').args[2],'v0.1.0');
});

test('no-git skips Git and GitHub and sends the OTP only to npm publish', t => {
  const f = fixture(t);
  f.run('0.2.0-beta.1','--tag','beta','--no-git','--otp','123456');
  assert.equal(f.version(),'0.2.0-beta.1');
  assert.deepEqual(f.steps(),['npm whoami','npm view','pnpm typecheck','pnpm test','npm pack','npm version','npm publish']);
  assert.equal(f.call('npm publish').otp,'123456');
  assert.equal(f.call('npm view').otp,process.env.npm_config_otp);
  assert(f.call('npm publish').args.includes('beta'));
  assert(f.call('npm version').args.includes('--no-git-tag-version'));
  assert.equal(f.call('npm view').args[1],'@example/ruler@0.2.0-beta.1');
});

test('push the release commit and tag together only after npm succeeds', t => {
  const failed = fixture(t,{'npm publish':{status:1}});
  assert.throws(() => failed.run('patch'),/npm publish/);
  assert.equal(failed.steps().at(-1),'npm publish');
  const f = fixture(t,{'gh release':{status:null,error:new Error('missing gh')}});
  f.run('patch','--allow-dirty');
  assert.deepEqual(f.steps().slice(-5),['npm publish','git commit','git tag','git push','gh release']);
  assert(f.call('git commit').args.includes('--only'));
  assert.deepEqual(f.call('git push').args,['push','--atomic','origin','HEAD:refs/heads/main','refs/tags/v0.1.1']);
});
