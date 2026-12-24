<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref } from 'vue'
import * as reviews from '@/api/reviews'
import { REPORT_REASON_LABELS, reviewStatus, stars } from '@/utils/reviews'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import './finance.css'

/** Review moderation (§6.2): global requestId, unknown ACK retried with the same body, 409 reloads and waits for an explicit action. */
const status = ref<reviews.ReviewStatus | ''>('PENDING'), rows = ref<reviews.StaffReview[]>([]), reports = ref<reviews.StaffReport[]>([])
const selected = ref(''), detail = ref<reviews.StaffReviewDetail>(), reply = ref('')
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 detail.value = undefined
 rows.value = has('reviews.list') ? await reviews.staffReviews(status.value || undefined) : []
 reports.value = has('reviews.reports.list') ? await reviews.staffReports() : []
 if (selected.value && has('reviews.detail')) { detail.value = await reviews.staffReview(selected.value); reply.value = detail.value.reply_body || '' }
}, { confirmation: "已確認。" })
onMounted(load)
const openReports = computed(() => reports.value.filter(r => r.status === 'OPEN'))
const reportsFor = computed(() => reports.value.filter(r => r.review_id === selected.value))
// Review writes return {id,status,version,replayed}; the shared action expects {current,replayed}.
const wrap = (p: Promise<reviews.Applied>) => p.then(a => ({ current: a, replayed: a.replayed }))
async function open(id: string) { if (frozen.value) return; selected.value = id; await load() }
async function filter() { if (frozen.value) return; selected.value = ''; await load() }
function moderate(target: 'APPROVED' | 'REJECTED' | 'HIDDEN') {
 const d = detail.value; if (!d) return
 if (target !== 'APPROVED' && !window.confirm(target === 'HIDDEN' ? tr('下架後不再公開，確定隱藏？') : tr('確定不通過這則評價？'))) return
 const id = d.id, expectedVersion = d.version
 begin({ APPROVED: '核准評價', REJECTED: '不通過評價', HIDDEN: '隱藏評價' }[target], requestId => wrap(reviews.moderateReview(id, { requestId, expectedVersion, status: target })))
}
function saveReply() {
 const d = detail.value; if (!d) return
 const body = reply.value.trim(); if (!body || body.length > 2000) { error.value = tr('回覆需為 1–2000 字。'); return }
 const id = d.id, expectedVersion = d.version
 begin(tr('儲存商家回覆'), requestId => wrap(reviews.replyReview(id, { requestId, expectedVersion, body })))
}
function handle(report: reviews.StaffReport, action: 'DISMISS' | 'HIDE') {
 const d = detail.value; if (!d) return
 if (action === 'HIDE' && !window.confirm(tr('隱藏這則評價並結案此檢舉？'))) return
 const id = d.id, expectedVersion = d.version, reportId = report.id
 begin(action === 'HIDE' ? tr('檢舉成立並隱藏') : tr('駁回檢舉'), requestId => wrap(reviews.handleReport(id, reportId, { requestId, expectedVersion, action })))
}
const demo = (r: reviews.StaffReview) => r.is_demo === true || r.is_demo === 1
</script>

