<template>
  <dialog
    ref="dialog"
    class="admin-modal media-modal"
    :aria-label="title"
    :data-busy="busy"
    @cancel.prevent="requestClose"
    @close="handleNativeClose"
  >
    <header>
      <div>
        <h2>{{ title }}</h2>
        <p v-if="external">只保存图片库记录。不会改动图床文件、文章或封面中的链接。</p>
        <p v-else>
          保留原文件名和地址。{{ localAdmin ? '仅保存到本地项目。' : '保存会提交到仓库并触发部署。' }}
        </p>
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
    <div class="media-body">
      <fieldset v-if="!review" class="image-fields" :disabled="busy">
        <template v-if="external">
          <label class="media-field"
            >图片地址
            <input
              v-model="form.path"
              class="admin-control"
              type="url"
              maxlength="2048"
              placeholder="https://example.com/image.jpg"
              required
            />
            <small>填写公开的 HTTPS 图片直链。无需配置上传接口。</small>
          </label>
          <div class="media-pair">
            <label class="media-field"
              >图片名称（选填）
              <input
                v-model="form.name"
                class="admin-control"
                maxlength="256"
                placeholder="默认使用文件名"
              />
            </label>
            <label class="media-field"
              >关联图床（可选）
              <select v-model="form.hostId" class="admin-control">
                <option value="">不关联图床</option>
                <option v-if="original?.hostId && !hostLabels.has(original.hostId)" :value="original.hostId">
                  {{ original.hostName }}（已删除）
                </option>
                <option v-for="[id, name] in hostLabels" :key="id" :value="id">{{ name }}</option>
              </select>
            </label>
          </div>
        </template>
        <template v-else-if="original">
          <div class="image-summary">
            <img :src="fileUrl || previewUrl(original.path)" alt="" />
            <div>
              <strong>{{ original.label }}</strong>
              <small v-if="file">将使用 {{ file.name }} 替换原图</small>
              <small v-else>可选同格式文件替换原图，大小不超过 5 MiB。</small>
            </div>
          </div>
          <div class="media-actions">
            <input
              ref="fileInput"
              type="file"
              hidden
              aria-label="选择替换文件"
              :accept="accept"
              @change="chooseFile"
            />
            <button type="button" class="admin-command" @click="fileInput.click()">
              <Upload />{{ file ? '重新选择' : '替换原图' }}
            </button>
            <button v-if="file" type="button" class="admin-link" @click="clearFile">取消替换</button>
          </div>
        </template>
        <AdminImageFields v-model="form" editing :link="external" />
      </fieldset>
      <template v-else>
        <div class="image-summary">
          <img
            :src="external ? review.record.path : fileUrl || previewUrl(original.path)"
            alt=""
            referrerpolicy="no-referrer"
          />
          <div>
            <strong>{{ external ? review.record.name || '外部图片' : original.label }}</strong>
            <small v-if="external">{{ review.record.path }}</small>
            <small v-else>{{ file ? '将替换原图并更新来源清单' : '只更新来源清单，原图保持不变' }}</small>
          </div>
        </div>
        <p v-if="file" class="media-error">
          所有引用这个地址的位置都将显示新图。请检查原图中的 EXIF 和定位信息。
        </p>
        <dl class="image-review">
          <template v-if="external"
            ><dt>关联图床</dt>
            <dd>{{ hostLabels.get(form.hostId) || review.record.hostName || '不关联图床' }}</dd></template
          >
          <dt>图片来源</dt>
          <dd>{{ review.record?.source || form.source }}</dd>
          <dt>来源链接</dt>
          <dd>{{ form.sourceUrl || '未填写' }}</dd>
          <dt>图片标识</dt>
          <dd>{{ form.sourceId || '未填写' }}</dd>
          <dt>授权状态</dt>
          <dd>{{ licenseLabels[form.licenseStatus] || form.licenseStatus }}</dd>
          <dt>授权说明</dt>
          <dd>{{ form.licenseNote || '未填写' }}</dd>
        </dl>
        <div v-if="review.affected?.length" class="media-references">
          <strong>以下引用会保留原地址</strong>
          <span v-for="item in review.affected" :key="item.file + item.field"
            >{{ item.file }} · {{ item.field }}</span
          >
        </div>
      </template>
      <p v-if="error" class="media-error" role="alert">{{ error }}</p>
    </div>
    <footer>
      <button type="button" class="admin-command" :disabled="busy" @click="requestClose">取消</button>
      <button v-if="review" type="button" class="admin-command" :disabled="busy" @click="backToForm">
        返回修改
      </button>
      <button
        type="button"
        class="admin-command admin-command-primary"
        :disabled="busy || !valid"
        @click="run"
      >
        <LoaderCircle v-if="busy" class="admin-spin" />{{ review ? '确认保存' : '预览操作' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref } from 'vue'
import { LoaderCircle, Upload, X } from '@lucide/vue'
import { useEditorDialog } from '../useEditorDialog.js'
import { localAdmin } from '../adminApi.js'
import { licenseLabels } from '../mediaPaths.js'
import { postMedia, recordCommand } from '../useAdminImages.js'
import AdminImageFields from './AdminImageFields.vue'

const emit = defineEmits(['notify', 'changed'])
const { load, loadHosts, version, hostLabels, previewUrl } = inject('adminImages')
const { checkMediaDrafts, afterMediaSave } = inject('mediaWorkspace')
const dialog = ref()
const original = ref(null)
const external = ref(false)
const form = ref({})
const file = ref(null)
const fileUrl = ref('')
const fileInput = ref()
const review = ref(null)
const busy = ref(false)
const error = ref('')
const title = computed(() =>
  !original.value ? '添加链接' : external.value ? '编辑图片记录' : '编辑仓库图片'
)
const valid = computed(() => (external.value ? Boolean(form.value.path.trim()) : Boolean(form.value.source?.trim())))
const accept = computed(() => {
  const ext = original.value?.path.split('.').pop().toLowerCase()
  return ['jpeg', 'jpg'].includes(ext) ? '.jpg,.jpeg' : '.' + ext
})
const { begin, finish, requestClose, handleNativeClose } = useEditorDialog(dialog, {
  title: '图片',
  busy,
  snapshot: () => [form.value, fileUrl.value],
  reset: resetEditor
})
let baseVersion

function open(image, outside) {
  clearFile()
  original.value = image
  external.value = outside
  baseVersion = version.value
  error.value = ''
  review.value = null
  form.value = {
    source: image?.source || '',
    sourceUrl: image?.sourceUrl || '',
    sourceId: image?.sourceId || '',
    licenseStatus: image?.licenseStatus || 'unknown',
    licenseNote: image?.licenseNote || '',
    ...(outside ? { path: image?.path || '', name: image?.name || '', hostId: image?.hostId || '' } : {})
  }
  begin()
}

function clearFile() {
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  file.value = null
  fileUrl.value = ''
}

function resetEditor() {
  if (dialog.value?.open) return
  clearFile()
  original.value = null
  review.value = null
  form.value = {}
}
onBeforeUnmount(clearFile)

function chooseFile(event) {
  const chosen = event.target.files[0]
  event.target.value = ''
  if (!chosen) return
  clearFile()
  if (
    chosen.size > 5 * 1024 * 1024 ||
    !accept.value.split(',').includes('.' + chosen.name.split('.').pop().toLowerCase())
  ) {
    error.value = '请选择不超过 5 MiB 且与原图格式相同的文件。'
    return
  }
  error.value = ''
  file.value = chosen
  fileUrl.value = URL.createObjectURL(chosen)
}

function backToForm() {
  review.value = null
  error.value = ''
}

async function run() {
  if (busy.value || !valid.value) return
  busy.value = true
  error.value = ''
  const token = review.value?.token
  try {
    if (file.value && !review.value) {
      const image = new Image()
      image.src = fileUrl.value
      await image.decode().catch(() => {
        throw new Error('浏览器无法解码替换图片。')
      })
    }
    const previousPath = original.value?.path
    if (!external.value && review.value) checkMediaDrafts(review.value)
    const result = external.value
      ? await recordCommand({
          action: previousPath ? 'edit' : 'add',
          previousPath,
          record: { ...form.value, name: form.value.name.trim(), path: form.value.path.trim() },
          token
        })
      : await postMedia(
          '/api/images/' + (review.value ? 'apply' : 'preview'),
          {
            ...form.value,
            action: 'edit',
            paths: [previousPath],
            version: baseVersion,
            token
          },
          file.value ? [file.value] : []
        )
    if (!review.value) {
      if (!external.value) checkMediaDrafts(result)
      review.value = result
      return
    }
    if (external.value) await loadHosts(true)
    else await Promise.all([load(true), afterMediaSave(result)])
    emit('changed', result.path || previousPath)
    emit(
      'notify',
      'success',
      external.value ? '图片记录已保存。' : localAdmin ? '图片已保存到本地。' : '图片修改已提交，等待部署。'
    )
    finish()
  } catch (problem) {
    error.value = problem.message
    review.value = null
    if (problem.status === 409) {
      if (external.value) await loadHosts(true)
      else await load(true)
      error.value = '图片库已变化，已保留输入。请核对后重新打开图片。'
    }
  } finally {
    busy.value = false
  }
}
defineExpose({ open })
</script>

<style scoped>
.image-fields {
  display: grid;
  min-width: 0;
  gap: 16px;
  margin: 0;
  padding: 0;
  border: 0;
}
.image-summary {
  display: flex;
  gap: 14px;
  align-items: center;
  overflow-wrap: anywhere;
}
.image-summary img {
  flex: none;
  width: 84px;
  height: 72px;
  border-radius: 8px;
  object-fit: contain;
  background: var(--admin-surface-muted);
}
.image-summary > div {
  min-width: 0;
}
.image-review {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px 18px;
  font-size: 13px;
}
.image-review dt {
  color: var(--admin-text-muted);
}
.image-review dd {
  overflow-wrap: anywhere;
}
</style>
