<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { CustomerApiError } from '@/api/customer'
import * as reviews from '@/api/reviews'
import { recommendationLabel, reviewImageError, reviewStatus, stars } from '@/utils/reviews'

/** My reviews, recently viewed and the personalization switch (§6.2, §6.3). */
const mine = ref<reviews.OwnReview[]>([]), viewed = ref<reviews.Card[]>([]), personal = ref<boolean>()
const loading = ref(false), busy = ref(false), error = ref(''), notice = ref('')
const pending = ref<{ key: string; requestId: string }>()
function requestFor(key: string) { if (pending.value?.key !== key) pending.value = { key, requestId: crypto.randomUUID() }; return pending.value.requestId }
function failure(e: unknown) {
  if (e instanceof CustomerApiError && e.status === 404) return tr('評價功能尚未開放。')
  if (e instanceof CustomerApiError && e.status < 500) return e.message
  return tr('結果未確認：請以相同操作再試一次，系統不會重複寫入；重新整理前請先核對。')
}
async function load() {
  loading.value = true; error.value = ''
  try {
    const [own, recent, setting] = await Promise.all([reviews.ownReviews().catch(e => { if (e instanceof CustomerApiError && e.status === 404) return []; throw e }), reviews.browsing(), reviews.personalization()])
    mine.value = own; viewed.value = recent; personal.value = setting.enabled
  } catch (e) { error.value = e instanceof Error ? e.message : tr('資料暫時無法載入') } finally { loading.value = false }
}
onMounted(load)
async function run(key: string, action: (requestId: string) => Promise<unknown>, done: string) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try { await action(requestFor(key)); pending.value = undefined; notice.value = done; await load() }
  catch (e) {
    const message = failure(e)
    if (e instanceof CustomerApiError && e.status < 500) { pending.value = undefined; if (e.status === 409) await load() }
    // load() clears error; keep the action's own reason visible (plus any reload error).
    error.value = error.value ? `${message}（${error.value}）` : message
  }
  finally { busy.value = false }
}
function remove(r: reviews.OwnReview) {
  if (!window.confirm(tr('刪除後評價內容與圖片都會清除，且不能復原，也不能再對此商品重新評價。確定刪除？'))) return
  void run(`delete:${r.id}:${r.version}`, requestId => reviews.deleteReview(r.id, { requestId, expectedVersion: r.version }), tr('評價已刪除。'))
}
async function upload(r: reviews.OwnReview, event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = ''
  if (!file || busy.value) return
  const invalid = reviewImageError(file, r.images.length); if (invalid) { error.value = invalid; return }
  // Identify the content by its bytes: a different image with the same name/size/mtime must get a new requestId.
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('')
  void run(`image:${r.id}:${r.version}:${digest}`, requestId => reviews.uploadReviewImage(r.id, { requestId, expectedVersion: r.version }, file), tr('圖片已上傳，評價會重新送審。'))
}
function removeImage(r: reviews.OwnReview, position: number) {
  void run(`image-delete:${r.id}:${r.version}:${position}`, requestId => reviews.deleteReviewImage(r.id, position, { requestId, expectedVersion: r.version }), tr('圖片已移除。'))
}
async function clearAll() {
  if (busy.value || !window.confirm(tr('清除全部最近瀏覽紀錄？'))) return
  busy.value = true; error.value = ''
  try { await reviews.clearBrowsing(); notice.value = tr('已清除最近瀏覽。'); viewed.value = [] } catch (e) { error.value = failure(e) } finally { busy.value = false }
}
async function toggle(enabled: boolean) {
  if (busy.value) return
  if (!enabled && !window.confirm(tr('關閉個人化會立即清除最近瀏覽紀錄，之後也不再記錄。確定關閉？'))) { personal.value = true; return }
  busy.value = true; error.value = ''
  try { personal.value = (await reviews.setPersonalization(enabled)).enabled; if (!enabled) viewed.value = []; notice.value = enabled ? tr('已開啟個人化推薦。') : tr('已關閉個人化並清除紀錄。') }
  catch (e) { const message = failure(e); await load(); error.value = error.value ? `${message}（${error.value}）` : message } finally { busy.value = false }
}
</script>

