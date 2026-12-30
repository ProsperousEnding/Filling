# 线上配置管理部署说明

本文记录 Filling 线上配置管理所需的 Cloudflare Worker 和 GitHub App 设置。管理端通过 GitHub OAuth 验证管理员，再由 Worker 在允许范围内管理 TOML 配置、仓库图片和来源清单，提交后交给现有 GitHub Actions 重新构建和发布站点。

项目已经包含 Worker API 和 `/admin/config` 管理页面。完成本页的变量配置、GitHub App 设置和 Worker 部署后即可使用。

升级时请同时更新站点和 Worker。后台从已登录的配置接口读取目标仓库与分支，生成“写文章”和“编辑”链接。旧版 Worker 未返回仓库信息时，这两个入口会隐藏。各页面的操作说明见[管理后台使用说明](./admin-workspace.md)。

## 服务地址

- 博客地址：`https://filling.initzo.com`
- Worker 正式地址：`https://filling-config-api.initzo.com`
- OAuth 回调地址：`https://filling-config-api.initzo.com/auth/github/callback`
- Worker 名称：`filling-config-api`

如果暂未启用自定义域名，可以临时使用 Cloudflare 提供的 `workers.dev` 地址，并将 GitHub App 的 Callback URL 和 `GITHUB_CALLBACK_URL` 同时改成对应地址。

不要将 `filling.initzo.com` 绑定到 Worker。博客继续由 GitHub Pages 托管，Worker 只使用独立的 `filling-config-api.initzo.com` 子域名。

## Cloudflare Worker

在 Cloudflare Dashboard 中进入 `Workers & Pages`，创建名为 `filling-config-api` 的 Worker。正式环境使用：

```text
Settings > Domains & Routes > Add > Custom Domain
```

绑定：

```text
filling-config-api.initzo.com
```

### 普通变量

在 `Settings > Variables and Secrets` 中以 `Text / Plaintext` 类型添加：

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `ADMIN_GITHUB_USER_ID` | `90754592` | 管理员不可变 GitHub 数字 ID |
| `ADMIN_ORIGIN` | `https://filling.initzo.com` | 允许访问 API 的管理端来源，不加末尾 `/` |
| `GITHUB_BRANCH` | `main` | 仓库默认分支，不能写成 `main4` |
| `GITHUB_CALLBACK_URL` | `https://filling-config-api.initzo.com/auth/github/callback` | 必须与 GitHub App Callback URL 完全一致 |
| `GITHUB_CLIENT_ID` | GitHub App 的 Client ID | OAuth 公开客户端标识 |
| `GITHUB_INSTALLATION_ID` | `155111352` | Filling 仓库上的 App 安装 ID |
| `GITHUB_OWNER` | `ProsperousEnding` | 仓库所有者 |
| `GITHUB_REPO` | `Filling` | 仓库名称 |

修改变量后需要保存并部署，使新配置进入当前 Worker 版本。

### 部署 Worker 代码

项目根目录已经提供 `worker/wrangler.jsonc`，其中 Worker 名称和自定义域名均为 `filling-config-api`：

```json
"cache": {
  "enabled": true
}
```

首次部署时依次执行以下命令。

```bash
pnpm install
pnpm worker:check
pnpm exec wrangler login
pnpm worker:deploy
```

`keep_vars = true` 已开启，命令行部署不会清除 Cloudflare Dashboard 中已有的变量和 Secret。部署完成后检查：

```bash
curl https://filling-config-api.initzo.com/health
```

正常响应应包含 `"ok":true` 和 `"configured":true`，不会返回任何变量或密钥的真实值。

封面库支持仓库图片和外部直链。此 Worker 不提供远程图片代理，使用直链时请将 `blog/config/cover.toml` 中的 `image_proxy_url` 留空。

### 自动部署 Worker

Pages 工作流会先执行 `pnpm worker:check`。需要在默认分支通过检查后自动发布 Worker 时，在 GitHub 仓库的 Actions 配置中添加：

| 类型 | 名称 | 值 |
| --- | --- | --- |
| Actions Variable | `DEPLOY_WORKER` | `true` |
| Actions Variable | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID |
| Actions Secret | `CLOUDFLARE_API_TOKEN` | 具有 Worker 部署权限的 API Token |

