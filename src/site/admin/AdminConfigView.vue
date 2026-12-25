<template>
  <div class="admin-shell">
    <header class="admin-topbar">
      <div class="admin-topbar-brand">
        <span class="admin-traffic" aria-hidden="true"><i></i><i></i><i></i></span>
        <div>
          <strong>Filling</strong>
          <span>管理后台</span>
        </div>
      </div>

      <div v-if="session.authenticated" class="admin-topbar-actions">
        <RouterLink
          class="admin-command admin-visit"
          to="/"
          target="_blank"
          rel="noopener"
          aria-label="查看网站"
        >
          <span>查看网站</span>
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
      <AdminWorkspaceNav
        :current="current.id"
        :groups="navigationGroups"
        :dirty="dirtySections"
        :gallery-url="galleryUrl"
        @select="selectSection"
      />

      <main class="admin-editor-shell">
        <header class="admin-editor-header">
          <div>
            <div class="admin-editor-title-line">
              <h1 ref="sectionTitle" tabindex="-1">{{ heading }}</h1>
              <span v-if="dirtySections.includes(current.id)" class="admin-dirty-label">未发布</span>
            </div>
            <p v-if="description">{{ description }}</p>
          </div>
          <div v-if="['overview', 'articles'].includes(current.id)" class="admin-editor-controls">
            <a
              v-if="createArticleUrl"
              class="admin-command admin-command-primary"
              :href="createArticleUrl"
              target="_blank"
              rel="noopener noreferrer"
              title="在 GitHub 新建 Markdown 文章"
            >
              <SquarePen aria-hidden="true" />写文章 <ArrowUpRight aria-hidden="true" />
            </a>
            <a v-else class="admin-command" :href="galleryUrl" target="_blank" rel="noopener">
              <Images aria-hidden="true" />图片库
            </a>
          </div>
          <button
            v-else-if="current.id === 'history'"
            type="button"
            class="admin-command"
            :disabled="deploymentsLoading"
            @click="loadDeployments"
          >
            <RefreshCw :class="{ 'admin-spin': deploymentsLoading }" aria-hidden="true" />刷新记录
          </button>
          <div v-else-if="selectedFile" class="admin-editor-controls">
            <button
              type="button"
              class="admin-command admin-source-toggle"
              :aria-pressed="editorMode === 'toml'"
              @click="setEditorMode(editorMode === 'toml' ? 'form' : 'toml')"
            >
              <CodeXml aria-hidden="true" />{{ editorMode === 'toml' ? '返回表单' : '编辑源码' }}
            </button>
            <button
              type="button"
              class="admin-icon-command"
              :title="resetLabel"
              :aria-label="resetLabel"
              :disabled="!isFileDirty(selectedFile)"
              @click="confirmReset"
            >
              <RotateCcw aria-hidden="true" />
            </button>
          </div>
        </header>

        <div class="admin-editor-content">
          <div
            v-if="activeGroup?.tabs.length > 1 && activeGroup.id !== 'plugins'"
            class="admin-sections"
            aria-label="设置分类"
          >
            <button
              v-for="tab in activeGroup.tabs"
              :key="tab.id"
              type="button"
              :aria-pressed="current.id === tab.id"
              @click="selectSection(tab.id)"
            >
              {{ tab.title }}<i v-if="dirtySections.includes(tab.id)" aria-label="有未发布修改" />
            </button>
          </div>
          <button
            v-if="isPlugin"
            class="admin-link admin-back"
            type="button"
            @click="selectSection('plugins')"
          >
            <ArrowLeft aria-hidden="true" />全部扩展
          </button>
          <div v-if="tabConflict" class="admin-conflict" role="alert">
            <p>另一个标签页改过这份草稿。本页的修改尚未保存，暂时无法发布。</p>
            <button type="button" class="admin-command" @click="keepTabDraft">保留本页草稿</button>
            <button type="button" class="admin-command" @click="reloadDrafts">载入其他标签页的草稿</button>
          </div>
          <div v-if="conflictedFiles.length" class="admin-conflict" role="alert">
            <p>这些设置在别处也被修改过。请对比两个版本，再选择保留的内容。</p>
            <button
              v-for="file in conflictedFiles"
              :key="file.key"
              type="button"
              class="admin-command"
              @click="selectFile(file.key)"
            >
              {{ file.title }}
            </button>
            <template v-if="selectedFile?.conflict">
              <AdminReviewChanges :reviews="publishReviews.filter(item => item.file === selectedFile)" />
              <details>
                <summary>查看线上版本</summary>
                <pre>{{ selectedFile.originalContent }}</pre>
              </details>
              <button type="button" class="admin-command" @click="resolveConflict">保留当前草稿</button>
              <button type="button" class="admin-command" @click="confirmReset">采用远端版本</button>
            </template>
          </div>

          <section v-if="diagnostics.length" class="admin-card admin-diagnostics" aria-label="配置检查">
            <h2>需要留意的设置</h2>
            <ul>
              <li v-for="(diagnostic, index) in diagnostics" :key="index">
                <button type="button" class="admin-diagnostic-command" @click="openDiagnostic(diagnostic)">
                  <TriangleAlert aria-hidden="true" />
                  <div>
                    <strong>{{ diagnosticLabel(diagnostic) }}</strong>
                    <span>{{ formatDiagnosticMessage(diagnostic) }}</span>
                  </div>
                  <ChevronRight aria-hidden="true" />
                </button>
              </li>
            </ul>
          </section>

          <section
            v-if="dirtyFiles.length && ['overview', 'history'].includes(current.id)"
            class="admin-card admin-drafts"
          >
            <header class="admin-card-header">
              <h2>继续编辑</h2>
              <span>{{ draftLabel }}</span>
            </header>
            <div class="admin-draft-actions">
              <button
                v-for="id in dirtySections"
                :key="id"
                class="admin-command"
                type="button"
                @click="selectSection(id)"
              >
                {{ findSection(id)?.title }}<ChevronRight aria-hidden="true" />
              </button>
            </div>
          </section>

          <AdminOverview
            v-if="current.id === 'overview'"
            :articles="contentIndex.articles"
            :repository="repository"
            :files="files"
            :dirty="dirtySections"
            :deployment="latestDeployment"
            :date="formatDate(latestDeployment?.updatedAt)"
            :status="deploymentLabel"
            :busy="deploymentsLoading"
            @open="selectSection"
          />

          <section v-else-if="current.id === 'articles'" class="admin-card admin-panel">
            <AdminArticles :articles="contentIndex.articles" :repository="repository" />
          </section>

          <div v-else-if="current.id === 'plugins'" class="admin-plugins">
            <button
              v-for="item in plugins"
              :key="item.id"
              class="admin-card admin-plugin"
              type="button"
              @click="selectSection(item.id)"
            >
              <span class="admin-plugin-top">
                <component :is="pluginIcons[item.id]" aria-hidden="true" />
                <span class="admin-run-badge" :data-state="item.active ? 'success' : 'off'">
                  {{ item.active ? '已开启' : '未开启' }}
                </span>
              </span>
              <strong
                >{{ item.title }}
                <span v-if="dirtySections.includes(item.id)" class="admin-dirty-label">未发布</span></strong
              >
              <span>{{ item.description }}</span>
            </button>
          </div>

          <section v-else-if="current.id === 'history'" class="admin-card admin-history">
            <p v-if="pollPaused">自动刷新已暂停，请点击刷新记录查看进度。</p>
            <p v-else-if="pendingDeploymentHeadOid && !pendingRun">修改已提交，正在等待发布任务。</p>
            <p v-else-if="!deployments.length">{{ deploymentLabel }}</p>
            <a
              v-for="run in deployments"
              :key="run.id"
              :href="run.url"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="admin-run-badge" :data-state="run.conclusion">{{ deploymentStatus(run) }}</span>
              <strong>{{ run.title || run.name }}</strong>
              <time>{{ formatDate(run.updatedAt) }}</time>
              <ExternalLink aria-hidden="true" />
            </a>
          </section>

          <section v-else-if="selectedFile" :key="current.id" class="admin-card admin-panel">
            <template v-if="editorMode === 'toml'">
              <p class="admin-source-note">正在编辑整份配置文件，修改会同步到相关设置。</p>
              <code>{{ selectedFile.path }}</code>
              <textarea
                class="admin-toml-editor"
                :value="selectedFile.content"
                :aria-label="`${selectedFile.title} TOML`"
                spellcheck="false"
                @input="updateSelectedToml($event.target.value)"
              />
            </template>
            <template v-else>
              <section
                v-if="
                  current.id === 'cover' &&
                  selectedFile.model.enabled &&
                  selectedFile.model.fallback === 'seeded'
                "
                id="admin-field-cover-seeded_style"
                tabindex="-1"
                class="admin-cover-picker"
              >
                <header>
                  <h2>选择封面来源</h2>
                  <a :href="galleryUrl" target="_blank" rel="noopener noreferrer">打开图片库 ↗</a>
                </header>
                <div class="admin-cover-options">
                  <button
                    v-for="preview in coverPreviews"
                    :key="preview.style"
                    type="button"
                    :class="{ active: selectedFile.model.seeded_style === preview.style }"
                    :aria-pressed="selectedFile.model.seeded_style === preview.style"
                    @click="setConfiguredCoverStyle(preview.style)"
                  >
                    <span class="admin-cover-image">
                      <img
                        v-if="preview.url && failedPreviews[preview.style] !== preview.url"
                        :src="preview.url"
                        alt=""
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        @error="failedPreviews[preview.style] = preview.url"
                      />
                      <span v-else class="admin-cover-unavailable">暂无预览</span>
                      <Check v-if="selectedFile.model.seeded_style === preview.style" aria-hidden="true" />
                    </span>
                    <span>{{ preview.label }}</span>
                  </button>
                </div>
              </section>

              <AdminMenuEditor
                v-if="current.id === 'menus'"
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
                v-else-if="current.id === 'layout'"
                :sidebar="selectedFile.model.sidebar"
                :page-layouts="selectedFile.model.page_layouts"
                @update:sidebar="updateSiteSidebar"
                @update:page-layouts="updateSitePageLayouts"
              />
              <AdminSettingsPanel
                v-else
                ref="settingsPanel"
                :section="current"
                :model="selectedFile.model"
                :gallery-url="galleryUrl"
                @update="updateSelectedModel"
              />
            </template>
          </section>
        </div>

        <footer v-if="dirtyFiles.length || publishing" class="admin-publishbar">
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
            >
              定位问题
            </button>
            <a v-if="validationState === 'auth'" class="admin-text-command" :href="loginUrl">重新登录</a>
            <button
              v-if="validationState === 'unavailable'"
              type="button"
              class="admin-text-command"
              @click="scheduleValidation"
            >
              重新检查
            </button>
          </div>

          <div class="admin-publish-actions">
            <span>{{ draftLabel }}</span>
            <button
              type="button"
              class="admin-command admin-command-primary"
              :disabled="tabConflict || dirtyFiles.length === 0 || validationState !== 'valid' || publishing"
              @click="openPublishReview"
            >
              <LoaderCircle v-if="publishing" class="admin-spin" aria-hidden="true" />
              <Save v-else aria-hidden="true" />
              检查并发布（{{ dirtySections.length }}）
            </button>
          </div>
        </footer>
      </main>
    </div>

    <dialog
      v-if="showPublishReview"
      ref="reviewDialog"
      class="admin-modal"
      aria-labelledby="publish-review-title"
      @cancel="showPublishReview = false"
    >
      <header>
        <div>
          <h2 id="publish-review-title">确认发布修改</h2>
          <p>以下修改将一起发布，网站更新需要几分钟。</p>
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

      <AdminReviewChanges :reviews="publishReviews" />

      <footer>
        <button type="button" class="admin-command" @click="showPublishReview = false">取消</button>
        <button
          type="button"
          class="admin-command admin-command-primary"
          :disabled="tabConflict || publishing || validationState !== 'valid' || dirtyFiles.length === 0"
          @click="publishChanges"
        >
          <LoaderCircle v-if="publishing" class="admin-spin" aria-hidden="true" />
          <Save v-else aria-hidden="true" />
          确认发布
        </button>
      </footer>
    </dialog>

    <div v-if="toast" class="admin-toast" role="status">
      <CircleCheck v-if="toast.kind === 'success'" aria-hidden="true" />
      <CircleAlert v-else aria-hidden="true" />
      <span>{{ toast.message }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  Check,
  CodeXml,
  Copyright,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ExternalLink,
  Heart,
  Images,
  LoaderCircle,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  MessagesSquare,
  SquarePen,
  TextQuote,
  TriangleAlert,
  X
} from '@lucide/vue'
import { stringify } from 'smol-toml'
import { parseToml as parse } from '@framework/utils/tomlParser.js'

