<template>
  <div ref="shell" class="admin-shell">
    <header class="admin-topbar">
      <div class="admin-topbar-brand">
        <button
          v-if="initialState === 'ready' && session.authenticated && current.id !== 'overview'"
          type="button"
          class="admin-icon-command"
          aria-label="返回上一页"
          :title="'返回' + backSection.title"
          @click="returnWithinAdmin()"
        >
          <ArrowLeft aria-hidden="true" />
        </button>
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
        <strong v-if="localAdmin" class="admin-local-label">本地开发</strong>
        <div v-else class="admin-user">
          <img v-if="session.user?.avatarUrl" :src="session.user.avatarUrl" alt="" />
          <span>{{ session.user?.login }}</span>
        </div>
        <button
          type="button"
          class="admin-icon-command"
          v-if="!localAdmin"
          title="退出登录"
          aria-label="退出登录"
          :disabled="publishing || loggingOut"
          @click="handleLogout"
        >
          <LogOut aria-hidden="true" />
        </button>
      </div>
    </header>

    <div v-if="logoutError" class="admin-request-error" role="alert">
      <span>退出失败，请重试。</span>
      <button type="button" class="admin-command" :disabled="loggingOut || publishing" @click="handleLogout">
        重新退出
      </button>
    </div>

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
      <h1>{{ loginUrl ? '管理员登录' : '未启用线上管理' }}</h1>
      <p v-if="pageError" class="admin-login-error">{{ pageError }}</p>
      <a v-if="loginUrl" class="admin-command admin-command-primary" :href="loginUrl">
        <GitHubMark aria-hidden="true" />
        使用 GitHub 登录
      </a>
      <p v-else>站点维护者可在本地运行 <code>pnpm dev</code> 管理博客。</p>
      <RouterLink to="/" class="admin-text-command">返回网站</RouterLink>
    </main>

    <div v-else class="admin-workspace" :inert="loggingOut">
      <AdminWorkspaceNav
        :current="current.id"
        :groups="navigationGroups"
        :dirty="dirtySections"
        @select="selectSection"
        @locate="revealField"
      />

      <main class="admin-editor-shell">
        <header class="admin-editor-header">
          <div>
            <div class="admin-editor-title-line">
              <h1 ref="sectionTitle" tabindex="-1">{{ heading }}</h1>
              <span v-if="dirtySections.includes(current.id)" class="admin-dirty-label">{{
                localAdmin ? '待保存' : '未发布'
              }}</span>
            </div>
            <p v-if="description">{{ description }}</p>
          </div>
          <div
            v-if="createArticleUrl && ['overview', 'articles'].includes(current.id)"
            class="admin-editor-controls"
          >
            <a
              class="admin-command admin-command-primary"
              :href="createArticleUrl"
              target="_blank"
              rel="noopener noreferrer"
              title="在 GitHub 新建 Markdown 文章"
            >
              <SquarePen aria-hidden="true" />写文章 <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
          <a
            v-else-if="current.id === 'gallery' && uploadUrl && media.readOnly.value"
            class="admin-command admin-command-primary"
            :href="uploadUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            在 GitHub 上传 <ArrowUpRight aria-hidden="true" />
          </a>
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
              :disabled="!selectedFile.model"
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
              :disabled="!canReset || publishing"
              @click="confirmReset"
            >
              <RotateCcw aria-hidden="true" />
            </button>
          </div>
        </header>

        <div class="admin-editor-content">
          <AdminSectionTabs
            v-if="activeGroup?.tabs.length > 1 && activeGroup.id !== 'plugins'"
            :tabs="activeGroup.tabs"
            :current="current.id"
            :dirty="dirtySections"
            @select="selectSection"
          />
          <button
            v-if="isPlugin"
            class="admin-link admin-back"
            type="button"
            @click="returnWithinAdmin('plugins')"
          >
            <ArrowLeft aria-hidden="true" />全部扩展
          </button>
          <div v-if="tabConflict" class="admin-conflict" role="alert">
            <p>另一个标签页改过这份草稿。本页的修改尚未保存，请先处理冲突。</p>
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
              <AdminReviewChanges
                :article-titles="articleTitles"
                :reviews="publishReviews.filter(item => item.file === selectedFile)"
              />
              <details>
                <summary>{{ localAdmin ? '查看磁盘版本' : '查看线上版本' }}</summary>
                <pre>{{ selectedFile.originalContent }}</pre>
              </details>
              <button type="button" class="admin-command" @click="resolveConflict">保留当前草稿</button>
              <button type="button" class="admin-command" @click="confirmReset">
                {{ localAdmin ? '采用磁盘版本' : '采用远端版本' }}
              </button>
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
            :submission="completedSubmission"
            :date="formatDate(latestDeployment?.updatedAt)"
            :status="deploymentLabel"
            :busy="deploymentsLoading"
            :error="deploymentsError"
            @retry="loadDeployments"
            @open="selectSection"
            @edit-cover="openArticleCover"
            @review="openPublishReview"
          />

          <AdminArticles
            v-else-if="current.id === 'articles'"
            :filters="articleFilters"
            @filters="articleFilters = $event"
            class="admin-card admin-panel"
            :articles="contentIndex.articles"
            :repository="repository"
            :can-edit-cover="Boolean(coverFile)"
            @edit-cover="openArticleCover"
          />

          <AdminGallery v-else-if="current.id === 'gallery'" @notify="showToast" @open="selectSection" />
          <AdminImageHosts v-else-if="current.id === 'imageHosts'" @notify="showToast" />

          <div v-else-if="current.id === 'plugins'" class="admin-plugins">
            <section v-for="item in plugins" :key="item.id" class="admin-card admin-plugin">
              <div class="admin-plugin-top">
                <component :is="pluginIcons[item.id]" aria-hidden="true" />
                <span
                  v-if="!item.toggle && item.id !== 'imageHosts'"
                  class="admin-run-badge"
                  :data-state="item.active ? 'success' : 'off'"
                >
                  {{ item.invalid ? '请修复源码' : item.active ? '已开启' : '未开启' }}
                </span>
                <button
                  v-if="item.toggle"
                  type="button"
                  class="admin-plugin-switch"
                  role="switch"
                  :aria-checked="item.active"
                  :aria-label="item.title"
                  @click="togglePlugin(item)"
                >
                  {{ item.active ? '已开启' : '未开启' }}
                  <span class="admin-toggle" :class="{ 'admin-toggle-active': item.active }"><span /></span>
                </button>
                <span v-if="item.id === 'imageHosts'" class="admin-run-badge">独立配置</span>
              </div>
              <button type="button" class="admin-plugin-settings" @click="selectSection(item.id)">
                <strong
                  >{{ item.title }}
                  <span v-if="dirtySections.includes(item.id)" class="admin-dirty-label">{{
                    localAdmin ? '待保存' : '未发布'
                  }}</span>
                  <ChevronRight aria-hidden="true" />
                </strong>
                <span>{{ item.description }}</span>
              </button>
            </section>
          </div>

          <section v-else-if="current.id === 'history'" class="admin-card admin-history">
            <div v-if="deploymentsError" class="admin-request-error" role="alert">
              <span>读取发布记录失败。{{ deploymentsError }}</span>
              <button
                type="button"
                class="admin-command"
                :disabled="deploymentsLoading"
                @click="loadDeployments"
              >
                重试
              </button>
            </div>
            <p v-if="pollPaused">自动刷新已暂停，请点击刷新记录查看进度。</p>
            <p v-else-if="pendingDeploymentHeadOid && !pendingRun">修改已提交，正在等待发布任务。</p>
            <p v-else-if="!deployments.length && !deploymentsError">{{ deploymentLabel }}</p>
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
            <template v-if="editorMode === 'toml' || !selectedFile.model">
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
              <AdminArticleCovers
                v-if="current.id === 'cover'"
                :selected="coverArticleId"
                :preparing-upload="preparingUpload"
                @update:selected="selectCoverArticle"
                :articles="contentIndex.articles"
                :model="selectedFile.model"
                @update="updateSelectedModel"
                @upload="uploadImage"
              />
              <AdminCoverPool
                v-if="current.id === 'cover'"
                :model="selectedFile.model"
                :update="updateCoverModel"
                @notify="showToast"
              />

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
                :preparing-upload="preparingUpload"
                @upload="uploadImage"
                :section="current"
                :model="selectedFile.model"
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
            <div class="admin-check-text">
              <strong role="status">{{ validationMessage }}</strong>
              <small :class="{ 'admin-unsaved': !draftSaved }">{{ draftLabel }}</small>
            </div>
            <button
              v-if="validationState === 'invalid' && firstError"
              type="button"
              class="admin-text-command"
              @click="openDiagnostic(firstError)"
            >
              定位问题
            </button>
            <a
              v-if="validationState === 'auth'"
              class="admin-text-command"
              :href="loginUrl"
              @click="prepareRelogin"
              >重新登录</a
            >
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
            <button
              class="admin-review-trigger"
              type="button"
              @click="openPublishReview"
              :disabled="publishing"
            >
              查看修改 <span>{{ changeCount || dirtyFiles.length }}</span>
            </button>
            <button
              type="button"
              class="admin-command admin-command-primary"
              :disabled="!canPublish"
              @click="openPublishReview"
            >
              <LoaderCircle v-if="publishing" class="admin-spin" aria-hidden="true" />
              <Save v-else aria-hidden="true" />
              {{ publishing ? '正在提交' : localAdmin ? '检查并保存' : '检查并发布' }}
            </button>
          </div>
        </footer>
      </main>
    </div>

    <AdminMediaBatch ref="uploadDialog" @notify="showToast" @changed="offerUploadedImage" />
    <AdminConfirmDialog ref="confirmation" />
    <dialog
      v-if="showPublishReview"
      ref="reviewDialog"
      class="admin-modal admin-review-modal"
      aria-labelledby="publish-review-title"
      :data-busy="publishing"
      @cancel.prevent="!publishing && (showPublishReview = false)"
      @close="showPublishReview = false"
    >
      <header>
        <div>
          <h2 id="publish-review-title">{{ localAdmin ? '保存到本地项目？' : '确认发布修改' }}</h2>
          <p v-if="localAdmin">将写入 blog/config 下的配置文件，仅影响本地项目。不会提交到 GitHub。</p>
          <p v-if="canPublish && changeCount">
            {{ dirtySections.length }} 个分区 · {{ changeCount }} 项修改。点击字段名可以返回修改。
          </p>
          <p v-else-if="canPublish">请核对完整配置。</p>
          <p v-else role="status">{{ publishing ? '正在提交，请稍候' : validationMessage }}</p>
        </div>
        <button
          type="button"
          class="admin-icon-command"
          title="关闭"
          aria-label="关闭"
          :disabled="publishing"
          @click="showPublishReview = false"
        >
          <X aria-hidden="true" />
        </button>
      </header>

      <AdminReviewChanges
        :article-titles="articleTitles"
        :reviews="publishReviews"
        :editable="!publishing"
        @edit="revealField"
      />

      <footer>
        <button type="button" class="admin-command" @click="showPublishReview = false">
          {{ publishing ? '后台继续' : '返回编辑' }}
        </button>
        <button
          type="button"
          class="admin-command admin-command-primary"
          :disabled="!canPublish"
          @click="publishChanges"
        >
          <LoaderCircle v-if="publishing" class="admin-spin" aria-hidden="true" />
          <Save v-else aria-hidden="true" />
          {{ publishing ? '正在提交' : localAdmin ? '确认保存' : '确认发布' }}
        </button>
      </footer>
    </dialog>

    <div v-if="toast" class="admin-toast" :data-kind="toast.kind" role="status">
      <CircleCheck v-if="toast.kind === 'success'" aria-hidden="true" />
      <CircleAlert v-else aria-hidden="true" />
      <span>{{ toast.message }}</span>
      <button v-if="toast.undo" class="admin-link" type="button" @click="undoReset">恢复修改</button>
      <button type="button" class="admin-toast-close" aria-label="关闭提示" @click="toast = null">
        <X />
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChartColumn,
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
import { resolveCoverSources } from '@framework/utils/coverSources.js'
import { parseToml as parse } from '@framework/utils/tomlParser.js'

