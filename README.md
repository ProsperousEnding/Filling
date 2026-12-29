<div align="center">
  <h1>Filling</h1>
  <p>
    <a href="https://github.com/ProsperousEnding/Filling/actions/workflows/deploy-pages.yml"><img src="https://github.com/ProsperousEnding/Filling/actions/workflows/deploy-pages.yml/badge.svg?branch=main" alt="构建与部署状态"></a>
    <a href="https://github.com/ProsperousEnding/Filling/releases/latest"><img src="https://img.shields.io/github/v/release/ProsperousEnding/Filling?label=release" alt="最新发布版本"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="Apache-2.0 许可证"></a>
  </p>
  <p>用 Markdown 写文章，用 TOML 或可视化后台管理博客。</p>
  <p>
    <a href="https://github.com/new?template_owner=ProsperousEnding&amp;template_name=Filling-Starter">用模板建站</a> ·
    <a href="https://filling.initzo.com/">在线预览</a> ·
    <a href="#快速开始">快速开始</a> ·
    <a href="./docs/configuration.md">配置参考</a> ·
    <a href="#管理后台">管理后台</a> ·
    <a href="#部署到-github-pages">部署到 GitHub Pages</a>
  </p>
</div>

Filling 是一个基于 Vue 3 和 Vite 的静态博客框架。文章、配置和仓库图片都保存在项目里，可以用 Git 管理版本。博客支持全文搜索、RSS、评论和多种文章布局。构建后的 `dist/` 可直接部署到静态托管服务。需要在线管理时，再接入 GitHub App 和 Cloudflare Worker。

![Filling 桌面端首页的推荐文章、最新文章和分类侧栏](./docs/screenshots/home-overview.webp)

<details>
  <summary><strong>展开查看手机首页、文章详情和其他页面</strong></summary>

  <table>
    <tr>
      <th width="78%"><a href="https://filling.initzo.com/article/config-site-and-theme/">文章详情</a></th>
      <th width="22%"><a href="https://filling.initzo.com/">首页</a></th>
    </tr>
    <tr>
      <td valign="top"><img src="./docs/screenshots/article-page-background.webp" alt="以文章封面为背景的阅读页，包含目录和正文"></td>
      <td valign="top"><img src="./docs/screenshots/mobile-home.webp" alt="手机深色模式下的推荐文章列表"></td>
    </tr>
  </table>

