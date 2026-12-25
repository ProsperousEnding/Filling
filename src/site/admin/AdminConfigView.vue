<template>
  <div class="admin-shell">
    <header class="admin-topbar">
      <div class="admin-topbar-brand">
        <Settings2 aria-hidden="true" />
        <div>
          <strong>Filling</strong>
          <span>站点管理</span>
        </div>
      </div>

      <div v-if="session.authenticated" class="admin-topbar-actions">
        <RouterLink class="admin-icon-command" to="/" title="返回网站" aria-label="返回网站">
          <ExternalLink aria-hidden="true" />
        </RouterLink>
        <div class="admin-user">
          <img v-if="session.user?.avatarUrl" :src="session.user.avatarUrl" alt="" />
          <span>{{ session.user?.login }}</span>
        </div>
        <button
          type="button"
          class="admin-icon-command"
          title="退出登录"
          aria-label="退出登录"
          :disabled="publishing"
          @click="handleLogout"
        >
          <LogOut aria-hidden="true" />
        </button>
      </div>
    </header>

    <main v-if="initialState === 'loading'" class="admin-centered-state">
      <LoaderCircle class="admin-spin" aria-hidden="true" />
      <p>正在连接管理服务</p>
    </main>

    <main v-else-if="initialState === 'error'" class="admin-centered-state">
      <CircleAlert aria-hidden="true" />
      <h1>管理服务暂时不可用</h1>
      <p>{{ pageError }}</p>
      <button type="button" class="admin-command" @click="bootstrap">
        <RefreshCw aria-hidden="true" />
        重试
      </button>
    </main>

    <main v-else-if="!session.authenticated" class="admin-login">
      <div class="admin-login-mark" aria-hidden="true">
        <GitHubMark />
      </div>
      <h1>管理员登录</h1>
      <p v-if="pageError" class="admin-login-error">{{ pageError }}</p>
      <a class="admin-command admin-command-primary" :href="loginUrl">
        <GitHubMark aria-hidden="true" />
        使用 GitHub 登录
      </a>
      <RouterLink to="/" class="admin-text-command">返回网站</RouterLink>
    </main>

    <div v-else class="admin-workspace">
      <aside class="admin-navigation" aria-label="配置导航">
        <div v-for="group in navigationGroups" :key="group.key" class="admin-nav-group">
          <h2>{{ group.label }}</h2>
          <button
            v-for="file in group.files"
            :key="file.key"
            type="button"
            class="admin-nav-item"
            :class="{ 'admin-nav-item-active': selectedKey === file.key }"
            @click="selectFile(file.key)"
          >
            <span>{{ file.title }}</span>
            <i v-if="isFileDirty(file)" aria-label="有未发布修改" />
          </button>
        </div>
      </aside>

      <section class="admin-editor-shell">
        <div class="admin-mobile-file-select">
          <label for="admin-current-file">配置模块</label>
          <select id="admin-current-file" :value="selectedKey" class="admin-control" @change="selectFile($event.target.value)">
            <option v-for="file in files" :key="file.key" :value="file.key">
              {{ file.title }}
            </option>
          </select>
        </div>

        <header v-if="selectedFile" class="admin-editor-header">
          <div>
            <div class="admin-editor-title-line">
              <h1>{{ selectedFile.title }}</h1>
              <span v-if="isFileDirty(selectedFile)" class="admin-dirty-label">未发布</span>
            </div>
            <p>{{ selectedFile.description }}</p>
            <code>{{ selectedFile.path }}</code>
          </div>

          <div class="admin-editor-controls">
            <div class="admin-view-tabs" role="tablist" aria-label="编辑方式">
              <button
                type="button"
                role="tab"
                :aria-selected="editorMode === 'form'"
                :class="{ active: editorMode === 'form' }"
                @click="setEditorMode('form')"
              >
                表单
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="editorMode === 'toml'"
                :class="{ active: editorMode === 'toml' }"
                @click="setEditorMode('toml')"
              >
                TOML
              </button>
            </div>

            <button
              type="button"
              class="admin-icon-command"
              title="恢复当前文件"
              aria-label="恢复当前文件"
              :disabled="!isFileDirty(selectedFile)"
              @click="resetSelectedFile"
            >
              <RotateCcw aria-hidden="true" />
            </button>
          </div>
        </header>

        <div v-if="selectedFile" class="admin-editor-content">
          <div v-if="conflictedFiles.length" class="admin-conflict" role="alert">
            <p>远端和草稿都修改了同一文件。请比较内容，再决定保留哪个版本。</p>
            <button
              v-for="file in conflictedFiles" :key="file.key"
              type="button" class="admin-command" @click="selectFile(file.key)"
            >{{ file.title }}</button>
            <template v-if="selectedFile.conflict">
              <details>
                <summary>查看远端 TOML</summary>
                <pre>{{ selectedFile.originalContent }}</pre>
              </details>
              <button type="button" class="admin-command" @click="resolveConflict">保留当前草稿</button>
              <button type="button" class="admin-command" @click="resetSelectedFile">采用远端版本</button>
            </template>
          </div>
          <section v-if="selectedFile.key === 'cover' && editorMode === 'form'" class="admin-cover-picker">
            <header>
              <h2>默认图源</h2>
              <a :href="galleryUrl" target="_blank" rel="noopener noreferrer">打开图片库 ↗</a>
            </header>
            <div class="admin-cover-options">
              <button
                v-for="preview in coverPreviews"
                :key="preview.style"
                type="button"
                :class="{ active: selectedFile.model.seeded_style === preview.style }"
                @click="setConfiguredCoverStyle(preview.style)"
              >
                <span class="admin-cover-image">
                  <img :src="preview.url" alt="" loading="lazy" />
                  <Check v-if="selectedFile.model.seeded_style === preview.style" aria-hidden="true" />
                </span>
                <span>{{ preview.label }}</span>
              </button>
            </div>
          </section>

          <AdminMenuEditor
            v-if="selectedFile.key === 'site' && editorMode === 'form'"
            :pages="selectedFile.model.menus?.pages || []"
            :links="selectedFile.model.menus?.links || []"
            :content-sources="contentSources"
            :route-patterns="selectedFile.model.routing || {}"
            :primary-limit="getHeaderPrimaryLimit(selectedFile.model.menus)"
            @update:pages="updateSiteMenuPages"
            @update:links="updateSiteMenuLinks"
            @update:primary-limit="updateSiteMenuPrimaryLimit"
          />

          <AdminSiteStructureEditor
            v-if="selectedFile.key === 'site' && editorMode === 'form'"
            :sidebar="selectedFile.model.sidebar"
            :page-layouts="selectedFile.model.page_layouts"
            @update:sidebar="updateSiteSidebar"
            @update:page-layouts="updateSitePageLayouts"
          />

          <AdminConfigFields
            v-if="editorMode === 'form'"
            :model-value="selectedFile.model"
            :root-model="selectedFile.model"
            :path="selectedFile.key"
            :excluded-keys="selectedFile.key === 'site'
              ? ['menus', 'sidebar', 'page_layouts']
              : []"
            @update:model-value="updateSelectedModel"
          />

          <textarea
            v-else
            class="admin-toml-editor"
            :value="selectedFile.content"
            :aria-label="`${selectedFile.title} TOML`"
            spellcheck="false"
            @input="updateSelectedToml($event.target.value)"
          />
        </div>

        <footer class="admin-publishbar">
          <div class="admin-validation-state" :class="`admin-validation-${validationState}`">
            <LoaderCircle v-if="validationState === 'checking'" class="admin-spin" aria-hidden="true" />
            <CircleCheck v-else-if="validationState === 'valid'" aria-hidden="true" />
            <TriangleAlert v-else-if="validationState === 'invalid'" aria-hidden="true" />
            <span role="status">{{ validationMessage }}</span>
            <button
              v-if="validationState === 'invalid' && firstError"
              type="button"
              class="admin-text-command"
              @click="openDiagnostic(firstError)"
            >定位问题</button>
            <a v-if="validationState === 'auth'" class="admin-text-command" :href="loginUrl">重新登录</a>
            <button v-if="validationState === 'unavailable'" type="button" class="admin-text-command"
              @click="scheduleValidation">重新检查</button>
          </div>

          <div class="admin-publish-actions">
            <span>{{ dirtyFiles.length }} 个文件待发布</span>
            <button
              type="button"
              class="admin-command admin-command-primary"
              :disabled="dirtyFiles.length === 0 || validationState !== 'valid' || publishing"
              @click="openPublishReview"
            >
              <LoaderCircle v-if="publishing" class="admin-spin" aria-hidden="true" />
              <Save v-else aria-hidden="true" />
              发布配置
            </button>
          </div>
        </footer>
      </section>

      <aside class="admin-status-panel" aria-label="发布状态">
        <header>
          <h2>发布记录</h2>
          <button
            type="button"
            class="admin-icon-command"
            title="刷新发布状态"
            aria-label="刷新发布状态"
            @click="loadDeployments"
          >
            <RefreshCw :class="{ 'admin-spin': deploymentsLoading }" aria-hidden="true" />
          </button>
        </header>

        <div v-if="latestDeployment" class="admin-deployment">
          <div class="admin-deployment-status">
            <CircleCheck v-if="latestDeployment.conclusion === 'success'" aria-hidden="true" />
            <CircleX v-else-if="latestDeployment.conclusion === 'failure'" aria-hidden="true" />
            <LoaderCircle v-else class="admin-spin" aria-hidden="true" />
            <strong>{{ deploymentLabel }}</strong>
          </div>
          <p>{{ latestDeployment.title }}</p>
          <time>{{ formatDate(latestDeployment.updatedAt) }}</time>
          <a :href="latestDeployment.url" target="_blank" rel="noopener noreferrer">
            查看 GitHub Actions
            <ExternalLink aria-hidden="true" />
          </a>
        </div>
        <p v-else class="admin-status-empty">暂无发布记录</p>

        <section v-if="diagnostics.length > 0" class="admin-diagnostics">
          <h2>配置检查</h2>
          <ul>
            <li v-for="(diagnostic, index) in diagnostics" :key="`${diagnostic.code}-${index}`">
              <button
                type="button"
                class="admin-diagnostic-command"
                :title="`前往 ${diagnostic.path || '相关配置'}`"
                @click="openDiagnostic(diagnostic)"
              >
                <TriangleAlert aria-hidden="true" />
                <div>
                  <strong>{{ diagnostic.path || '配置内容' }}</strong>
                  <span>{{ formatDiagnosticMessage(diagnostic) }}</span>
                </div>
                <ChevronRight aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>
      </aside>
    </div>

    <div v-if="showPublishReview" class="admin-modal-backdrop" @click.self="showPublishReview = false">
      <section class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="publish-review-title">
        <header>
          <div>
            <h2 id="publish-review-title">确认发布配置</h2>
            <p>提交后将自动触发站点构建。</p>
          </div>
          <button
            type="button"
            class="admin-icon-command"
            title="关闭"
            aria-label="关闭"
            @click="showPublishReview = false"
          >
            <X aria-hidden="true" />
          </button>
        </header>

        <ul class="admin-review-files">
          <li v-for="review in publishReviews" :key="review.file.key">
            <FileText aria-hidden="true" />
            <div class="admin-review-file-content">
              <strong>{{ review.file.title }}</strong>
              <code>{{ review.file.path }}</code>
              <ul class="admin-review-diff">
                <li v-for="change in getVisibleReviewChanges(review)" :key="change.path">
                  <code>{{ change.path }}</code>
                  <span>
                    <del>{{ formatAdminDiffValue(change.before) }}</del>
                    <span aria-hidden="true">→</span>
                    <ins>{{ formatAdminDiffValue(change.after) }}</ins>
                  </span>
                </li>
              </ul>
              <button
                v-if="review.changes.length > 8"
                type="button"
                class="admin-review-more"
                @click="toggleReviewExpanded(review.file.key)"
              >
                <ChevronUp v-if="expandedReviewKeys.has(review.file.key)" aria-hidden="true" />
                <ChevronDown v-else aria-hidden="true" />
                {{ expandedReviewKeys.has(review.file.key)
                  ? '收起修改'
                  : `查看另外 ${review.changes.length - 8} 项修改` }}
              </button>
            </div>
          </li>
        </ul>

        <footer>
          <button type="button" class="admin-command" @click="showPublishReview = false">
            取消
          </button>
          <button
            type="button"
            class="admin-command admin-command-primary"
            :disabled="publishing || validationState !== 'valid' || dirtyFiles.length === 0"
            @click="publishChanges"
          >
            <LoaderCircle v-if="publishing" class="admin-spin" aria-hidden="true" />
            <Save v-else aria-hidden="true" />
            确认发布
          </button>
        </footer>
      </section>
    </div>

    <div v-if="toast" class="admin-toast" role="status">
      <CircleCheck v-if="toast.kind === 'success'" aria-hidden="true" />
      <CircleAlert v-else aria-hidden="true" />
      <span>{{ toast.message }}</span>
    </div>
  </div>