import contentIndex from '@framework/generated/contentIndex.generated.js'
import { provideEditors } from './useEditorDialog.js'
import AdminConfirmDialog from './components/AdminConfirmDialog.vue'
import AdminArticles from './components/AdminArticles.vue'
import AdminArticleCovers from './components/AdminArticleCovers.vue'
import AdminCoverPool from './components/AdminCoverPool.vue'
import AdminImageHosts from './components/AdminImageHosts.vue'
import { imagePath, walkImageValues } from './mediaPaths.js'
import './adminMedia.css'
import AdminMediaBatch from './components/AdminMediaBatch.vue'
import AdminGallery from './components/AdminGallery.vue'
import AdminWorkspaceNav from './components/AdminWorkspaceNav.vue'
import AdminSectionTabs from './components/AdminSectionTabs.vue'
import AdminOverview from './components/AdminOverview.vue'
import AdminSettingsPanel from './components/AdminSettingsPanel.vue'
import {
  buildAdminNavigation,
  deploymentStatus,
  findSection,
  githubContentUrl,
  newArticleUrl,
  pluginIds,
  resolveSection,
  restoreSectionValues
} from './adminSections.js'
import AdminMenuEditor from './components/AdminMenuEditor.vue'
import AdminSiteStructureEditor from './components/AdminSiteStructureEditor.vue'
import GitHubMark from './components/GitHubMark.vue'
import AdminReviewChanges from './components/AdminReviewChanges.vue'
import { getDiagnosticFileKey, getDiagnosticTargetId, formatDiagnosticMessage } from './adminDiagnostics.js'
import { useAdminDrafts } from './useAdminDrafts.js'
import { externalCoverPools } from './coverPools.js'
import { coverLibraries } from './coverLibraries.js'
import { useAdminImages } from './useAdminImages.js'
import { useAdminDeployments } from './useAdminDeployments.js'
import { createAdminConfigDiff } from './adminConfigDiff.js'
import {
  coverSourceName,
  createAdminConfigModel,
  createAdminConfigOverrides,
  readAdminSource
} from './adminConfigModel.js'
import {
  getAdminConfigs,
  getAdminLoginUrl,
  getAdminSession,
  localAdmin,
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
const articleFilters = ref({})
const articleTitles = new Map(contentIndex.articles.map(item => [item.id, item.title]))
const firstArticleId = contentIndex.articles[0]?.id
const coverArticleId = ref(firstArticleId)
const uploadDialog = ref(null)
const preparingUpload = ref(false)
const coverFile = computed(() => files.value.find(file => file.key === 'cover'))
const savedCover = computed(() => {
  const content = coverFile.value?.originalContent
  return content && readAdminSource('cover', content).model
})
const savedLibraries = computed(() =>
  savedCover.value
    ? coverLibraries(savedCover.value).filter(item =>
        Array.isArray(resolveCoverSources(savedCover.value).sources[item.key])
      )
    : []
)
const savedCoverPools = computed(() =>
  externalCoverPools(savedCover.value).map(({ key, links }) => ({
    key,
    links,
    label: coverSourceName(key, savedCover.value)
  }))
)
const media = useAdminImages()
provide('adminImages', media)
const friendView = ref(null)
provide('adminFriendView', friendView)
const sectionTitle = ref(null)
const settingsPanel = ref(null)
const repository = ref(null)
const editorMode = ref('form')
const reportedDiagnostics = ref([])
const diagnostics = computed(() => {
  const syntaxErrors = files.value
    .filter(file => file.parseError)
    .map(file => ({
      level: 'error',
      code: 'invalid-toml',
      path: file.path,
      message: file.parseError
    }))
  const otherIssues = reportedDiagnostics.value.filter(
    item => item.code !== 'invalid-toml' || !syntaxErrors.some(error => error.path === item.path)
  )
  return [...syntaxErrors, ...otherIssues]
})
const fieldErrors = computed(() => {
  const messages = new Map()
  if (validationState.value !== 'checking') {
    for (const diagnostic of diagnostics.value) {
      if (diagnostic.level !== 'error') continue
      const id = getDiagnosticTargetId(diagnostic.path)
      if (id && !messages.has(id)) messages.set(id, formatDiagnosticMessage(diagnostic))
    }
  }
  return messages
})
provide('adminFieldErrors', fieldErrors)
const firstError = computed(() => diagnostics.value.find(item => item.level === 'error'))
const validationState = ref('idle')
const publishing = ref(false)
const showPublishReview = ref(false)
const reviewDialog = ref(null)
const confirmation = ref(null)
const editors = provideEditors(confirmation)
const toast = ref(null)

const pageRequests = new AbortController()
let validationTimer = null
let validationController = null
let toastTimer = null

const navigationGroups = computed(() => {
  const groups = buildAdminNavigation(files.value)
  if (!localAdmin) return groups
  return groups
    .map(group => ({
      ...group,
      items: group.items.filter(item => item.id !== 'history')
    }))
    .filter(group => group.items.length)
})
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
  if (localAdmin && sectionId.value === 'articles')
    return '在列表中为文章设置封面。正文可在本地 blog/content/articles 目录中编辑。'
  if (sectionId.value === 'overview') return siteName.value
  if (sectionId.value === 'plugins') return localAdmin ? '开关修改保存后生效。' : '开关修改发布后生效。'
  if (current.value.file === 'site') return current.value.description || ''
  return current.value.description || selectedFile.value?.description || ''
})
const siteName = computed(() => files.value.find(file => file.key === 'site')?.model?.title || 'Filling')
const resetWholeFile = computed(
  () => selectedFile.value?.conflict || selectedFile.value?.originalInvalid || editorMode.value === 'toml'
)
const canReset = computed(() =>
  resetWholeFile.value ? isFileDirty(selectedFile.value) : dirtySections.value.includes(current.value.id)
)
const resetLabel = computed(() =>
  resetWholeFile.value
    ? '还原整个文件 ' + selectedFile.value?.path
    : '撤销“' + current.value.title + '”的修改'
)
const createArticleUrl = computed(() => newArticleUrl(repository.value))
const uploadUrl = computed(() => githubContentUrl(repository.value, 'upload', 'public/images'))
const pluginIcons = {
  imageHosts: Images,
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
    if (id === 'imageHosts') return [findSection(id)]
    const file = files.value.find(item => item.key === id)
    if (!file) return []
    const { model } = file
    if (!model) return [{ ...findSection(id), invalid: true }]
    const active =
      id === 'license'
        ? Boolean(String(model.name || '').trim() || String(model.url || '').trim())
        : ['comment', 'analytics'].includes(id)
          ? Boolean(model.provider) && model.enabled !== false
          : model.enabled === true
    const toggle = ['guestbook', 'sponsor', 'markdown', 'code_block'].includes(id) && !file.conflict
    return [{ ...findSection(id), active, toggle }]
  })
)

