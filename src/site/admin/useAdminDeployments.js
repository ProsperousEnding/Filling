import { computed, onBeforeUnmount, ref } from 'vue'

import { getAdminDeployments } from './adminApi.js'
import { deploymentStatus } from './adminSections.js'

export function useAdminDeployments(session, signal, reportError) {
  const deployments = ref([])
  const deploymentsLoading = ref(false)
  const pendingDeploymentHeadOid = ref('')
  const pollPaused = ref(false)
  let timer = null

  const pendingRun = computed(() =>
    deployments.value.find(run => run.headSha === pendingDeploymentHeadOid.value)
  )
  const latestDeployment = computed(() =>
    pendingDeploymentHeadOid.value ? pendingRun.value : deployments.value[0]
  )
  const deploymentLabel = computed(() => {
    if (pollPaused.value) return '请刷新查看进度'
    if (pendingDeploymentHeadOid.value && !pendingRun.value) return '等待发布'
    if (!latestDeployment.value && deploymentsLoading.value) return '正在读取'
    return deploymentStatus(latestDeployment.value)
  })

  function stopPolling() {
    clearTimeout(timer)
    pendingDeploymentHeadOid.value = ''
    pollPaused.value = false
  }

  async function loadDeployments() {
    if (!session.value.authenticated || deploymentsLoading.value || signal.aborted) return
    deploymentsLoading.value = true
    try {
      const result = await getAdminDeployments(signal)
      deployments.value = result.runs || []
      if (pendingRun.value?.status === 'completed') stopPolling()
    } catch (error) {
      if (!signal.aborted) reportError('error', error.message)
    } finally {
      deploymentsLoading.value = false
    }
  }

  function startDeploymentPolling(headOid) {
    stopPolling()
    pendingDeploymentHeadOid.value = headOid
    const started = Date.now()
    async function poll() {
      await loadDeployments()
      if (signal.aborted || pendingDeploymentHeadOid.value !== headOid) return
      const elapsed = Date.now() - started
      if (elapsed < 10 * 60 * 1000) {
        timer = setTimeout(poll, elapsed < 60000 ? 5000 : 15000)
      } else {
        pollPaused.value = true
      }
    }
    poll()
  }

  onBeforeUnmount(stopPolling)
  return {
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
  }
}
