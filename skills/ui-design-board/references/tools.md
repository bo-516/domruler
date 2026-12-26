# 从基准到验收

用独立于成稿的状态清单和原页基准查漏。缺基准时只报告已检查的项目，不能把结构通过当作还原通过。

## 最小流程

从已安装的 `@dravenlee/domruler/board` 或本 Skill 的 `./scripts/index.mjs` 导入。用 CDN 时将同版本 `scripts/` 和 `assets/board.html` 按原结构存到临时目录。也可在临时目录 `npm pack @dravenlee/domruler@{V} --ignore-scripts` 后解包。只运行可信模块，复用现有 Playwright，无需在业务项目安装依赖。

下面的 `page` 已打开本地样例，首张卡片的按钮仅打开详情。按实际流程替换操作、等待条件、产品 CSS 和各屏内部 HTML。状态取舍由 Agent 根据证据决定。

```js
import { capture, createStateMap, renderBoard, saveBoard, validateBoard } from './scripts/index.mjs'

export async function build({browser, page, source, css, listHTML, detailHTML, ruler = false}) {
  const list = await capture(page)
  await page.locator('article button').first().click()
  await page.locator('dialog[open]').waitFor()
  await page.mouse.move(0, 0) // 此处是空白区域，避免保留无关悬停样式
  const detail = await capture(page)
  const stateMap = createStateMap({
    states: ['list', 'detail'],
    edges: [['list', '查看详情', 'detail'], ['detail', '关闭', 'list']]
  })
  const rows = [[
    {id:'list', title:'列表', className:'phone', html:listHTML},
    {id:'detail', title:'详情', className:'phone', html:detailHTML}
  ]]
  const html = renderBoard({title:'课程', css, rows, stateMap, ruler})
  const file = saveBoard(source, html)
  const result = await validateBoard(browser, file, {stateMap, baselines:{list, detail}})
  return {file, result}
}
```

- `source` 为源文件路径，`saveBoard` 第三参可传编号，指定位置被占用会拒绝覆盖。修稿复用返回路径。每行一组，`css` 写明画板尺寸，`note` 放说明。仅当旁边有标注脚本时启用 `ruler`。
- `states` 中字符串代表同名整屏。局部写 `{id:'focus',screen:'fields',variant:'focus',component:'search'}`，对应画板内唯一的 `data-variant` 和可选 `data-component`。合并写 `{id:'clear',merge:'list',reason:'恢复原列表'}`。可加 `evidence` 为 `observed`、`inferred` 或 `proposed`。默认首态入口，多入口设 `start:['a','b']`。`edges` 覆盖分支、回退和重试，保留触发条件。每对画板生成一个跳转。多种触发可在起点画板传 `actions:{fields:'聚焦或报错'}` 简写。
- `capture(page)` 默认取当前视口和最多 40 个常用节点。局部传 `{root:'main label',nodes:{field:':scope',input:'input'}}`。自选间距传 `{nodes:{a:'.title',b:'.actions'},gaps:[['a','b','y']]}`。同名节点选择器改变时传 `selectors:{list:{a:'h1',b:'footer'}}` 给验证器。基准键用整屏或变体 ID。
- 截图只留本机内存，不进入 JSON 或设计稿。复用同一进程的原始基准，`pixels:false` 只取尺寸和样式。按主题和像素比分批验证，只打印结果摘要。模板自带目录、尺寸、跳转和 `[data-screen]` 边框盒。失败按 `issues` 修正再测。