import {
  SEEDED_COVER_STYLES,
  SEEDED_COVER_STYLE_LABELS,
  createSeededArticleCover
} from '../../framework/utils/articleCover.js'
import contentIndex from '@framework/generated/contentIndex.generated.js'
import AdminArticles from './components/AdminArticles.vue'
import AdminWorkspaceNav from './components/AdminWorkspaceNav.vue'
import AdminOverview from './components/AdminOverview.vue'
import AdminSettingsPanel from './components/AdminSettingsPanel.vue'
import {
  buildAdminNavigation,
  deploymentStatus,
  findSection,
  newArticleUrl,
  pluginIds,
  resolveSection
} from './adminSections.js'
import AdminMenuEditor from './components/AdminMenuEditor.vue'
import AdminSiteStructureEditor from './components/AdminSiteStructureEditor.vue'
import GitHubMark from './components/GitHubMark.vue'
import AdminReviewChanges from './components/AdminReviewChanges.vue'
import { getDiagnosticFileKey, getDiagnosticTargetId, formatDiagnosticMessage } from './adminDiagnostics.js'
import { useAdminDrafts } from './useAdminDrafts.js'
import { useAdminDeployments } from './useAdminDeployments.js'
import { createAdminConfigDiff } from './adminConfigDiff.js'
import { createAdminConfigModel, createAdminConfigOverrides } from './adminConfigModel.js'
import {
  getAdminConfigs,
  getAdminLoginUrl,
  getAdminSession,
  logoutAdmin,
  publishAdminConfigs,
  validateAdminConfigs
} from './adminApi.js'
import './admin.css'
import './adminWorkspace.css'

