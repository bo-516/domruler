import { captureContext } from './capture.js';

// Core instructions, the short version of each guide and the template work offline.
declare const __DESIGN_PROMPT__: string;

// Both modes use the Skill's opening paragraph for the task and output path.
const offlinePrompt = __DESIGN_PROMPT__;
const onlinePrompt = `${offlinePrompt.split(/\r?\n\r?\n/, 1)[0]}
查询 https://registry.npmjs.org/@dravenlee%2fdomruler/latest
用 version 替换 {V}，读取
https://cdn.jsdelivr.net/npm/@dravenlee/domruler@{V}/skills/ui-design-board/SKILL.md
按需取同版相对链接，仅运行可信工具，不上传项目。失败用本地 ui-design-board 或 domruler 的 dist/agent-prompt.txt。仍不可用则按线索复现，列出触发与去向，用真实 DOM 原尺寸并排还原主流程和组件变体，接入本地 domruler。断网逐稿比对，说明版本或回退方式和未验证项。`;

function pageContext() {
  const url = new URL(location.href);
  // Other schemes can embed the entire document in the URL.
  if (!['http:', 'https:', 'file:'].includes(url.protocol)) return { source: '', folder: '' };
  url.username = url.password = url.search = url.hash = '';
  if (url.protocol !== 'file:') return { source: url.href, folder: '' };
  try {
    const source = decodeURIComponent(url.pathname).replace(/^\/(?=[A-Za-z]:\/)/, '');
    return { source, folder: url.host ? '' : source.slice(0, source.lastIndexOf('/')) };
  } catch {
    return { source: url.href, folder: '' };
  }
}

function agentLink(agent: string, prompt: string, folder: string) {
  const text = encodeURIComponent(prompt + '\n');
  const path = encodeURIComponent(folder);
  if (agent === 'Claude') return 'claude://code/new?q=' + text + (path ? '&folder=' + path : '');
  if (agent === 'Cursor') return 'cursor://anysphere.cursor-deeplink/prompt?text=' + text;
  return 'codex://new?prompt=' + text + (path ? '&path=' + path : '');
}

