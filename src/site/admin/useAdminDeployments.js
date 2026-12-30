import { computed, onBeforeUnmount, ref } from 'vue'

import { getAdminDeployments } from './adminApi.js'
import { deploymentStatus } from './adminSections.js'

const STORAGE_KEY = 'filling-admin-pending-deployment-v1'
const AUTO_REFRESH_MS = 10 * 60 * 1000
const CANCELLATION_WAIT_MS = 30_000

export function useAdminDeployments(session, signal, notify) {
  const deployments = ref([])
  const deploymentsLoading = ref(false)
  const deploymentsError = ref('')
  const pending = ref(null)
  const pendingDeploymentHeadOid = computed(() => pending.value?.headOid || '')
  const completedSubmission = ref(null)
  const pollPaused = ref(false)
  let timer
  let cancellationDeadline
  let scope = ''
  let generation = 0

  const pendingRun = computed(() => {
    const task = pending.value
    if (!task) return
    return deployments.value.find(
      run =>
        run.headSha === task.headOid &&
        (!task.id || task.id === run.id) &&
        (!task.workflowId || task.workflowId === run.workflowId)
    )
  })
  const latestDeployment = computed(() => (pending.value ? pendingRun.value : deployments.value[0]))
  const deploymentLabel = computed(() => {
    if (pollPaused.value && !pendingRun.value) return '请刷新查看进度'
    if (pending.value?.cancelledAt) return '已取消，正在检查后续发布'
    if (pending.value && !pendingRun.value) return '等待发布'
    if (!latestDeployment.value && deploymentsLoading.value) return '正在读取'
    if (!latestDeployment.value && deploymentsError.value) return ''
    return deploymentStatus(latestDeployment.value)
  })

  function persist() {
    try {
      if (pending.value) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending.value))
      else sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // Storage is optional. Polling still works in this view.
    }
  }

  function stopPolling() {
    generation++
    clearTimeout(timer)
    clearTimeout(cancellationDeadline)
    pending.value = null
    pollPaused.value = false
    persist()
  }

  // Keep the 30s grace period independent of network latency and page reloads.
  function armDeadline() {
    clearTimeout(cancellationDeadline)
    const task = pending.value
    if (!task?.cancelledAt || signal.aborted) return
    const remaining = task.cancelledAt + CANCELLATION_WAIT_MS - Date.now()
    const expire = () => {
      completedSubmission.value = task.cancelledRun
      stopPolling()
      notify('info', '本次提交发布已取消')
    }
    if (remaining <= 0) expire()
    else cancellationDeadline = setTimeout(expire, remaining)
  }

  function schedule() {
    clearTimeout(timer)
    const task = pending.value
    if (!task || signal.aborted) return
    const elapsed = Date.now() - task.started
    if (task.cancelledAt) {
      timer = setTimeout(loadDeployments, 5000)
    } else if (elapsed < AUTO_REFRESH_MS) {
      timer = setTimeout(loadDeployments, elapsed < 60000 ? 5000 : 15000)
    } else {
      pollPaused.value = true
    }
  }

  function reconcile() {
    const task = pending.value
    if (!task) return
    let run = pendingRun.value
    if (!run) {
      if (!task.cancelledAt && Date.now() - task.started >= AUTO_REFRESH_MS) {
        stopPolling()
        notify('info', '最近的发布记录中未找到上次提交，已恢复显示最新记录。')
      }
      return
    }
    const seen = new Set()
    while (run.conclusion === 'cancelled' && run.supersededBy && !seen.has(run.id)) {
      seen.add(run.id)
      const next = deployments.value.find(
        item =>
          item.id === run.supersededBy &&
          item.headSha &&
          run.workflowId &&
          item.workflowId === run.workflowId &&
          run.branch &&
          item.branch === run.branch
      )
      if (!next || seen.has(next.id)) break
      notify('info', '已被后续发布取代，正在跟踪新任务。')
      run = next
      task.headOid = run.headSha
      task.started = Date.now()
      delete task.cancelledAt
      delete task.cancelledRun
    }
    task.id = run.id
    task.workflowId = run.workflowId
    if (run.conclusion === 'cancelled') {
      task.cancelledAt ??= Date.now()
      task.cancelledRun = run
    } else if (run.status === 'completed') {
      completedSubmission.value = run
      stopPolling()
      const level =
        run.conclusion === 'success'
          ? 'success'
          : ['failure', 'timed_out'].includes(run.conclusion)
            ? 'error'
            : 'info'
      notify(level, '本次提交' + deploymentStatus(run))
      return
    } else {
      delete task.cancelledAt
      delete task.cancelledRun
    }
    persist()
    armDeadline()
  }

  async function loadDeployments() {
    if (!session.value.authenticated || deploymentsLoading.value || signal.aborted) return
    const current = generation
    clearTimeout(timer)
    deploymentsLoading.value = true
    try {
      const result = await getAdminDeployments(signal)
      if (signal.aborted || !session.value.authenticated || current !== generation) return
      deploymentsError.value = ''
      deployments.value = (result.runs || []).filter(
        run => !run.workflowPath || /\/(?:deploy-pages|site)\.yml$/u.test(run.workflowPath.split('@')[0])
      )
      reconcile()
    } catch (error) {
      if (!signal.aborted && current === generation) {
        deploymentsError.value = error.message || '请稍后重试。'
      }
    } finally {
      deploymentsLoading.value = false
      if (current !== generation && pending.value) loadDeployments()
      else schedule()
    }
  }

  function restoreDeployments(repository) {
    deploymentsError.value = ''
    completedSubmission.value = null
    const { owner, repo, branch } = repository || {}
    scope = JSON.stringify([session.value.user?.login, owner, repo, branch])
    let saved
    try {
      saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY))
    } catch {
      // Ignore malformed or inaccessible session data.
    }
    if (
      saved?.scope === scope &&
      typeof saved.headOid === 'string' &&
      saved.headOid &&
      Number.isFinite(saved.started) &&
      saved.started <= Date.now()
    ) {
      return startDeploymentPolling(saved.headOid, saved.started, saved)
    }
    stopPolling()
    return loadDeployments()
  }

  function startDeploymentPolling(headOid, started = Date.now(), saved = {}) {
    generation++
    clearTimeout(timer)
    clearTimeout(cancellationDeadline)
    completedSubmission.value = null
    pending.value = { ...saved, scope, headOid, started }
    pollPaused.value = false
    persist()
    armDeadline()
    return loadDeployments()
  }

  onBeforeUnmount(() => {
    clearTimeout(timer)
    clearTimeout(cancellationDeadline)
  })
  return {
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
  }
}
