import { resetOffers } from '@/utils/savedOffers'
import { tr } from '../../i18n/text.ts'
import { ref, watch, onScopeDispose } from 'vue'
import { addFavorite, favoriteIds, mergeFavorites, removeFavorite } from '@/api/engagement'
import { useCustomerStore } from '@/stores/customer'
import { FAVORITE_LIMIT, RECENT_LIMIT, parseList, revisit } from '@/utils/deviceLists'

const KEY = 'figuraGuestFavorites'
const RECENT = 'figuraTabHistory'
const ids = ref(new Set<string>())
const pending = ref(false)
const ready = ref(false)
const guest = ref(true)
const notice = ref('')
const failed = ref(false)
const recent = ref<string[]>([])
let timer: number | undefined
let version = 0

function readGuest() {
  try { return parseList(localStorage.getItem(KEY), FAVORITE_LIMIT) } catch { return [] }
}
function writeGuest(list: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) }
  catch { throw new Error(tr('瀏覽器無法儲存收藏，請允許網站儲存資料後再試。')) }
}
function saveRecent(list: string[]) {
  recent.value = list
  try {
    if (list.length) sessionStorage.setItem(RECENT, JSON.stringify(list))
    else sessionStorage.removeItem(RECENT)
  } catch { /* A tab with disabled storage can still keep views in memory. */ }
}
export function recordGuestView(id: string) {
  if (ready.value && guest.value) saveRecent(revisit(recent.value, id))
}
export function clearGuestViews() { saveRecent([]) }

async function load(customerId?: string) {
  resetOffers()
  const generation = ++version
  ready.value = failed.value = pending.value = false
  ids.value = new Set()
  guest.value = !customerId
  notice.value = ''
  if (!customerId) {
    ids.value = new Set(readGuest())
    try { recent.value = parseList(sessionStorage.getItem(RECENT), RECENT_LIMIT) } catch { /* memory only */ }
  } else {
    clearGuestViews()
    try {
      const result = await favoriteIds()
      if (generation === version) ids.value = new Set(result.productIds)
    } catch { if (generation === version) failed.value = true }
  }
  if (generation === version) ready.value = true
}

// The layout owns one watcher, including direct entry and the session restoration window.
export function bindFavorites() {
  const customer = useCustomerStore()
  watch(() => customer.profile?.id ?? (customer.sessionChecked ? null : undefined), id => {
    if (id !== undefined) void load(id ?? undefined)
    else { ++version; ready.value = false; ids.value = new Set() }
  }, { immediate: true, flush: 'sync' })
  function sync(e: StorageEvent) {
    if (ready.value && guest.value && (e.key === KEY || e.key === null)) ids.value = new Set(readGuest())
  }
  window.addEventListener('storage', sync)
  onScopeDispose(() => {
    window.removeEventListener('storage', sync)
    clearTimeout(timer)
    notice.value = ''
    ++version
  })
}

export async function mergeGuestFavorites() {
  const list = readGuest()
  if (!list.length) return
  const customer = useCustomerStore()
  const owner = customer.profile?.id
  if (!owner) return
  try {
    const { merged } = await mergeFavorites(list)
    const sent = new Set(merged)
    writeGuest(readGuest().filter(id => !sent.has(id)))
  } catch { /* Retain unsynced device favorites for a later login. */ }
  if (owner === customer.profile?.id) await load(owner)
}

export function useFavorites() {
  const customer = useCustomerStore()
  async function setSaved(productId: string, save: boolean) {
    if (pending.value || !ready.value) return
    if (failed.value && save) {
      const owner = customer.profile?.id
      const retryVersion = version + 1
      await load(owner)
      if (retryVersion !== version || owner !== customer.profile?.id) return
      if (failed.value) throw new Error(tr('收藏暫時無法載入'))
      if (ids.value.has(productId)) return
    }
    const generation = version
    pending.value = true
    try {
      if (guest.value) {
        const next = new Set(readGuest())
        if (save) next.add(productId)
        else next.delete(productId)
        if (next.size > FAVORITE_LIMIT) throw new Error(tr('未登入最多暫存 {MAX_GUEST} 件，請登入後再收藏', { MAX_GUEST: String(FAVORITE_LIMIT) }))
        writeGuest([...next])
        ids.value = next
      } else {
        const result = await (save ? addFavorite : removeFavorite)(productId)
        if (generation !== version) return
        ids.value = new Set(result.productIds)
        failed.value = false
      }
      notice.value = save ? (guest.value ? tr('已收藏在這個瀏覽器') : tr('已加入收藏')) : tr('已取消收藏')
      clearTimeout(timer)
      timer = window.setTimeout(() => { notice.value = '' }, 2500)
    } finally { if (generation === version) pending.value = false }
  }
  return { ids, guest, pending, ready, notice, recent, failed, setSaved, has: (id: string) => ids.value.has(id) }
}
export const hasGuestFavorites = () => readGuest().length > 0
