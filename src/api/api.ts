import { tr } from '../i18n/text.ts'
import { navigation } from '@/utils/pageLoad'
import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'
import { clearCsrfToken, getCsrfToken, refreshSession } from '@/api/csrf'
import { MaintenanceError, isMaintenance, noteMaintenance, noteWriteSucceeded, writeBlocked } from '@/utils/maintenance'

const staffSessionPaths = ['/admin/login', '/admin/logout', '/admin/demo/manager', '/admin/demo/staff']
const instance = axios.create({ baseURL: '/api', withCredentials: true })
let refreshing: Promise<boolean | 'maintenance'> | undefined
const pageReads = new WeakMap<object, () => void>()
instance.interceptors.request.use(async config => {
  if (writeBlocked(config.method)) throw new MaintenanceError()
  if (config.method === 'get' && config.url?.startsWith('/admin/')) {
    const done = navigation.read()
    if (done) pageReads.set(config, done)
  }
  if (!['get', 'head', 'options'].includes((config.method || 'get').toLowerCase()))
    config.headers.set('X-XSRF-TOKEN', await getCsrfToken())
  return config
})
instance.interceptors.response.use(response => {
  pageReads.get(response.config)?.()
  if (response.data.code === 0) {
    noteWriteSucceeded(response.config.method)
    if (staffSessionPaths.includes(response.config.url || '')) clearCsrfToken()
    return response.data
  }
  if (!/^\/admin\/ai(?:\/|$)/.test(response.config.url || '')) ElMessage.error(response.data.message || tr('操作失敗'))
  return Promise.reject(response.data)
}, error => handleFailure(error).finally(pageReads.get(error?.config)))

// Include any existing refresh/retry chain in the original read's lifetime.
async function handleFailure(error: any) {
  if (error instanceof MaintenanceError) return Promise.reject(error)
  const config = error.config
  // Maintenance read-only: banner instead of a failure toast; never treated as a lost session.
  if (isMaintenance(error.response?.status, error.response?.data)) {
    noteMaintenance(error.response?.data, error.response?.headers?.['retry-after'])
    return Promise.reject(error)
  }
  if (config && error.response?.status === 403 && error.response?.data?.errorCode === 'CSRF_INVALID' && !config._csrfRetry) {
    config._csrfRetry = true; clearCsrfToken(); return instance(config)
  }
  const sessionEndpoint = [...staffSessionPaths, '/auth/refresh'].includes(config?.url)
  if (config && error.response?.status === 401 && !sessionEndpoint && !config._retry) {
    config._retry = true
    try {
      refreshing ??= refreshSession().finally(() => { refreshing = undefined })
      const refreshed = await refreshing
      if (refreshed === true) return instance(config)
      // Refresh refused for maintenance: keep the session; the banner explains why.
      if (refreshed === 'maintenance') return Promise.reject(new MaintenanceError())
    } catch { /* 服務故障交由下方顯示。 */ }
  }
  if (error.response?.status === 403 && error.response?.data?.errorCode === 'MFA_BACKUP_ACK_REQUIRED') {
    ElMessage.warning(tr('請先下載並確認保存雙因素備援碼'))
    if (router.currentRoute.value.path !== '/admin/security') await router.push('/admin/security')
    return Promise.reject(error)
  }
  // The imports write gate is an expected informational state, rendered by ImportsAdmin.
  const importsDisabled = error.response?.status === 404 && /^\/admin\/imports(?:\/|$)/.test(config?.url || '') && error.response?.data?.message === '匯入功能尚未啟用'
  // AI availability and report denials are rendered locally, without global failure toasts.
  const aiRequest = /^\/admin\/ai(?:\/|$)/.test(config?.url || '')
  if (!importsDisabled && !aiRequest) ElMessage.error(error.response?.data?.message || tr('服務暫時無法使用'))
  if (error.response?.status === 401 && !sessionEndpoint) {
    const { useUserInfoStore } = await import('@/stores/userInfo')
    useUserInfoStore().removeInfo()
    if (router.currentRoute.value.path !== '/admin/login') await router.push('/admin/login')
  }
  return Promise.reject(error)
}
export default instance
