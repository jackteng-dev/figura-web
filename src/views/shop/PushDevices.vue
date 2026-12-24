<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { tr } from '@/i18n'
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { CustomerApiError, getCustomer } from '@/api/customer'
import { useCustomerStore } from '@/stores/customer'
import { pushConfig, pushDevices, registerPushDevice, removePushDevice, type PushDevice, type PushRegistration } from '@/api/notify'
import { forgetPushDevice, rememberPushDevice } from '@/utils/pushDevice'
import { maskDevice } from '@/utils/notify'

const devices = ref<PushDevice[]>([]), enabled = ref(false), realDelivery = ref(false), configLoaded = ref(false), publicKey = ref(''), ready = ref(false), busy = ref(false), error = ref(''), notice = ref('')
const pending = shallowRef<PushRegistration>()
const owner = useCustomerStore().profile?.id
async function read() { devices.value = await pushDevices(); ready.value = true }
async function load() {
  if (busy.value || pending.value) return
  busy.value = true; error.value = ''; ready.value = false; enabled.value = false
  try { await read(); const config = await pushConfig(); enabled.value = config.enabled === true; publicKey.value = config.publicKey || ''; realDelivery.value = config.delivery === 'REAL'; configLoaded.value = true }
  catch (e) { error.value = e instanceof Error ? e.message : tr('推播裝置讀取失敗') }
  finally { busy.value = false }
}
function vapidBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
async function subscribe() {
  if (busy.value || !enabled.value || !publicKey.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error(tr('此瀏覽器不支援推播，或目前不是安全連線。'))
    if (await Notification.requestPermission() !== 'granted') throw new Error(tr('尚未允許通知，請在瀏覽器設定中開啟權限。'))
    // A narrow scope prevents this worker from controlling shop pages or the OIDC callback.
    const registration = await navigator.serviceWorker.register('/push-sw.js', { scope: '/push/' })
    if (!registration.active) await new Promise<void>((resolve, reject) => {
      const worker = registration.installing || registration.waiting
      if (!worker) { reject(new Error(tr('推播服務尚未就緒，請稍後再試。'))); return }
      const timeout = window.setTimeout(() => { worker.removeEventListener('statechange', changed); reject(new Error(tr('推播服務啟動逾時，請稍後再試。'))) }, 15000)
      function changed() {
        if (worker!.state === 'activated' || worker!.state === 'redundant') {
          window.clearTimeout(timeout); worker!.removeEventListener('statechange', changed)
          if (worker!.state === 'activated') resolve(); else reject(new Error(tr('推播服務啟動失敗。')))
        }
      }
      worker.addEventListener('statechange', changed); changed()
    })
    const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidBytes(publicKey.value) })
    const json = subscription.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error(tr('無法取得瀏覽器推播資料。'))
    pending.value = Object.freeze({ requestId: crypto.randomUUID(), kind: 'WEB_PUSH', endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, label: '瀏覽器推播' })
  } catch (e) { error.value = e instanceof Error ? e.message : tr('無法啟用瀏覽器推播') }
  finally { busy.value = false }
  if (pending.value) await execute()
}
async function execute() {
  if (busy.value || !pending.value) return
  busy.value = true; error.value = ''
  try {
    if (!owner || (await getCustomer()).id !== owner) throw new CustomerApiError(401, tr('登入會員已變更，請重新載入核對裝置。'))
    const result = await registerPushDevice(pending.value)
    if (!result?.id) throw new Error(tr('無法確認登錄結果'))
    rememberPushDevice(owner, result.id)
    pending.value = undefined; notice.value = realDelivery.value ? tr('裝置已登錄。通知會以瀏覽器推播送到此裝置。') : tr('裝置已登錄。派送目前只有模擬，不會實際送出。')
    try { await read() } catch { ready.value = false; error.value = tr('登錄已確認，裝置讀取失敗。請重新載入核對。') }
  } catch (e) {
    if (e instanceof CustomerApiError && e.status === 409) {
      // Definitive ownership conflict (subscription registered by another member on this browser): drop it so the
      // next attempt creates a fresh subscription with a new request ID.
      pending.value = undefined
      try { const reg = await navigator.serviceWorker.getRegistration('/push/'); await (await reg?.pushManager.getSubscription())?.unsubscribe() } catch { /* best effort */ }
      error.value = tr('此瀏覽器的推播訂閱已被其他會員登錄，已重設本機訂閱。請再按一次啟用。')
    } else if (e instanceof CustomerApiError && [400,401,403,404,422].includes(e.status)) { pending.value = undefined; error.value = e.message }
    else error.value = tr('登錄結果未確認。請重試原操作；保留同一編號及訂閱資料，勿重新整理。')
  } finally { busy.value = false }
}
async function remove(device: PushDevice) {
  if (busy.value || pending.value || !window.confirm(tr('確認移除此推播裝置？'))) return
  busy.value = true; error.value = ''; notice.value = ''
  try { await removePushDevice(device.id); forgetPushDevice(owner, device.id); notice.value = tr('裝置移除已確認。'); try { await read() } catch { ready.value = false; error.value = tr('移除已確認，請重新載入核對裝置。') } }
  catch { ready.value = false; error.value = tr('移除結果未確認，請先重新載入核對裝置。') }
  finally { busy.value = false }
}
onBeforeRouteLeave(() => !busy.value && (!pending.value || window.confirm(tr('推播登錄結果未確認，離開將遺失原操作。確定離開？'))))
const guardUnload = (e: BeforeUnloadEvent) => { if (pending.value) { e.preventDefault(); e.returnValue = '' } }
window.addEventListener('beforeunload', guardUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', guardUnload))
onMounted(load)
</script>
<template><section class="shop-panel"><h2>{{ tr('推播裝置') }}</h2><p v-if="configLoaded">{{ realDelivery ? tr('已登錄的裝置會收到瀏覽器推播通知。') : tr('推播派送目前只有模擬，不會向裝置實際送出通知。') }}</p>
  <p v-if="error" class="shop-error" role="alert">{{ error }}</p><p v-if="notice" class="shop-success" role="status">{{ notice }}</p>
  <button type="button" :disabled="busy || !!pending" @click="load">{{ tr('重新載入裝置') }}</button>
  <button v-if="enabled && !pending" type="button" class="shop-button" :disabled="busy || !publicKey" @click="subscribe">{{ tr('啟用瀏覽器推播') }}</button>
  <button v-if="pending" type="button" class="shop-button" :disabled="busy" @click="execute">{{ tr('重試原登錄操作') }}</button>
  <p v-if="busy" role="status">{{ tr('處理中…') }}</p>
  <ul v-if="ready"><li v-for="device in devices" :key="device.id"><span>{{ device.kind }} · {{ maskDevice(device.endpoint) }} · {{ device.enabled ? tr('啟用') : tr('已停用') }}</span> <button type="button" :disabled="busy || !!pending || !device.enabled" @click="remove(device)">{{ tr('移除') }}</button></li></ul>
  <EmptyState v-if="ready && !devices.length" compact>{{ tr('尚未登錄推播裝置。') }}</EmptyState>
</section></template>
<style scoped>li { padding: 10px 0; display: flex; gap: 12px; flex-wrap: wrap; align-items: center; } button { margin: 4px; min-height: 40px; }</style>
