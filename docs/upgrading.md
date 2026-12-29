# 升级与回退

先检查站点仓库根目录。存在 `filling.config.json` 和 `scripts/filling.mjs` 时，按 Starter 的方式升级。如果你直接维护 `src/framework/`，请看[直接使用框架源码](#直接使用框架源码)。

## 兼容性

| 项目         | v0.1.0 的验证环境与约定                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| 开发和构建   | Git、Node.js 24、pnpm 10。仓库使用 `pnpm@10.32.1`                                                       |
| Starter      | `filling.config.json` 的 `repository` 指向 `ProsperousEnding/Filling`，`revision` 是完整的 40 位提交 ID |
| 内容         | 文章和配置放在 `blog/`，站点图片及图标放在 `public/images/` 和 `public/icons/`                          |
| 发布         | 静态文件输出到 `dist/`。发布在子路径时，检查资源、封面和文章地址是否带有正确前缀                        |
| 可选在线管理 | 单独维护 Worker 的绑定、变量和部署。只更新站点版本不会自动发布 Worker                                   |

## 使用 Starter 升级

1. 停止本地预览，提交当前要保留的改动。用 `git status --short` 确认哪些文件属于这次升级。
2. 在站点仓库中运行以下命令。第一次获取版本需要联网。

   ```bash
   pnpm filling update v0.1.0
   git diff -- filling.config.json
   pnpm dev
   ```

3. 核对首页、文章详情、搜索结果和图片。使用本地管理的站点还应打开 `/admin/config/` 检查配置。
4. 预览满意后，提交 `filling.config.json` 并按[站点的发布流程](https://github.com/ProsperousEnding/Filling-Starter#构建和发布)部署。

传入版本标签时，脚本会解析对应提交，再用当前站点构建并检查静态页面。目标与已锁定的提交相同时会直接返回。构建未通过时，版本文件保留原值。`.filling/` 是本地缓存，不要在这里修改文章或配置。

使用 `pnpm filling update` 可以试用 `main` 的最新提交。需要复现某一次构建时，可以传入对应的完整提交 ID。新版本的改动见[版本记录](../CHANGELOG.md)。

## 回退 Starter

用 `git log -p -- filling.config.json` 找到上一个可用的 `revision`。将下方示例中的框架提交 ID 换成该值。

```bash
pnpm filling update bc2fd994b1cc19f2b6548fd6ce83ae092c827128
pnpm build
```

确认后提交版本文件并重新部署。若旧版不识别最近新增的配置，请对照站点历史检查相应 TOML 文件。升级命令不会回退文章、外部数据库或 Worker 部署。

## 直接使用框架源码

先在独立分支中查看目标版本与本地代码的差异。若 `origin` 指向自己的仓库，可直接从框架仓库取回标签。

```bash
git fetch https://github.com/ProsperousEnding/Filling.git tag v0.1.0
git diff --stat HEAD v0.1.0
```

合并前重点核对自定义组件、路由、构建脚本、域名与 `blog/`、`public/` 下的个人内容。保留自己的部署设置。整合后用 `pnpm install --frozen-lockfile` 安装依赖，执行 `pnpm build` 和 `pnpm test:site`。如果需要回退，可以重新部署上一个已验证的站点提交。