function agentPicker(dialog: HTMLDialogElement, select: (agent: string, label: string) => void) {
  const picker = dialog.querySelector<HTMLElement>('.picker')!;
  const trigger = picker.querySelector('button')!;
  const menu = picker.querySelector<HTMLElement>('[role=menu]')!;
  const items = [...menu.querySelectorAll('button')];
  const key = 'domruler.agent';
  let current = items[0];
  try {
    const saved = localStorage.getItem(key);
    current = items.find(item => item.dataset.icon === saved) ?? current;
  } catch { /* Storage may be disabled for local files. */ }

  function render() {
    for (const item of items) item.setAttribute('aria-checked',String(item === current));
    trigger.dataset.icon = current.dataset.icon;
    trigger.querySelector('span')!.textContent = current.textContent;
    select(current.dataset.icon!, current.textContent!);
  }
  function toggle(show: boolean) {
    menu.hidden = !show;
    trigger.setAttribute('aria-expanded',String(show));
    if (show) current.focus();
  }
  trigger.onclick = () => toggle(!!menu.hidden);
  for (const item of items) {
    item.onclick = () => {
      current = item;
      try { localStorage.setItem(key, item.dataset.icon!); } catch { /* Keep in memory. */ }
      render();
      toggle(false);
      dialog.querySelector('a')!.focus();
    };
  }
  picker.onkeydown = event => {
    if (event.key === 'Tab') {
      if (!menu.hidden) {
        toggle(false);
        trigger.focus();
      }
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (menu.hidden) return toggle(true);
    const index = items.indexOf(event.target as HTMLButtonElement);
    items[(index + items.length + (event.key === 'ArrowDown' ? 1 : -1)) % items.length].focus();
  };
  dialog.onpointerdown = event => {
    if (!picker.contains(event.target as Node)) toggle(false);
  };
  render();
  return () => {
    const wasOpen = !menu.hidden;
    toggle(false);
    return wasOpen;
  };
}

export function createAgentDialog(root: ShadowRoot) {
  const dialog = root.querySelector('dialog')!;
  const preview = dialog.querySelector('pre')!;
  const status = dialog.querySelector('[role=status]')!;
  const send = dialog.querySelector('a')!;
  const copy = dialog.querySelector<HTMLButtonElement>('.agent-copy')!;
  const toggle = dialog.querySelector<HTMLButtonElement>('.preview-toggle')!;
  const modes = dialog.querySelector<HTMLElement>('.prompt-modes')!;
  const choices = modes.querySelectorAll('button');
  let agent = '', folder = '', context = '';
  let feedback = 0;

  // Keep the scrollbar gutter stable so the prompt never reflows while scrolling.
  for (const area of dialog.querySelectorAll<HTMLElement>('.agent-body,pre,[role=menu]')) {
    let idle = 0;
    area.onscroll = () => {
      area.classList.add('scrolling');
      clearTimeout(idle);
      idle = window.setTimeout(() => area.classList.remove('scrolling'), 450);
    };
  }

  function updateLink() {
    send.href = agentLink(agent, preview.textContent!, folder);
    status.textContent = '';
  }
  function choosePrompt(mode: HTMLButtonElement) {
    for (const choice of choices) choice.setAttribute('aria-pressed',String(choice === mode));
    preview.textContent = context + (mode.dataset.prompt === 'offline' ? offlinePrompt : onlinePrompt);
    preview.scrollTop = 0;
    copy.classList.remove('done');
    updateLink();
  }
  for (const choice of choices) choice.onclick = () => choosePrompt(choice);
  const closeMenu = agentPicker(dialog,(value,label) => {
    agent = value;
    send.title = '打开 ' + label + ' 并预填提示词 (Enter)';
    send.setAttribute('aria-label','打开 ' + label);
    updateLink();
  });

  function showPreview(visible: boolean) {
    modes.hidden = !visible;
    preview.hidden = !visible;
    toggle.setAttribute('aria-expanded',String(visible));
    toggle.title = visible ? '收起提示词' : '查看完整提示词';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.querySelector('span')!.textContent = visible ? '收起提示词' : '查看提示词';
  }
  function open() {
    if (dialog.open) return;
    const page = pageContext();
    folder = page.folder;
    const viewport = innerWidth + ' × ' + innerHeight;
    const target = page.source ? JSON.stringify(page.source) : '未附地址，请根据用户提供的页面或文件确定目标。';
    // Capture before showModal changes focus and makes the source page inert.
    const state = page.source ? captureContext() : '{}';
    context = '目标页面：' + target + '\n视口：' + viewport + ' CSS px\n' +
      (state === '{}' ? '' : '触发时的结构线索：' + state + '\n') + '\n';
    closeMenu();
    showPreview(false);
    choosePrompt(choices[0]);
    dialog.showModal();
    send.focus();
  }

  toggle.onclick = () => showPreview(!!preview.hidden);
  dialog.querySelector<HTMLButtonElement>('.dismiss')!.onclick = () => dialog.close();
  dialog.oncancel = event => {
    if (closeMenu()) {
      event.preventDefault();
      send.focus();
    }
  };
  // The native backdrop retargets its pointer events to the dialog element.
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  };
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.key === 'Enter' && (event.repeat || event.isComposing)) event.preventDefault();
  };
  send.onclick = () => { status.textContent = '请在应用中确认发送。若未打开或内容不全，请复制提示词。'; };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(preview.textContent!);
      status.textContent = '';
      copy.classList.add('done');
      clearTimeout(feedback);
      feedback = window.setTimeout(() => copy.classList.remove('done'), 1600);
    } catch {
      showPreview(true);
      preview.focus();
      const range = document.createRange();
      range.selectNodeContents(preview);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      status.textContent = '已选中，请手动复制';
    }
  };
  return { dialog, open };
}