const pagePositions = new Map()
let galleryQuery = {}
watch(
  () => route.query,
  ({ section, q, source, license, page, library, host }) => {
    if (section === 'gallery') galleryQuery = { q, source, license, page, library, host }
  },
  { immediate: true }
)

function availableSection(id) {
  return availableGroups.value.some(item => item.tabs.some(tab => tab.id === id)) ? id : 'overview'
}

function selectCoverArticle(id) {
  coverArticleId.value = articleTitles.has(id) ? id : firstArticleId
  if (sectionId.value === 'cover' && route.query.article !== coverArticleId.value) {
    return router.replace(sectionLocation('cover'))
  }
}

function sectionLocation(id) {
  if (id === 'cover') {
    return { path: route.path, query: { section: id, article: coverArticleId.value } }
  }
  if (id === 'gallery') return { path: route.path, query: { section: id, ...galleryQuery } }
  return { path: route.path, query: { section: id === 'overview' ? undefined : id } }
}

function parentSection(id) {
  const group = availableGroups.value.find(item => item.tabs.some(tab => tab.id === id))
  return group && group.id !== id ? group.id : 'overview'
}

function previousAdminSection() {
  const back = router.options.history.state.back
  if (typeof back !== 'string') return null
  const previous = router.resolve(back)
  if (previous.name !== 'AdminConfig') return null
  return availableSection(previous.query.section)
}

