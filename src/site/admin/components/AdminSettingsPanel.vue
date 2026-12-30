<template>
  <AdminFriendsEditor
    v-if="section.id === 'links'"
    ref="friendsEditor"
    :model-value="model.friend_links"
    @update:model-value="emit('update', { ...model, friend_links: $event })"
  />

  <div v-if="section.id === 'profile'" class="admin-profile-preview">
    <img
      v-if="avatar && !avatarFailed"
      :src="avatar"
      alt=""
      referrerpolicy="no-referrer"
      @error="avatarFailed = true"
    />
    <UserRound v-else aria-hidden="true" />
    <div>
      <strong>{{ model.display_name || model.username || '个人资料' }}</strong>
      <p>{{ model.tagline || model.bio || '填写一句自我介绍' }}</p>
      <div class="avatar-actions">
        <AdminImagePicker
          :value="model.avatar_url || ''"
          label="更换头像"
          @select="emit('update', { ...model, avatar_url: $event })"
        />
        <button type="button" class="admin-command" :disabled="preparingUpload" @click="emit('upload')">
          {{ preparingUpload ? '正在读取图库…' : '去图库上传' }}
        </button>
      </div>
    </div>
  </div>

  <template v-for="group in fieldGroups" :key="group.type">
    <component
      :is="group.type === 'advanced' ? 'details' : 'div'"
      :class="{ 'admin-more-settings': group.type === 'advanced' }"
      :open="group.type === 'advanced' && expandConnection ? true : undefined"
    >
      <summary v-if="group.type === 'advanced'">
        {{ advancedTitles[section.id] || '高级选项' }}
      </summary>
      <AdminConfigFields
        :model-value="model"
        :root-model="model"
        :path="section.file"
        :excluded-keys="group.excluded"
        @update:model-value="emit('update', $event)"
      />
    </component>
  </template>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { UserRound } from '@lucide/vue'
import { resolveSiteAssetUrl } from '@framework/utils/siteAsset.js'
import { isAdminFieldVisible } from '../adminConfigModel.js'
import { visibleSettings } from '../adminSections.js'
import AdminConfigFields from './AdminConfigFields.vue'
import AdminFriendsEditor from './AdminFriendsEditor.vue'
import AdminImagePicker from './AdminImagePicker.vue'

const props = defineProps({
  section: { type: Object, required: true },
  preparingUpload: Boolean,
  model: { type: Object, required: true }
})
const emit = defineEmits(['update', 'upload'])
const friendsEditor = ref(null)
const avatarFailed = ref(false)
const avatar = computed(() => resolveSiteAssetUrl(props.model.avatar_url, import.meta.env.BASE_URL))
watch(avatar, () => {
  avatarFailed.value = false
})

const advancedTitles = { links: '友链页布局', comment: '评论服务连接与高级选项' }
const expandConnection = ref(false)
// Re-evaluate only on service changes so the panel stays open while typing.
watch(
  () => props.model.provider,
  provider => {
    if (props.section.id !== 'comment' || !provider) return
    const config = props.model[provider]
    expandConnection.value =
      !config?.repo || (provider === 'giscus' && !(config.repo_id && config.category_id && config.category))
  },
  { immediate: true }
)

const fieldGroups = computed(() => {
  const { section, model } = props
  const keys = Object.keys(model)
  return Object.entries(visibleSettings(section, model))
    .filter(([, fields]) =>
      fields.some(key => keys.includes(key) && isAdminFieldVisible(section.file + '.' + key, model))
    )
    .map(([type, fields]) => ({
      type,
      excluded: keys.filter(key => !fields.includes(key))
    }))
})

function revealFriend(index) {
  return friendsEditor.value?.reveal(index)
}

defineExpose({ revealFriend })
</script>
