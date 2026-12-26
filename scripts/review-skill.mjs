import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { Tiktoken } from 'js-tiktoken/lite';
import o200k from 'js-tiktoken/ranks/o200k_base';
import semver from 'semver';
import { board, prompt, references, skill } from './design-prompt.mjs';

const { values } = parseArgs({ options: { figma: {type:'string'}, record: {type:'boolean'} } });
const encoder = new Tiktoken(o200k);
const count = text => encoder.encode(text).length;
const guides = Object.fromEntries(references.map(({path,guide}) => [basename(path,'.md'),count(guide)]));
const base = count(skill);
console.log('o200k_base 规则文本估算，不含页面、工具返回及对话');
console.log('主文件',base,'· 加状态筛选',base+guides.states,'· 再加布局',base+guides.states+guides.layout);
console.log('旧稿更新',base+guides.update,'· 组件和主题',base+guides.components+guides.tokens);
console.log('模板全文',count(board),'· 离线提示词含模板',count(prompt+'\n'));
console.log('按需增量',Object.entries(guides).map(([name,n]) => name+' +'+n).join('  '));

function installedSkills() {
  const cache = join(process.env.CODEX_HOME || join(homedir(),'.codex'),'plugins/cache/openai-curated-remote/figma');
  if (!existsSync(cache)) return;
  const version = readdirSync(cache).filter(v => semver.valid(v) && existsSync(join(cache,v,'skills')))
    .sort(semver.rcompare)[0];
  if (version) return join(cache,version,'skills');
}

// Keep only file fingerprints in the repository. Never load the comparison data in a design task.
const groups = {
  'figma-code-workflows':'source',
  'figma-generate-design':'states, layout, components, typography, assets, brief',
  'figma-add-prototyping':'flows, states',
  'figma-generate-library':'components, tokens, update',
  'figma-use':'validation, update, tokens',
};
const dir = values.figma || installedSkills();
if (!dir) {
  if (values.record) throw new Error('请用 --figma 指定 Figma 的 skills 目录');
  console.log('未检测到本地 Figma 插件。可用 --figma 指定 skills 目录。');
  process.exit(0);
}
const files = {};
for (const name of Object.keys(groups)) {
  const root = join(dir,name);
  if (!existsSync(join(root,'SKILL.md'))) {
    if (values.record) throw new Error('无法记录不完整的来源，缺少 ' + name + '/SKILL.md');
    continue;
  }
  for (const file of readdirSync(root,{recursive:true}).filter(path => path.endsWith('.md')).sort()) {
    const source = readFileSync(join(root,file),'utf8').replaceAll('\r\n','\n');
    files[name + '/' + file.replaceAll('\\','/')] = createHash('sha256').update(source).digest('hex').slice(0,16);
  }
}
if (!Object.keys(files).length) throw new Error('指定目录中未找到可对照的 Figma Skill');
const baseline = new URL('figma-rules.json',import.meta.url);
const before = JSON.parse(readFileSync(baseline,'utf8'));
const paths = new Set([...Object.keys(before),...Object.keys(files)]);
const changed = [...paths].filter(path => before[path] !== files[path]);
console.log('本地 Figma 规则',Object.keys(files).length,'份，差异',changed.length,'份');
for (const path of changed) {
  const status = !before[path] ? '新增' : !files[path] ? '缺失' : '变更';
  console.log(status,path,'→',groups[path.split('/')[0]]);
}
if (values.record) {
  writeFileSync(baseline,JSON.stringify(files,null,2)+'\n');
  console.log('已记录本地规则指纹');
}
