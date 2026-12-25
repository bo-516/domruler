import { nameOf, node, parentOf } from './dom.js';

type Scope = ShadowRoot | Document;
type Rule = { style: CSSStyleDeclaration; file: string; layer: number };
type Match = Rule & { selector: string; weight: number; inline?: boolean };
type Step = [string, string];
const inherited = new Set(['color','font-family','font-size','font-style','font-weight','line-height',
  'letter-spacing','text-align','text-shadow','white-space','direction','visibility','cursor','word-spacing']);
// CSSOM gives resolved values but does not expose DevTools' matched-rule API.
// Collect readable author rules lazily, only for the source view.
function splitTop(s: string) {
  const parts = [];
  let start = 0, depth = 0, quote = '';
  for (let i=0; i<s.length; i++) {
    const c = s[i];
    if (c === '\\') { i++; continue; }
    if (quote) { if (quote === c) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && !depth) { parts.push(s.slice(start,i).trim()); start=i+1; }
  }
  parts.push(s.slice(start).trim());
  return parts;
}
function specificity(selector: string): number {
  let score = 0;
  let s = selector.replace(/\[(?:[^\]"']|"[^"]*"|'[^']*')*\]/g,'.attr');
  while (/\([^()]*\)/.test(s)) {
    s = s.replace(/:([\w-]+)\(([^()]*)\)|\([^()]*\)/g, (_,fn,inner) => {
      if (fn === 'where') return '';
      if (['is','has','not'].includes(fn)) {
        score += Math.max(...splitTop(inner).map(specificity));
        return '';
      }
      return fn ? '.pseudo' : '';
    });
  }
  return score + (s.match(/#[\w-]+/g)||[]).length * 1e6 +
    (s.match(/[.:][\w-]+/g)||[]).length * 1e3 +
    (s.match(/(?:^|[\s>+~])[a-zA-Z_][\w-]*/g)||[]).length;
}
function collectRules(scope: Scope, warnings: Set<string>) {
  const rules: (Rule & { selectors: string[] })[] = [], layers = new Map<string | symbol,number>();
  function layerIndex(name: string | symbol) {
    if (!layers.has(name)) layers.set(name,layers.size+1);
    return layers.get(name)!;
  }
  function sheetRules(sheet: CSSStyleSheet | null,layer: number) {
    if (!sheet || sheet.disabled || (sheet.media?.mediaText && !matchMedia(sheet.media.mediaText).matches)) return;
    let list;
    try { list = sheet.cssRules; } catch { warnings.add('部分样式表跨域受限'); return; }
    visit(list,sheet.href?.split('/').pop() || '<style>',layer);
  }
  function visit(list: CSSRuleList,file: string,layer = 0) {
    for (const rule of list) {
      if (rule instanceof CSSImportRule) { sheetRules(rule.styleSheet,layer); continue; }
      if (rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches) continue;
      if (rule instanceof CSSSupportsRule && !CSS.supports(rule.conditionText)) continue;
      if (rule instanceof CSSStyleRule) {
        rules.push({selectors:splitTop(rule.selectorText),style:rule.style,file,layer});
        if (rule.cssRules?.length) warnings.add('嵌套选择器未追踪');
      } else if (typeof CSSLayerStatementRule !== 'undefined' && rule instanceof CSSLayerStatementRule) {
        for (const name of rule.nameList) layerIndex(name);
      } else if (typeof CSSLayerBlockRule !== 'undefined' && rule instanceof CSSLayerBlockRule) {
        visit(rule.cssRules,file,layerIndex(rule.name || Symbol()));
      } else if (rule instanceof CSSGroupingRule && rule.type !== 7) {
        if (rule.type === 4 || rule.type === 12) visit(rule.cssRules,file,layer);
        else warnings.add('部分条件规则未追踪');
      }
    }
  }
  for (const sheet of [...scope.styleSheets || [],...scope.adoptedStyleSheets || []]) sheetRules(sheet,0);
  return rules;
}
function tracer(warnings: Set<string>) {
  const catalogs = new Map<Scope,ReturnType<typeof collectRules>>(), cache = new Map<Element, Match[]>();
  function matches(el: Element) {
    if (cache.has(el)) return cache.get(el)!;
    const scope = el.getRootNode();
    if (!(scope instanceof Document || scope instanceof ShadowRoot)) return [];
    if (!catalogs.has(scope)) catalogs.set(scope,collectRules(scope,warnings));
    const list: Match[] = [];
    for (const rule of catalogs.get(scope)!) {
      for (const selector of rule.selectors) {
        try {
          if (el.matches(selector)) list.push({...rule,selector,weight:specificity(selector)});
        } catch { warnings.add('部分选择器无法解析'); }
      }
    }
    if (el instanceof HTMLElement || el instanceof SVGElement) list.push({selector:'style',style:el.style,weight:1e12,layer:0,file:'行内样式',inline:true});
    cache.set(el,list);
    return list;
  }
  function declaration(el: Element,prop: string) {
    let best = null;
    for (const rule of matches(el)) {
      const s = rule.style;
      let key = prop, value = s.getPropertyValue(prop);
      if (!value && prop.startsWith('font-') && s.font?.includes('var(')) { key = 'font'; value = s.font; }
      if (!value && !prop.startsWith('--') && s.all) { key = 'all'; value = s.all; }
      if (!value) continue;
      const important = s.getPropertyPriority(key) === 'important';
      // Compare ranks separately so a single type selector still breaks a tie on !important rules.
      const layer = rule.layer || Infinity;
      const rank = [Number(important), Number(!!rule.inline), important ? -layer : layer, rule.weight];
      const previous = best?.rank;
      const different = previous ? rank.findIndex((value,i) => value !== previous[i]) : -1;
      if (!previous || different < 0 || rank[different] > previous[different]) {
        best = {...rule,key,value:value.trim(),rank,important};
      }
    }
    return best;
  }
  function trace(start: Element,prop: string,steps: Step[],seen = new Set<string>()) {
    if (seen.has(prop) || seen.size >= 32) return;
    const visited = new Set(seen).add(prop);
    const inheritable = inherited.has(prop) || prop.startsWith('--');
    let current: Element | null = start;
    while (current) {
      const decl = declaration(current,prop);
      if (decl) {
        const {selector,file,value,key,important} = decl;
        steps.push([nameOf(current)+'  ·  '+file,selector+' { '+key+': '+value+(important?' !important':'')+'; }']);
        if (value === 'inherit' || (value === 'unset' && inheritable)) {
          current = parentOf(current);
          continue;
        }
        if (/^revert(-layer)?$/.test(value)) warnings.add('回退规则仅显示声明');
        // Variables resolve at the defining element, before a computed value is inherited.
        const origin = current;
        function variables(expression: string) {
          const pattern = /var\(\s*(--[\w\u0080-\uFFFF-]+)/g;
          let m;
          while ((m = pattern.exec(expression))) {
            let depth = 1, end = pattern.lastIndex;
            while (end < expression.length && depth) {
              if (expression[end] === '(') depth++;
              if (expression[end] === ')') depth--;
              end++;
            }
            const varName = m[1];
            if (getComputedStyle(origin).getPropertyValue(varName).trim()) {
              trace(origin,varName,steps,visited);
            } else {
              const fallback = expression.slice(pattern.lastIndex,end-1).replace(/^\s*,/,'').trim();
              if (fallback) { steps.push([varName+' 未定义，使用回退值',fallback]); variables(fallback); }
            }
            pattern.lastIndex = end;
          }
        }
        variables(value);
        return;
      }
      if (!inheritable) break;
      const parent = parentOf(current);
      if (!prop.startsWith('--') && parent && getComputedStyle(current).getPropertyValue(prop) !== getComputedStyle(parent).getPropertyValue(prop)) {
        steps.push([nameOf(current),'计算值与父级不同，未找到可读声明']);
        return;
      }
      current = parent;
    }
    steps.push(['浏览器默认值或无可读声明','']);
  }
  return trace;
}
export function renderSources(source: HTMLElement,el: Element,css: CSSStyleDeclaration,key: string) {
  const warnings = new Set<string>(), trace = tracer(warnings), list = node('div','source-list');
  const keys = new Set([key,'color','font-family','font-size','font-weight','line-height','letter-spacing',
    'text-align','border-radius','padding','margin','background-color'].filter(Boolean));
  for (const prop of keys) {
    const item = node('div','trace' + (prop === key ? ' active' : ''));
    item.append(node('strong','',prop),node('code','',css.getPropertyValue(prop)));
    const steps: Step[] = [];
    trace(el,prop,steps);
    for (const [where,rule] of steps) {
      item.append(node('small','',where));
      if (rule) item.append(node('code','',rule));
    }
    list.append(item);
  }
  const text = warnings.size ? [...warnings].join('，')+'。来源为推断，以计算值为准。' : '计算值与匹配声明 · 来源按可读规则推断';
  source.replaceChildren(node('div','source-head',text),list);
}