</template>

<script setup>
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleX,
  ExternalLink,
  FileText,
  LoaderCircle,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  TriangleAlert,
  X
} from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { stringify } from 'smol-toml'
import { parseToml as parse } from '@framework/utils/tomlParser.js'

import {
  SEEDED_COVER_STYLES,
  SEEDED_COVER_STYLE_LABELS,
  createSeededArticleCover
} from '../../framework/utils/articleCover.js'
import AdminConfigFields from './components/AdminConfigFields.vue'
import AdminMenuEditor from './components/AdminMenuEditor.vue'
import AdminSiteStructureEditor from './components/AdminSiteStructureEditor.vue'
import GitHubMark from './components/GitHubMark.vue'
import { createAdminConfigDiff, formatAdminDiffValue } from './adminConfigDiff.js'
import { createAdminConfigModel, createAdminConfigOverrides } from './adminConfigModel.js'
import {
  getAdminConfigs,
  getAdminDeployments,
  getAdminLoginUrl,
  getAdminSession,
  logoutAdmin,
  publishAdminConfigs,
  validateAdminConfigs
} from './adminApi.js'
import './admin.css'

const route = useRoute()
const router = useRouter()

const initialState = ref('loading')
const pageError = ref('')
const session = ref({ authenticated: false, user: null })
const files = ref([])
const contentSources = ref({ files: [], folders: [] })
const headOid = ref('')
const baselineDiagnostics = ref([])
const selectedKey = ref('')
const editorMode = ref('form')
const diagnostics = ref([])
const firstError = computed(() => diagnostics.value.find(item => item.level === 'error'))
const validationState = ref('idle')
const publishing = ref(false)
const showPublishReview = ref(false)
const expandedReviewKeys = ref(new Set())
const deployments = ref([])
const deploymentsLoading = ref(false)
const toast = ref(null)