const route = useRoute()
const router = useRouter()

const initialState = ref('loading')
const pageError = ref('')
const session = ref({ authenticated: false, user: null })
const files = ref([])
const contentSources = ref({ files: [], folders: [] })
const headOid = ref('')
const baselineDiagnostics = ref([])
const sectionId = ref('overview')
const sectionTitle = ref(null)
const settingsPanel = ref(null)
const repository = ref(null)
const editorMode = ref('form')
const diagnostics = ref([])
const firstError = computed(() => diagnostics.value.find(item => item.level === 'error'))
const validationState = ref('idle')
const publishing = ref(false)
const showPublishReview = ref(false)
const reviewDialog = ref(null)
const toast = ref(null)

const pageRequests = new AbortController()
let validationTimer = null
let validationController = null
let toastTimer = null

const navigationGroups = computed(() => buildAdminNavigation(files.value))
const availableGroups = computed(() => navigationGroups.value.flatMap(group => group.items))
const activeGroup = computed(() =>
  availableGroups.value.find(item => item.tabs.some(tab => tab.id === sectionId.value))
)
const current = computed(() => findSection(sectionId.value) || findSection('overview'))
const selectedFile = computed(() => files.value.find(file => file.key === current.value.file) || null)
const isPlugin = computed(() => pluginIds.includes(sectionId.value))
const heading = computed(() =>
  activeGroup.value?.tabs.length > 1 && !isPlugin.value ? activeGroup.value.title : current.value.title
)
const description = computed(() => {
  if (sectionId.value === 'overview') return siteName.value + ' · 管理内容和网站设置'
  if (current.value.file === 'site') return current.value.description || ''
  return current.value.description || selectedFile.value?.description || ''
})
const siteName = computed(() => files.value.find(file => file.key === 'site')?.model?.title || 'Filling')
const resetLabel = computed(() => {
  const keys = dirtySections.value.filter(id => findSection(id)?.file === current.value.file)
  const names = keys.map(id => findSection(id).title).join('、') || selectedFile.value?.title
  return '撤销“' + names + '”中的所有未发布修改'
})
const createArticleUrl = computed(() => newArticleUrl(repository.value))
const pluginIcons = {
  comment: MessagesSquare,
  guestbook: BookOpen,
  sponsor: Heart,
  analytics: ChartColumn,
  markdown: TextQuote,
  code_block: CodeXml,
  license: Copyright
}
const plugins = computed(() =>
  pluginIds.flatMap(id => {
    const file = files.value.find(item => item.key === id)
    if (!file) return []
    const { model } = file
    const active =
      id === 'license'
        ? Boolean(String(model.name || '').trim() || String(model.url || '').trim())
        : ['comment', 'analytics'].includes(id)
          ? Boolean(model.provider) && model.enabled !== false
          : model.enabled === true
    return [{ ...findSection(id), active }]
  })
)

