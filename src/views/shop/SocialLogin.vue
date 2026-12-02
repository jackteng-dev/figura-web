<script setup lang="ts">
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { oidcProviders, startOidc } from '@/api/notify'
import { providerLabel, sanitizeReturnTo } from '@/utils/notify'
import { takeReturn, rememberReturn } from './guestCart'
const providers = ref<string[]>([]), pending = ref(false), error = ref('')
let returnTo: string | undefined
onMounted(async () => { try { providers.value = await oidcProviders() } catch { providers.value = [] } })
async function login(provider: string) {
  if (pending.value || !providers.value.includes(provider)) return
  pending.value = true; error.value = ''
  try {
    returnTo ??= sanitizeReturnTo(takeReturn())
    rememberReturn(returnTo)
    const result = await startOidc(provider, 'LOGIN', returnTo)
    window.location.assign(result.authorizationUrl)
  } catch { error.value = tr('第三方登入無法開始，請稍後重新操作。'); pending.value = false }
}
</script>
<template><div v-if="providers.length" class="social"><p>{{ tr("或使用第三方帳號登入") }}</p><div class="buttons"><button v-for="provider in providers" :key="provider" type="button" class="shop-button" :disabled="pending" @click="login(provider)">{{ tr('使用 {provider} 登入', {provider: providerLabel(provider)}) }}</button></div><p v-if="error" class="shop-error" role="alert">{{ tr(error) }}</p></div></template>
<style scoped>.social { margin-top: 24px; border-top: 1px solid #e3e5ec; padding-top: 12px; }.buttons { display: flex; flex-wrap: wrap; gap: 12px; }</style>
