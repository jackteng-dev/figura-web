<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { catalogPromotions, type PublicPromotion } from '@/api/promotions'
import PromotionCard from './PromotionCard.vue'
const rows = ref<PublicPromotion[]>([]), busy = ref(false), error = ref('')
async function load() { busy.value = true; error.value = ''; try { rows.value = await catalogPromotions() } catch (e) { error.value = e instanceof Error ? e.message : '活動讀取失敗' } finally { busy.value = false } }
onMounted(load)
</script>
<template><section><h1>優惠活動</h1><p>購物車結帳自動試算優惠。會員券請先到<router-link to="/shop/coupons">領券中心</router-link>領取。</p><p v-if="error" class="shop-error" role="alert">{{ error }}</p><button class="shop-button" :disabled="busy" @click="load">{{ busy ? '讀取中…' : '重新載入' }}</button><p v-if="!busy && !error && !rows.length">目前沒有公開活動。</p><div class="promos"><PromotionCard v-for="p in rows" :key="p.id" :promotion="p"><router-link v-if="p.triggerMode === 'CLAIM'" to="/shop/coupons">前往領券 →</router-link></PromotionCard></div></section></template>
<style scoped>.promos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;margin-top:20px}</style>