const backSection = computed(() => {
  const id = sectionId.value
  return findSection(previousAdminSection() || parentSection(id))
})

function returnWithinAdmin(target) {
  const previous = previousAdminSection()
  if (previous && (!target || target === previous)) {
    router.back()
    return
  }
  return router.replace(sectionLocation(target || parentSection(sectionId.value)))
}

// Keep the article ID in this tab only, outside the OAuth redirect.
const reloginArticleKey = 'filling:relogin-article:' + import.meta.env.BASE_URL

function takeReloginArticle() {
  try {
    const article = sessionStorage.getItem(reloginArticleKey)
    sessionStorage.removeItem(reloginArticleKey)
    return route.query.auth === 'success' ? article : null
  } catch {
    return null
  }
}

async function prepareEntry() {
  const id = availableSection(route.query.section)
  const previousArticle = takeReloginArticle()
  const article = route.query.article ?? previousArticle
  if (id === 'cover' && articleTitles.has(article)) coverArticleId.value = article
  const { back, forward } = router.options.history.state
  // A bookmark or a new tab has no in-app history. Give it a real parent
  // so native Back stays in the admin. Leave reloads and Forward intact.
  if (id !== 'overview' && !back && !forward) {
    const destination = sectionLocation(id)
    // A direct link without an article should stay a link to the default selection.
    if (id === 'cover' && !articleTitles.has(article)) delete destination.query.article
    await router.replace(sectionLocation(parentSection(id)))
    await router.push(destination)
  } else if (
    route.query.auth ||
    route.query.error ||
    (id === 'cover' && route.query.article && !articleTitles.has(route.query.article))
  ) {
    await router.replace(sectionLocation(id))
  }
}

