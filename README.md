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

## Create inspectable UI boards with an agent

On any page with domruler loaded, press **Alt + Shift + D** (**⌥ ⇧ D** on Mac) outside editable fields. To open the dialog from a button, dispatch `document.dispatchEvent(new Event('domruler:design'))`.

The prompt is ready to send. Press **Enter** or click the up arrow to open the desktop app for confirmation. The eye previews the full prompt. Use **↑ ↓** and **Enter** in the destination menu to choose Codex, Claude or Cursor. The browser remembers your choice if local storage is available. **Esc** dismisses the menu first, then the dialog.

**Online updates** send the page path, viewport size, available state hints and a short instruction by default. The agent resolves npm’s `latest` once per task and reads [SKILL.md](skills/ui-design-board/SKILL.md) from jsDelivr at that exact version. It can fetch individual guides such as [state selection](skills/ui-design-board/references/states.md) or copy the [HTML template](skills/ui-design-board/assets/board.html) from the same version as needed. Publish a new npm version under `latest` to update subsequent tasks. The page itself makes no network request for this feature.

**Offline mode** embeds the core rules, a summary of each guide and the complete template at build time. Open the preview and choose **离线使用** to send or copy that version. The same prompt is available in `dist/agent-prompt.txt`. Neither mode requires installing a Skill.

Only `http:`, `https:` and `file:` pages include an address in the prompt. URL credentials, query and fragment are omitted. For local files, Codex and Claude also receive the containing folder. If the app fails to open or truncates a long prompt, use the copy button and paste the full text into your agent.

Both modes can include a small summary of the visible UI at the moment you open the dialog. This can include dialog bounds, a tab index, scroll position and sampled counts of items, buttons, errors and busy indicators. The summary omits page text, form values and screenshots. If two states have the same structure, you can expose a **public** key such as `<html data-domruler-state="cancel-failed">`. Use a letter followed by up to 39 letters, digits, hyphens or underscores (ASCII). Keep secrets out of keys and URL paths.

For standalone use in Codex, copy `skills/ui-design-board` to `~/.codex/skills/`, place the built `dist/ui-ruler.js` in the skill’s `assets/` folder and start a new chat.

> Use $ui-design-board to turn the current shopping flow into an offline design board. Show key steps side by side, keep overlays in context and group selected and sold-out options as component variants. Verify spacing with domruler.

Boards go in a `design/` directory beside the source HTML. For `shop/cart.html`, a number of zero or less gives `shop/design/cart.html`, and number 2 gives `shop/design/cart-2.html`. New drafts without a specified number use the first free number starting at zero. Edits keep the existing board path. Without a local HTML file, use the working directory and default to `index` if the HTML filename is unknown.

Each artboard has a named anchor and displays at 1:1 CSS pixel size. If the local domruler script is unavailable, use browser developer tools to inspect the HTML.

### Board tools for agents

The [Node example](skills/ui-design-board/references/tools.md) uses `@dravenlee/domruler/board` with an existing Playwright browser. The agent chooses what to show, captures the relevant views and describes the transitions. The renderer adds navigation and a state inventory to the HTML. A validator opens the local board offline and checks it against the original views. Only run trusted modules and inspect trusted local pages. Source images stay in memory and are excluded from the JSON report. Missing screenshots or a missing state map limit what can be verified.

The browser inspector loads none of the Node tools. With no Playwright available, the agent can still use the template and check the result manually.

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
