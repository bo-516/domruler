# 开发与发布

## 本地验证

使用 Node.js 24 和 `package.json` 指定的 pnpm 版本。浏览器测试会使用本机 Chrome，也可以通过 `CHROME_PATH` 指定 Chromium 可执行文件。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

`pnpm test` 会先构建，再运行浏览器测试。直接打开 `demo/index.html` 即可试用本地构建。

| 目录 | 用途 |
| --- | --- |
| `src/` | TypeScript 源码，含手势处理、测距、设计面板和 CSS 溯源 |
| `demo/` | 可直接打开的 HTML 示例 |
| `scripts/` | 构建脚本 |
| `test/` | 浏览器和包入口测试 |
| `dist/` | 生成的 ESM、独立脚本和类型声明 |

`pnpm build` 同时更新根目录的 `ui-ruler.js`，保留已有页面的引用路径。生成文件由 Git 忽略，源码和 `pnpm-lock.yaml` 随仓库管理。

## 发布到 npm

先核对 `package.json` 中的包名、版本和发布目标。首次发布时可以直接使用当前版本。已发布的版本号不可重复使用。

```sh
pnpm run release:dry
```

预演会运行测试和打包流程，并显示待发布的文件。核对清单中包含 README、包元数据、四个公开构建文件，以及适用的许可证。预演不会上传包或生成本地安装包。

确认使用的 npm 账号有发布权限。若未登录或凭据已过期，先运行 `npm login`，再运行 `npm whoami` 检查账号。

```sh
npm publish --access=public
```

这条命令会将当前版本公开发布至 npm。发布后可运行 `npm view @dravenlee/domruler version` 核对版本。

只有需要离线安装或把安装包交给其他人时才需要 `npm pack`。每个版本生成一个 `dravenlee-domruler-<版本>.tgz`，可在使用后删除。只想核对包内容时使用 `npm pack --dry-run`。
