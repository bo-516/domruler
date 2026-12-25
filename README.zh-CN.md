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
