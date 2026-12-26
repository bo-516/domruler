import { readFile } from 'node:fs/promises';

const readSkill = file => readFile(new URL('../skills/ui-design-board/' + file, import.meta.url), 'utf8');
export const skill = await readSkill('SKILL.md');
export const board = await readSkill('assets/board.html');
// The offline copy needs to work without the relative links in the online index.
const [core, index] = skill.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').split('<!-- resources -->');
if (!index) throw new Error('Missing resource index in ui-design-board/SKILL.md');
const guides = [...index.matchAll(/\]\((references\/[\w-]+\.md)\)/g)];
if (!guides.length) throw new Error('No ui-design-board guides found');
export const references = await Promise.all(guides.map(async ([, path]) => {
  const guide = await readSkill(path);
  const summary = guide.split(/\r?\n\r?\n/)[1]?.trim();
  if (!summary || summary.startsWith('#')) throw new Error('Missing guide summary in ' + path);
  return { path, guide, summary };
}));
export const prompt = [
  core.trim(),
  '## 按任务选用\n' + references.map(({ summary }) => '- ' + summary).join('\n'),
  '## HTML 画板模板（替换订阅示例）',
  ['```html', board.trim(), '```'].join('\n'),
].join('\n\n');