`DEPLOY_WORKER` 未设为 `true` 时，部署任务会明确跳过，不影响普通 fork 或只发布 Pages 的仓库。任务发布 `worker/wrangler.jsonc` 后会继续检查 `/health`，并确认已经移除旧的 `/image/cover` 代理路由。

### Secret

以下变量必须选择 `Secret` 类型：

| Secret | 说明 |
| --- | --- |
| `GITHUB_CLIENT_SECRET` | GitHub App OAuth Client Secret |
| `SESSION_SECRET` | Worker 加密和签名管理会话所用的随机密钥 |

可以使用下面的命令生成 `SESSION_SECRET`：

```bash
openssl rand -base64 32
```

Secret 的真实值只能直接填写到 Cloudflare，禁止放入代码、TOML、普通环境变量、截图或 Git 仓库。

第一版管理后台使用管理员登录后取得的 GitHub user access token 提交配置，不使用 App installation token，因此不需要配置 `GITHUB_APP_PRIVATE_KEY`。GitHub App 页面显示的 `SHA256:...` 是公钥指纹，不是私钥，也不能作为 Secret 使用。

## GitHub App

在 GitHub 的以下位置创建 App：

```text
Settings > Developer settings > GitHub Apps > New GitHub App
```

建议设置：

| 设置 | 值 |
| --- | --- |
| GitHub App name | `Filling Config Admin`，名称被占用时使用其他唯一名称 |
| Homepage URL | `https://filling.initzo.com` |
| Callback URL | `https://filling-config-api.initzo.com/auth/github/callback` |
| Expire user authorization tokens | 开启 |
| Request user authorization during installation | 关闭，登录时单独授权 |
| Setup URL | 留空 |
| Webhook | 关闭 |
| Installation scope | `Only on this account` |

### 仓库权限

只授予：

```text
Contents: Read and write
Actions: Read-only
Metadata: Read-only
```

其他权限保持 `No access`。`Actions: Read-only` 仅用于管理端展示发布状态；`Contents: Read and write` 用于读取并提交允许修改的配置文件。

### 安装范围

在 GitHub App 设置中执行：

```text
Install App
> ProsperousEnding
> Only select repositories
> Filling
> Install
```

不要选择全部仓库。安装页面地址末尾的数字是 Installation ID，例如：

```text
https://github.com/settings/installations/155111352
```

对应 Cloudflare 变量为：

```text
GITHUB_INSTALLATION_ID=155111352
```

## 已实现的安全边界

Worker API 遵守以下约束：

- 只接受来自 `ADMIN_ORIGIN` 的跨域请求，并使用安全的 HttpOnly 会话 Cookie。
- OAuth 登录后使用不可变 GitHub 用户 ID 校验管理员，不能只比较用户名。
- 配置接口只写入 `src/framework/config/configManifest.js` 列出的 TOML，包括 `blog/config/optional/` 中的受管文件。
- 仓库图片接口只在 `public/images/uploads/` 新增文件，在 `public/images/` 内替换同格式图片或删除已确认的图片。操作同时维护 `docs/image-provenance.csv`，涉及封面库时还会更新 `blog/config/cover.toml`。引用检查读取配置和 Markdown。
- 管理接口不写入文章、工作流、源码或其他仓库路径。外部图床配置、凭据、上传状态和外链记录使用站点专属的私有 D1 数据库，公开使用的图片地址可随文章或封面配置发布。
- 发布前执行字段、TOML 和跨配置依赖校验。
- 使用远端分支当前提交 ID 检测并发修改，冲突时拒绝覆盖。
- 多个配置文件的修改合并成一次提交，避免每个开关触发一次部署。
- 浏览器主题偏好保存在本地，不提交到仓库；文章封面图源由站点配置统一控制。

## 完成检查