const pageRequests = new AbortController()
let validationTimer = null
let validationController = null
let deploymentTimer = null
let pendingDeploymentHeadOid = ''
let toastTimer = null

const ADMIN_DRAFT_STORAGE_KEY = 'filling-admin-config-draft-v1'

const DIAGNOSTIC_MESSAGES = Object.freeze({
  'unknown-config-field': '无法识别这个配置项，请检查字段名或删除它。',
  'invalid-config-value': '当前值不在允许范围内，请重新选择。',
  'invalid-positive-integer': '这里需要填写大于 0 的整数。',
  'missing-required-config-field': '启用当前功能后必须填写这个字段。',
  'missing-theme-preset': '当前主题预设不存在，请选择已有预设或补充预设配置。',
  'missing-font-preset': '当前字体预设不存在，请选择内置预设或补充字体配置。',
  'missing-analytics-provider': '统计功能已开启，请选择一个统计服务。',
  'unknown-cover-style': '当前封面图源不存在，请选择已有图源。',
  'missing-fixed-cover-source': '固定封面已开启，请至少填写一张当前图源的固定图片。',
  'invalid-sponsor-targets': '赞助展示位置格式无效，请重新选择展示页面。',
  'duplicate-menu-page-key': '页面标识重复，每个页面都需要唯一标识。',
  'missing-menu-page-key': '请填写页面标识。',
  'invalid-menu-page-key': '页面标识只能包含字母、数字、下划线和连字符。',
  'invalid-menu-page-path': '页面路径格式无效，请使用安全的站内路径。',
  'unknown-menu-page-component': '当前页面类型不受支持，请重新选择。',
  'unknown-menu-group': '菜单位置无效，请选择自动、一级菜单或更多菜单。',
  'invalid-menu-order': '菜单顺序需要填写大于 0 的整数。',
  'invalid-menu-link-key': '链接标识只能包含字母、数字、下划线和连字符。',
  'duplicate-menu-link-key': '链接标识已被使用，请换一个标识。',
  'missing-menu-link-label': '请填写链接名称。',
  'invalid-menu-link-target': '链接地址无效，请填写站内路径或 HTTP、邮箱、电话链接。',
  'duplicate-menu-page-path': '页面路径已被占用，请换一个路径。',
  'conflicting-menu-page-route': '页面路径与现有路由冲突，请换一个路径。',
  'too-many-primary-menu-pages': '一级菜单数量超过上限，请调整菜单位置或提高上限。',
  'missing-menu-page-file': '单篇内容页面需要选择 Markdown 文件或填写页面内容。',
  'missing-menu-page-folder': '内容列表页面需要选择目录或添加内容项。',
  'duplicate-menu-entry-key': '菜单入口标识重复，请使用唯一标识。',
  'unknown-menu-source': '菜单数据源未注册，请检查高级菜单配置。',
  'unknown-menu-renderer': '菜单展示方式未注册，请检查高级菜单配置。',
  'unknown-menu-page': '菜单引用了不存在或已停用的页面。',
  'unreferenced-visible-page': '有一个已显示页面没有加入当前菜单。',
  'invalid-sidebar-component-list': '侧边栏组件列表格式无效。',
  'unknown-sidebar-component': '侧边栏包含不受支持的组件。',
  'duplicate-sidebar-component': '同一个侧边栏组件被重复添加。',
  'unreachable-sidebar-menu': '已配置的侧边栏菜单没有对应的显示位置。',
  'missing-sidebar-menu': '侧边栏组件缺少对应的菜单配置。'
})

