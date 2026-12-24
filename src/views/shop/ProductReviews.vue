<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, ref, watch } from 'vue'
import { CustomerApiError } from '@/api/customer'
import * as reviews from '@/api/reviews'
import { REPORT_REASON_LABELS, reviewInputError, reviewStatus, starRows, stars } from '@/utils/reviews'

/** Product detail reviews (§6.2). Writes keep the same requestId until a definitive answer, and never auto-retry. */
const props = defineProps<{ productId: string; summary: reviews.RatingSummary | null | undefined; aiConcept: boolean }>()
const list = ref<reviews.PublicReview[]>([]), page = ref(1), more = ref(false), loading = ref(false), loadError = ref('')
const own = ref<reviews.OwnReview>(), signedIn = ref<boolean>(), formOpen = ref(false)
const form = ref({ rating: 5, title: '', body: '' }), busy = ref(false), error = ref(''), notice = ref('')
const pending = ref<{ requestId: string; key: string }>()
const reporting = ref(''), reason = ref<reviews.ReportReason>('SPAM'), note = ref('')
const rows = computed(() => starRows(props.summary))

async function loadList(reset = true) {
  if (reset) { page.value = 1; list.value = [] }
  loading.value = true; loadError.value = ''
  try {
    const items = await reviews.productReviews(props.productId, page.value)
    list.value = reset ? items : [...list.value, ...items]; more.value = items.length >= 20
  } catch (e) { loadError.value = e instanceof Error ? e.message : tr('評價暫時無法載入') } finally { loading.value = false }
}
async function loadOwn() {
  try { own.value = (await reviews.ownReviews()).find(r => r.productId === props.productId); signedIn.value = true }
  catch (e) { signedIn.value = !(e instanceof CustomerApiError && e.status === 401); own.value = undefined }
}
watch(() => props.productId, () => { void loadList(); void loadOwn(); formOpen.value = false; reporting.value = ''; pending.value = undefined }, { immediate: true })

/** One immutable requestId per logical action; reused only when retrying the same content after an unknown result. */
function requestFor(key: string) {
  if (pending.value?.key !== key) pending.value = { key, requestId: crypto.randomUUID() }
  return pending.value.requestId
}
function failure(e: unknown) {
  if (e instanceof CustomerApiError && e.status === 404) return tr('評價功能尚未開放。')
  if (e instanceof CustomerApiError && e.status === 401) return tr('請先登入會員。')
  if (e instanceof CustomerApiError && e.status < 500) return e.message
  return tr('結果未確認：請稍後以相同內容再按一次，系統不會重複寫入。')
}
function definitive(e: unknown) { return e instanceof CustomerApiError && e.status < 500 }

function startEdit() {
  const r = own.value
  form.value = r && r.status !== 'DELETED' ? { rating: r.rating, title: r.title, body: r.body } : { rating: 5, title: '', body: '' }
  formOpen.value = true; error.value = ''; notice.value = ''
}
async function submit() {
  if (busy.value) return
  const invalid = reviewInputError(form.value); if (invalid) { error.value = invalid; return }
  const body = { expectedVersion: own.value?.version ?? 0, rating: form.value.rating, title: form.value.title.trim(), body: form.value.body.trim() }
  const key = 'write:' + JSON.stringify(body)
  busy.value = true; error.value = ''
  try {
    await reviews.writeReview(props.productId, { requestId: requestFor(key), ...body })
    pending.value = undefined; formOpen.value = false; notice.value = tr('已送出，審核通過後才會公開。'); await loadOwn()
  } catch (e) {
    error.value = tr(failure(e))
    // 409: someone else changed the review; reload its version but keep the typed content for an explicit resubmit.
    if (definitive(e)) { pending.value = undefined; if (e instanceof CustomerApiError && e.status === 409) { await loadOwn(); error.value += tr('（已重新讀取最新版本，請確認後再送出）') } }
  } finally { busy.value = false }
}
async function vote(r: reviews.PublicReview, helpful: boolean) {
  if (busy.value) return
  const key = `vote:${r.id}:${r.version}:${helpful}`; busy.value = true; error.value = ''
  try { await reviews.voteReview(r.id, { requestId: requestFor(key), expectedVersion: r.version, helpful }); pending.value = undefined; notice.value = helpful ? tr('感謝你的回饋。') : tr('已取消。'); await loadList() }
  catch (e) { error.value = tr(failure(e)); if (definitive(e)) { pending.value = undefined; if (e instanceof CustomerApiError && e.status === 409) await loadList() } } finally { busy.value = false }
}
async function report(r: reviews.PublicReview) {
  if (busy.value) return
  const trimmed = note.value.trim(); if (trimmed.length > 500) { error.value = tr('說明最多 500 字。'); return }
  const key = `report:${r.id}:${r.version}:${reason.value}:${trimmed}`; busy.value = true; error.value = ''
  try { await reviews.reportReview(r.id, { requestId: requestFor(key), expectedVersion: r.version, reason: reason.value, note: trimmed }); pending.value = undefined; reporting.value = ''; note.value = ''; notice.value = tr('已收到檢舉，我們會盡快處理。') }
  catch (e) {
    error.value = tr(failure(e))
    if (definitive(e)) { pending.value = undefined; if (e instanceof CustomerApiError && e.status === 409) { await loadList(); error.value += tr('（已重新讀取，請確認後再送出檢舉）') } }
  } finally { busy.value = false }
}
</script>

