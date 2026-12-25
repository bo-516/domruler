import { copyFile, mkdir } from 'node:fs/promises';
import { build } from 'rolldown';

await mkdir('dist', { recursive: true });
for (const [entry, file, format] of [
  ['index', 'index.js', 'es'],
  ['auto', 'ui-ruler.js', 'iife'],
]) {
  await build({
    input: 'src/' + entry + '.ts',
    output: {
      file: 'dist/' + file, format, minify: format === 'iife',
      banner: '/*! @dravenlee/domruler | Generated from src/' + entry + '.ts */'
    }
  });
  await copyFile('.types/' + entry + '.d.ts', 'dist/' + entry + '.d.ts');
}
// Keep the pre-package script URL working for existing HTML pages.
await copyFile('dist/ui-ruler.js', 'ui-ruler.js');
