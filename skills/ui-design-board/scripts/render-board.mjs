import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStateMap, stateTargets } from './state-map.mjs';
import { componentRegistry } from './components.mjs';

const template = readFileSync(new URL('../assets/board.html',import.meta.url),'utf8');
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

// Only edit a known fragment. Serializing a DOM would also rewrite unrelated
// comments, quoting, whitespace, form values and manually annotated screens.
function marker(id,side) {
  return '<!--domruler:' + side + ':' + encodeURIComponent(id) + '-->';
}

function region(html,id) {
  const begin = marker(id,'begin'), end = marker(id,'end');
  const start = html.indexOf(begin), stop = html.indexOf(end);
  if (start < 0 || stop < start+begin.length || start !== html.lastIndexOf(begin) || stop !== html.lastIndexOf(end)) {
    throw new Error('Missing or ambiguous screen markers: ' + id);
  }
  return [start+begin.length,stop];
}

export function readScreen(html,id) {
  return html.slice(...region(html,id));
}

export function editScreen(html,id,before,after) {
  const [start,stop] = region(html,id);
  const block = html.slice(start,stop);
  const offset = block.indexOf(before);
  if (typeof before !== 'string' || !before || typeof after !== 'string' || after.includes('<!--domruler:') ||
      offset < 0 || block.lastIndexOf(before) !== offset) {
    throw new Error('Expected one exact match in screen: ' + id);
  }
  return html.slice(0,start+offset) + after + html.slice(start+offset+before.length);
}

// Create once. Keep the returned path for edits and verification of this draft.
export function saveBoard(source, html, number) {
  const {dir, name} = parse(source instanceof URL ? fileURLToPath(source) : source);
  const folder = join(dir, 'design');
  const auto = number === undefined;
  let index = auto ? 0 : number;
  if (!Number.isSafeInteger(index)) throw new TypeError('Board number must be an integer');
  mkdirSync(folder, {recursive:true});
  for (;;) {
    const path = join(folder, index > 0 ? name + '-' + index + '.html' : name + '.html');
    try {
      // Exclusive creation also protects drafts created by another agent concurrently.
      writeFileSync(path, html, {flag:'wx'});
      return path;
    } catch (error) {
      if (!auto || error.code !== 'EEXIST') throw error;
      index++;
    }
  }
}

// Build a static document, without writing files. Supply trusted product CSS and HTML.
// Set ruler only when ./ui-ruler.js will be present beside the output file.
export function renderBoard({title, css, rows, ruler = false, stateMap, components = {}}) {
  if (!title || !css || !rows?.length) throw new Error('Provide a title, product CSS and at least one row');
  const ids = new Set(['board-bar','board-canvas','board-product','board-manifest','dom-ruler']);
  const registry = componentRegistry(components,escape);
  const screens = new Map(rows.flat().map(item=>[item.id,item.title]));
  const manifest = {screens:[...screens.keys()], components:registry.schema};
  const links = new Map();
  if (stateMap) {
    const map = manifest.stateMap = createStateMap(stateMap);
    for (const state of map.states) {
      if ((state.variant || state.merge) && screens.has(state.id)) {
        throw new Error('State ID collides with board: ' + state.id);
      }
    }
    const targets = stateTargets(map);
    for (const [state,screen] of targets) {
      if (!screens.has(screen)) throw new Error('Missing board for ' + state + ': ' + screen);
    }
    for (const [from,on,to] of map.edges) {
      const source = targets.get(from), target = targets.get(to);
      if (source === target) continue;
      if (!links.has(source)) links.set(source,new Map());
      const destinations = links.get(source);
      if (!destinations.has(target)) destinations.set(target,new Set());
      destinations.get(target).add(on);
    }
  }
  function flowLinks(id,actions) {
    if (!links.has(id)) return '';
    const anchors = [...links.get(id)].map(([target,triggers])=>{
      const label = String(screens.get(target));
      const short = label.match(/^(\d{2,3})[\s、·]/)?.[1] ?? label;
      const description = [...triggers].join(' / ');
      const text = Object.hasOwn(actions,target) ? actions[target] : description;
      return '<a href="#' + encodeURIComponent(target) + '" aria-label="' + escape(description+' → '+label) +
        '">' + escape(text) + ' → ' + escape(short) + '</a>';
    });
    return '<nav class="board-links" aria-label="状态去向">' + anchors.join('') + '</nav>';
  }
  function figure({id,title,note = '',className = '',html,actions = {}}) {
    if (typeof id !== 'string' || !id || /[\s#]/.test(id) || ids.has(id)) {
      throw new Error('Missing, duplicate or invalid screen ID: ' + id);
    }
    if (typeof html === 'function') html = html(registry.forScreen(id));
    if (!title || !html || typeof html !== 'string') throw new Error('Missing title or markup for ' + id);
    if (html.includes('<!--domruler:')) throw new Error('Reserved screen marker in ' + id);
    ids.add(id);
    const key = escape(id);
    const classes = className ? ' class="' + escape(className) + '"' : '';
    const flow = flowLinks(id,actions);
    return [
      '    <figure class="board-item" id="' + key + '">',
      '      <figcaption class="board-label"><a href="#' + encodeURIComponent(id) + '">' + escape(title) +
        '</a><output></output>' + (note ? '<small>' + escape(note) + '</small>' : '') + flow + '</figcaption>',
      '      <div data-screen="' + key + '"' + classes + '>' +
        marker(id,'begin') + html + marker(id,'end') + '</div>',
      '    </figure>',
    ].join('\n');
  }
  const content = rows.map(row => {
    if (!row.length) throw new Error('A board row cannot be empty');
    return '  <div class="board-flow">\n' + row.map(figure).join('\n') + '\n  </div>';
  }).join('\n');
  const script = ruler ? '<script defer src="./ui-ruler.js"></script>\n' : '';
  const hint = ruler ? '<small>Control + 点击锁定　Alt / Option 悬停测距　Esc 退出</small>\n  ' : '';
  const data = '<script type="application/json" id="board-manifest">' +
    JSON.stringify(manifest).replaceAll('<','\\u003c') + '</script>\n';
  const styles = [registry.css,css].filter(Boolean).join('\n');
  return template
    .replaceAll('界面设计稿',() => escape(title))
    .replace('</head>',() => data + script + '</head>')
    .replace('<select ',hint + '<select ')
    .replace(/<style id="board-product">[\s\S]*?<\/style>/,() => '<style id="board-product">\n' + styles + '\n</style>')
    .replace(/<main id="board-canvas">[\s\S]*?<\/main>/,() => '<main id="board-canvas">\n' + content + '\n</main>');
}
