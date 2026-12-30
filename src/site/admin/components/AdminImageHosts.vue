<template>
  <section aria-label="图床管理">
    <div class="media-tools">
      <button class="admin-command admin-command-primary" type="button" :disabled="!ready" @click="edit()">
        <Plus />添加图床
      </button>
      <AdminMediaButton label="刷新" align="end" :disabled="busy || hostLoading" @click="loadHosts(true)">
        <RefreshCw />
      </AdminMediaButton>
    </div>
    <p class="media-note">
      {{ localAdmin ? '本机私有存储' : '线上私有数据库'
      }}<template v-if="hosts.length"> · 上传时可切换图床</template>
    </p>
    <p v-if="hostError || error" role="alert" class="media-error">{{ hostError || error }}</p>
    <p v-else-if="hostLoading" role="status">正在加载图床…</p>
    <div class="host-list">
      <div v-if="ready && !hosts.length" class="admin-card host-empty">
        <CloudUpload /><strong>尚未配置上传接口</strong>
        <p>可以在“图片库 → 外部图床”添加 HTTPS 链接。要直接上传到第三方，请先添加图床并测试上传。</p>
      </div>
      <article v-for="item in hosts" :key="item.id" class="admin-card host-item host-profile">
        <div class="media-tools">
          <h2>
            {{ hostLabels.get(item.id) }}
            <span v-if="item.id === defaultId">默认上传</span>
          </h2>
          <div class="host-status">
            <span class="admin-run-badge" :data-state="item.verified ? 'success' : 'off'">
              {{ item.verified ? '测试通过' : '待测试' }}
            </span>
            <span class="admin-run-badge" :data-state="item.enabled ? 'success' : 'off'">
              {{ item.enabled ? '上传已启用' : '上传已停用' }}
            </span>
          </div>
        </div>
        <dl class="host-details">
          <dt>图片库</dt>
          <dd>已关联 {{ countImages(item) }} 张</dd>
          <dt>上传接口</dt>
          <dd>{{ item.endpoint }}</dd>
          <dt>认证</dt>
          <dd>
            {{ [item.authHeader, item.prefix].filter(Boolean).join(' · ') || '无认证头' }} ·
            {{ item.configured ? '凭据已配置' : '未设置凭据' }}
          </dd>
          <dt>字段映射</dt>
          <dd>
            文件 {{ item.fileField }} · 图片 {{ item.urlPath
            }}<template v-if="item.thumbnailPath"> · 缩略图 {{ item.thumbnailPath }}</template
            ><template v-if="item.idPath"> · ID {{ item.idPath }}</template>
          </dd>
        </dl>
        <div class="media-actions">
          <AdminMediaButton label="编辑上传配置" align="start" :disabled="!ready" @click="edit(item)">
            <Pencil />
          </AdminMediaButton>
          <button
            type="button"
            class="admin-command"
            :disabled="!ready"
            @click="batch.open('test', { external: true, hostId: item.id })"
          >
            测试上传
          </button>
          <button
            v-if="item.verified"
            type="button"
            class="admin-command"
            :disabled="!ready"
            @click="change(item.enabled ? 'disable' : 'enable', item)"
          >
            {{ item.enabled ? '停用' : '启用' }}
          </button>
          <button
            v-if="item.enabled && item.id !== defaultId"
            type="button"
            class="admin-link"
            :disabled="!ready"
            @click="change('default', item)"
          >
            设为默认
          </button>
          <AdminMediaButton label="删除上传配置" danger align="end" :disabled="!ready" @click="remove(item)">
            <Trash2 />
          </AdminMediaButton>
        </div>
      </article>
      <details class="admin-card host-item media-more">
        <summary>迁移和备份</summary>
        <p class="media-note">
          本地与线上分别保存。导入会跳过已有图床和相同链接，新增配置需重新填写凭据并测试。
        </p>
        <div class="media-actions">
          <button class="admin-command" :disabled="!ready" type="button" @click="download">
            <Download />导出备份
          </button>
          <button class="admin-command" :disabled="!ready" type="button" @click="input.click()">
            <Upload />导入备份
          </button>
          <input hidden ref="input" type="file" accept=".json" @change="restore" />
          <button v-if="!localAdmin" class="admin-link" type="button" :disabled="!ready" @click="rotate">
            更新凭据加密
          </button>
        </div>
      </details>
      <section v-if="attempts.length" class="admin-card host-item">
        <h2>需要核对的上传</h2>
        <p class="media-note">请先查看远端记录，确认未上传后再重试。</p>
        <div v-for="attempt in attempts" class="media-tools" :key="attempt.id">
          <span
            >{{ attempt.name }} · {{ attempt.host }} ·
            {{ attempt.status === 'failed' ? '失败' : '待核对' }}</span
          >
          <button type="button" class="admin-link" @click="change('dismiss', { attempt: attempt.id })">
            已核对
          </button>
        </div>
      </section>
    </div>
    <dialog
      ref="dialog"
      class="admin-modal media-modal"
      :data-busy="busy"
      aria-label="图床配置"
      @close="handleNativeClose"
      @cancel.prevent="requestClose"
    >
      <header>
        <div>
          <h2>{{ form?.id ? '编辑上传配置' : '添加图床' }}</h2>
          <p>HTTPS POST · multipart/form-data</p>
        </div>
        <button
          type="button"
          class="admin-icon-command"
          :disabled="busy"
          aria-label="关闭"
          @click="requestClose"
        >
          <X />
        </button>
      </header>
      <div v-if="form" class="media-body">
        <label class="media-field"
          >图床名称<input
            v-model="form.name"
            class="admin-control"
            maxlength="120"
            placeholder="我的图床"
        /></label>
        <label class="media-field"
          >上传接口<input
            v-model="form.endpoint"
            type="url"
            class="admin-control"
            placeholder="https://example.com/api/upload"
          />
          <small>按图床文档填写，不要在地址中包含密钥。更换地址或认证头需重填凭据。</small></label
        >
        <div class="media-pair">
          <label class="media-field"
            >文件字段<input v-model="form.fileField" class="admin-control" placeholder="file"
          /></label>
          <label class="media-field"
            >认证头（可选）<input
              v-model="form.authHeader"
              class="admin-control"
              placeholder="Authorization"
          /></label>
          <label class="media-field"
            >认证前缀<input v-model="form.prefix" class="admin-control" placeholder="Bearer"
          /></label>
          <label class="media-field"
            >访问令牌<input
              v-model="form.token"
              class="admin-control"
              type="password"
              autocomplete="new-password"
              :placeholder="form.configured ? '留空保留现有值' : '可选'"
          /></label>
        </div>
        <label class="media-field"
          >附加表单参数（JSON 字符串键值对）
          <textarea
            v-model="form.extra"
            class="admin-control"
            rows="2"
            autocomplete="off"
            placeholder='例如 {"folder":"blog"}'
          />
          <small>留空保留原参数，输入 {} 清空。凭据丢失时请勾选下方选项并重新填写。</small>
        </label>
        <label class="media-check" v-if="form.configured"
          ><input v-model="form.resetCredentials" type="checkbox" />清除旧凭据和附加参数</label
        >
        <label class="media-field"
          >图片地址路径<input v-model="form.urlPath" class="admin-control" placeholder="data.url" />
          <small>按接口返回的 JSON 填写。数组示例为 data.0.url。只映射可公开访问的永久链接。</small></label
        >
        <div class="media-pair">
          <label class="media-field"
            >缩略图路径（可选）<input
              v-model="form.thumbnailPath"
              class="admin-control"
              placeholder="data.thumbnail"
          /></label>
          <label class="media-field"
            >图片 ID 路径（可选）<input
              v-model="form.idPath"
              class="admin-control"
              placeholder="data.id"
          /></label>
        </div>
        <p v-if="formError" role="alert" class="media-error">{{ formError }}</p>
      </div>
      <footer>
        <button class="admin-command" type="button" :disabled="busy" @click="requestClose">取消</button>
        <button class="admin-command admin-command-primary" type="button" :disabled="busy" @click="save">
          保存为待测试
        </button>
      </footer>
    </dialog>
    <AdminMediaBatch ref="batch" @notify="(...args) => emit('notify', ...args)" />
    <AdminConfirmDialog ref="confirmation" />
  </section>
