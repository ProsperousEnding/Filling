<template>
  <div class="admin-field-list">
    <template v-for="(value, key) in visibleModel" :key="key">
      <template v-if="!excludedKeys.includes(key) && isFieldVisible(key)">
        <section v-if="isObject(value)" class="admin-field-group">
          <header class="admin-field-group-header">
            <h3>{{ fieldLabel(key) }}</h3>
            <p v-if="getHint(key)">{{ getHint(key) }}</p>
          </header>

          <AdminConfigFields
            :model-value="value"
            :root-model="rootModel"
            :path="buildPath(key)"
            @update:model-value="updateValue(key, $event)"
            @change="$emit('change')"
          />
        </section>

        <section v-else-if="Array.isArray(value)" class="admin-field-row admin-field-array-row">
          <AdminObjectList
            v-if="isObjectArray(key, value)"
            v-slot="{ item, index, update }"
            :items="value"
            :title="fieldLabel(key)"
            :template-item="getArrayItemTemplate(buildPath(key))"
            @update="updateValue(key, $event)"
          >
            <AdminConfigFields
              :model-value="item"
              :root-model="rootModel"
              :path="`${buildPath(key)}.${index}`"
              @update:model-value="update(index, $event)"
              @change="$emit('change')"
            />
          </AdminObjectList>

          <template v-else>
            <label :for="fieldId(key)">{{ fieldLabel(key) }}</label>
            <textarea
              :id="fieldId(key)"
              v-bind="fieldFeedback(key)"
              class="admin-control admin-control-list"
              :value="rawLists[key] ?? value.join('\n')"
              @blur="delete rawLists[key]"
              rows="3"
              placeholder="每行填写一项"
              @input="updateStringList(key, $event.target.value)"
            />
            <span class="admin-field-hint">每行一项，空行会自动忽略。</span>
          </template>
        </section>

        <div v-else-if="typeof value === 'boolean'" class="admin-field-row admin-field-toggle-row">
          <div>
            <label :for="fieldId(key)">{{ fieldLabel(key) }}</label>
            <small v-if="getHint(key)" class="admin-field-hint">{{ getHint(key) }}</small>
          </div>
          <button
            :id="fieldId(key)"
            v-bind="fieldFeedback(key)"
            type="button"
            class="admin-toggle"
            :class="{ 'admin-toggle-active': value }"
            role="switch"
            :aria-checked="value"
            @click="updateValue(key, !value)"
          >
            <span aria-hidden="true" />
          </button>
        </div>

        <div v-else class="admin-field-row">
          <label :for="fieldId(key)">{{ fieldLabel(key) }}</label>

          <div class="admin-field-control">
            <select
              v-if="getOptions(key).length > 0"
              :id="fieldId(key)"
              v-bind="fieldFeedback(key)"
              class="admin-control"
              :value="value"
              @change="updateValue(key, $event.target.value)"
            >
              <option v-for="option in getOptions(key)" :key="option" :value="option">
                {{ getOptionLabel(option) }}
              </option>
            </select>

            <div v-else-if="imageFields.has(normalizeFieldPath(buildPath(key)))" class="admin-image-control">
              <input
                :id="fieldId(key)"
                v-bind="fieldFeedback(key)"
                class="admin-control"
                type="text"
                :value="value"
                @input="updateValue(key, $event.target.value)"
              />
              <AdminImagePicker :value="value" @select="updateValue(key, $event)" />
            </div>

            <textarea
              v-else-if="isMultilineField(key, value)"
              :id="fieldId(key)"
              v-bind="fieldFeedback(key)"
              class="admin-control"
              :value="value"
              rows="4"
              @input="updateValue(key, $event.target.value)"
            />

            <div v-else-if="isColorValue(key, value)" class="admin-color-control">
              <input
                :id="`${fieldId(key)}-picker`"
                type="color"
                :value="value"
                :aria-label="`${fieldLabel(key)}颜色选择`"
                @input="updateValue(key, $event.target.value)"
              />
              <input
                :id="fieldId(key)"
                v-bind="fieldFeedback(key)"
                class="admin-control"
                type="text"
                :value="value"
                @input="updateValue(key, $event.target.value)"
              />
            </div>

            <input
              v-else
              :id="fieldId(key)"
              v-bind="fieldFeedback(key)"
              class="admin-control"
              :type="getInputType(key, value)"
              :value="value"
              :min="getNumberBounds(key).min"
              :max="getNumberBounds(key).max"
              :step="getNumberBounds(key).step"
              @input="updateScalar(key, value, $event.target.value)"
            />
            <small v-if="getHint(key)" class="admin-field-hint">{{ getHint(key) }}</small>
          </div>
        </div>
        <p v-if="fieldError(key)" :id="fieldId(key) + '-error'" class="admin-field-error">
          {{ fieldError(key) }}
        </p>
      </template>
    </template>

    <p v-if="Object.keys(modelValue).length === 0" class="admin-field-empty">
      这里没有基础字段；可以切换到 TOML 模式添加高级配置。
    </p>
  </div>