<template>
 <section class="reviews" aria-labelledby="reviews-title">
  <h2 id="reviews-title">{{ tr("顧客評價") }}</h2>
  <div class="summary">
   <strong>{{ summary?.total && summary.average != null ? tr('{average} / 5（{count} 則評價）', {average: summary.average.toFixed(1), count: summary.total}) : tr('尚無評價') }}</strong>
   <ul v-if="summary?.total" class="bars"><li v-for="row in rows" :key="row.stars"><span>{{ tr("{stars} 星", { stars: toDisplayString(row.stars) }) }}</span><span class="bar"><span :style="{ width: row.percent + '%' }" /></span><span>{{ row.count }}</span></li></ul>
  </div>
  <p v-if="aiConcept" class="muted">{{ tr("概念展示商品不開放評價。") }}</p>
  <template v-else>
   <p v-if="signedIn === false" class="muted"><router-link to="/shop/login">{{ tr("登入") }}</router-link>{{ tr("後，已收到商品的購買者可以撰寫評價。") }}</p>
   <div v-else-if="signedIn">
    <p v-if="own" class="muted">{{ tr('你的評價：{status}', { status: reviewStatus(own.status) }) }}<template v-if="own.status !== 'DELETED'">{{ tr('（{rating}）', { rating: toDisplayString(stars(own.rating)) }) }}</template>　<router-link to="/shop/reviews">{{ tr("管理我的評價 →") }}</router-link></p>
    <button v-if="!formOpen && own?.status !== 'DELETED'" class="shop-button" type="button" @click="startEdit">{{ own ? tr('編輯我的評價') : tr('撰寫評價') }}</button>
    <form v-if="formOpen" class="review-form" @submit.prevent="submit">
     <fieldset :disabled="busy"><legend>{{ own ? tr('編輯評價（重新送審）') : tr('撰寫評價') }}</legend>
      <label>{{ tr("評分") }}<select v-model.number="form.rating"><option v-for="n in [5, 4, 3, 2, 1]" :key="n" :value="n">{{ stars(n) }}</option></select></label>
      <label>{{ tr("標題") }}<input v-model="form.title" maxlength="60" required></label>
      <label>{{ tr("內容（10–2000 字）") }}<textarea v-model="form.body" minlength="10" maxlength="2000" rows="5" required /></label>
      <p class="muted">{{ tr("只有已出貨或已送達、且未全額退款的購買者可以評價。圖片請在「我的評價」上傳。") }}</p>
      <button class="shop-button">{{ tr("送出審核") }}</button> <button type="button" class="link-btn" @click="formOpen = false">{{ tr("取消") }}</button>
     </fieldset>
    </form>
   </div>
  </template>
  <p v-if="notice" class="shop-success" role="status">{{ tr(notice) }}</p><p v-if="error" class="shop-error" role="alert">{{ error }}</p>
  <p v-if="loadError" class="shop-error" role="alert">{{ tr(loadError) }} <button class="link-btn" @click="loadList()">{{ tr("重新載入") }}</button></p>
  <EmptyState v-else-if="!loading && !list.length" compact icon="chat-quote">{{ tr("尚無評價。") }}</EmptyState>
  <article v-for="r in list" :key="r.id" class="review">
   <header><span class="stars" :aria-label="tr('{count} 顆星', {count: r.rating})">{{ stars(r.rating) }}</span> <strong>{{ r.title }}</strong></header>
   <p class="meta">{{ r.displayName }}<span v-if="r.purchased" class="tag">{{ tr("已購買") }}</span><span v-if="r.isDemo" class="tag demo">{{ r.demoLabel || tr('示範評價（虛構）') }}</span></p>
   <p class="body">{{ r.body }}</p>
   <div v-if="r.images.length" class="images"><img v-for="img in r.images" :key="img.position" :src="img.url" :width="img.width" :height="img.height" :alt="tr('顧客上傳的評價圖片')" loading="lazy"></div>
   <div v-if="r.replyBody" class="reply"><strong>{{ r.replyLabel || tr('商家回覆') }}</strong><p>{{ r.replyBody }}</p></div>
   <footer v-if="signedIn">
    <button class="link-btn" :disabled="busy" @click="vote(r, true)">{{ tr('有幫助（{helpfulCount}）', { helpfulCount: toDisplayString(r.helpfulCount) }) }}</button>
    <button class="link-btn" :disabled="busy" @click="vote(r, false)">{{ tr("取消有幫助") }}</button>
    <button class="link-btn" :disabled="busy" @click="reporting = reporting === r.id ? '' : r.id">{{ tr("檢舉") }}</button>
    <form v-if="reporting === r.id" class="report" @submit.prevent="report(r)"><fieldset :disabled="busy"><legend>{{ tr("檢舉此評價") }}</legend>
     <label>{{ tr("原因") }}<select v-model="reason"><option v-for="(label, key) in REPORT_REASON_LABELS" :key="key" :value="key">{{ tr(label) }}</option></select></label>
     <label>{{ tr("說明（選填，最多 500 字）") }}<textarea v-model="note" maxlength="500" rows="2" /></label><button class="shop-button">{{ tr("送出檢舉") }}</button></fieldset></form>
   </footer>
  </article>
  <button v-if="more" class="shop-button" :disabled="loading" @click="page++; loadList(false)">{{ tr("載入更多評價") }}</button>
 </section>