</template>

<script setup>
import { computed, inject, onMounted, ref } from 'vue'
import { CloudUpload, Download, Pencil, Plus, RefreshCw, Trash2, Upload, X } from '@lucide/vue'
import { useEditorDialog } from '../useEditorDialog.js'
import { localAdmin } from '../adminApi.js'
import { hostCommand } from '../useAdminImages.js'
import AdminMediaBatch from './AdminMediaBatch.vue'
import AdminMediaButton from './AdminMediaButton.vue'
import AdminConfirmDialog from './AdminConfirmDialog.vue'

const emit = defineEmits(['notify'])
const { loadHosts, hosts, hostLabels, external, attempts, defaultId, hostError, hostLoading } =
  inject('adminImages')
const countImages = item => external.value.filter(image => image.hostId === item.id).length
const confirmation = ref()
const batch = ref()
const input = ref()
const dialog = ref()
const busy = ref(false)
const ready = computed(() => !busy.value && !hostError.value && !hostLoading.value)
const form = ref(null)
const error = ref('')
const formError = ref('')
const { begin, finish, requestClose, handleNativeClose } = useEditorDialog(dialog, {
  title: '图床配置',
  busy,
  snapshot: () => form.value,
  reset: () => { form.value = null }
})
onMounted(() => loadHosts(true))