| [文章列表](https://filling.initzo.com/articles/)                             | [归档](https://filling.initzo.com/archive/)                           |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| ![双栏文章卡片，显示封面、摘要和标签](./docs/screenshots/menu-articles.webp) | ![按年份和月份整理的文章时间线](./docs/screenshots/menu-archive.webp) |

| [分类](https://filling.initzo.com/category/)                           | [标签](https://filling.initzo.com/tag/)                        |
| ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| ![按配置和部署分类的文章列表](./docs/screenshots/menu-categories.webp) | ![标签、文章数量和相关内容](./docs/screenshots/menu-tags.webp) |

| [友链](https://filling.initzo.com/friends/)                                 | [关于](https://filling.initzo.com/about/)                         |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![包含站点图标、简介和标签的友链卡片](./docs/screenshots/menu-friends.webp) | ![用 Markdown 编写的博客介绍](./docs/screenshots/menu-about.webp) |

| [全文搜索](https://filling.initzo.com/search/?q=封面)                    | [留言板](https://filling.initzo.com/guestbook/)                       |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| ![搜索“封面”时高亮匹配词的文章摘要](./docs/screenshots/menu-search.webp) | ![留言指南和 giscus 留言表单](./docs/screenshots/menu-guestbook.webp) |

[公开图片库](https://filling.initzo.com/images/)支持按文件名和来源筛选图片，复制直链或 Markdown。

![公开图片库的筛选条件、来源标注和复制按钮](./docs/screenshots/menu-gallery.webp)

</details>

## 快速开始

### 搭建自己的博客

1. [用 Filling Starter 创建仓库](https://github.com/new?template_owner=ProsperousEnding&template_name=Filling-Starter)，把新仓库克隆到本地。
2. 准备 Git、Node.js 24 和 pnpm 10。在新仓库根目录运行 `pnpm dev`。首次启动会联网下载锁定的框架和依赖。
3. 打开终端显示的地址，访问 `/admin/config/` 设置站名和个人资料，或直接编辑 `blog/config/`。把示例文章换成自己的 Markdown。

文章、图片和设置保存在你的站点仓库中。模板默认关闭线上管理和评论。发布前请按 [Starter 部署说明](https://github.com/ProsperousEnding/Filling-Starter#构建和发布) 配置域名和构建产物。

### 开发框架或运行演示站

推荐使用 Node.js 24 和 pnpm 10，与仓库的持续集成环境保持一致。

```bash
git clone https://github.com/ProsperousEnding/Filling.git
cd Filling
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 在终端显示的地址。默认端口为 `5173`，如果端口不同，请使用终端显示的端口。

- **浏览博客**　打开 [本地首页](http://localhost:5173/)，修改 Markdown 或 TOML 后即可预览变化。
- **管理站点**　打开 [本地后台](http://localhost:5173/admin/config/)，确认右上角显示“本地开发”。本地模式无需 GitHub 登录，保存会直接写入项目文件。
- **写第一篇文章**　在 [blog/content/articles/](./blog/content/articles/) 新建 `hello-world.md`，填入下面的内容。

```markdown
---
title: 我的第一篇文章
date: 2026-12-28
description: 记录搭建博客的第一天。
category: 随笔
tags: [写作, 博客]
---

今天，我开始在这里写作。
```

保存后，在首页或文章列表中打开这篇文章。省略 `cover` 时，框架会按站点的封面设置选图。`sticky`、`featured` 和 `weight` 可调整排序，`home_hidden` 可将文章从首页隐藏并保留独立地址。详见[写作指南](./blog/content/articles/config-content-and-pages.md)和 [Frontmatter 字段](./docs/configuration.md#文章-frontmatter)。

## 版本与升级

使用 Starter 的站点在 `filling.config.json` 里锁定框架提交。保留现有文章、配置和图片，在站点根目录执行以下命令，切换到首个正式版本。

```bash
pnpm filling update v0.1.0
git diff -- filling.config.json
pnpm dev
```

升级命令会先用当前内容试构建，通过校验后才写入新的提交 ID。预览确认后，提交 `filling.config.json`。省略版本号会跟随 `main`。直接克隆框架的项目请使用 Git 管理版本。

[版本记录](./CHANGELOG.md) · [升级、兼容性与回退](./docs/upgrading.md) · [所有发布版本](https://github.com/ProsperousEnding/Filling/releases)

## 管理后台

桌面端可以在工作台查看最近文章和待保存的设置。手机端也能调整导航顺序、隐藏菜单项或停用页面。

<table>
  <tr>
    <th width="78%">工作台</th>
    <th width="22%">菜单</th>
  </tr>
  <tr>
    <td valign="top"><img src="./docs/screenshots/admin-overview.webp" alt="本地工作台的文章和友链数量、最近文章及常用操作"></td>
    <td valign="top"><img src="./docs/screenshots/admin-menus.webp" alt="手机深色模式下调整导航顺序、菜单显示和页面启停"></td>
  </tr>
</table>

<details>
  <summary><strong>展开查看文章、友链、布局、扩展和图片管理界面</strong></summary>

| [文章管理](./blog/content/articles/)                                      | [友情链接](./docs/configuration.md#个人资料与友链)               |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![按标题、分类或标签查找本地文章](./docs/screenshots/admin-articles.webp) | ![查找、添加和排序友情链接](./docs/screenshots/admin-links.webp) |

| [侧栏布局](./docs/configuration.md#站点与首页)                        | [扩展功能](./blog/content/articles/config-optional-features.md)                  |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![调整侧栏组件的顺序和显示状态](./docs/screenshots/admin-layout.webp) | ![管理评论、留言板、赞助和 Markdown 扩展](./docs/screenshots/admin-plugins.webp) |

| [图片库](./docs/admin-workspace.md#图片库)                                 | [文章封面](./docs/admin-workspace.md#编辑封面与收录链接)                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![管理仓库图片、查看来源并复制链接](./docs/screenshots/admin-gallery.webp) | ![选择封面库并设置文章封面分配方式](./docs/screenshots/admin-cover.webp) |

| [站点设置](./docs/configuration.md#站点与首页)                            | [添加图床](./docs/admin-workspace.md#配置图床)                                   |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![修改站点名称、描述、地址和页脚](./docs/screenshots/admin-settings.webp) | ![填写外部图床上传接口和认证信息的空白表单](./docs/screenshots/admin-hosts.webp) |

</details>

桌面端按 `⌘K` 或 `Ctrl+K` 搜索设置，手机端点顶部的页面名称。输入“头像”或“版权文字”即可定位到对应字段。更多操作见[后台指南](./docs/admin-workspace.md)。

| 操作         | 本地开发                           | 线上管理                                                                     |
| ------------ | ---------------------------------- | ---------------------------------------------------------------------------- |
| 进入后台     | `pnpm dev` 后访问 `/admin/config/` | 配好 [Worker 和 GitHub App](./docs/online-admin-setup.md) 后使用 GitHub 登录 |
| 编辑文章     | 在编辑器中修改 Markdown            | 从工作台跳转到 GitHub 编辑                                                   |
| 保存设置     | 预览差异，确认后写入本地 TOML      | 合并为一次仓库提交，在发布记录中跟踪部署                                     |
| 管理仓库图片 | 写入本地图片和来源清单             | 确认后独立提交，部署完成后直链生效                                           |

设置草稿会保存在当前浏览器。遇到同一文件的远端修改时，先核对差异，再选择保留草稿或采用远端版本。**弹窗内未确认的输入和上传队列只保留在当前页面**，刷新前请先保存。详见[草稿与返回操作](./docs/admin-workspace.md#弹窗与返回)。

## 配置自己的博客

先修改 [site.toml](./blog/config/site.toml) 中的 `title`、`description` 和 `site_url`，再到 [profile.toml](./blog/config/profile.toml) 填写昵称、头像和社交链接。其余设置按需调整。

| 想做什么                              | 从哪里开始                                                                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 调整首页、侧栏和菜单                  | [站点与首页](./docs/configuration.md#站点与首页) · [页面与菜单](./docs/configuration.md#页面与菜单)                                |
| 更换主题、背景和文章封面              | [theme.toml](./blog/config/theme.toml) · [cover.toml](./blog/config/cover.toml) · [主题与封面](./docs/configuration.md#主题与封面) |
| 编辑关于页和友链                      | [about.md](./blog/content/about.md) · [links.toml](./blog/config/links.toml)                                                       |
| 接入 giscus 或 utterances             | [comment.toml](./blog/config/comment.toml) · [评论配置](./docs/configuration.md#评论)                                              |
| 开启留言板、公告、统计或赞助          | [可选配置](./blog/config/optional/) · [功能指南](./blog/content/articles/config-optional-features.md)                              |
| 配置提示块、Mermaid、KaTeX 和代码高亮 | [Markdown 增强](./docs/configuration.md#markdown) · [代码块](./docs/configuration.md#代码块)                                       |

配置文件位于 [blog/config/](./blog/config/README.md)。未填写的字段由框架补齐。使用管理后台时，请保留受管理的 TOML 文件，暂时不用的功能可通过开关关闭。

### 页面与导航

内置页面包括首页、文章、分类、标签、归档和搜索。在后台关闭“显示”会隐藏菜单入口，已有链接仍可访问。停用页面后，原地址也将失效。

要添加独立的“笔记”页，先在 `blog/content/notes.md` 写好正文，再将下面的配置追加到 `site.toml` 末尾。

```toml
[[menus.pages]]
key = "notes"
title = "笔记"
component = "context"
file = "notes.md"
```

内容目录还可选用列表、卡片、网格或时间线布局，并分别设置排序和分页。

### 图片与封面

- **仓库图片**　在[图片库](./docs/admin-workspace.md#图片库)上传，或手动将文件放入 `public/images/` 并更新 [来源清单](./docs/image-provenance.csv)。发布后可在 `/images/` 复制直链和 Markdown。上传会保留原图和 EXIF，请先检查定位信息和授权。
- **封面库**　在“文章封面”里管理多组图片，支持混用仓库路径和外部直链。上传时可以选择加入已保存的图片列表。开启“固定文章封面”可保持分配稳定。已有配置优先读取非空的 `source_urls`，也兼容 `style_urls`。
- **外部图床**　可直接收录 HTTPS 图片链接，也可以[配置多个上传接口](./docs/admin-workspace.md#配置图床)。线上使用外部图床管理功能时，需要为站点配置[独立的 D1 数据库](./docs/online-admin-setup.md#可选的外部图床)。用于公开文章或配置的图片地址会随站点发布。

## 部署到 GitHub Pages

1. 将项目放到自己的 GitHub 仓库。在 `Settings → Pages` 中将发布来源选为 `GitHub Actions`。
2. 核对根目录的 `CNAME` 和 `site_url`。使用自己的域名时替换示例域名，使用默认 GitHub Pages 地址时移除 `CNAME`。需要覆盖自动推断的地址时，在仓库变量中设置 `PAGES_SITE_URL` 和 `PAGES_BASE_PATH`，例如 `https://example.github.io` 和 `/Filling/`。
3. 推送到默认分支，在 `Actions` 中查看 [Deploy GitHub Pages](./.github/workflows/deploy-pages.yml)。检查通过后，工作流会发布静态站点。

只发布博客无需部署 Worker。需要在线管理时，请先按[线上部署指南](./docs/online-admin-setup.md)配置自己的服务地址、GitHub App 和 Cloudflare Secret，再按需启用 `DEPLOY_WORKER`。请勿把密钥写入 TOML 或提交到仓库。

也可以在本地构建并预览静态产物，再将 `dist/` 发布到其他静态托管服务。

```bash
pnpm build
pnpm exec vite preview
```

构建会生成预渲染 HTML、静态资源、RSS、站点地图、`robots.txt` 和 `404.html`。预览构建产物时，管理后台使用线上接口。本地文件编辑请使用 `pnpm dev`。

## 开发与验证

首次运行浏览器测试前安装 Chromium 和 WebKit。`pnpm check` 包含完整构建和功能回归，截图对照单独执行。

```bash
pnpm exec playwright install chromium webkit
pnpm check
pnpm test:visual
```

| 命令                                             | 用途                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `pnpm build:config` / `pnpm build:content-index` | 校验站点配置或重新生成内容与搜索索引                               |
| `pnpm test`                                      | 运行单元与 Vue 组件测试                                            |
| `pnpm test:site`                                 | 构建后按实际配置核对路由、分页、预渲染和资源                       |
| `pnpm test:bundle`                               | 构建后检查首页 gzip 体积，JavaScript 上限 111 KiB，CSS 上限 28 KiB |
| `pnpm test:e2e` / `pnpm test:visual`             | 验证 Chromium 和 WebKit 中的交互，或对照 Chromium 截图             |
| `pnpm test:scale`                                | 分别构建并检查 0、5、6、12 和 100 篇文章的站点                     |
| `pnpm build:lib` / `pnpm test:package`           | 构建 `dist-lib/` 并验证组件库导出                                  |
| `pnpm worker:check`                              | 试构建 Worker，不发布                                              |
| `pnpm audit` / `pnpm audit:prod`                 | 检查全部依赖或生产依赖                                             |

<details>
  <summary>项目结构、加载策略与持续集成</summary>

框架组件、视图、路由、内容适配器和状态管理位于 [src/framework/](./src/framework/)，站点装配和后台位于 [src/site/](./src/site/)。[scripts/](./scripts/) 负责构建与校验，[worker/](./worker/) 提供线上管理接口。

首页只内嵌当前页面需要的数据。翻页和站内导航按需获取完整内容索引与带哈希的封面分配表，搜索时再加载全文索引。体积检查覆盖静态依赖、预加载、内嵌状态和首次交互前的实际请求。本文的前台截图使用 `COVER_POOL_SEED=readme pnpm build` 固定封面分配。默认构建时，随机封面可能与截图不同。

浏览器、截图和内容规模测试使用[固定样本](./tests/fixtures/blog/)，在临时项目副本中执行。真实站点产物由 `test:site` 和 `test:bundle` 单独检查。

默认分支推送只有在能确认与上一次成功部署之间仅变更文章、配置、图片或来源清单时才跳过依赖审计。PR、手动运行和变更范围不明的推送会执行完整审计。[每周审计](./.github/workflows/audit.yml)独立运行。构建和功能回归始终保留。

</details>

## 反馈与贡献

- [报告问题](https://github.com/ProsperousEnding/Filling/issues/new?template=bug.yml)或[提出功能建议](https://github.com/ProsperousEnding/Filling/issues/new?template=feature.yml)。使用和配置问题也可以到 [Discussions](https://github.com/ProsperousEnding/Filling/discussions) 交流。
- 准备提交代码时，请先阅读[贡献指南](./CONTRIBUTING.md)，其中列出了不同改动对应的验证命令。

框架代码采用 [Apache-2.0 许可证](./LICENSE)。使用演示站图片前，请单独核对[图片来源清单](./docs/image-provenance.csv)中的授权信息。

[社区交流 · LINUX DO](https://linux.do/)
