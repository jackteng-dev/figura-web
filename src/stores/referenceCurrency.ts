import { computed, ref } from 'vue'
import { publicRates, type PublicRates } from '@/api/i18n'
import { type ReferenceCurrency } from '@/utils/i18n'
const payload = ref<PublicRates>()
export const currency = ref<'TWD' | ReferenceCurrency>('TWD')
export const rates = computed(() => payload.value?.rates.filter(r => r.currency === 'USD' || r.currency === 'JPY') || [])
export const currentRate = computed(() => rates.value.find(r => r.currency === currency.value))
export const rateNotice = computed(() => currentRate.value ? (payload.value?.notice || '').replace('{生效時間}', currentRate.value.effectiveAt) : '')
let sessionRead: Promise<void> | undefined
/** Once per SPA session, including failures; never read production data through another path. */
export function loadReferenceRates() {
 return sessionRead ??= publicRates().then(value => {payload.value = value}).catch(() => {payload.value = undefined})
}