function edit(item) {
  formError.value = ''
  form.value = {
    name: '',
    endpoint: '',
    fileField: 'file',
    urlPath: 'data.url',
    authHeader: '',
    prefix: '',
    ...item,
    token: '',
    extra: ''
  }
  begin()
}

async function change(action, item) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  formError.value = ''
  try {
    await hostCommand(action, item)
    if (action === 'save') finish()
    await loadHosts(true)
    emit('notify', 'success', action === 'save' ? '配置已保存，请测试上传。' : '图床设置已更新。')
  } catch (problem) {
    if (action === 'save') formError.value = problem.message
    else error.value = problem.message
  } finally {
    busy.value = false
  }
}

function save() {
  const { extra, ...input } = form.value
  for (const key of ['name', 'endpoint', 'fileField', 'authHeader', 'prefix', 'urlPath', 'thumbnailPath', 'idPath']) {
    if (typeof input[key] === 'string') input[key] = input[key].trim()
  }
  if (input.token && !input.authHeader) {
    formError.value = '使用访问令牌时，请填写图床要求的认证头。'
    return
  }
  if (extra.trim()) {
    try {
      input.fields = JSON.parse(extra)
    } catch {
      formError.value = '附加参数不是有效的 JSON。'
      return
    }
  }
  change('save', input)
}

async function remove(item) {
  if (
    await confirmation.value.ask({
      title: '删除上传配置？',
      message: '将删除上传接口和凭据。封面配置、图片记录和远端文件都会保留。',
      confirm: '删除配置',
      danger: true
    })
  )
    change('remove', item)
}

async function rotate() {
  if (
    await confirmation.value.ask({
      title: '重新加密图床凭据？',
      message: '请先在 Worker 设置新旧密钥，完成后再移除旧密钥。',
      confirm: '重新加密'
    })
  )
    change('rotate', {})
}

function download() {
  const profiles = hosts.value.map(
    ({ id, name, endpoint, fileField, authHeader, prefix, urlPath, thumbnailPath, idPath }) => ({
      id,
      name,
      endpoint,
      fileField,
      authHeader,
      prefix,
      urlPath,
      thumbnailPath,
      idPath
    })
  )
  const images = external.value.map(({ search: _search, label: _label, ...image }) => image)
  const blob = new Blob([JSON.stringify({ version: 1, hosts: profiles, images })], {
    type: 'application/json'
  })
  const link = document.createElement('a')
  link.download = 'filling-image-hosts.json'
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

async function restore() {
  const file = input.value.files[0]
  input.value.value = ''
  if (!file) return
  try {
    if (file.size > 8 * 1024 * 1024) throw new Error()
    batch.value.open('import', { external: true, backup: JSON.parse(await file.text()) })
  } catch {
    error.value = '请使用 8 MiB 以内的有效 JSON 备份。'
  }
}
</script>

<style scoped>
.host-status {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.host-profile h2 {
  overflow-wrap: anywhere;
}
.host-list {
  display: grid;
  gap: 16px;
}
.host-item,
.host-empty {
  padding: 20px;
  overflow-wrap: anywhere;
}
.host-empty {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 8px;
  padding: 40px 18px;
  color: var(--admin-text-muted);
}
.host-details {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 7px 18px;
  margin: 14px 0 18px;
  font-size: 13px;
}
.host-details dt {
  color: var(--admin-text-muted);
}
.host-details dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.host-item h2 {
  font-size: 16px;
  font-weight: 600;
}
.host-item h2 span {
  color: var(--admin-accent);
  font-size: 12px;
}
.host-item .media-tools {
  margin-bottom: 8px;
}
</style>
