<script setup lang="ts">
import type { CustomerInvoice } from '@/api/finance'
import { financeStatus } from '@/utils/finance'
import { loyaltyTime } from '@/utils/loyalty'
import { money } from '@/api/catalog'
defineProps<{ invoice: CustomerInvoice; staff?: boolean }>()
</script>
<template><article class="invoice-record">
 <h3><span class="mock-badge">模擬</span> {{ invoice.number }}</h3><p>模擬發票，非政府核發電子發票</p>
 <dl><dt>狀態</dt><dd>{{ financeStatus(invoice.status) }}</dd><dt>訂單</dt><dd>{{ invoice.orderKind === 'STOCK' ? '現貨' : '預購' }} · {{ invoice.orderId }}</dd><dt>開立時間</dt><dd>{{ loyaltyTime(invoice.issuedAt) }}</dd><dt>含稅總額</dt><dd>{{ money(invoice.amountTwd) }}</dd><dt>稅額</dt><dd>{{ money(invoice.taxTwd) }}</dd><dt>累計折讓</dt><dd>{{ money(invoice.allowanceTwd) }}</dd><dt>買受人快照</dt><dd>{{ invoice.buyerSnapshot.type === 'COMPANY' ? '公司' : invoice.buyerSnapshot.type === 'DONATION' ? '捐贈' : '個人' }} · {{ invoice.buyerSnapshot.companyName || invoice.buyerSnapshot.taxId || invoice.buyerSnapshot.donationCode || invoice.buyerSnapshot.carrierId || '無載具' }}</dd></dl>
 <p v-if="invoice.voidedAt">作廢時間：{{ loyaltyTime(invoice.voidedAt) }}</p>
 <h4>模擬折讓紀錄</h4><ul v-if="invoice.allowances.length"><li v-for="a in invoice.allowances" :key="a.id"><span class="mock-badge">模擬</span> {{ loyaltyTime(a.createdAt) }} · {{ money(a.amountTwd) }}<template v-if="staff && a.note"> · {{ a.note }}</template></li></ul><p v-else>尚無折讓。</p>
</article></template>
<style scoped>.invoice-record{border:1px solid #e3e5ec;border-radius:12px;padding:20px;margin:16px 0;overflow-wrap:anywhere;background:#fff}h3{font-size:20px}h4{font-size:17px}.mock-badge{display:inline-block;border-radius:5px;background:#fff1e8;color:#9a3412;font-size:13px;font-weight:700;padding:3px 8px}dl{display:grid;grid-template-columns:90px 1fr;gap:8px}dt{color:#4b5060}dd{margin:0}li{margin:8px 0}</style>
