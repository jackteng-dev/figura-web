<script setup lang="ts">
import { tr } from '@/i18n'
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import OfferGrid from './OfferGrid.vue'
import { useOffers } from './useOffers'

const { signedIn, promotions, ready, busy, pending, error, success, load, claim } = useOffers()
</script>

<template>
  <section aria-labelledby="offers-heading">
    <header class="offer-header">
      <div>
        <h1 id="offers-heading">{{ tr('優惠活動') }}</h1>
        <p>{{ tr('結帳時自動試算商品折扣，會員券請先領取再選用。') }}</p>
      </div>
      <router-link to="/shop/coupons" class="wallet"><i class="bi bi-ticket-perforated" aria-hidden="true"></i>{{ tr('我的優惠券') }}</router-link>
    </header>
    <div v-if="error" role="alert" class="shop-error">
      {{ error }}
      <button v-if="pending" class="shop-button" :disabled="busy" @click="claim()">{{ tr('重試原領券操作') }}</button>
      <button v-else-if="!ready" class="shop-button" :disabled="busy" @click="load">{{ tr('重新載入') }}</button>
    </div>
    <p v-if="success" role="status" class="shop-success">{{ success }}</p>
    <div v-if="!ready && busy" class="loading-offers">
      <LoadingSkeleton v-for="i in 4" :key="i" />
    </div>
    <template v-else-if="ready">
      <EmptyState v-if="!promotions.length" icon="ticket-perforated">
        <h2>{{ tr('目前沒有進行中的活動') }}</h2>
        {{ tr('下次再來看看，或先逛逛最新上架的商品。') }}
        <template #actions><router-link class="shop-button" to="/shop/products">{{ tr('逛逛商品') }}</router-link></template>
      </EmptyState>
      <template v-else>
        <OfferGrid :offers="promotions" :signed-in="signedIn" :disabled="busy || !!pending" @claim="claim" />
        <p class="offer-note">{{ tr('適用商品與最終折抵以購物車結帳報價為準。') }}</p>
      </template>
    </template>
  </section>
</template>

<style scoped>
.offer-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px; margin-bottom:24px; }
.offer-header h1 { margin:0 0 6px; }
.offer-header p,.offer-note { color:#515970; margin:0; line-height:1.65; }
.offer-note { margin-top:18px; font-size:14px; }
.offer-header .wallet {
  display:inline-flex; align-items:center; gap:9px; min-height:44px; padding:8px 16px;
  border:1px solid #cdd3e2; border-radius:12px; color:var(--navy); background:white; font-weight:700;
}
.wallet i { font-size:19px; }
.wallet:hover { border-color:var(--navy); }
.loading-offers { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,510px),1fr)); gap:20px; }
h2 { font-size:21px; }
</style>