const GROUPS = Object.freeze([
  { key: 'site', label: '站点' },
  { key: 'appearance', label: '外观' },
  { key: 'content', label: '内容' },
  { key: 'interaction', label: '互动' },
  { key: 'features', label: '功能' },
  { key: 'integrations', label: '集成' }
])

const navigationGroups = computed(() => GROUPS
  .map(group => ({
    ...group,
    files: files.value.filter(file => file.group === group.key)
  }))
  .filter(group => group.files.length > 0))

const selectedFile = computed(() => (
  files.value.find(file => file.key === selectedKey.value) || null
))

const dirtyFiles = computed(() => files.value.filter(isFileDirty))

const conflictedFiles = computed(() => dirtyFiles.value.filter(file => file.conflict))
const publishReviews = computed(() => dirtyFiles.value.map((file) => {
  try {
    return {
      file,
      changes: createAdminConfigDiff(parse(file.originalContent), parse(file.content))
    }
  } catch {
    return { file, changes: [] }
  }
}))

const validationMessage = computed(() => {
  if (validationState.value === 'auth') return '登录已失效'
  if (validationState.value === 'unavailable') return '暂时无法检查配置'
  if (validationState.value === 'conflict') return '请先处理远端冲突'
  if (validationState.value === 'checking') return '正在检查配置'
  if (validationState.value === 'invalid') return '配置需要修正'
  if (validationState.value === 'valid') return '配置检查通过'
  return '尚无待发布修改'
})

