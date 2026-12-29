# 版本记录

## [v0.1.0](https://github.com/ProsperousEnding/Filling/releases/tag/v0.1.0) · 2026-12-29

首个正式版本。可以直接使用 [Filling Starter](https://github.com/ProsperousEnding/Filling-Starter) 把文章和框架分开维护，也可以克隆框架运行完整演示站。

### 写作与阅读

- 用 Markdown 管理文章，用 TOML 配置菜单、主题、封面和页面布局。支持在本地后台编辑内容、管理图片并预览修改。
- 生成静态文章与列表页面、RSS 和站点地图。支持全文搜索、分类、标签、归档和分页。
- 首页按页加载数据，翻页时再加载更多内容。搜索结果里的本地封面会按站点根路径解析。

### 建站与部署

- Starter 可按版本标签或完整提交 ID 更新框架，在修改版本文件前用当前站点试构建。
- 站点可通过 GitHub Pages 发布，也可将 `dist/` 部署到静态托管服务。需要在线管理时，可选接入 GitHub App 和 Cloudflare Worker。
- 提供 Chromium、WebKit、不同文章数量、站点体积、组件库导出和 Worker 构建检查。

### 升级提示

推荐 Node.js 24、pnpm 10 和 Git。已有 Starter 站点可运行 `pnpm filling update v0.1.0`。直接修改过框架的站点请先阅读[升级与回退指南](./docs/upgrading.md)。本次发布将包中的许可证标识与项目已有的 Apache-2.0 许可证对齐。