function selectSection(id, remember = true) {
  const available = availableGroups.value.some(item => item.tabs.some(tab => tab.id === id))
  sectionId.value = available ? id : 'overview'
  if (selectedFile.value) {
    editorMode.value = 'toml'
    setEditorMode('form')
  } else {
    editorMode.value = 'form'
  }
  if (remember) {
    const section = sectionId.value === 'overview' ? undefined : sectionId.value
    router.replace({ path: route.path, query: { section } })
    nextTick(() => {
      sectionTitle.value?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    })
  }
}

const dirtyFiles = computed(() => files.value.filter(isFileDirty))

const conflictedFiles = computed(() => dirtyFiles.value.filter(file => file.conflict))
const publishReviews = computed(() =>
  dirtyFiles.value.map(file => {
    try {
      return {
        file,
        changes: createAdminConfigDiff(parse(file.originalContent), parse(file.content))
      }
    } catch {
      return { file, changes: [], invalid: true }
    }
  })
)

const validationMessage = computed(() => {
  if (validationState.value === 'auth') return '登录已失效'
  if (validationState.value === 'unavailable') return '暂时无法检查配置'
  if (validationState.value === 'conflict') return '请先处理远端冲突'
  if (validationState.value === 'checking') return '正在检查配置'
  if (validationState.value === 'invalid') return '配置需要修正'
  if (validationState.value === 'valid') return '配置检查通过'
  return '尚无待发布修改'
})

