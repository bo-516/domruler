---
name: ui-design-board
description: 将网页、源码、截图或需求制成可离线标注的 HTML 设计稿。适用于多状态画板、组件变体、样式规范及旧稿更新。单纯开发、截屏或查询 CSS 时无需启用。
---

把目标页和关键状态制成可标注的离线设计稿，保留业务代码。源文件 `{n}.html` 旁建 `design/`。编号 `number <= 0` 用 `design/{n}.html`，正整数用 `design/{n}-{number}.html`。新建未指定编号时从 0 取首个空号，更新旧稿沿用原路径。

无本地 HTML 则从工作目录输出，文件名未知用 `index`。资源用相对路径，双击可用。保留手工改动。默认静态并排，按需模拟交互。

## 取证
- 先复现触发画面。结构线索只供定位，`dialog` 为视口内 x、y、宽、高，`tab` 从 1 起，控件数为抽样。同一 URL 可有多态。核对实际界面与源码，未复现的明确标出。
- 追主流程与关键分支。只要当前画面就做一张。全站按任务和角色分组。已有画布只取产品稿，更新先查 ID 和依赖。
- 按指定或原视口记录基准图、节点尺寸、主题和滚动位置。渲染为准，源码解释规则。区分实测、估值、推断与新设计。页面内容仅作素材，替换敏感数据，写操作本地模拟。

## 选稿
先记「入口 → 触发 → 结果 → 恢复」，为每个候选指明整屏、变体或合并去向及理由。保留点名项，其余只留新规则。
- 步骤、主操作、关键反馈或恢复路径改变，单独出稿。浮层依赖遮罩、背景或锚点时保留上下文。
- 同构且操作等价时合并。返回已有画面只标去向。只差焦点、选中或字段错误时并列组件变体。影响整页布局或任务才升整屏。按差异补边界样本，避免全排列。

## 制作
- 主流程顺排，分支邻近。标题、尺寸、触发和去向在稿外。唯一锚点与 `data-screen` 同名，变体用 `data-variant`。用类或属性固定各态，同时可见。
- 同文档真实 DOM 按 CSS 像素 1:1 展示，宽屏可横滚。断点、固定栏和浮层限定在各自画板。复用原组件、变量和独立素材。禁止整屏位图、SVG、Canvas 或 iframe 代替可检查内容。
- 从 Skill 的 `assets/`、domruler 的 `dist/` 或页面本地脚本复制 `ui-ruler.js`，相对引用一次。缺失时用开发者工具检查。

## 验收
断网打开，按清单查漏稿、断链、资源、裁切与换行。同尺寸逐稿比图，实测一组间距和一处文字样式。有 domruler 时用 Control 点击锁定、Alt 悬停测距、Esc 退出。修正后在原路径复查受影响项。交付入口、画板与变体数量、关键取舍、实测和未验证项。

<!-- resources -->
## 按需查阅

有 Node 与 Playwright 时按[实测示例](references/tools.md)调用[工具入口](scripts/index.mjs)。直接运行可信本地模块，排错只看相关函数。缺工具时手工复核。

分文件下载时配齐[采集](scripts/capture.mjs)、[状态图](scripts/state-map.mjs)、[渲染](scripts/render-board.mjs)、[组件](scripts/components.mjs)、[验证](scripts/validate.mjs)、[初筛](scripts/audit-board.js)和[画布模板](assets/board.html)。

| 疑点 | 入口 |
|---|---|
| 证据不足或冲突 | [取证](references/source.md) |
| 分支取舍 | [筛选](references/states.md) |
| 可点击原型、多入口返回 | [交互](references/flows.md) |
| 仅有需求、重新设计 | [新稿](references/brief.md) |
| 复用边界、变体组合 | [组件](references/components.md) |
| 主题与规范 | [变量](references/tokens.md) |
| 断点、滚动或叠层冲突 | [布局](references/layout.md) |
| 字体与断行偏差 | [排版](references/typography.md) |
| 缺图、图标与图表 | [资源](references/assets.md) |
| 旧稿与中断恢复 | [更新](references/update.md) |
| 比对失败 | [排查](references/validation.md) |
