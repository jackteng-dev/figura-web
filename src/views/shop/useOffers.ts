import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { tr } from '@/i18n'
import { useCustomerStore } from '@/stores/customer'
import { CustomerApiError } from '@/api/customer'
import { catalogPromotions, customerPromotions, customerCoupons, claimPromotion, type Coupon, type PublicPromotion } from '@/api/promotions'
import { validId } from '@/utils/promotions'

export function useOffers(wallet = false) {
  const customer = useCustomerStore()
  const signedIn = computed(() => !!customer.profile)
  const coupons = ref<Coupon[]>([]), promotions = ref<PublicPromotion[]>([])
  const busy = ref(false), error = ref(''), success = ref(''), ready = ref(false)
  const pending = ref<{ id: string; owner: string; requestId: string }>()
  let generation = 0

  async function read(seq: number) {
    const [offers, owned] = await Promise.all([
      signedIn.value || wallet ? customerPromotions() : catalogPromotions(),
      wallet ? customerCoupons() : Promise.resolve([])
    ])
    if (seq !== generation) return
    coupons.value = owned
    promotions.value = wallet ? offers.filter(p => p.triggerMode === 'CLAIM') : offers
    ready.value = true
  }

  async function load() {
    if (pending.value) return
    busy.value = true
    error.value = ''
    ready.value = false
    const seq = ++generation
    try { await read(seq) }
    catch (e) {
      if (seq === generation) error.value = e instanceof Error ? e.message : tr('活動讀取失敗')
    } finally {
      if (seq === generation) busy.value = false
    }
  }

  async function claim(id?: string) {
    if (busy.value || (!pending.value && !id)) return
    if (!customer.profile) { error.value = tr('登入會員已變更，請重新載入後核對優惠券。'); return }
    pending.value ??= { id: id!, owner: customer.profile.id, requestId: crypto.randomUUID() }
    if (pending.value.owner !== customer.profile.id) { error.value = tr('登入會員已變更，請重新載入後核對優惠券。'); return }
    const seq = ++generation
    busy.value = true; error.value = ''; success.value = ''
    try {
      const result = await claimPromotion(pending.value.id, pending.value.requestId)
      if (seq !== generation) return
      if (!validId(result?.id || '')) throw new Error(tr('無法判讀領券回應'))
      pending.value = undefined; success.value = tr('領券已確認，請於購物車結帳選用。')
      try { await read(seq) } catch {
        if (seq !== generation) return
        ready.value = false; error.value = tr('領券已確認，列表讀取失敗，請重新載入核對。')
      }
    } catch (e) {
      if (seq !== generation) return
      if (e instanceof CustomerApiError && [400, 403, 404, 409, 422].includes(e.status)) {
        pending.value = undefined; error.value = e.message
        try { await read(seq) } catch {
          if (seq !== generation) return
          ready.value = false; error.value += tr('；列表讀取失敗，請重新載入。')
        }
      } else error.value = tr('領券結果未確認，請重試原操作；重試會沿用相同操作編號。')
    } finally { if (seq === generation) busy.value = false }
  }
  onBeforeRouteLeave(() => !pending.value || window.confirm(tr('領券結果尚未確認。離開會失去原操作，請先重試並核對優惠券。確定離開？')))
  watch(() => customer.profile?.id, () => {
    generation++
    ready.value = false
    success.value = ''
    coupons.value = []
    promotions.value = []
    if (pending.value) {
      // An unresolved claim must never be retried under a different identity.
      pending.value = undefined
      busy.value = false
      error.value = tr('登入會員已變更，請重新載入後核對優惠券。')
      return
    }
    void load()
  }, { immediate: true })
  return { signedIn, promotions, coupons, ready, busy, pending, error, success, load, claim }
}
