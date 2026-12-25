# dom-ruler

Inspect DOM elements, measure spacing, and trace CSS inheritance with **Control + click**. No browser extension or runtime dependencies.

按住 **Control** 悬停，元素旁会显示宽高、圆角、字体、字号、字重、行高和字距。点击锁定元素后，可在面板查看详细样式。继续按住 **Control** 移向另一个元素即可同时查看它的属性和两者的间距，松开后浮窗消失，恢复尺寸标注。无需浏览器扩展或后台服务。

## 普通 HTML

通过 npm 安装后，将 `node_modules/@dravenlee/domruler/dist/ui-ruler.js` 复制到 HTML 所在目录，在页面中引入一次。也可直接使用源码构建出的 `dist/ui-ruler.js`。支持离线打开本地 HTML。

```html
<script defer src="./ui-ruler.js" data-position="right"></script>
```

加载后页面保持原样。点击选中后，属性面板默认停靠在右侧。通过面板顶部的三个按钮切换到左侧、右侧或底部。同一页面内关闭面板或换选元素都会保留当前位置。可用 `data-position="left"` 或 `data-position="bottom"` 指定初始位置。

## 工程项目

npm 包名为 `@dravenlee/domruler`。

```sh
npm install -D @dravenlee/domruler
```

如果只需要自动加载，在客户端的开发入口引入即可。

```js
import '@dravenlee/domruler/auto'
```

需要控制生命周期时，使用具名导出。主入口可以在服务端导入，实际挂载应在浏览器端执行。

```ts
import { mount } from '@dravenlee/domruler'

const ruler = mount({ position: 'right' })

// 在应用卸载或热更新时调用
ruler.destroy()
```

同一页面重复挂载返回已有实例，位置参数仅在首次挂载时生效。`destroy()` 移除面板、观察器与事件监听器，允许再次挂载。

## 操作

| 操作 | 结果 |
| --- | --- |
| 按住 Control 悬停 | 指向同一元素 40 毫秒后，线框与浮窗同步更新。快速划过其他元素时保留上一次预览，松开即隐藏 |
| Control + 点击 | 直接检查或换选元素。macOS 使用 Control 键 |
| 锁定后按住 Control 悬停其他元素 | 同时显示间距及对应边缘偏移，单位为 CSS px。只想测距时可用 Option / Alt |
| 面板顶部位置按钮 | 切换左侧、右侧或底部停靠 |
| 面板顶部向上箭头 | 选中 DOM 父级 |
| 点击样式值 | 查看该属性的计算值、匹配声明、继承链与 CSS 变量 |
| CSS 页签 | 查看并复制选中元素的常用计算样式 |
| Esc | 清除线框并关闭面板 |

按住 Control 时，玫红色线框标出悬停元素，青绿色线框标出已锁定的元素。线框显示元素在视口中的外接矩形，X、Y 相对父元素的外接矩形。橙红色线条显示实测间距，可能与 CSS 的 margin 或 gap 不同。面板只读，不修改选中元素。

样式来源根据浏览器允许读取的 CSS 规则推断。跨域样式表、复杂嵌套、容器查询或动画可能影响溯源，请以浏览器计算值为准。检查范围为当前文档，不穿透 iframe。启用后会占用 Control + 点击手势，建议仅在开发或验收页面引入。

## 本地开发

在源码仓库中使用 Node.js 24 和 pnpm 11。测试通过 Playwright Core 调用本机 Chrome，也可用 `CHROME_PATH` 指定 Chromium 可执行文件。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

构建后打开 `demo/index.html` 即可试用。修改 `src/` 中的 TypeScript 源码后重新构建。根目录的 `ui-ruler.js` 是兼容旧引用路径的构建副本。
