# 参与 Filling 开发

修正文档、补充复现步骤、提交测试和改进功能都很有帮助。如果想讨论新功能或较大的接口变动，可以先发起 [Discussion](https://github.com/ProsperousEnding/Filling/discussions) 说明使用场景。

## 反馈问题

在 [Issues](https://github.com/ProsperousEnding/Filling/issues) 搜索相同现象。还没有相关记录时，选择[问题报告](https://github.com/ProsperousEnding/Filling/issues/new?template=bug.yml)或[功能建议](https://github.com/ProsperousEnding/Filling/issues/new?template=feature.yml)。

使用 Starter 时，提供 `filling.config.json` 里的 `revision`。直接运行框架时，提供 `git rev-parse HEAD` 的输出。附上能复现问题的最小 Markdown、TOML 或操作步骤。请从日志、截图和示例中移除密钥、私人文章和个人信息。

## 准备开发环境

使用 Git、Node.js 24 和 pnpm 10。先 Fork 仓库，然后在自己的副本上创建分支。

```bash
git clone https://github.com/你的用户名/Filling.git
cd Filling
git switch -c fix/article-cover
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 输出的地址。默认首页为 `http://localhost:5173/`，本地后台为 `http://localhost:5173/admin/config/`。后台保存会写入工作区，提交前请检查 `git diff`。

| 想修改的内容                     | 常用位置                                          |
| -------------------------------- | ------------------------------------------------- |
| 组件、视图、路由、内容服务和状态 | `src/framework/`                                  |
| 站点启动、本地和在线管理界面     | `src/site/`                                       |
| 示例配置、文章和图片             | `blog/config/`、`blog/content/`、`public/images/` |
| 构建和校验                       | `scripts/`                                        |
| 在线管理接口                     | `worker/src/`                                     |
| 自动化测试                       | `tests/`，固定内容样本在 `tests/fixtures/blog/`   |

## 验证改动

- 文档改动请预览 Markdown，检查相对链接、配置字段与示例命令。新增演示图片时，请在 [图片来源清单](docs/image-provenance.csv) 里记录来源和授权信息。
- 修改代码后，运行 `pnpm lint` 和 `pnpm test`。修复问题时，尽量补一个能复现原现象的测试。
- 影响站点或组件库时，运行 `pnpm build`、`pnpm test:site`、`pnpm build:lib` 和 `pnpm test:package`。页面有可见变化时附上桌面或移动端截图。
- 交互改动请运行 `pnpm test:e2e`。修改分页、路由或内容加载时，可再运行 `pnpm test:scale`。修改 Worker 时运行 `pnpm worker:check`，该命令只做本地试构建。

首次运行浏览器测试前安装浏览器。需要完整验证时可运行 `pnpm check`。

```bash
pnpm exec playwright install chromium webkit
pnpm check
```

浏览器测试和内容规模测试使用临时样本站点。实际演示站的静态页面、资源路径和体积由 `pnpm test:site`、`pnpm test:bundle` 单独验证。

## 提交 Pull Request

沿用两空格缩进、Vue 3 `<script setup>` 和现有命名风格。使用 Prettier 格式化改动部分，避免重排无关代码。提交信息以 `fix:`、`add:` 或 `docs:` 等前缀概括目的，例如 `fix: 修正子路径部署时的文章封面地址`。

在 PR 中说明原问题、影响范围、验证结果和关联的 Issue 或配置文件。对于新增设置，请说明未设置时的默认行为，以及已有站点是否需要调整配置。