const latestDeployment = computed(() => deployments.value[0] || null)

const deploymentLabel = computed(() => {
  const run = latestDeployment.value
  if (!run) return ''
  if (run.status !== 'completed') return '正在发布'
  if (run.conclusion === 'success') return '发布成功'
  if (run.conclusion === 'failure') return '发布失败'
  if (run.conclusion === 'cancelled') return '发布已取消'
  return '发布完成'
})

const galleryUrl = `${import.meta.env.BASE_URL}images/`
const coverPreviews = computed(() => {
  const model = selectedFile.value?.model || {}
  const styleUrls = model.source_urls || model.style_urls || {}
  const sources = [
    ...SEEDED_COVER_STYLES,
    ...Object.keys(styleUrls)
  ].filter((style, index, styles) => styles.indexOf(style) === index)

  return sources.map(style => ({
    style,
    label: SEEDED_COVER_STYLE_LABELS[style] || style,
    url: createSeededArticleCover('admin-cover-preview', {
      style,
      width: 420,
      height: 236,
      format: model.seeded_format || 'webp',
      fixed: model.fixed === true,
      randomizePool: model.fixed !== true,
      styleUrls
    })
  }))
})

const loginUrl = getAdminLoginUrl()

function normalizeToml(value) {
  const source = String(value || '').replaceAll('\r\n', '\n')
  return source.endsWith('\n') ? source : `${source}\n`
}

function buildEditableFile(file) {
  const configured = parse(file.content || '')
  return {
    ...file,
    content: normalizeToml(file.content),
    originalContent: normalizeToml(file.content),
    model: createAdminConfigModel(file.key, configured)
  }
}

function isFileDirty(file) {
  return Boolean(file && file.content !== file.originalContent)
}

function selectFile(key) {
  selectedKey.value = key
  editorMode.value = 'toml'
  setEditorMode('form')
}

function getDiagnosticFileKey(diagnostic) {
  const path = String(diagnostic?.path || '').trim()
  const exactFile = files.value.find(file => file.path === path)
  if (exactFile) return exactFile.key

  const namespace = path.split(/[.[\]]/u).find(Boolean) || ''
  if (['menus', 'sidebar', 'routing', 'page_layouts'].includes(namespace)) return 'site'
  return files.value.some(file => file.key === namespace) ? namespace : selectedKey.value
}

function getDiagnosticTargetId(pathValue) {
  const path = String(pathValue || '').trim()
  const normalizedPath = path.startsWith('site.') ? path.slice(5) : path
  if (normalizedPath === 'menus' || normalizedPath.startsWith('menus.')) return 'admin-site-menus'
  if (normalizedPath === 'sidebar' || normalizedPath.startsWith('sidebar.')) return 'admin-site-sidebar'
  if (normalizedPath === 'page_layouts' || normalizedPath.startsWith('page_layouts.')) {
    return 'admin-site-page-layouts'
  }
  if (!path || path.startsWith('blog/config/')) return ''
  return `admin-field-${path.replace(/[^a-zA-Z0-9_-]+/gu, '-')}`
}