</template>

<script setup>
import { computed, inject, reactive } from 'vue'
import AdminImagePicker from './AdminImagePicker.vue'
import AdminObjectList from './AdminObjectList.vue'

import {
  getAdminFieldInputType,
  getAdminNumberBounds,
  getArrayItemTemplate,
  getFieldHint,
  getFieldLabel,
  getFieldOptions,
  isAdminFieldVisible,
  isMultilineField,
  normalizeFieldPath
} from '../adminConfigModel.js'

defineOptions({ name: 'AdminConfigFields' })

const props = defineProps({
  modelValue: {
    type: Object,
    required: true
  },
  rootModel: {
    type: Object,
    required: true
  },
  path: {
    type: String,
    required: true
  },
  excludedKeys: {
    type: Array,
    default: () => []
  }
})

// Show optional fields without writing their defaults into existing records.
const visibleModel = computed(() => {
  const path = normalizeFieldPath(props.path)
  if (['links.friend_links.*', 'sponsor.methods.*', 'sponsor.supporters.*'].includes(path)) {
    return { ...getArrayItemTemplate(path.slice(0, -2)), ...props.modelValue }
  }
  return props.modelValue
})
const imageFields = new Set([
  'site.seo.favicon',
  'site.seo.og_image',
  'site.header.leading_visual.src',
  'profile.avatar_url',
  'links.friend_links.*.avatar_url',
  'sponsor.methods.*.image_url',
  'sponsor.supporters.*.avatar_url',
  'cover.fallback_image'
])
const rawLists = reactive({})
const errors = inject('adminFieldErrors', null)
function fieldError(key) {
  return errors?.value.get(fieldId(key))
}
function fieldFeedback(key) {
  return fieldError(key) ? { 'aria-invalid': true, 'aria-describedby': fieldId(key) + '-error' } : {}
}
const emit = defineEmits(['update:modelValue', 'change'])

const OPTION_LABELS = Object.freeze({
  '': '关闭',
  left: '左侧',
  right: '右侧',
  hidden: '隐藏',
  latest: '最新文章',
  featured: '精选文章',
  sticky: '置顶文章',
  mixed: '混合推荐',
  context: '单篇内容',
  list: '列表',
  card: '卡片',
  grid: '网格',
  timeline: '时间线',
  friends: '友情链接',
  auto: '自动',
  primary: '主菜单',
  more: '更多菜单',
  none: '无',
  gradient: '渐变',
  image: '图片',
  seeded: '自动生成',
  lazy: '延迟加载',
  eager: '立即加载',
  contain: '完整显示',
  cover: '填满区域',
  icon: '图标',
  'header-background': '页眉背景',
  'page-background': '页面背景',
  transparent: '透明',
  glass: '毛玻璃',
  system: '系统字体',
  sans: '无衬线字体',
  serif: '衬线字体',
  mono: '等宽字体',
  marked: '仅预加载标记字体',
  all: '预加载全部字体',
  giscus: 'Giscus',
  utterances: 'Utterances',
  top: '顶部',
  bottom: '底部',
  info: '信息',
  success: '成功',
  warning: '警告',
  umami: 'Umami',
  plausible: 'Plausible',
  google_analytics: 'Google Analytics',
  clarity: 'Microsoft Clarity'
})

function isObject(value) {
  return Object.prototype.toString.call(value) === '[object Object]'
}

function buildPath(key) {
  return `${props.path}.${key}`
}

function fieldId(key) {
  return `admin-field-${buildPath(key).replace(/[^a-zA-Z0-9_-]+/gu, '-')}`
}

function updateValue(key, value) {
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: value
  })
  emit('change')
}

function updateScalar(key, originalValue, value) {
  if (typeof originalValue !== 'number') {
    updateValue(key, value)
    return
  }

  const number = Number(value)
  updateValue(key, Number.isFinite(number) ? number : originalValue)
}

function updateStringList(key, value) {
  rawLists[key] = value
  updateValue(
    key,
    String(value || '')
      .split('\n')
      .map(item => item.trim())
      .filter(Boolean)
  )
}

function isObjectArray(key, value) {
  return value.some(isObject) || Boolean(getArrayItemTemplate(buildPath(key)))
}

function getOptions(key) {
  return getFieldOptions(buildPath(key), props.rootModel)
}

function isFieldVisible(key) {
  return isAdminFieldVisible(buildPath(key), props.rootModel)
}

function fieldLabel(key) {
  return getFieldLabel(key, buildPath(key))
}

function getHint(key) {
  return getFieldHint(buildPath(key))
}

function getInputType(key, value) {
  return getAdminFieldInputType(buildPath(key), value)
}

function getOptionLabel(option) {
  return OPTION_LABELS[option] || option || '关闭'
}

function isColorValue(key, value) {
  return key.includes('color') && /^#[\da-f]{6}$/iu.test(String(value || ''))
}

function getNumberBounds(key) {
  return getAdminNumberBounds(buildPath(key))
}
</script>
