<template>
  <div class="media-pair">
    <label class="media-field"
      >图片来源<input
        class="admin-control"
        v-model="details.source"
        :maxlength="editing ? 500 : 120"
        :placeholder="link ? '留空使用图片域名' : '如本人拍摄'"
    /></label>
    <label class="media-field"
      >授权状态<select class="admin-control" v-model="details.licenseStatus">
        <option v-for="(label, value) in licenseLabels" :key="value" :value="value">{{ label }}</option>
        <option
          v-if="details.licenseStatus && !licenseLabels[details.licenseStatus]"
          :value="details.licenseStatus"
        >
          {{ details.licenseStatus }}
        </option>
      </select></label
    >
    <label class="media-field"
      >来源链接（选填）<input
        type="url"
        class="admin-control"
        v-model="details.sourceUrl"
        placeholder="https://"
    /></label>
    <label class="media-field"
      >授权说明（选填）<input class="admin-control" v-model="details.licenseNote" maxlength="500"
    /></label>
    <label v-if="editing" class="media-field"
      >图片标识（选填）<input class="admin-control" v-model="details.sourceId" :maxlength="link ? 256 : 500"
    /></label>
  </div>
</template>

<script setup>
import { licenseLabels } from '../mediaPaths.js'

defineProps({ editing: Boolean, link: Boolean })
const details = defineModel({ type: Object, required: true })
</script>