async function openDiagnostic(diagnostic) {
  selectFile(getDiagnosticFileKey(diagnostic))
  await nextTick()
  const targetId = getDiagnosticTargetId(diagnostic?.path)
  const target = targetId ? document.getElementById(targetId) : null
  const fallback = document.querySelector('.admin-editor-header')
  ;(target || fallback)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function formatDiagnosticMessage(diagnostic) {
  return DIAGNOSTIC_MESSAGES[diagnostic?.code] || diagnostic?.message || '请检查这项配置。'
}

function showToast(kind, message) {
  if (pageRequests.signal.aborted) return
  toast.value = { kind, message }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 5000)
}

function readStoredDraft() {
  try {
    return JSON.parse(localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY) || 'null')
  } catch {
    return null
  }
}

function persistDraft() {
  try {
    if (dirtyFiles.value.length === 0) {
      localStorage.removeItem(ADMIN_DRAFT_STORAGE_KEY)
      return
    }
    localStorage.setItem(ADMIN_DRAFT_STORAGE_KEY, JSON.stringify({
      headOid: headOid.value,
      updatedAt: new Date().toISOString(),
      files: dirtyFiles.value.map(({ key, content, originalContent, conflict }) => ({
        key, content, originalContent, conflict
      }))
    }))
  } catch {
    // Browser storage is optional; publishing remains available without it.
  }
}

function restoreStoredDraft() {
  const draft = readStoredDraft()
  if (!Array.isArray(draft?.files)) return false
  for (const saved of draft.files) {
    const file = files.value.find(item => item.key === saved?.key)
    if (!file || typeof saved.content !== 'string') continue
    const content = normalizeToml(saved.content)
    if (content === file.originalContent) continue
    file.conflict = saved.conflict === true
      || (draft.headOid !== headOid.value && saved.originalContent !== file.originalContent)
    file.content = content
    try {
      file.model = createAdminConfigModel(file.key, parse(content))
    } catch {
      // Preserve unfinished TOML exactly. Never replace it with a stale form.
      if (file.key === selectedKey.value) editorMode.value = 'toml'
    }
  }
  return dirtyFiles.value.length > 0
}

function resolveConflict() {
  selectedFile.value.conflict = false
  scheduleValidation()
}

async function bootstrap() {
  initialState.value = 'loading'
  pageError.value = route.query.error === 'forbidden'
    ? '当前 GitHub 账号没有管理权限。'
    : ''

  try {
    session.value = await getAdminSession(pageRequests.signal)
    if (!session.value.authenticated) {
      initialState.value = 'ready'
      return
    }

    const configuration = await getAdminConfigs(pageRequests.signal)
    files.value = configuration.files.map(buildEditableFile)
    contentSources.value = configuration.contentSources || { files: [], folders: [] }
    headOid.value = configuration.headOid
    baselineDiagnostics.value = configuration.diagnostics || []
    diagnostics.value = baselineDiagnostics.value
    selectedKey.value = files.value[0]?.key || ''
    validationState.value = 'idle'
    initialState.value = 'ready'
    if (restoreStoredDraft()) {
      scheduleValidation()
      showToast('success', '已恢复上次未发布的配置草稿。')
    }
    await loadDeployments()

    if (route.query.auth || route.query.error) {
      await router.replace({ path: '/admin/config' })
    }
  } catch (error) {
    initialState.value = 'error'
    pageError.value = error.message
  }
}

async function handleLogout() {
  if (publishing.value || !confirmLeave()) return
  cancelValidation()
  clearInterval(deploymentTimer)
  try {
    await logoutAdmin()
  } finally {
    session.value = { authenticated: false, user: null }
    files.value = []
    initialState.value = 'ready'
  }
}

function confirmLeave() {
  return dirtyFiles.value.length === 0
    || window.confirm('有未发布的修改。离开后本机将保留草稿，确定离开吗？')
}

function handleBeforeUnload(event) {
  if (dirtyFiles.value.length === 0) return
  event.preventDefault()
  event.returnValue = ''
}

function updateSelectedModel(model) {
  if (!selectedFile.value) return

  try {
    const configured = parse(selectedFile.value.content)
    const content = normalizeToml(stringify(
      createAdminConfigOverrides(selectedFile.value.key, model, configured)
    ))
    selectedFile.value.model = model
    selectedFile.value.content = content
    scheduleValidation()
  } catch (error) {
    cancelValidation()
    validationState.value = 'invalid'
    diagnostics.value = [{
      level: 'error',
      code: 'toml-serialize-error',
      path: selectedFile.value.path,
      message: error.message
    }]
  }
}

