<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import TranslatedText from '@/components/TranslatedText.vue'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { catalogPromotions, type PublicPromotion } from '@/api/promotions'
import PromotionCard from './PromotionCard.vue'
const rows = ref<PublicPromotion[]>([]), busy = ref(false), error = ref('')
async function load() { busy.value = true; error.value = ''; try { rows.value = await catalogPromotions() } catch (e) { error.value = e instanceof Error ? e.message : tr('活動讀取失敗') } finally { busy.value = false } }
onMounted(load)
</script>
<template><section><h1>{{ tr('優惠活動') }}</h1><p><TranslatedText :source="'購物車結帳自動試算優惠。會員券請先到{coupons}領取。'"><template #coupons><router-link to="/shop/coupons">{{ tr('領券中心') }}</router-link></template></TranslatedText></p><p v-if="error" class="shop-error" role="alert">{{ error }}</p><button class="shop-button" :disabled="busy" @click="load"><LoadingSkeleton v-if="busy" inline /><template v-else>{{ tr('重新載入') }}</template></button><p v-if="!busy && !error && !rows.length">{{ tr('目前沒有公開活動。') }}</p><div class="promos"><PromotionCard v-for="p in rows" :key="p.id" :promotion="p"><router-link v-if="p.triggerMode === 'CLAIM'" to="/shop/coupons">{{ tr('前往領券 →') }}</router-link></PromotionCard></div></section></template>
<style scoped>.promos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;margin-top:20px}</style>