<template>
 <section class="shop-panel">
  <h1>{{ tr('我的評價與瀏覽紀錄') }}</h1>
  <p v-if="notice" class="shop-success" role="status">{{ notice }}</p><p v-if="error" class="shop-error" role="alert">{{ error }}</p>
  <LoadingSkeleton v-if="loading" />
  <h2>{{ tr('我的評價') }}</h2>
  <EmptyState v-if="!loading && !mine.length" compact icon="chat-square-text">{{ tr('還沒有評價。到已收到的商品頁面就能撰寫。') }}</EmptyState>
  <article v-for="r in mine" :key="r.id" class="item">
   <header><router-link :to="'/shop/products/' + r.productId">{{ tr('查看商品') }}</router-link> <span class="status">{{ tr(reviewStatus(r.status)) }}</span></header>
   <template v-if="r.status !== 'DELETED'">
    <p><span class="stars">{{ stars(r.rating) }}</span> <strong>{{ r.title }}</strong></p><p class="body">{{ r.body }}</p>
    <div class="images"><figure v-for="img in r.images" :key="img.position"><img :src="img.url" :width="img.width" :height="img.height" :alt="tr('我上傳的評價圖片')"><button class="link-btn" :disabled="busy" @click="removeImage(r, img.position)">{{ tr('移除') }}</button></figure></div>
    <label v-if="r.images.length < 3" class="upload">{{ tr('上傳圖片（PNG／JPEG，5 MB 內，最多 3 張）') }}<input type="file" accept="image/png,image/jpeg" :disabled="busy" @change="upload(r, $event)"></label>
    <p class="muted">{{ tr('修改內容請到商品頁編輯；修改或新增圖片後會重新審核。') }}</p>
    <button class="link-btn danger" :disabled="busy" @click="remove(r)">{{ tr('刪除評價') }}</button>
   </template>
  </article>
  <h2>{{ tr('最近瀏覽') }}</h2>
  <label class="switch"><input type="checkbox" :checked="personal" :disabled="busy || personal === undefined" @change="toggle(($event.target as HTMLInputElement).checked)"> {{ tr('記錄瀏覽並提供個人化推薦') }}</label>
  <p class="muted">{{ tr('關閉後會立即清除紀錄，之後不再記錄。紀錄只用於「最近瀏覽」與推薦，不用於行銷。') }}</p>
  <EmptyState v-if="personal && !viewed.length && !loading" compact icon="chat-square-text">{{ tr('目前沒有瀏覽紀錄。') }}</EmptyState>
  <ul v-if="viewed.length" class="viewed"><li v-for="v in viewed" :key="v.productId"><router-link :to="'/shop/products/' + v.productId">{{ v.title }}</router-link> <span class="muted">{{ tr(recommendationLabel(v.reason)) }}</span></li></ul>
  <button v-if="viewed.length" class="link-btn danger" :disabled="busy" @click="clearAll">{{ tr('清除全部') }}</button>
 </section>
</template>

<style scoped>
.item{border-top:1px solid #e5e7eb;padding:12px 0}.status{margin-left:8px;font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;background:#eef0f4}
.stars{color:#d97706}.body{white-space:pre-wrap;overflow-wrap:anywhere}.images{display:flex;gap:8px;flex-wrap:wrap}.images figure{margin:0;display:grid;gap:4px}.images img{max-width:120px;height:auto;border-radius:6px}
.upload{display:grid;gap:4px;font-size:14px;margin:8px 0}.muted{color:#4b5060;font-size:14px}.viewed{padding-left:18px}.switch{display:flex;gap:8px;align-items:center}
.link-btn{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;font-size:13px;cursor:pointer;padding:4px}.link-btn.danger{color:#b91c1c}.link-btn:disabled{opacity:.5}
</style>
