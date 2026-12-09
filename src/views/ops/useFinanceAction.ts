import { tr } from '../../i18n/text.ts'
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useUserInfoStore } from '@/stores/userInfo'
import { getUserInfoService } from '@/api/user'
import { loyaltyFailure, loyaltyStatus } from '@/utils/loyalty'

/** Retains an immutable command closure and UUID until ACK or definitive rejection. ACK refresh is read-only. */
export function useFinanceAction(read: () => Promise<void>, options: { confirmation?: string; keepsRequestId?: (status?: number) => boolean; unknownMessage?: (status?: number, cause?: unknown) => string } = {}) {
 const user = useUserInfoStore()
 const busy = ref(false), ready = ref(false), error = ref(''), notice = ref('')
 const pending = shallowRef<{ label: string; requestId: string; actor: number | undefined; run: (requestId: string) => Promise<{ current: unknown; replayed: boolean }>; accepted?: (result: unknown) => void }>()
 const frozen = computed(() => busy.value || !!pending.value)
 const has = (code: string) => user.permissions.some(p => (p.code || p.name) === code)
 let active = true
 async function reload() { ready.value = false; await read(); if (active) ready.value = true }
 async function load() {
  if (frozen.value) return
  busy.value = true; error.value = ''
  try { await reload() } catch (e) { if (active) error.value = loyaltyFailure(e) } finally { busy.value = false }
 }
 async function execute() {
  if (busy.value || !pending.value) return
  const action = pending.value
  busy.value = true; error.value = ''; notice.value = ''
  try {
   const actor = await getUserInfoService()
   if (actor.data.id !== action.actor) {
    pending.value = undefined; ready.value = false; error.value = tr('登入員工已變更，請重新載入並核對原操作。'); return
   }
   const result = await action.run(action.requestId)
   if (!active) return
   if (!result?.current || typeof result.replayed !== 'boolean') throw new Error(tr('無法判讀回應'))
   pending.value = undefined; notice.value = tr('{label}{confirmation}', { label: tr(action.label), confirmation: options.confirmation ? tr(options.confirmation) : tr('已確認（模擬）。') })
   action.accepted?.(result.current)
   try { await reload() } catch { error.value = tr('操作已確認，但資料讀取失敗。請重新載入；不會重送寫入。') }
  } catch (e) {
   if (!active) return
   const status = loyaltyStatus(e)
   if (options.keepsRequestId ? !options.keepsRequestId(status) : status && [400, 401, 403, 404, 409, 422].includes(status)) {
    pending.value = undefined; ready.value = false
    error.value = (status === 409 ? tr('資料衝突，已要求重新載入；請核對後明確操作。') : '') + loyaltyFailure(e)
    try { await reload() } catch { error.value += tr(' 重新載入失敗，請再核對。') }
   } else error.value = options.unknownMessage?.(status, e) || tr('操作結果未確認。表單已鎖定，請重試原操作（保留相同 requestId 與內容）；重整後請先核對紀錄。')
  } finally { busy.value = false }
 }
 function begin(label: string, run: (requestId: string) => Promise<{ current: unknown; replayed: boolean }>, accepted?: (result: unknown) => void) {
  if (frozen.value || !ready.value) return
  pending.value = { label, requestId: crypto.randomUUID(), actor: user.info?.id, run, accepted }; void execute()
 }
 onBeforeRouteLeave(() => !busy.value && (!pending.value || window.confirm(tr('結果尚未確認，離開會失去原操作編號。確定離開？請先核對紀錄。'))))
 const unload = (e: BeforeUnloadEvent) => { if (pending.value) { e.preventDefault(); e.returnValue = '' } }
 window.addEventListener('beforeunload', unload)
 onBeforeUnmount(() => { active = false; window.removeEventListener('beforeunload', unload) })
 return { busy, ready, error, notice, pending, frozen, has, load, begin, execute }
}
