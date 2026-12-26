export const template = `
<style>
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  .stage{--distance:#e34220;font:13px/1.5 system-ui,sans-serif;color:#23252b;
    position:absolute;inset:0;overflow:clip;direction:ltr;user-select:none;pointer-events:none}
  .marks{position:absolute;inset:0;contain:strict;pointer-events:none}
  button{display:flex;align-items:center;gap:7px;justify-content:center;border:none;border-radius:10px;
    padding:0 10px;min-height:36px;font:500 13px system-ui,sans-serif;background:transparent;color:inherit;cursor:pointer}
  button:hover{background:#ffffff20}
  button:focus-visible{outline:2px solid #60e3c9}
  button[aria-pressed=true]{background:var(--accent)}
  .outline,.peer,.tag,.measure{position:absolute}
  .peer{box-shadow:0 0 0 2px var(--accent)}
  .projection{position:absolute;border-top:1px dashed var(--distance)}
  .projection.y{border-top:none;border-left:1px dashed var(--distance)}
  .tag{max-width:calc(100vw - 8px);overflow:hidden;text-overflow:ellipsis;background:#007966;border-radius:5px;color:white;padding:2px 6px;
    white-space:nowrap;font:500 12px/18px ui-monospace,monospace;box-shadow:0 1px 4px #0001}
  .tag.distance{background:var(--distance);padding:1px 5px;z-index:1}
  .measure{background:var(--distance)}
  .measure:before{content:"";position:absolute;inset:-4px 0;border-inline:1px solid var(--distance)}
  .measure.y:before{inset:0 -4px;border-inline:none;border-block:1px solid var(--distance)}
  @media(pointer:coarse){button{min-width:44px;min-height:44px}}
  .stage{--accent:#00ba99;--line:#354244;--soft:#b4c3c3;--field:#283538}
  .tooltip{position:absolute;left:0;top:0;z-index:3;width:min(260px,100% - 16px);border-radius:14px;
    overflow:hidden;background:#fff;color:#172123;pointer-events:none;
    box-shadow:0 0 0 1px #10242814,0 2px 5px #1024280d,0 10px 28px -5px #10242830;
    font:500 12px/18px -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
    font-variant-numeric:tabular-nums}
  @media (prefers-reduced-motion:no-preference){
    .tooltip{animation:appear 100ms ease-out}
    .tooltip.moving{transition:transform 150ms cubic-bezier(.22,.8,.3,1)}
    @keyframes appear{from{opacity:0}to{opacity:1}}
  }
  .geometry,.corner,.font-info,.ink{display:flex;align-items:center;gap:7px}
  .geometry{padding:10px 14px;justify-content:space-between;flex-wrap:wrap;gap:4px 8px}
  .tooltip .size{font-size:13px;line-height:24px;color:#677478;white-space:nowrap}
  .size b{color:#172123;font-size:20px;font-weight:600;letter-spacing:-.6px}
  .size i{margin-inline:2px;font:400 17px/1 system-ui;color:#849195}
  .corner{gap:5px;min-width:0;color:#485457;overflow-wrap:anywhere}
  .corner svg{flex:none;color:#738085}
  .font-info{padding:8px 14px 0;border-top:1px solid #e8ebec;background:#f7f9f9}
  .family{font-size:13px;font-weight:600;flex:1;display:-webkit-box;-webkit-box-orient:vertical;
    -webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
  .ink{gap:5px;max-width:48%;color:#536064}
  .ink i{width:12px;height:12px;flex:none;border-radius:4px;box-shadow:inset 0 0 0 1px #0c18221f}
  .ink b{font:500 12px/16px ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .metrics{display:flex;flex-wrap:wrap;padding:7px 14px 10px;background:#f7f9f9;gap:8px}
  .metrics div{flex:1;white-space:nowrap}
  .metrics small,.metrics span{display:block}
  .metrics small{font-size:11px;line-height:16px;color:#677478;font-weight:400;margin-bottom:1px}
  .panel{position:absolute;z-index:2;top:0;right:0;bottom:0;width:min(336px,92vw);border-radius:0;
    display:flex;flex-direction:column;pointer-events:auto;background:#1c272a;color:#f4faf9;
    box-shadow:0 0 0 1px #ffffff1a,-4px 0 18px #0002;color-scheme:dark;
    font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
  .panel[data-position=left]{right:auto;left:0}
  .panel button{font:inherit;border-radius:6px;min-height:28px;padding:0 8px}
  .panel button:hover{background:#ffffff12}
  .head,.identity,.tools,.tip,.tabs,.field,.row,.source-head{display:flex;align-items:center}
  .head,.identity{padding:10px 12px;gap:6px;border-bottom:1px solid var(--line)}
  .head{justify-content:space-between}
  .tabs{gap:3px}
  .tabs button{color:var(--soft);font-weight:500}
  .tabs button[aria-pressed=true]{background:#234840;color:#85f1de}
  .tools button,.identity button{color:#dfdfdf;width:28px;padding:0}
  .identity{padding:10px 14px;gap:9px}
  .identity svg,.tools svg,.field svg{flex:none}
  .identity .type{display:flex;color:#5ce1c1}
  .title{font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;user-select:text}
  .panel button:disabled{opacity:.35;cursor:default}
  .scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#486060 transparent}
  .tip{padding:10px 15px;min-height:40px;border-top:1px solid var(--line);color:#ccc;font-size:11px;gap:6px}
  .tip:before{content:"";width:6px;height:6px;border-radius:50%;background:#53e4be}
  details{border-bottom:1px solid var(--line);padding:0 16px}
  summary{list-style:none;display:flex;align-items:center;justify-content:space-between;cursor:pointer;
    font-size:13px;font-weight:600;padding:12px 0}
  summary::-webkit-details-marker{display:none}
  summary:after{content:"";width:6px;height:6px;transform:rotate(-45deg);border-right:1.4px solid #bbb;border-bottom:1.4px solid #bbb;margin-right:5px}
  details[open] summary:after{transform:rotate(45deg)}
  .group{display:grid;gap:8px;padding-bottom:14px}
  .row{gap:8px;align-items:flex-end}
  .cell{flex:1;min-width:0}
  .caption{font-size:11.5px;color:var(--soft);margin-bottom:4px}
  .align{display:flex;gap:12px;margin-left:auto}
  .align svg{color:#a9a9a9}
  .align svg.current{color:#62e2c9}
  .field{width:100%;min-width:0;overflow:hidden;gap:8px;background:var(--field);border-radius:6px;
    min-height:29px;padding:5px 9px;line-height:19px;font-size:12px;justify-content:flex-start;text-align:left}
  .panel button.field{font-size:13px;padding:5px 9px;min-height:29px}
  .panel button.field:hover{background:#344648;box-shadow:inset 0 0 0 1px #52706d}
  .value{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;user-select:text}
  .prefix,.suffix{color:#c5c5c5;font-size:11px;flex:none}
  .suffix{margin-left:auto}
  .swatch{width:16px;height:16px;border-radius:4px;box-shadow:inset 0 0 0 1px #ffffff26;flex:none}
  .source-head{justify-content:space-between;padding:12px 14px 4px;color:var(--soft)}
  .source-head button{background:#324546;color:white}
  .source-list{padding:0 15px 14px}
  .trace{padding:12px 0;border-bottom:1px solid var(--line)}
  .trace.active{background:#183d38;box-shadow:0 0 0 6px #183d38;border-radius:3px;margin:10px 0}
  .trace strong{font-weight:500;color:#88e8d2}
  .trace code,.css-text{display:block;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;font:12px/1.7 ui-monospace,monospace}
  .trace code{margin-top:5px;color:#e2e2e2}
  .trace small,.note{display:block;color:var(--soft);font-size:11px;overflow-wrap:anywhere;margin-top:4px}
  .css-text{margin:10px 15px;color:#cdece4}
  .handle{position:absolute;width:8px;height:8px;background:white;box-shadow:0 0 0 1.5px var(--accent);transform:translate(-50%,-50%)}
  .guide{position:absolute;border-color:var(--accent);opacity:.75}
  .guide.vertical{border-left:1px dashed var(--accent)}
  .guide.horizontal{border-top:1px dashed var(--accent)}
  .marks .preview{box-shadow:inset 0 0 0 1px #ed2778,0 0 0 1px #ed2778,0 0 0 2px #ffffffd9}
  .placement{display:flex;gap:1px;padding:2px;background:#131c1f;border-radius:8px;margin-right:5px}
  .placement button{width:26px;min-height:24px;color:#afc2c1}
  .placement button[aria-pressed=true]{background:#214940;color:#72f4d7}
  .panel[data-position=bottom]{top:auto;bottom:0;left:0;right:0;width:100%;height:min(46dvh,430px);min-height:min(270px,80dvh)}
  .panel[data-position=bottom] .rows{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,272px),1fr));align-items:start}
  .panel[data-position=bottom] details{border-right:1px solid var(--line);border-bottom:none;min-width:0}
  .panel[data-position=bottom] .source-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:0 22px}
  .panel[data-position=bottom] .trace{min-width:0}
  .panel[data-position=bottom] .css-text{columns:300px;column-gap:28px}
  @media(min-width:760px){
    .panel[data-position=bottom]{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto minmax(0,1fr) auto}
    .panel[data-position=bottom] .head{grid-column:2;grid-row:1;gap:20px}
    .panel[data-position=bottom] .identity{grid-column:1;grid-row:1}
    .panel[data-position=bottom] .scroll,.panel[data-position=bottom] .tip{grid-column:1/-1}
    .panel[data-position=bottom] .tip{min-height:30px;padding-block:6px}
  }
  .outline{border-radius:0;box-shadow:0 0 0 1.5px var(--accent);background:none}
  @media(max-width:640px){
    .panel{width:min(320px,95vw)}
    .head{padding-inline:6px;flex-wrap:wrap}
    .tabs button{padding-inline:6px}
    .tip{display:none}
    .head,.identity{padding-block:6px}
  }
  .agent{--accent:#007760;--muted:#53635f;--fill:#f0f4f3;pointer-events:auto;overflow:visible;
    width:min(560px,100vw - 24px);max-width:none;max-height:min(86dvh,100dvh - 24px);margin:auto;
    padding:0;border:0;border-radius:18px;background:white;color:#192522;color-scheme:light;
    font:13px/1.45 system-ui,sans-serif;direction:ltr;box-shadow:0 22px 56px -12px #0e211e52,0 3px 9px #10211e18}
  .agent[open]{display:flex;flex-direction:column}
  .agent::backdrop{background:#0b171536;pointer-events:auto;touch-action:none}
  .agent button,.agent a{position:relative;display:inline-flex;align-items:center;justify-content:center;
    min-height:0;height:32px;width:32px;padding:0;flex:none;border-radius:9px;color:var(--muted);font:500 13px system-ui}
  .agent button:hover,.agent button[aria-expanded=true]{color:#172724;background:var(--fill)}
  .agent :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .agent svg{flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .agent-body{min-height:0;padding:12px 16px 10px;overflow:auto;overscroll-behavior:contain}
  .agent :is(.agent-body,pre,[role=menu]){--thumb:transparent;scrollbar-width:thin;
    scrollbar-color:var(--thumb) transparent;transition:scrollbar-color .16s}
  .agent :is(.agent-body,pre,[role=menu]).scrolling{--thumb:#94afa7;transition:none}
  @supports selector(::-webkit-scrollbar){
    /* Keep the drag target wider than the painted thumb. */
    .agent :is(.agent-body,pre,[role=menu]){scrollbar-width:auto;scrollbar-color:auto}
    .agent ::-webkit-scrollbar{width:12px;height:12px;background:transparent}
    .agent ::-webkit-scrollbar-track{margin:6px;background:transparent}
    .agent ::-webkit-scrollbar-thumb{min-height:32px;border:4px solid transparent;border-radius:12px;
      background:var(--thumb);background-clip:padding-box}
    .agent .scrolling::-webkit-scrollbar-thumb:hover{background-color:#59897e}
    .agent ::-webkit-scrollbar-thumb:active{background-color:var(--accent)}
  }
  .agent footer{display:flex;align-items:center}
  .agent header{display:flex;align-items:flex-start;gap:12px;margin:0 -4px 0 4px}
  .agent .dismiss{width:28px;height:28px;margin-left:auto;color:#74817e}
  .agent p{margin:7px 0 5px;font:700 20px/1.5 system-ui,sans-serif;text-wrap:pretty}
  .agent p span{white-space:nowrap}
  .agent .prompt-modes{display:flex;gap:4px;margin-top:10px}
  .agent .prompt-modes button{width:auto;height:28px;padding:0 10px;font-size:12px}
  .agent .prompt-modes [aria-pressed=true]{background:#e5f5ef;color:var(--accent)}
  @media(max-width:480px){.agent p{font-size:18px;text-wrap:balance}}
  .agent pre{max-height:28dvh;overflow:auto;overscroll-behavior:contain;margin:10px 0 0;white-space:pre-wrap;
    overflow-wrap:anywhere;font:13px/1.6 system-ui,sans-serif;background:#f5f8f7;padding:12px;border-radius:10px}
  .agent footer{gap:4px;padding:4px 10px 10px 12px;flex:none}
  .agent .preview-toggle{margin-right:auto;width:auto;padding:0 6px;gap:6px}
  @media(max-width:365px){.agent .preview-toggle span{display:none}}
  .agent .preview-toggle[aria-expanded=true]{color:var(--accent)}
  .agent .choose{width:auto;gap:7px;padding:0 7px 0 9px}
  .agent .choose svg{color:#86928f;margin-left:3px}
  .agent .send{color:white;background:linear-gradient(#008c74,#00604e);border-radius:50%;
    box-shadow:0 2px 5px #003c3530;transition:transform .12s}
  .agent .send:hover{transform:scale(1.06)}
  .agent .picker{position:relative;display:flex}
  .agent [role=menu]{position:absolute;bottom:calc(100% + 6px);right:0;z-index:2;width:min(196px,100vw - 84px);
    max-height:calc(50dvh - 24px);overflow:auto;overscroll-behavior:contain;padding:6px;
    background:white;border:1px solid #dfe6e4;border-radius:13px;box-shadow:0 10px 32px #12332824,0 1px 4px #142c2314}
  .agent [role=menu] button{width:100%;height:35px;justify-content:start;gap:9px;padding:0 10px;color:inherit}
  .agent [role=menu] button:focus-visible{outline:0;background:var(--fill)}
  .agent [aria-checked=true]::after{content:"";margin-left:auto;width:5px;height:10px;
    border:solid var(--accent);border-width:0 1.8px 1.8px 0;transform:rotate(45deg) translateY(-2px)}
  .agent [data-icon]::before{content:"";width:16px;height:16px;background:center/contain no-repeat var(--mark)}
  .agent [data-icon=Codex]{--mark:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cdefs%3E%3ClinearGradient id='g' x2='0' y2='1'%3E%3Cstop stop-color='%23b6afff'/%3E%3Cstop offset='1' stop-color='%234556ff'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23g)' d='M5 17A6 6 0 0 1 5 6 8 8 0 0 1 20 9 5 5 0 0 1 17 19 7 7 0 0 1 5 17'/%3E%3Cpath stroke='white' fill='none' stroke-width='1.6' stroke-linecap='round' d='m8 9 3 3-3 3m5 0h4'/%3E%3C/svg%3E")}
  .agent [data-icon=Claude]::before{background:radial-gradient(circle,#d87351 32%,transparent 34%),repeating-conic-gradient(#d87351 0 13deg,transparent 14deg 26deg);border-radius:50%}
  .agent [data-icon=Cursor]{--mark:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill-rule='evenodd' d='M12 0 22 6v12l-10 6L2 18V6zm0 2L4 7h15l1 10-8-5v10L4 17l8-5L4 7z'/%3E%3C/svg%3E")}
  .agent .agent-copy.done{color:var(--accent)}
  .agent .agent-copy.done svg:first-child,.agent .agent-copy:not(.done) svg:last-child{display:none}
  .agent [role=status]{position:absolute;bottom:100%;left:16px;right:16px;text-align:center;color:white}
  .agent [role=status]:not(:empty){background:#183a32;padding:6px;border-radius:8px;margin-bottom:6px}
  @media(prefers-reduced-motion:no-preference){
    .agent[open],.agent::backdrop,.agent [role=menu]{animation:appear .15s ease-out}
  }
</style>
<dialog class="agent" aria-label="生成 UI 设计稿" aria-describedby="agent-intro" lang="zh-CN">
  <div class="agent-body">
    <header>
      <p id="agent-intro">点击发送按钮，<br>让 AI 生成当前页面及关键状态的<span>可标注设计稿。</span></p>
      <button class="dismiss" aria-label="关闭弹窗" title="关闭 (Esc)">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>
      </button>
    </header>
    <div class="prompt-modes" role="group" aria-label="提示词版本" hidden>
      <button data-prompt="online" title="让 Agent 获取 npm 最新版">在线更新</button>
      <button data-prompt="offline" title="内置核心规则、各专题摘要和完整 HTML 模板">离线使用</button>
    </div>
    <pre id="agent-prompt" tabindex="0" hidden></pre>
  </div>
  <footer>
    <button class="preview-toggle" aria-label="查看完整提示词" title="查看完整提示词" aria-controls="agent-prompt" aria-expanded="false">
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12-4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span>查看提示词</span>
    </button>
    <button class="agent-copy" aria-label="复制提示词" title="复制提示词">
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="3"/><path d="M15 9V6q0-3-3-3H6Q3 3 3 6v6q0 3 3 3h3"/></svg>
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5 11-11"/></svg>
    </button>
    <div class="picker">
      <button class="choose" aria-haspopup="menu" aria-expanded="false" title="切换发送目标">
        <span></span><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
      </button>
      <div role="menu" aria-label="发送给" hidden>
        <button role="menuitemradio" tabindex="-1" data-icon="Codex">Codex App</button>
        <button role="menuitemradio" tabindex="-1" data-icon="Claude">Claude App</button>
        <button role="menuitemradio" tabindex="-1" data-icon="Cursor">Cursor</button>
      </div>
    </div>
    <a class="send" autofocus rel="noreferrer">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>
    </a>
  </footer>
  <div role="status"></div>
</dialog>
<div class="stage" lang="zh-CN">
  <div class="marks" aria-hidden="true"></div>
  <div class="tooltip" hidden aria-hidden="true">
    <div class="geometry">
      <span class="size"><b class="width"></b> <i>×</i> <b class="height"></b> px</span>
      <div class="corner">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <path d="M2 12V8a6 6 0 0 1 6-6h4"/><path d="M2 4V2h2" stroke-opacity=".45"/>
        </svg>
        <span class="radius"></span>
      </div>
    </div>
    <div class="font-info">
      <span class="family"></span>
      <div class="ink"><i></i><b></b></div>
    </div>
    <div class="metrics">
      <div><small>字号</small><span class="font-size"></span></div>
      <div><small>字重</small><span class="weight"></span></div>
      <div><small>行高</small><span class="line-height"></span></div>
      <div><small>字距</small><span class="spacing"></span></div>
    </div>
  </div>
  <aside class="panel" hidden aria-label="元素设计属性">
    <div class="head">
      <div class="tabs">
        <button data-tab="design" aria-pressed="true">设计</button>
        <button data-tab="source" aria-pressed="false">来源</button>
        <button data-tab="css" aria-pressed="false">CSS</button>
      </div>
      <div class="tools">
        <div class="placement" role="group" aria-label="面板位置">
          <button data-place="left" aria-label="停靠左侧" title="停靠左侧">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor"/><rect x="3" y="4" width="3" height="8" rx=".6" fill="currentColor"/></svg>
          </button>
          <button data-place="right" aria-label="停靠右侧" title="停靠右侧">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor"/><rect x="10" y="4" width="3" height="8" rx=".6" fill="currentColor"/></svg>
          </button>
          <button data-place="bottom" aria-label="停靠底部" title="停靠底部">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor"/><rect x="3" y="9" width="10" height="3" rx=".6" fill="currentColor"/></svg>
          </button>
        </div>
        <button class="close" aria-label="关闭" title="关闭 (Esc)">
          <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.4"><path d="m3 3 10 10M13 3 3 13"/></svg>
        </button>
      </div>
    </div>
    <div class="identity">
      <span class="type"></span><span class="title"></span>
      <button class="parent" title="选择父级元素" aria-label="选择父级元素">
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.3" fill="none"><path d="M8 14V2m-5 5 5-5 5 5"/></svg>
      </button>
    </div>
    <div class="scroll">
      <div class="rows"></div>
      <div class="source" hidden></div>
      <div class="css" hidden>
        <div class="source-head">计算样式<button class="copy">复制 CSS</button></div>
        <pre class="css-text"></pre>
      </div>
    </div>
    <div class="tip">Control + 点击换选 · 按住 Control 量距 · Esc 关闭</div>
  </aside>
</div>`;
