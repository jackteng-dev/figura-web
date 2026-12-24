<script setup lang="ts">
import { tr } from '@/i18n'
import type { PublicPromotion } from '@/api/promotions'
import PromotionCard from './PromotionCard.vue'

defineProps<{ offers: PublicPromotion[]; signedIn: boolean; disabled: boolean }>()
defineEmits<{ claim: [id: string] }>()
</script>

<template>
  <div class="offers">
    <PromotionCard v-for="p in offers" :key="p.id" :promotion="p">
      <router-link v-if="p.triggerMode === 'AUTO'" class="shop-button" :to="p.scope === 'PREORDER' ? '/shop/preorders' : p.scope === 'STOCK' ? '/shop/products?type=stock' : '/shop/products'">{{ tr('前往選購') }}</router-link>
      <button v-else-if="signedIn" class="shop-button primary" :disabled="disabled" @click="$emit('claim', p.id)">{{ tr('領取優惠券') }}</button>
      <router-link v-else class="shop-button primary" to="/shop/coupons">{{ tr('登入領券') }}</router-link>
    </PromotionCard>
  </div>
</template>
<style scoped>
.offers {
  container-type: inline-size;
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(min(100%, 510px),1fr));
  gap:20px;
}
</style>
