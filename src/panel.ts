import { fmt, node, nameOf, parentOf } from './dom.js';
import { renderSources } from './trace.js';

export function createPanel(root: ShadowRoot, schedule: () => void) {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const title = find('.title');
  const rows = find('.rows'), source = find('.source'), scroller = find('.scroll');
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const properties = [
    'display','position','width','height','box-sizing','padding','margin','gap','flex-direction','align-items',
    'justify-content','opacity','border-radius','font-family','font-weight','font-size','line-height',
    'letter-spacing','text-align','color','background-color','background-image','border','box-shadow','text-shadow','transform'
  ];
  let tab = 'design', selected: Element | null = null, signature = '', sourceKey = '', highlightKey = '';
  const collapsed = new Set();
  function showTab(next: string, key = '') {
    tab = next;
    highlightKey = key;
    for (const button of tabs) button.setAttribute('aria-pressed',String(button.dataset.tab === tab));
    rows.hidden = tab !== 'design';
    source.hidden = tab !== 'source';
    find('.css').hidden = tab !== 'css';
    scroller.scrollTop = 0;
    sourceKey = '';
    source.replaceChildren();
    schedule();
  }
  for (const button of tabs) button.onclick = () => showTab(button.dataset.tab!);
  find('.copy').onclick = async () => {
    const button = find('.copy'), code = find('.css-text');
    try {
      await navigator.clipboard.writeText(code.textContent || '');
      button.textContent = '已复制';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      button.textContent = '请手动复制';
    }
    setTimeout(() => button.textContent = '复制 CSS', 1600);
  };
  function group(name: string, ...lines: (HTMLElement[] | false | '')[]) {
    const section = node('details',''), body = node('div','group');
    section.open = !collapsed.has(name);
    section.ontoggle = () => section.open ? collapsed.delete(name) : collapsed.add(name);
    for (const line of lines) {
      if (!line) continue;
      const row = node('div','row');
      row.append(...line);
      body.append(row);
    }
    section.append(node('summary','',name),body);
    return section;
  }
  function cell(label: string, value: string, prop?: string | null, prefix?: string | null, suffix?: string, swatch?: string) {
    const wrap = node('div','cell'), field = node(prop ? 'button' : 'div','field');
    if (label) wrap.append(node('div','caption',label));
    if (prefix) field.append(node('span','prefix',prefix));
    if (swatch) {
      const chip = node('span','swatch');
      chip.style.backgroundColor = swatch;
      field.append(chip);
    }
    field.append(node('span','value',value || '—'));
    if (suffix) field.append(node('span','suffix',suffix));
    field.title = prop ? prop + ' · ' + value + ' · 查看来源' : label + ' ' + value;
    if (prop) field.onclick = () => showTab('source',prop);
    wrap.append(field);
    return wrap;
  }
  function colorCell(label: string, value: string, prop: string) {
    const m = value.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
    const hex = m ? '#' + m.slice(1,4).map(c => Number(c).toString(16).padStart(2,'0')).join('').toUpperCase() : value;
    return cell(label,hex,prop,null,m ? fmt(Number(m[4] ?? 1)*100)+'%' : '',value);
  }
  function alignment(css: CSSStyleDeclaration) {
    const wrap = cell('对齐',css.textAlign,'text-align');
    const icons = node('span','align');
    const rtl = css.direction === 'rtl';
    const aliases: Record<string,string> = {start:rtl?'right':'left',end:rtl?'left':'right'};
    const active = aliases[css.textAlign] || css.textAlign;
    for (const [name,x] of [['left',1],['center',4],['right',7],['justify',1]]) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('width','16');
      svg.setAttribute('height','16');
      if (active === name) svg.classList.add('current');
      const path = document.createElementNS(svg.namespaceURI,'path');
      const short = name === 'justify' ? '14' : '8';
      path.setAttribute('d', 'M1 2h14M'+x+' 6h'+short+'M1 10h14M'+x+' 14h'+short);
      path.setAttribute('stroke','currentColor');
      path.setAttribute('stroke-width','1.5');
      svg.append(path);
      icons.append(svg);
    }
    wrap.querySelector('.field')!.append(icons);
    return wrap;
  }
  function rotation(css: CSSStyleDeclaration) {
    const angle = css.rotate === 'none' ? '' : css.rotate;
    if (css.transform === 'none') return angle || '0°';
    if (!css.transform.startsWith('matrix(') || angle) return '复合变换';
    const matrix = new DOMMatrixReadOnly(css.transform);
    return fmt(Math.atan2(matrix.b,matrix.a)*180/Math.PI) + '°';
  }
  function describe(el: Element, rect: DOMRect, css: CSSStyleDeclaration) {
    const parent = parentOf(el), outer = parent?.getBoundingClientRect();
    const x = fmt(rect.left - (outer?.left ?? 0)), y = fmt(rect.top - (outer?.top ?? 0));
    const width = fmt(rect.width), height = fmt(rect.height);
    const values = Object.fromEntries(properties.map(p => [p,css.getPropertyValue(p)]));
    const gap = parentGap(el);
    const next = JSON.stringify([nameOf(el),x,y,width,height,values,gap,css.rotate,css.borderTop]);
    if (selected !== el) {
      scroller.scrollTop = 0;
      selected = el;
      sourceKey = signature = '';
    }
    if (signature !== next) {
      signature = next;
      title.textContent = title.title = nameOf(el);
      const text = [...el.childNodes].some(child => child.nodeType === 3 && child.textContent?.trim());
      find('.type').innerHTML = text
        ? '<svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 5V2h12v3M8 2v12M5 14h6"/></svg>'
        : '<svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M5 1v14M11 1v14M1 5h14M1 11h14"/></svg>';
      root.querySelector<HTMLButtonElement>('.parent')!.disabled = !parent || parent === document.documentElement;
      const family = css.fontFamily.split(',')[0].replace(/["']/g,'');
      const groups = [
        group('位置',
          [cell('相对父级',x,null,'X'),cell(' ',y,null,'Y')],
          [cell('定位',css.position,'position'),cell('旋转',rotation(css),css.rotate === 'none' ? 'transform' : 'rotate')]),
        group('布局',
          [cell('尺寸',width,'width','W'),cell(' ',height,'height','H')],
          [cell('显示方式',css.display,'display'),/grid|flex/.test(css.display) ?
            cell('布局间距',css.gap,'gap') : cell('盒模型',css.boxSizing,'box-sizing')],
          [cell('内边距',css.padding,'padding'),cell('外边距',css.margin,'margin')],
          gap && [cell('父级 gap',gap)],
          css.display.includes('flex') && [cell('主轴',css.justifyContent,'justify-content'),cell('交叉轴',css.alignItems,'align-items')]),
        group('外观',
          [cell('不透明度',fmt(Number(css.opacity)*100)+'%','opacity','◩'),cell('圆角',css.borderRadius,'border-radius','◜')]),
        group('排版',
          [cell('',family,'font-family')],
          [cell('字重',css.fontWeight,'font-weight'),cell('字号',css.fontSize,'font-size')],
          [cell('行高',css.lineHeight,'line-height'),cell('字间距',css.letterSpacing,'letter-spacing')],
          [alignment(css)]),
        group('填充',[colorCell('文字',css.color,'color')],[colorCell('背景',css.backgroundColor,'background-color')],
          css.backgroundImage !== 'none' && [cell('背景图像',css.backgroundImage,'background-image')]),
        group('描边与效果',
          [cell('边框',css.border || '各边不同',css.border ? 'border' : 'border-top')],
          [cell('阴影',css.boxShadow,'box-shadow')],[cell('文字阴影',css.textShadow,'text-shadow')])
      ];
      rows.replaceChildren(...groups);
      find('.css-text').textContent = Object.entries(values).filter(([,v]) => v).map(([p,v]) => p + ': ' + v + ';').join('\n');
    }
    if (tab === 'source' && sourceKey !== next) {
      sourceKey = next;
      renderSources(source,el,css,highlightKey);
    }
  }
  function parentGap(el: Element) {
    if (!el.parentElement) return '';
    const css = getComputedStyle(el.parentElement);
    return /grid|flex/.test(css.display) && css.gap !== 'normal' ? css.gap : '';
  }

  function reset() {
    selected = null;
    rows.replaceChildren();
    find('.css-text').textContent = '';
    showTab('design');
  }
  return { describe, reset, parent: () => parentOf(selected), invalidate: () => { sourceKey = ''; } };
}