function updateSelectedToml(value) {
  if (!selectedFile.value) return
  selectedFile.value.content = value
  scheduleValidation()
}

function setEditorMode(mode) {
  if (!selectedFile.value || mode === editorMode.value) return

  if (mode === 'form') {
    try {
      selectedFile.value.model = createAdminConfigModel(
        selectedFile.value.key,
        parse(selectedFile.value.content)
      )
    } catch (error) {
      showToast('error', `TOML 语法无效：${error.message}`)
      return
    }
  }

  editorMode.value = mode
}

function resetSelectedFile() {
  if (!selectedFile.value) return
  selectedFile.value.conflict = false
  selectedFile.value.content = selectedFile.value.originalContent
  selectedFile.value.model = createAdminConfigModel(
    selectedFile.value.key,
    parse(selectedFile.value.originalContent)
  )
  scheduleValidation()
}

function setConfiguredCoverStyle(style) {
  if (!selectedFile.value) return
  updateSelectedModel({
    ...selectedFile.value.model,
    seeded_style: style
  })
}

function updateSiteMenuPages(pages) {
  if (!selectedFile.value || selectedFile.value.key !== 'site') return
  updateSelectedModel({
    ...selectedFile.value.model,
    menus: {
      ...selectedFile.value.model.menus,
      pages
    }
  })
}

function updateSiteMenuLinks(links) {
  if (!selectedFile.value || selectedFile.value.key !== 'site') return
  updateSelectedModel({
    ...selectedFile.value.model,
    menus: {
      ...selectedFile.value.model.menus,
      links
    }
  })
}

function updateSiteMenuPrimaryLimit(primaryLimit) {
  if (!selectedFile.value || selectedFile.value.key !== 'site') return
  const menus = selectedFile.value.model.menus || {}
  const header = Array.isArray(menus.header)
    ? menus.header.map(entry => ({ ...entry }))
    : []
  const index = header.findIndex(entry => (
    String(entry?.source || '').trim().replaceAll('_', '-') === 'blog-nav'
  ))
  const entry = index >= 0
    ? header[index]
    : {
        key: 'primary',
        renderer: 'header-pill',
        source: 'blog-nav',
        overflow_label: '更多'
      }
  entry.primary_limit = primaryLimit
  if (index >= 0) header[index] = entry
  else header.push(entry)

  updateSelectedModel({
    ...selectedFile.value.model,
    menus: {
      ...menus,
      header
    }
  })
}

function updateSiteSidebar(sidebar) {
  if (!selectedFile.value || selectedFile.value.key !== 'site') return
  updateSelectedModel({
    ...selectedFile.value.model,
    sidebar
  })
}

function updateSitePageLayouts(pageLayouts) {
  if (!selectedFile.value || selectedFile.value.key !== 'site') return
  updateSelectedModel({
    ...selectedFile.value.model,
    page_layouts: pageLayouts
  })
}

function getHeaderPrimaryLimit(menus = {}) {
  const entries = Array.isArray(menus?.header) ? menus.header : []
  const blogNavigation = entries.find(entry => (
    String(entry?.source || '').trim().replaceAll('_', '-') === 'blog-nav'
  ))
  const value = Number(blogNavigation?.primary_limit || blogNavigation?.primaryLimit)
  return Number.isInteger(value) && value > 0 ? value : 5
}

function cancelValidation() {
  clearTimeout(validationTimer)
  validationController?.abort()
  validationController = null
}

function scheduleValidation() {
  cancelValidation()
  persistDraft()
  if (conflictedFiles.value.length) {
    diagnostics.value = baselineDiagnostics.value
    validationState.value = 'conflict'
    return
  }
  if (dirtyFiles.value.length === 0) {
    validationState.value = 'idle'
    diagnostics.value = baselineDiagnostics.value
    return
  }

  validationState.value = 'checking'
  validationTimer = setTimeout(runValidation, 500)
}

function openPublishReview() {
  expandedReviewKeys.value = new Set()
  showPublishReview.value = true
}

function toggleReviewExpanded(key) {
  const nextKeys = new Set(expandedReviewKeys.value)
  if (nextKeys.has(key)) nextKeys.delete(key)
  else nextKeys.add(key)
  expandedReviewKeys.value = nextKeys
}

function getVisibleReviewChanges(review) {
  return expandedReviewKeys.value.has(review.file.key)
    ? review.changes
    : review.changes.slice(0, 8)
}