function activateSection(id) {
  sectionId.value = availableSection(id)
  if (sectionId.value === 'cover') {
    coverArticleId.value = articleTitles.has(route.query.article) ? route.query.article : firstArticleId
  }
  const saved = pagePositions.get(sectionId.value)
  editorMode.value =
    selectedFile.value && (!selectedFile.value.model || saved?.mode === 'toml') ? 'toml' : 'form'
}

function positionSection(top = 0) {
  const tab = document.querySelector('.admin-sections [aria-pressed="true"]')
  if (tab) tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  sectionTitle.value?.focus({ preventScroll: true })
  window.scrollTo({ top, behavior: 'instant' })
}

watch(
  () => route.query.section,
  async id => {
    if (initialState.value !== 'ready' || !session.value.authenticated || route.name !== 'AdminConfig') return
    showPublishReview.value = false
    pagePositions.set(sectionId.value, { top: window.scrollY, mode: editorMode.value })
    activateSection(id)
    await nextTick()
    positionSection(pagePositions.get(sectionId.value)?.top)
  }
)

async function selectSection(id) {
  const target = availableSection(id)
  if (target === sectionId.value) {
    positionSection()
    return
  }
  await router.push(sectionLocation(target))
}

const dirtyFiles = computed(() => files.value.filter(isFileDirty))

