import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'rolldown';
import { prompt } from './design-prompt.mjs';

await mkdir('dist', { recursive: true });
await writeFile('dist/agent-prompt.txt', prompt + '\n');
for (const [entry, file, format] of [
  ['index', 'index.js', 'es'],
  ['auto', 'ui-ruler.js', 'iife'],
]) {
  await build({
    input: 'src/' + entry + '.ts',
    transform: { define: { __DESIGN_PROMPT__: JSON.stringify(prompt) } },
    output: {
      file: 'dist/' + file, format, minify: format === 'iife',
      banner: '/*! @dravenlee/domruler | Generated from src/' + entry + '.ts */'
    }
  });
  await copyFile('.types/' + entry + '.d.ts', 'dist/' + entry + '.d.ts');
}
// Keep the pre-package script URL working for existing HTML pages.
await copyFile('dist/ui-ruler.js', 'ui-ruler.js');
