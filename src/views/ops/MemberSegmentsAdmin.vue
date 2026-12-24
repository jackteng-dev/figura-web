<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { tr } from '@/i18n'

import { onMounted, ref } from 'vue'
import { useUserInfoStore } from '@/stores/userInfo'
import { memberSegments, type Segment } from '@/api/loyalty'
import { loyaltyFailure } from '@/utils/loyalty'
import { money } from '@/api/catalog'
const user = useUserInfoStore(), has = (code: string) => user.permissions.some(p => (p.code || p.name) === code)
const rows = ref<Segment[]>([]), busy = ref(false), ready = ref(false), error = ref('')
async function load() { if (busy.value) return; busy.value = true; ready.value = false; error.value = ''; try { rows.value = await memberSegments(); ready.value = true } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false } }
onMounted(load)
</script>
<template><section class="card segments-admin"><div class="card-body"><nav :aria-label="tr('會員管理')"><router-link v-if="has('members.list')" to="/admin/members">{{ tr('會員列表') }}</router-link> <router-link v-if="has('tiers.list')" to="/admin/member-tiers">{{ tr('等級設定') }}</router-link></nav><h1>{{ tr('會員分群統計') }}</h1><p>{{ tr('依目前等級統計啟用會員；消費額為近 365 天淨消費。') }}</p><button :disabled="busy" @click="load">{{ tr("重新載入") }}</button><LoadingSkeleton v-if="busy" /><p v-if="error" role="alert" class="error">{{ error }}</p><div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('會員等級') }}</th><th>{{ tr('會員數') }}</th><th>{{ tr('淨消費合計') }}</th><th>{{ tr('點數餘額合計') }}</th><th>{{ tr('購物金餘額合計') }}</th></tr></thead><tbody><tr v-for="s in rows" :key="s.tierId || 'unranked'"><td>{{ s.tierName }}</td><td>{{ s.members }}</td><td>{{ money(s.spendTwd) }}</td><td>{{ s.pointsBalance }}</td><td>{{ money(s.creditBalance) }}</td></tr><tr v-if="!rows.length"><td colspan="5"><EmptyState compact>{{ tr('沒有分群資料。') }}</EmptyState></td></tr></tbody></table></div></div></section></template>
<style scoped>.segments-admin{min-width:0;overflow-wrap:anywhere}h1{font-size:26px;margin-top:20px}nav{display:flex;gap:16px;flex-wrap:wrap}.table-scroll{overflow-x:auto;margin-top:20px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;min-width:120px}button{font:inherit;padding:8px 12px;border:1px solid #cbd0dc;border-radius:6px}.error{color:#b42318}</style>