- [ ] `https://filling-config-api.initzo.com` 可以访问 Worker。
- [ ] `/health` 返回 `configured: true`。
- [ ] `/image/cover` 返回 404，仓库图片直接从 GitHub Pages 加载，外部图片按其公开地址加载。
- [ ] GitHub App Callback URL 与 `GITHUB_CALLBACK_URL` 完全一致。
- [ ] `GITHUB_BRANCH` 为 `main`。
- [ ] GitHub App 只安装到 `ProsperousEnding/Filling`。
- [ ] `Contents` 为读写权限，`Actions` 为只读权限。
- [ ] `GITHUB_CLIENT_SECRET` 和 `SESSION_SECRET` 使用 Cloudflare Secret 类型。
- [ ] Cloudflare 中没有填写 SHA-256 指纹或 PEM 私钥。
- [ ] 所有变量修改后已经保存并部署。
- [ ] `https://filling.initzo.com/admin/config` 可以打开并完成 GitHub 登录。

## 官方文档

- [Cloudflare Worker Dashboard 入门](https://developers.cloudflare.com/workers/get-started/dashboard/)
- [Cloudflare Worker 自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [Cloudflare Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [注册 GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app)
- [GitHub App 最小权限](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app)
- [安装自己的 GitHub App](https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app)
- [GitHub App 安全建议](https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app)

## 可选的外部图床

仓库图片上传、编辑、替换和删除使用现有 GitHub 登录、仓库权限及分支。新 Worker 的 `GET /api/images` 读取当前仓库图片和版本。写入按顺序调用 `POST /api/images/preview` 和 `POST /api/images/apply`。两步都检查版本，读取引用时拒绝 [GitHub 标记为截断的文件](https://docs.github.com/en/graphql/reference/git#blob)。遇到 409 请刷新图片库重新预览。旧 Worker 仍可通过静态目录浏览图片。

外部图床使用独立的 `/api/image-hosts` 接口。每个站点使用独立的 D1 数据库。一个站点可保存多个上传配置，也可单独收录公开外链。测试上传成功后才可启用接口。只需要仓库图片时，可以跳过以下部署步骤。

1. 运行 `pnpm exec wrangler d1 create filling-media` 或在控制台创建独立数据库，将 ID 设置为部署环境的 `MEDIA_DB_ID`。自定义库名时另设 `MEDIA_DB_NAME`。GitHub Actions 使用仓库同名 Variables。部署脚本据此生成 Git 忽略的 `worker/wrangler.media.jsonc`，绑定名为 `MEDIA_DB`。
2. 在 Worker 的 Secrets 中设置 `MEDIA_ENCRYPTION_KEY`，建议用密码管理器生成并保管至少 32 字节的独立随机密钥。不要写入 TOML、Vite 环境变量或仓库。可选设置 `MEDIA_HOST_ALLOWLIST`，用英文逗号分隔允许的上传域名，只填完整主机名。建议线上设置允许列表，Worker 的 DNS 检查和连接分开进行。
3. 手动部署时在同一个环境依次执行 `pnpm worker:check`、`pnpm worker:media:migrate` 和 `pnpm worker:deploy`。使用 Actions 时，设置 `DEPLOY_WORKER=true` 并给部署令牌授予目标 D1 的编辑权限。部署任务在配置了数据库 ID 后会自动先应用迁移。每次部署均需保留数据库 ID。
4. 登录后台打开“扩展功能 → 图床”，确认能读到图床列表，再按[使用说明](./admin-workspace.md#配置图床)配置接口。私有库不可用时仓库图片管理仍可使用。

如果看到“外部图床尚未启用”，请检查**实际提供后台接口的 Worker** 是否同时绑定了 `MEDIA_DB` 和独立密钥 `MEDIA_ENCRYPTION_KEY`。使用自定义发布脚本时，每次部署都要保留数据库绑定。看到“尚未配置上传接口”则表示已能读取私有库，可以先收录 HTTPS 外链。两种情况下都可以在“仓库图片”中选用站内图片。

密钥轮换时先将原密钥保存为 Worker Secret `MEDIA_PREVIOUS_KEY`，再设置新的 `MEDIA_ENCRYPTION_KEY`。在“图床”中展开“迁移和备份”，点“更新凭据加密”并确认成功，再移除旧密钥。若原密钥遗失，编辑图床时勾选清除旧凭据，重新填写并测试。备份只包含非敏感模板字段和图片记录。
