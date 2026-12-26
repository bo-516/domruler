# domruler

[English](https://github.com/bo-516/domruler#readme) | [中文](https://github.com/bo-516/domruler/blob/main/README.zh-CN.md)

[![npm version](https://img.shields.io/npm/v/@dravenlee/domruler)](https://www.npmjs.com/package/@dravenlee/domruler)
[![npm downloads](https://img.shields.io/npm/dm/@dravenlee/domruler)](https://www.npmjs.com/package/@dravenlee/domruler)
[![CI](https://github.com/bo-516/domruler/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bo-516/domruler/actions/workflows/ci.yml)

> **在页面上点一个元素，再指向另一个，就能量出两者的间距。**

按住 **Control**，点击左边的日落图，再把鼠标移到右边的花朵上。两张图之间的橙红色标注显示它们相距 **24 px**。右侧面板保留日落图的属性，浮窗同时显示花朵的宽高、圆角和排版。

![青绿色线框锁定日落图，玫红色线框标出花朵，两张图之间的实测间距为 24 px。](https://raw.githubusercontent.com/bo-516/domruler/main/media/measure.png)

domruler 在浏览器里运行，直接打开本地 HTML 文件也能用。无需安装浏览器扩展、启动后台服务或引入运行时依赖。

## 本地体验

准备好 Node.js 24 和 pnpm 11，然后运行以下命令。

```sh
git clone https://github.com/bo-516/domruler.git
cd domruler
pnpm install --frozen-lockfile
pnpm build
```

在本地打开 [`demo/index.html`](https://github.com/bo-516/domruler/blob/main/demo/index.html)。把窗口拉宽，让两张图并排显示，按住 Control 点击日落图，再移向花朵。松开 Control，日落图的尺寸标注就会恢复。按 **Esc** 退出检查。

## 让 Agent 整理可标注的 UI 设计稿

在已加载 domruler 的页面上按 **Alt + Shift + D**（Mac 用 **⌥ ⇧ D**），或点击演示页的「生成设计稿」。光标在网页输入框中时快捷键暂停。

提示词已自动准备好。按 **Enter** 或点右下角的箭头，在桌面应用里确认发送。点左下角的眼睛可预览完整提示词。右下角菜单可用 **↑ ↓** 切换 Codex、Claude 或 Cursor，按 **Enter** 选定，**Esc** 先收起菜单再关闭弹窗。浏览器允许本地存储时会记住上次选择的 Agent。

**在线更新**默认发送页面路径、视口尺寸、可用的状态线索和一段短指令。Agent 每次先查 npm 的 `latest`，按确切版本从 jsDelivr 读取 [Skill 主文件](skills/ui-design-board/SKILL.md)。遇到复杂分支才读[状态筛选](skills/ui-design-board/references/states.md)，新建时可直接复制 [HTML 画布模板](skills/ui-design-board/assets/board.html)。同一任务固定版本，页面自身不会为此联网。发布新的 npm 版本并更新 `latest` 后，下次任务即可获取新规则。

**离线使用**适合无法联网或需要固定版本的场景。点「查看提示词」选择「离线使用」，即可发送或复制构建时内置的核心规则、各专题摘要和完整模板。这份提示词也保存在 `dist/agent-prompt.txt`。两种方式均无需安装 Skill。

仅在 `http:`、`https:` 和 `file:` 页面中自动附上地址，略去网址中的账号、查询参数和片段。本地 HTML 会将所在文件夹交给 Codex 或 Claude。浏览器可能要求允许打开外部应用。如果应用未打开或长提示词被截断，点复制按钮，在 Agent 中粘贴完整内容。也可通过 `document.dispatchEvent(new Event('domruler:design'))` 打开弹窗。

两种模式都会在弹窗出现前采集少量可见结构，如弹窗位置和尺寸、选中标签的序号、滚动位置，以及列表项、按钮、错误和加载提示的抽样数量。结构摘要不带页面正文、表单值或截图。两个状态结构相同时，可在页面上提供**允许公开**的标识，如 `<html data-domruler-state="cancel-failed">`。标识以英文字母开头，限 40 个英文字母、数字、短横线或下划线。请勿在标识和页面路径中放入敏感数据。

如需在 Codex 内独立调用，可将 `skills/ui-design-board` 目录复制到 `~/.codex/skills/`，把构建后的 `dist/ui-ruler.js` 放入该 Skill 的 `assets/`，在新对话里使用。

> 用 $ui-design-board 把当前页面的选购流程做成可离线打开的设计稿。关键步骤并排展示，保留弹层的背景，规格选中和售罄放在组件区。用 domruler 验证间距。

设计稿保存在源 HTML 旁的 `design/` 目录。以 `shop/cart.html` 为例，编号小于或等于 0 时生成 `shop/design/cart.html`，编号为 2 时生成 `shop/design/cart-2.html`。未指定编号时，新稿从 0 开始取首个未占用的编号。更新已有设计稿时沿用原路径。没有本地 HTML 时使用工作目录，缺少 HTML 文件名时用 `index`。

每张画板按实际 CSS 像素展示，可通过画板名称定位。没有本地 domruler 脚本时，可用浏览器开发者工具检查。

### Agent 可用的画板工具

[Node 示例](skills/ui-design-board/references/tools.md)展示了如何在现有 Playwright 环境中调用 `@dravenlee/domruler/board`。Agent 选择代表态，采集原页基准，写出触发和返回关系。渲染工具把目录、跳转和状态清单放进 HTML。校验工具断网打开本地稿，逐项核对原页。只运行可信模块和本地页面。原始截图保存在内存中，JSON 报告不含图片。缺少状态图或截图时会提示验证不完整。

网页端不会加载 Node 工具。没有 Playwright 也能用模板制作并手工检查。

## 安装

```sh
npm install -D @dravenlee/domruler
```

### 在前端项目中使用

如果有独立的开发入口，在客户端引入一次即可。

```js
import '@dravenlee/domruler/auto'
```

如果开发和生产共用入口，可以用 Vite 的 `DEV` 标志让检查器只在开发时加载。

```js
if (import.meta.env.DEV) {
  import('@dravenlee/domruler/auto')
}
```

### 在本地 HTML 中使用

将 `node_modules/@dravenlee/domruler/dist/ui-ruler.js` 复制到 HTML 所在目录。如果已经从源码构建，可以直接复制 `dist/ui-ruler.js`。在页面里引入一次，之后双击 HTML 文件即可离线使用。

```html
<script defer src="./ui-ruler.js" data-position="right"></script>
```

### 手动挂载和卸载

需要按需开关时，使用主入口导出的 `mount()`。服务端渲染时可以安全导入，在浏览器端调用即可。

```js
import { mount } from '@dravenlee/domruler'

const ruler = mount({ position: 'bottom' })

// 页面或组件卸载时调用
ruler.destroy()
```

`position` 和 `data-position` 都支持 `'left'`、`'right'`（默认）和 `'bottom'`。同一页面多次调用 `mount()` 会返回已有实例，保留当前停靠位置。`destroy()` 会移除浮层、事件监听器和观察器，之后可以重新挂载。

## 快捷键与面板

| 操作 | 效果 |
| --- | --- |
| 按住 **Control** 悬停 | 预览鼠标下的元素。指向同一元素 40 毫秒后，线框和浮窗同步切换。 |
| **Control + 点击** | 锁定元素，打开「设计」面板。按住 Control 点击其他元素可换选。 |
| 锁定后按住 **Control** 指向另一个元素 | 显示间距和对应边缘的偏移。只想测距时，按住 **Alt** 或 **Option**。 |
| 点击面板上的 **↑** | 选中 DOM 父元素。 |
| 点击样式值 | 切换到「来源」，查看匹配的声明、继承关系和 CSS 变量。 |
| 打开 **CSS** 页签 | 复制选中元素的常用计算样式。 |
| 点击停靠按钮 | 将面板移到左侧、右侧或底部。 |
| 按 **Esc** | 清除选中状态，关闭面板。 |

macOS 上也使用 **Control**。挂载后会占用 Control + 点击手势，建议只在开发或验收页面启用。

## 标题的颜色从哪儿来？

在示例中按住 Control 点击「山谷落日」这行文字，再点击「设计」面板里的文字颜色。标题的颜色经 `figcaption` 和 `figure` 从 `body` 继承而来。在「来源」面板里，顺着 `var(--title)` 找到 `var(--ink)`，就能看到最终定义的 **`#20211f`**。

![来源面板展示标题的颜色继承链，以及从 --title 到 --ink 再到 #20211f 的变量引用。](https://raw.githubusercontent.com/bo-516/domruler/main/media/trace.png)

## 如何理解测量结果

- 宽高取自元素在视口中的外接矩形，X、Y 表示相对父元素外接矩形的偏移。间距以 CSS 像素为单位，实测结果可能与样式中的 `margin` 或 `gap` 不同。
- 「来源」面板只能分析浏览器允许读取的样式规则。跨域样式表、嵌套规则、容器查询和动画可能导致溯源不完整，遇到差异时以浏览器的计算值为准。
- 检查范围限于当前文档，不穿透 iframe。面板只读，不会修改选中的元素。

## 参与开发

运行 `pnpm typecheck` 和 `pnpm test`。测试会先构建，再通过 Playwright Core 启动本机 Chrome。也可设置 `CHROME_PATH` 指定 Chromium 可执行文件。构建与发布流程见 [CONTRIBUTING.md](https://github.com/bo-516/domruler/blob/main/CONTRIBUTING.md)。