const dirtySections = computed(() => [
  ...new Set(
    publishReviews.value.flatMap(({ file, changes }) =>
      changes.length ? changes.map(change => resolveSection(file.key, change.path)) : [file.key]
    )
  )
])

const {
  deployments,
  deploymentsLoading,
  pendingDeploymentHeadOid,
  pendingRun,
  latestDeployment,
  deploymentLabel,
  loadDeployments,
  startDeploymentPolling,
  stopPolling,
  pollPaused
} = useAdminDeployments(session, pageRequests.signal, showToast)

const galleryUrl = `${import.meta.env.BASE_URL}images/`
const failedPreviews = ref({})
const coverPreviews = computed(() => {
  const model = selectedFile.value?.model || {}
  const styleUrls = model.source_urls || model.style_urls || {}
  const sources = [...SEEDED_COVER_STYLES, ...Object.keys(styleUrls)].filter(
    (style, index, styles) => styles.indexOf(style) === index
  )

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
  const review = publishReviews.value.find(item => item.file.key === key)
  selectSection(resolveSection(key, review?.changes[0]?.path))
}

function diagnosticFile(diagnostic) {
  return getDiagnosticFileKey(diagnostic, files.value, current.value.file || dirtyFiles.value[0]?.key)
}

function diagnosticLabel(diagnostic) {
  const key = diagnosticFile(diagnostic)
  return findSection(resolveSection(key, diagnostic.path))?.title || '检查设置'
}

function confirmReset() {
  if (window.confirm(resetLabel.value + '？此操作无法撤回。')) resetSelectedFile()
}

async function openDiagnostic(diagnostic) {
  const path = String(diagnostic.path || '').replace(/\[(\d+)\]/gu, '.$1')
  const fileKey = diagnosticFile(diagnostic)
  selectSection(resolveSection(fileKey, path))
  await nextTick()
  const friend = path.match(/^links\.friend_links\.(\d+)/u)
  if (friend) await settingsPanel.value?.revealFriend(Number(friend[1]))
  const targetId = getDiagnosticTargetId(path)
  const target = targetId && document.getElementById(targetId)
  if (target) {
    const details = target.closest('details')
    if (details) details.open = true
    target.focus({ preventScroll: true })
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

function showToast(kind, message) {
  if (pageRequests.signal.aborted) return
  toast.value = { kind, message }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 5000)
}

const {
  draftLabel,
  tabConflict,
  keepTabDraft,
  reloadDrafts,
  persistDraft,
  restoreStoredDraft,
  detachDraftStore
} = useAdminDrafts({
  files,
  selectedFile,
  editorMode,
  dirtyFiles,
  headOid,
  normalizeToml,
  showPublishReview,
  reload() {
    cancelValidation()
    bootstrap()
  }
})

function resolveConflict() {
  selectedFile.value.conflict = false
  scheduleValidation()
}

async function bootstrap() {
  initialState.value = 'loading'
  pageError.value = route.query.error === 'forbidden' ? '当前 GitHub 账号没有管理权限。' : ''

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
    repository.value = configuration.repository || null
    selectSection(route.query.section, false)
    validationState.value = 'idle'
    initialState.value = 'ready'
    if (restoreStoredDraft()) {
      scheduleValidation()
      showToast('success', '已恢复上次未发布的配置草稿。')
    }
    await loadDeployments()

    if (route.query.auth || route.query.error) {
      await router.replace({ path: route.path, query: { section: route.query.section } })
    }
  } catch (error) {
    initialState.value = 'error'
    pageError.value = error.message
  }
}

async function handleLogout() {
  if (publishing.value || !confirmLeave()) return
  cancelValidation()
  stopPolling()
  try {
    await logoutAdmin()
  } finally {
    detachDraftStore()
    session.value = { authenticated: false, user: null }
    files.value = []
    initialState.value = 'ready'
  }
}

function confirmLeave() {
  return dirtyFiles.value.length === 0 || window.confirm(draftLabel.value + '。确定离开吗？')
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
    const content = normalizeToml(
      stringify(createAdminConfigOverrides(selectedFile.value.key, model, configured))
    )
    selectedFile.value.model = model
    selectedFile.value.content = content
    scheduleValidation()
  } catch (error) {
    cancelValidation()
    validationState.value = 'invalid'
    diagnostics.value = [
      {
        level: 'error',
        code: 'toml-serialize-error',
        path: selectedFile.value.path,
        message: error.message
      }
    ]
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
  const header = Array.isArray(menus.header) ? menus.header.map(entry => ({ ...entry })) : []
  const index = header.findIndex(
    entry =>
      String(entry?.source || '')
        .trim()
        .replaceAll('_', '-') === 'blog-nav'
  )
  const entry =
    index >= 0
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
  const blogNavigation = entries.find(
    entry =>
      String(entry?.source || '')
        .trim()
        .replaceAll('_', '-') === 'blog-nav'
  )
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
  if (tabConflict.value) return
  showPublishReview.value = true
  nextTick(() => reviewDialog.value?.showModal())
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
    diagnostics.value = error.diagnostics?.length
      ? error.diagnostics
      : [
          {
            level: 'error',
            code: error.code,
            path: selectedFile.value?.path || '',
            message: error.message
          }
        ]
    validationState.value = error.status === 401 || error.status === 403 ? 'auth' : 'unavailable'
  }
}

async function publishChanges() {
  if (
    tabConflict.value ||
    publishing.value ||
    dirtyFiles.value.length === 0 ||
    validationState.value !== 'valid'
  )
    return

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
    const reviewStillOpen = showPublishReview.value
    showPublishReview.value = false
    showToast('success', result.changed ? '配置已提交，正在构建站点。' : '配置没有发生变化。')
    if (result.changed) {
      startDeploymentPolling(result.headOid)
      if (reviewStillOpen && !dirtyFiles.value.length) selectSection('history')
    }
  } catch (error) {
    if (pageRequests.signal.aborted) return
    diagnostics.value = error.diagnostics || diagnostics.value
    showPublishReview.value = false
    if (!error.status || error.status === 409 || error.status >= 500) {
      try {
        const committed = await rebaseRemoteConfiguration(submitted)
        if (committed) {
          startDeploymentPolling(headOid.value)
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
})
</script>
