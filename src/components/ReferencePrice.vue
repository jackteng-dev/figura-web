<script setup lang="ts">
import { computed } from 'vue'
import { currentRate, rateNotice, loadReferenceRates } from '@/stores/referenceCurrency'
import { referencePrice, formatReference } from '@/utils/i18n'
import { locale, tr } from '@/i18n'
const props = defineProps<{ twd: number | string; notice?: boolean }>()
void loadReferenceRates()
const value = computed(() => {
 const rate = currentRate.value
 if (!rate) return ''
 try { return tr('約 {amount}', {amount: formatReference(referencePrice(props.twd, rate.twdPerUnit, rate.currency), rate.currency, locale.value)}) } catch { return '' }
})
</script>
<template><span v-if="value" class="reference-price"><span>{{value}}</span><small v-if="notice">{{rateNotice}}</small><span v-else class="reference-notice" :title="rateNotice">{{rateNotice}}</span></span></template>
<style scoped>.reference-price{display:block;font-size:13px;color:#4b5060;font-weight:400;white-space:normal}.reference-price small{display:block;font-size:12px;line-height:1.5}.reference-notice{display:block;font-size:10px;line-height:1.4}</style>
