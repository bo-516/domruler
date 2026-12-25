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
</style>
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