const conflictedFiles = computed(() => dirtyFiles.value.filter(file => file.conflict))
const publishReviews = computed(() =>
  dirtyFiles.value.map(file => {
    if (!file.model || file.originalInvalid) return { file, changes: [], invalid: !file.model }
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

const changeCount = computed(() =>
  publishReviews.value.reduce((total, item) => total + item.changes.length, 0)
)

const canPublish = computed(
  () =>
    !tabConflict.value &&
    !publishing.value &&
    dirtyFiles.value.length > 0 &&
    validationState.value === 'valid'
)

const validationMessage = computed(() => {
  if (tabConflict.value) return '草稿有冲突'
  if (validationState.value === 'auth') return '登录已失效'
  if (validationState.value === 'unavailable') return '暂时无法检查配置'
  if (validationState.value === 'conflict') return localAdmin ? '请先处理本地文件冲突' : '请先处理远端冲突'
  if (validationState.value === 'checking') return '正在检查配置'
  if (validationState.value === 'invalid') return '配置需要修正'
  if (validationState.value === 'valid') return '配置检查通过'
  return localAdmin ? '尚无待保存修改' : '尚无待发布修改'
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
  deploymentsError,
  pendingDeploymentHeadOid,
  pendingRun,
  latestDeployment,
  completedSubmission,
  deploymentLabel,
  loadDeployments,
  restoreDeployments,
  startDeploymentPolling,
  stopPolling,
  pollPaused
} = useAdminDeployments(session, pageRequests.signal, showToast)

function checkMediaDrafts(preview) {
  if (publishing.value || tabConflict.value) throw new Error('请先处理配置提交或草稿冲突。')
  const site = files.value.find(item => item.key === 'site')?.model?.site_url
  for (const draft of mediaDrafts()) {
    if (preview.pools.length && draft.key === 'cover')
      throw new Error('本页或其他标签页有封面草稿，请先保存或撤销。')
    if (!preview.removing) continue
    let model
    try {
      model = parse(draft.content)
    } catch {
      throw new Error('请先修复未保存的配置语法。')
    }
    walkImageValues(model, (value, field) => {
      if (
        preview.files.some(path => path.normalize('NFC') === imagePath(value, site, [window.location.origin]))
      ) {
        throw new Error('草稿仍在使用所选图片，请先处理 ' + draft.key + '.' + field)
      }
    })
  }
}

async function afterMediaSave(result) {
  if (!localAdmin) startDeploymentPolling(result.headOid)
  try {
    rebaseConfiguration(await getAdminConfigs(pageRequests.signal))
  } catch {
    showToast('error', '图片已保存，但配置同步失败，请刷新页面。')
  }
}

function updateCoverModel(model, initial) {
  const file = coverFile.value
  if (!file?.model || file.model !== initial || file.conflict || tabConflict.value || publishing.value)
    return false
  return updateFileModel(file, model)
}

provide('mediaWorkspace', {
  savedLibraries,
  savedCoverPools,
  checkMediaDrafts,
  afterMediaSave,
  repository,
  selectSection,
  deploymentLabel,
  pendingDeploymentHeadOid,
  completedSubmission
})
watch(completedSubmission, run => {
  if (run?.conclusion === 'success' && media.images.value.length) media.load(true)
})

const loginUrl = computed(() =>
  getAdminLoginUrl(session.value.authenticated ? sectionId.value : findSection(route.query.section)?.id)
)
const loggingOut = ref(false)
const logoutError = ref(false)
let relogin = false

function prepareRelogin(event) {
  if (
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return
  try {
    if (sectionId.value === 'cover' && coverArticleId.value) {
      sessionStorage.setItem(reloginArticleKey, coverArticleId.value)
    } else {
      sessionStorage.removeItem(reloginArticleKey)
    }
  } catch {
    // Section-level return still works when tab storage is unavailable.
  }
  relogin = true
  // The native navigation dispatches beforeunload before the next timer.
  setTimeout(() => {
    relogin = false
  }, 0)
}

function normalizeToml(value) {
  const source = String(value || '').replaceAll('\r\n', '\n')
  return source.endsWith('\n') ? source : `${source}\n`
}

function buildEditableFile(file) {
  const source = readAdminSource(file.key, normalizeToml(file.content))
  return {
    ...file,
    ...source,
    originalContent: source.content,
    originalInvalid: !source.model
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

async function confirmReset() {
  const file = selectedFile.value
  const section = current.value
  const entire = resetWholeFile.value
  if (!canReset.value || publishing.value) return
  const accepted = await confirmation.value.ask({
    title: resetLabel.value + '？',
    message: entire
      ? '这份文件对应的所有页面都会恢复为上次保存的版本。'
      : '此页将恢复为上次保存的内容。其他页面的草稿会保留。',
    confirm: entire ? '还原整个文件' : '撤销本页修改',
    danger: true
  })
  if (!accepted || selectedFile.value !== file || current.value !== section || publishing.value) return
  const previous = { ...file }
  let content = file.originalContent
  if (!entire) {
    const original = parse(content)
    const remaining = restoreSectionValues(section, original, parse(file.content))
    if (createAdminConfigDiff(original, remaining).length) content = normalizeToml(stringify(remaining))
  }
  Object.assign(file, readAdminSource(file.key, content))
  if (!file.model) editorMode.value = 'toml'
  file.conflict = false
  scheduleValidation()
  const restored = file.content
  showToast('success', entire ? '已还原整个文件' : '已撤销本页修改', () => {
    if (file.content !== restored || !files.value.includes(file) || publishing.value) return
    Object.assign(file, previous)
    if (!file.model && file === selectedFile.value) editorMode.value = 'toml'
    scheduleValidation()
  })
}

function openDiagnostic(diagnostic) {
  return revealField(diagnostic.path, diagnosticFile(diagnostic))
}

// The image is saved independently. Only an explicit second choice edits the current draft.
let uploadTarget
function imageTarget() {
  const file = selectedFile.value
  if (!file?.model || editorMode.value !== 'form') return
  if (file.key === 'profile') {
    return { field: 'profile.avatar_url', label: '头像', value: file.model.avatar_url }
  }
  if (file.key === 'cover' && coverArticleId.value) {
    const id = coverArticleId.value
    return { field: 'cover.article_covers.' + id, label: '封面', value: file.model.article_covers?.[id], id }
  }
}

async function uploadImage() {
  if (preparingUpload.value) return
  const target = imageTarget()
  if (!target || loggingOut.value) return
  preparingUpload.value = true
  try {
    await media.load()
    if (
      pageRequests.signal.aborted ||
      loggingOut.value ||
      target.field !== imageTarget()?.field ||
      document.querySelector('dialog[open]')
    )
      return
    if (!media.version.value) return selectSection('gallery')
    uploadTarget = target
    uploadDialog.value.open('upload', { single: true })
  } finally {
    preparingUpload.value = false
  }
}

async function offerUploadedImage(path) {
  const target = uploadTarget
  uploadTarget = null
  if (!target) return
  if (!path) {
    await nextTick()
    showToast('info', '上传成功，当前服务未返回图片地址。请从图片库选择。')
    return
  }
  await nextTick()
  const accepted = await confirmation.value.ask({
    title: '用作' + target.label + '？',
    message:
      '图片已上传。确认后将更新' +
      (target.id ? '《' + articleTitles.get(target.id) + '》的' : '') +
      target.label +
      '草稿。取消会保留原设置。',
    confirm: '用作' + target.label
  })
  if (!accepted) return
  const currentTarget = imageTarget()
  const file = selectedFile.value
  if (
    target.field !== currentTarget?.field ||
    target.value !== currentTarget.value ||
    file.conflict ||
    tabConflict.value ||
    publishing.value
  ) {
    showToast('error', '图片已上传，设置已变化。请核对草稿后从图库选择。')
    return
  }
  const model = file.model
  const next = target.id
    ? { ...model, article_covers: { ...model.article_covers, [target.id]: path } }
    : { ...model, avatar_url: path }
  if (updateFileModel(file, next)) await revealField(target.field)
}

async function openArticleCover(id) {
  coverArticleId.value = id
  await selectSection('cover')
  if (sectionId.value !== 'cover') return
  setEditorMode('form')
  await nextTick()
  positionSection()
}

async function revealField(pathValue, key) {
  showPublishReview.value = false
  const path = String(pathValue || '').replace(/\[(\d+)\]/gu, '.$1')
  const fileKey = key || path.split('.')[0]
  const section = resolveSection(fileKey, path)
  if (section !== sectionId.value) await selectSection(section)
  if (sectionId.value !== section) return
  setEditorMode('form')
  const coverId = path.match(/^cover\.article_covers\.(.+)$/u)?.[1]
  if (articleTitles.has(coverId)) await selectCoverArticle(coverId)
  await nextTick()
  const friend = path.match(/^links\.friend_links\.(\d+)/u)
  if (friend) await settingsPanel.value?.revealFriend(Number(friend[1]))
  let id = getDiagnosticTargetId(path)
  let target = id ? document.getElementById(id) : null
  if (target?.matches('.admin-column-picker')) target = target.querySelector('input:checked') || target
  if (!target && friend) target = document.getElementById(getDiagnosticTargetId(friend[0] + '.name'))
  // List inputs use a single textarea, even when the changed value is one element.
  if (!target && /\.\d+$/u.test(path)) {
    id = getDiagnosticTargetId(path.replace(/\.\d+$/u, ''))
    target = document.getElementById(id)
  }
  if (!target) target = document.querySelector('.admin-toml-editor') || sectionTitle.value
  if (!target) return
  for (let parent = target.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === 'DETAILS') parent.open = true
  }
  if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.tabIndex = -1
  target.focus({ preventScroll: true })
  target.scrollIntoView({
    block: 'center',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  })
}

function undoReset() {
  toast.value?.undo?.()
  toast.value = null
}

function showToast(kind, message, undo = null) {
  if (pageRequests.signal.aborted) return
  toast.value = { kind, message, undo }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 5000)
}

const {
  draftLabel,
  draftSaved,
  tabConflict,
  keepTabDraft,
  reloadDrafts,
  mediaDrafts,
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
  confirm: options => confirmation.value.ask(options),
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
    reportedDiagnostics.value = baselineDiagnostics.value
    repository.value = configuration.repository || null
    await prepareEntry()
    activateSection(route.query.section)
    validationState.value = 'idle'
    initialState.value = 'ready'
    if (restoreStoredDraft()) {
      scheduleValidation()
      showToast('success', '已恢复上次的配置草稿。')
    }
    if (!localAdmin) await restoreDeployments(repository.value)
  } catch (error) {
    initialState.value = 'error'
    pageError.value = error.message
  }
}

async function handleLogout() {
  if (loggingOut.value || publishing.value || !(await confirmLeave())) return
  loggingOut.value = true
  try {
    await logoutAdmin()
  } catch {
    logoutError.value = true
    return
  } finally {
    loggingOut.value = false
  }
  logoutError.value = false
  cancelValidation()
  stopPolling()
  pagePositions.clear()
  articleFilters.value = {}
  galleryQuery = {}
  friendView.value = null
  detachDraftStore()
  session.value = { authenticated: false, user: null }
  files.value = []
  initialState.value = 'ready'
}

function confirmLeave() {
  if (
    editors.busy() ||
    publishing.value ||
    document.querySelector('.admin-shell dialog[open][data-busy="true"]')
  )
    return false
  if (editors.hasDraft()) {
    return confirmation.value.ask({
      title: '放弃弹窗中的修改并离开？',
      message: '弹窗中的内容尚未加入草稿。' + (dirtyFiles.value.length ? draftLabel.value + '。' : ''),
      confirm: '放弃并离开',
      danger: true
    })
  }
  if (!dirtyFiles.value.length) return true
  return confirmation.value.ask({
    title: '离开管理后台？',
    message: draftLabel.value + (localAdmin ? '。当前修改还没有写入本地文件。' : '。当前修改还没有发布。'),
    confirm: '离开后台'
  })
}

function handleBeforeUnload(event) {
  if (
    (!dirtyFiles.value.length || (relogin && draftSaved.value && !tabConflict.value)) &&
    !editors.hasDraft() &&
    !editors.busy() &&
    !publishing.value &&
    !document.querySelector('.admin-shell dialog[open][data-busy="true"]')
  )
    return
  event.preventDefault()
  event.returnValue = ''
}

function togglePlugin(item) {
  const file = files.value.find(entry => entry.key === item.id)
  if (file && item.toggle) updateFileModel(file, { ...file.model, enabled: !item.active })
}

function updateSelectedModel(model) {
  if (selectedFile.value) updateFileModel(selectedFile.value, model)
}

function updateFileModel(file, model) {
  if (!file.model) return
  try {
    const { key, content: draft, originalContent } = file
    const restored =
      !file.originalInvalid &&
      !createAdminConfigDiff(createAdminConfigModel(key, parse(originalContent)), model).length
    const content = restored
      ? originalContent
      : normalizeToml(stringify(createAdminConfigOverrides(key, model, parse(draft))))
    file.model = model
    file.content = content
    scheduleValidation()
    return true
  } catch (error) {
    cancelValidation()
    validationState.value = 'invalid'
    reportedDiagnostics.value = [
      {
        level: 'error',
        code: 'toml-serialize-error',
        path: file.path,
        message: error.message
      }
    ]
  }
}

function updateSelectedToml(value) {
  if (!selectedFile.value) return
  const file = selectedFile.value
  Object.assign(file, readAdminSource(file.key, value))
  scheduleValidation()
}

function setEditorMode(mode) {
  if (!selectedFile.value || mode === editorMode.value) return

  if (mode === 'form' && !selectedFile.value.model) return
  editorMode.value = mode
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
  if (toast.value?.undo) toast.value = null
  cancelValidation()
  persistDraft()
  if (conflictedFiles.value.length) {
    reportedDiagnostics.value = baselineDiagnostics.value
    validationState.value = 'conflict'
    return
  }
  if (dirtyFiles.value.length === 0) {
    validationState.value = 'idle'
    reportedDiagnostics.value = baselineDiagnostics.value
    return
  }
  if (files.value.some(file => !file.model)) {
    validationState.value = 'invalid'
    reportedDiagnostics.value = []
    return
  }

  validationState.value = 'checking'
  validationTimer = setTimeout(runValidation, 500)
}

let reviewTrigger
watch(showPublishReview, visible => {
  if (visible) return
  reviewDialog.value?.close()
  reviewTrigger?.focus({ preventScroll: true })
  reviewTrigger = null
})

function openPublishReview(event) {
  if (publishing.value || !dirtyFiles.value.length) return
  reviewTrigger = event?.currentTarget || document.activeElement
  showPublishReview.value = true
  nextTick(() => reviewDialog.value?.showModal())
}

function rebaseConfiguration(configuration, submitted = []) {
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
      conflict:
        file.conflict || (remote.content !== file.originalContent && remote.content !== sent.get(file.key)),
      originalContent: remote.content,
      originalInvalid: remote.originalInvalid,
      sha: remote.sha
    }
  })
  headOid.value = configuration.headOid
  contentSources.value = configuration.contentSources || contentSources.value
  baselineDiagnostics.value = configuration.diagnostics || []
  if (selectedFile.value && !selectedFile.value.model) editorMode.value = 'toml'
  scheduleValidation()
  return committed
}

let diskRefresh = 0
let refreshAfterSave = false
async function refreshLocalFiles() {
  if (initialState.value !== 'ready' || !session.value.authenticated) return
  const request = ++diskRefresh
  if (publishing.value) {
    refreshAfterSave = true
    return
  }
  const version = headOid.value
  try {
    const configuration = await getAdminConfigs(pageRequests.signal)
    if (request !== diskRefresh || pageRequests.signal.aborted || headOid.value !== version) return
    if (publishing.value) refreshAfterSave = true
    else if (configuration.headOid !== version) rebaseConfiguration(configuration)
  } catch (error) {
    showToast('error', `重新读取本地配置失败：${error.message}`)
  }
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

    reportedDiagnostics.value = result.diagnostics || []
    validationState.value = result.valid ? 'valid' : 'invalid'
  } catch (error) {
    if (signal.aborted) return
    reportedDiagnostics.value = error.diagnostics?.length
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
  if (!canPublish.value) return
  toast.value = null
  publishing.value = true
  const submitted = dirtyFiles.value.map(({ key, content }) => ({ key, content }))
  try {
    const result = await publishAdminConfigs(headOid.value, submitted)
    if (pageRequests.signal.aborted) return

    if (media.images.value.length) media.load(true)
    headOid.value = result.headOid
    for (const { key, content } of submitted) {
      const file = files.value.find(item => item.key === key)
      if (!file) continue
      file.originalContent = normalizeToml(content)
      file.originalInvalid = false
      if (file.content === content) file.content = file.originalContent
    }
    baselineDiagnostics.value = result.diagnostics || []
    scheduleValidation()
    const reviewStillOpen = showPublishReview.value
    showPublishReview.value = false
    if (localAdmin) {
      showToast('success', result.changed ? '已保存到本地项目。' : '配置没有发生变化。')
      return
    }
    showToast('success', result.changed ? '配置已提交，正在构建站点。' : '配置没有发生变化。')
    if (result.changed) {
      startDeploymentPolling(result.headOid)
      if (reviewStillOpen && !dirtyFiles.value.length) selectSection('history')
    }
  } catch (error) {
    if (pageRequests.signal.aborted) return
    reportedDiagnostics.value = error.diagnostics || reportedDiagnostics.value
    showPublishReview.value = false
    if (!error.status || error.status === 409 || error.status >= 500) {
      try {
        const committed = rebaseConfiguration(await getAdminConfigs(pageRequests.signal), submitted)
        if (error.code === 'partial-save') {
          showToast('error', error.message)
        } else if (committed) {
          if (!localAdmin) startDeploymentPolling(headOid.value)
          showToast('success', localAdmin ? '本地文件已包含本次修改。' : '远端已包含本次提交的内容。')
        } else if (!conflictedFiles.value.length) {
          showToast(
            'error',
            localAdmin
              ? '未能确认保存，已重新读取本地文件。草稿已保留，请重试。'
              : '提交未确认，已刷新远端版本。草稿已保留，请重新确认发布。'
          )
        }
      } catch (rebaseError) {
        showToast('error', `${error.message} 重新读取配置失败：${rebaseError.message}`)
      }
    } else {
      if (error.status === 401 || error.status === 403) validationState.value = 'auth'
      if (error.status === 422) validationState.value = 'invalid'
      showToast('error', error.message)
    }
  } finally {
    publishing.value = false
    if (refreshAfterSave) {
      refreshAfterSave = false
      refreshLocalFiles()
    }
  }
}

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}