<template><section class="phase9"><h1>{{ tr('評價審核') }}</h1>
 <p>{{ tr('只有核准的評價會公開；顧客名字公開時會遮罩，商家回覆不顯示員工姓名。累積 3 筆未處理檢舉的評價會自動退回待審核，需先處理檢舉才能再核准。') }}</p>
 <StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <form @submit.prevent="filter"><fieldset :disabled="frozen"><legend>{{ tr('篩選') }}</legend><label>{{ tr('狀態') }}<select v-model="status"><option value="">{{ tr('全部') }}</option><option v-for="s in ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'DELETED']" :key="s" :value="s">{{ tr(reviewStatus(s)) }}</option></select></label><button>{{ tr("查詢") }}</button></fieldset></form>
 <p v-if="has('reviews.reports.list')">{{ tr('未處理檢舉：{length} 筆', { length: toDisplayString(openReports.length) }) }}<template v-if="openReports.length">{{ tr('（') }}<button class="link" :disabled="frozen" v-for="r in openReports.slice(0, 5)" :key="r.id" @click="open(r.review_id)">{{ tr(REPORT_REASON_LABELS[r.reason]) }}</button>{{ tr('）') }}</template></p>
 <div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('評分／標題') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('有幫助') }}</th><th>{{ tr('未處理檢舉') }}</th><th>{{ tr('建立時間') }}</th><th></th></tr></thead><tbody>
  <tr v-for="r in rows" :key="r.id" :class="{ selected: r.id === selected }"><td>{{ stars(r.rating) }} {{ r.title || tr('（已刪除）') }}<span v-if="demo(r)">{{ tr('（示範）') }}</span></td><td>{{ tr(reviewStatus(r.status)) }}</td><td>{{ r.helpful_count }}</td><td>{{ r.report_open_count }}</td><td>{{ r.created_at }}</td>
   <td><button v-if="has('reviews.detail')" :disabled="frozen" @click="open(r.id)">{{ tr('詳情') }}</button></td></tr>
  <tr v-if="!rows.length"><td colspan="6"><EmptyState compact>{{ tr('沒有符合的評價。') }}</EmptyState></td></tr></tbody></table></div>
 <section v-if="detail"><h2>{{ tr('評價詳情 v{version}', { version: toDisplayString(detail.version) }) }}</h2>
  <p>{{ stars(detail.rating) }} <strong>{{ detail.title }}</strong> {{ tr('· {status} · 商品', { status: toDisplayString(tr(reviewStatus(detail.status))) }) }} <router-link :to="'/shop/products/' + detail.product_id" target="_blank">{{ detail.product_id }}</router-link></p>
  <p class="pre">{{ detail.body }}</p>
  <div v-if="has('reviews.images.read')" class="imgs"><img v-for="img in detail.images" :key="img.position" :src="img.url" :width="img.width" :height="img.height" :alt="tr('評價圖片')"></div>
  <p v-if="has('reviews.moderate')">
   <button v-if="detail.status === 'PENDING'" :disabled="frozen" @click="moderate('APPROVED')">{{ tr('核准公開') }}</button>
   <button v-if="detail.status === 'PENDING'" :disabled="frozen" @click="moderate('REJECTED')">{{ tr('不通過') }}</button>
   <button v-if="detail.status === 'APPROVED'" :disabled="frozen" @click="moderate('HIDDEN')">{{ tr('隱藏') }}</button></p>
  <form v-if="has('reviews.reply') && detail.status !== 'DELETED'" @submit.prevent="saveReply"><fieldset :disabled="frozen"><legend>{{ tr('商家回覆（公開，顯示為「商家回覆」）') }}</legend><textarea v-model="reply" maxlength="2000" rows="3" /><button>{{ tr('儲存回覆') }}</button></fieldset></form>
  <template v-if="reportsFor.length"><h3>{{ tr('檢舉') }}</h3><ul><li v-for="r in reportsFor" :key="r.id">{{ tr(REPORT_REASON_LABELS[r.reason]) }} · {{ r.note || tr('（無說明）') }} · {{ r.status === 'OPEN' ? tr('未處理') : r.status === 'HIDE' ? tr('已隱藏') : tr('已駁回') }}
   <template v-if="r.status === 'OPEN' && has('reviews.reports')"><button :disabled="frozen" @click="handle(r, 'DISMISS')">{{ tr('駁回') }}</button><button v-if="detail.status !== 'DELETED'" :disabled="frozen" @click="handle(r, 'HIDE')">{{ tr('成立並隱藏') }}</button></template></li></ul></template>
  <details><summary>{{ tr('稽核紀錄') }}</summary><ul><li v-for="a in detail.audit" :key="a.request_id">{{ a.created_at }} · {{ a.action }} · {{ a.before_status }} → {{ a.after_status }} · v{{ a.before_version }} → v{{ a.after_version }}</li></ul></details>
 </section>
</section></template>

<style scoped>
.pre{white-space:pre-wrap;overflow-wrap:anywhere}.imgs{display:flex;gap:8px;flex-wrap:wrap}.imgs img{max-width:160px;height:auto}.selected{background:#f4f6fb}
.link{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;cursor:pointer;padding:0 4px}
</style>