</template>

<style scoped>
.reviews{margin-top:32px}.summary{display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-bottom:12px}
.bars{list-style:none;margin:0;padding:0;font-size:13px;display:grid;gap:2px;min-width:220px}.bars li{display:grid;grid-template-columns:3em 1fr 2.5em;gap:8px;align-items:center}
.bar{height:8px;background:#eef0f4;border-radius:4px;overflow:hidden}.bar span{display:block;height:100%;background:#f59e0b}
.review{border-top:1px solid #e5e7eb;padding:14px 0}.stars{color:#d97706;letter-spacing:1px}.meta{font-size:13px;color:#4b5060;margin:4px 0}
.tag{margin-left:8px;font-size:12px;padding:1px 6px;border-radius:999px;background:#e8eefc;color:#1e3a8a}.tag.demo{background:#fff1e8;color:#9a3412}
.body{white-space:pre-wrap;overflow-wrap:anywhere}.images{display:flex;gap:8px;flex-wrap:wrap}.images img{max-width:140px;height:auto;border-radius:6px}
.reply{background:#f6f7f9;border-radius:6px;padding:8px 12px;margin-top:8px}.reply p{margin:4px 0 0;white-space:pre-wrap}
.review-form fieldset,.report fieldset{display:grid;gap:8px;border:1px solid #e5e7eb;border-radius:8px;padding:12px;max-width:560px}
.review-form label,.report label{display:grid;gap:4px}.muted{color:#4b5060;font-size:14px}
.link-btn{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;font-size:13px;cursor:pointer;padding:4px}.link-btn:disabled{opacity:.5}
</style>