async function rebaseRemoteConfiguration(submitted) {
  const configuration = await getAdminConfigs(pageRequests.signal)
  const sent = new Map(submitted.map(file => [file.key, normalizeToml(file.content)]))
  const remoteByKey = new Map(configuration.files.map(file => [file.key, buildEditableFile(file)]))
  const committed = submitted.every(({ key }) => remoteByKey.get(key)?.content === sent.get(key))

  files.value = files.value.map(file => {
    const remote = remoteByKey.get(file.key)
    if (!remote) return file
    if (normalizeToml(file.content) === remote.content) return remote
    if (!isFileDirty(file) && !sent.has(file.key)) return remote
    return {
      ...file,
      conflict: remote.content !== file.originalContent && remote.content !== sent.get(file.key),
      originalContent: remote.content,
      sha: remote.sha
    }
  })
  headOid.value = configuration.headOid
  contentSources.value = configuration.contentSources || contentSources.value
  baselineDiagnostics.value = configuration.diagnostics || []
  scheduleValidation()
  return committed
}

async function runValidation() {
  validationController = new AbortController()
  const { signal } = validationController
  try {
    const result = await validateAdminConfigs(
      dirtyFiles.value.map(file => ({ key: file.key, content: file.content })),
      signal
    )
    if (signal.aborted) return

    diagnostics.value = result.diagnostics || []
    validationState.value = result.valid ? 'valid' : 'invalid'
  } catch (error) {
    if (signal.aborted) return
    diagnostics.value = error.diagnostics?.length ? error.diagnostics : [{
      level: 'error',
      code: error.code,
      path: selectedFile.value?.path || '',
      message: error.message
    }]
    validationState.value = error.status === 401 || error.status === 403 ? 'auth' : 'unavailable'
  }
}

async function publishChanges() {
  if (publishing.value || dirtyFiles.value.length === 0 || validationState.value !== 'valid') return

  publishing.value = true
  const submitted = dirtyFiles.value.map(({ key, content }) => ({ key, content }))
  try {
    const result = await publishAdminConfigs(headOid.value, submitted)
    if (pageRequests.signal.aborted) return

    headOid.value = result.headOid
    for (const { key, content } of submitted) {
      const file = files.value.find(item => item.key === key)
      if (!file) continue
      file.originalContent = normalizeToml(content)
      if (file.content === content) file.content = file.originalContent
    }
    baselineDiagnostics.value = result.diagnostics || []
    scheduleValidation()
    showPublishReview.value = false
    showToast('success', result.changed ? '配置已提交，正在构建站点。' : '配置没有发生变化。')
    if (result.changed) {
      startDeploymentPolling(result.headOid)
    }
  } catch (error) {
    if (pageRequests.signal.aborted) return
    diagnostics.value = error.diagnostics || diagnostics.value
    showPublishReview.value = false
    if (!error.status || error.status === 409 || error.status >= 500) {
      try {
        const committed = await rebaseRemoteConfiguration(submitted)
        if (committed) {
          showToast('success', '远端已包含本次提交的内容。')
        } else if (!conflictedFiles.value.length) {
          showToast('error', '提交未确认，已刷新远端版本。草稿已保留，请重新确认发布。')
        }
      } catch (rebaseError) {
        showToast('error', `刷新远端版本失败：${rebaseError.message}`)
      }
    } else {
      if (error.status === 401 || error.status === 403) validationState.value = 'auth'
      if (error.status === 422) validationState.value = 'invalid'
      showToast('error', error.message)
    }
  } finally {
    publishing.value = false
  }
}

async function loadDeployments() {
  if (!session.value.authenticated || deploymentsLoading.value) return
  deploymentsLoading.value = true
  try {
    const result = await getAdminDeployments(pageRequests.signal)
    deployments.value = result.runs || []
  } catch (error) {
    showToast('error', error.message)
  } finally {
    deploymentsLoading.value = false
  }
}

function startDeploymentPolling(expectedHeadOid) {
  clearInterval(deploymentTimer)
  pendingDeploymentHeadOid = expectedHeadOid
  let attempts = 0
  loadDeployments()
  deploymentTimer = setInterval(async () => {
    attempts += 1
    await loadDeployments()
    const deployment = deployments.value.find(run => run.headSha === pendingDeploymentHeadOid)
    if (attempts >= 24 || deployment?.status === 'completed') {
      clearInterval(deploymentTimer)
      deploymentTimer = null
      pendingDeploymentHeadOid = ''
    }
  }, 5000)
}

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}

onBeforeRouteLeave(confirmLeave)

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  bootstrap()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  pageRequests.abort()
  cancelValidation()
  clearTimeout(toastTimer)
  clearInterval(deploymentTimer)
})
</script>
