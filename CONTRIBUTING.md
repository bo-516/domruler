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
| `scripts/` | 构建与 npm 发布脚本 |
| `test/` | 浏览器和包入口测试 |
| `dist/` | 生成的 ESM、独立脚本和类型声明 |

`pnpm build` 同时更新根目录的 `ui-ruler.js`，保留已有页面的引用路径。生成文件由 Git 忽略，源码和 `pnpm-lock.yaml` 随仓库管理。

## 发布到 npm

### 本地预演

```sh
pnpm run release:dry
pnpm run release:dry patch --allow-dirty
pnpm run release --help
```

预演会检查分支和工作区，运行类型检查、构建、测试和 `npm pack --dry-run`。打包清单显示当前版本，末行显示计划发布的版本。预演不会查询 npm、修改版本、生成压缩包或推送 Git。

### 正式发布

先用 `npm whoami` 核对账号，必要时运行 `npm login`。默认要求在干净的 `main` 分支上，已配置 `origin` 且目标标签尚未使用。脚本会核对 npm 登录状态和版本是否已发布，重复执行本地检查，再公开发布到 `package.json` 指定的 npm 仓库。

按需选择一条命令。省略版本参数等同于 `current`。

| 命令 | 用途 |
| --- | --- |
| `pnpm run release current` | 发布当前版本，适合首次发布 |
| `pnpm run release patch` | 递增修订号 |
| `pnpm run release minor` | 递增次版本号 |
| `pnpm run release major` | 递增主版本号 |
| `pnpm run release 0.2.0-beta.1 --tag beta` | 发布高于当前版本的指定预发布版本 |
| `pnpm run release current --no-git` | 只发 npm，适用于未配置 Git 远端的项目 |

默认 npm 标签为 `latest`，预发布时请显式指定 `--tag beta` 等标签。可用 `--otp <验证码>` 传递 npm 一次性验证码，`--branch <名称>` 指定发布分支。`--allow-dirty` 允许使用未提交的工作区内容，发布包可能与 Git 标签不一致。

升级版本时脚本先更新 `package.json`。npm 发布成功后，脚本只提交该文件，创建 `v<版本号>` 标签并一起推送分支与标签。`current` 只为当前 HEAD 创建并推送标签。随后脚本会尝试通过 GitHub CLI 创建 Release，失败时会打印可补跑的命令。`--no-git` 跳过全部 Git 和 GitHub 操作，升级后的版本仍保留在本地。

若上传报错，先用 `npm view @dravenlee/domruler@<版本号> version` 核对结果。若 npm 已收到该版本，只需补齐 Git 和 GitHub 操作。若确认尚未发布且本地版本已升级，先核对并提交版本改动，再用 `current` 重试。

仅需本地安装包时运行 `npm pack`，只检查文件清单时运行 `npm pack --dry-run`。
