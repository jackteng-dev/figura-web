<script setup lang="ts">
import { currency, rates, loadReferenceRates } from '@/stores/referenceCurrency'
import { tr } from '@/i18n'
void loadReferenceRates()
</script>
<template><select v-if="rates.length" v-model="currency" :aria-label="tr('參考幣別')" class="currency-selector"><option value="TWD">TWD</option><option v-for="rate in rates" :key="rate.currency" :value="rate.currency">{{rate.currency}}</option></select></template>
<style scoped>.currency-selector{width:auto!important;max-width:100px;font:inherit;padding:6px!important;min-height:36px!important;border:1px solid #d5d8e1;border-radius:8px;background:white;color:#15161a}</style>
