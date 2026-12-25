# domruler

[English](https://github.com/bo-516/domruler#readme) | [中文](https://github.com/bo-516/domruler/blob/main/README.zh-CN.md)

[![npm version](https://img.shields.io/npm/v/@dravenlee/domruler)](https://www.npmjs.com/package/@dravenlee/domruler)
[![npm downloads](https://img.shields.io/npm/dm/@dravenlee/domruler)](https://www.npmjs.com/package/@dravenlee/domruler)
[![CI](https://github.com/bo-516/domruler/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bo-516/domruler/actions/workflows/ci.yml)

> **Measure the space between two elements right on the page.**

Hold **Control**, click the first element, then hover over the second. The orange number shows the gap in CSS pixels. In the example below, the two prints are **24 px** apart. The panel stays on the first print while the floating card shows the second print’s size, corner radius and typography.

![The first print is outlined in teal, the second in pink. The ruler between them reads 24 px.](https://raw.githubusercontent.com/bo-516/domruler/main/media/measure.png)

domruler runs in the browser, including on local HTML files. It has no runtime dependencies and needs no extension or server. The inspector UI is in Chinese.

## Try the demo

Use Node.js 24 and pnpm 11.

```sh
git clone https://github.com/bo-516/domruler.git
cd domruler
pnpm install --frozen-lockfile
pnpm build
```

Open [`demo/index.html`](https://github.com/bo-516/domruler/blob/main/demo/index.html) from your local checkout. On a wide screen, Control-click the sunset and hover over the flower with Control held. Release Control to see the sunset’s dimensions again. Press **Esc** to close the inspector.

## Install

```sh
npm install -D @dravenlee/domruler
```

### In a web app

Import the auto entry once in your development-only client entry point.

```js
import '@dravenlee/domruler/auto'
```

If development and production share an entry point, load the inspector only during development. In Vite, use the built-in `DEV` flag.

```js
if (import.meta.env.DEV) {
  import('@dravenlee/domruler/auto')
}
```

### In a local HTML file

Copy `node_modules/@dravenlee/domruler/dist/ui-ruler.js` next to your HTML file. If you built from source, use `dist/ui-ruler.js`. Add this script once, then open the file offline.

```html
<script defer src="./ui-ruler.js" data-position="right"></script>
```

### Mount and remove the inspector

Use the main entry if you need to control when the inspector runs. It is safe to import during server rendering. Call `mount()` in the browser.

```js
import { mount } from '@dravenlee/domruler'

const ruler = mount({ position: 'bottom' })

// Call this when the page or component unmounts.
ruler.destroy()
```

Both `position` and `data-position` accept `'left'`, `'right'` (default) or `'bottom'`. Repeated calls to `mount()` return the same instance and keep its current position. `destroy()` removes the overlay, listeners and observers. You can mount again later.

## Controls

| Action | Result |
| --- | --- |
| Hold **Control** and hover | Preview the element under the pointer. The outline and card switch together after 40 ms on the same element. |
| **Control + click** | Select an element and open the design panel (设计). Click another with Control held to switch. |
| Hold **Control** over a second element | Measure the gap and edge offsets. Use **Alt** or **Option** for measurements alone. |
| Click **↑** in the panel | Select the parent element. |
| Click a style value | Open the source panel (来源) for matching declarations, inherited values and CSS variables. |
| Open **CSS** | Copy common computed styles for the selection. |
| Click a docking button | Move the panel to the left, right or bottom. |
| Press **Esc** | Clear the selection and close the panel. |

Use **Control** on macOS too. The inspector takes over Control-click while mounted, so enable it only on development or review pages.

## Where did that color come from?

In the demo, Control-click the caption **山谷落日**, then click its text color in the design panel. The heading inherits its color through `figcaption` and `figure` from `body`. The source panel follows `var(--title)` to `var(--ink)` and finally to **`#20211f`**.

![The source panel traces the selected heading’s inherited color through two CSS variables to #20211f.](https://raw.githubusercontent.com/bo-516/domruler/main/media/trace.png)

## Reading the measurements

- Width and height come from the element’s bounding rectangle in the viewport. X and Y are offsets from the parent’s rectangle. The visible gap can differ from a CSS `margin` or `gap`.
- The source panel uses rules the browser allows it to read. Cross-origin stylesheets, nesting, container queries and animations can leave the trace incomplete. Check the computed value when in doubt.
- The inspector reads the current document, leaves the selected element unchanged and stops at iframe boundaries.

## Development

Run `pnpm typecheck` and `pnpm test`. The tests build the package and launch Chrome through Playwright Core. Set `CHROME_PATH` to use another Chromium executable. See [CONTRIBUTING.md](https://github.com/bo-516/domruler/blob/main/CONTRIBUTING.md) for build and release instructions.