// Cancel navigation synchronously. A discard decision only affects the top
// dialog, even if the user presses Back again during the confirmation.
onBeforeRouteUpdate((to, from) => {
  if (to.fullPath !== from.fullPath && editors.dismiss()) return false
})
onBeforeRouteLeave(() => (editors.dismiss() ? false : confirmLeave()))

const shell = ref(null)
function updateViewport() {
  const viewport = window.visualViewport
  if (!viewport || !shell.value) return
  shell.value.style.setProperty('--admin-height', viewport.height + 'px')
  shell.value.style.setProperty(
    '--admin-bottom',
    Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px'
  )
}

onMounted(() => {
  updateViewport()
  window.visualViewport?.addEventListener('resize', updateViewport)
  window.visualViewport?.addEventListener('scroll', updateViewport)
  if (import.meta.hot && localAdmin) import.meta.hot.on('filling:config', refreshLocalFiles)
  window.addEventListener('beforeunload', handleBeforeUnload)
  bootstrap()
})

onBeforeUnmount(() => {
  if (import.meta.hot && localAdmin) import.meta.hot.off('filling:config', refreshLocalFiles)
  window.visualViewport?.removeEventListener('resize', updateViewport)
  window.visualViewport?.removeEventListener('scroll', updateViewport)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  pageRequests.abort()
  cancelValidation()
  clearTimeout(toastTimer)
})
</script>
