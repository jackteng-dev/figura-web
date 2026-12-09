import { computed, ref } from 'vue'
import { publicRates, type PublicRates } from '@/api/i18n'
import { type ReferenceCurrency } from '@/utils/i18n'
import { tr } from '@/i18n'
const payload = ref<PublicRates>()
export const currency = ref<'TWD' | ReferenceCurrency>('TWD')
export const rates = computed(() => payload.value?.rates.filter(r => r.currency === 'USD' || r.currency === 'JPY') || [])
export const currentRate = computed(() => rates.value.find(r => r.currency === currency.value))
// The API notice is Chinese; the UI builds the same sentence in the active locale and names the rate source.
export const rateNotice = computed(() => {
  const r = currentRate.value
  if (!r) return ''
  const source = !r.source || r.source === 'MANUAL' ? tr('人工設定') : r.source
  return tr('外幣金額僅供參考，依 {time} 匯率換算，實際以新台幣結帳', { time: r.effectiveAt }) + ' ' + tr('匯率來源：{source}', { source })
})
let sessionRead: Promise<void> | undefined
/** Once per SPA session, including failures; never read production data through another path. */
export function loadReferenceRates() {
 return sessionRead ??= publicRates().then(value => {payload.value = value}).catch(() => {payload.value = undefined})
}
