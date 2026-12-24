<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { tr } from '@/i18n'
import { ref, watch } from 'vue'
import { staffIdentities } from '@/api/notifyAdmin'
import type { Identity } from '@/api/notify'
import { providerLabel } from '@/utils/notify'
import { loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from './useFinanceAction'
const props = defineProps<{ customerId: string }>()
const rows = ref<Identity[]>([])
const { busy, ready, error, has, load } = useFinanceAction(async () => {
  if (!has('identities.read')) throw new Error(tr('沒有查看綁定帳號的權限。'))
  const target = props.customerId
  const result = await staffIdentities(target)
  if (props.customerId === target) rows.value = result
})
watch(() => props.customerId, () => { rows.value = []; void load() }, { immediate: true })
</script>
<template><section v-if="has('identities.read')"><h2>{{ tr('第三方帳號綁定（唯讀）') }}</h2><p v-if="error" class="error" role="alert">{{ error }}</p><button type="button" :disabled="busy" @click="load">{{ tr('重新載入綁定資訊') }}</button><LoadingSkeleton v-if="busy" :rows="1" /><ul v-if="ready"><li v-for="identity in rows" :key="identity.provider">{{ providerLabel(identity.provider) }} · {{ loyaltyTime(identity.linked_at) }}</li></ul><EmptyState v-if="ready && !rows.length" compact>{{ tr('尚未綁定第三方帳號。') }}</EmptyState></section></template>
