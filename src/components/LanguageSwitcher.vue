<script setup lang="ts">
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { locale, setLocale, tr } from '@/i18n'
import { isLocale, isShopPath, shopLangQuery } from '@/utils/i18n'
const route = useRoute(), router = useRouter()
function change(event: Event) {
 const value = (event.target as HTMLSelectElement).value
 if (!isLocale(value)) return
 setLocale(value, true)
 if (isShopPath(route.path)) void router.replace({ path: route.path, query: shopLangQuery(route.query, value) as LocationQueryRaw, hash: route.hash })
}
</script>
<template><select :value="locale" :aria-label="tr('語言')" class="language-switcher" @change="change"><option value="zh-Hant">{{ tr('繁體中文') }}</option><option value="en">English</option><option value="ja">{{ tr('日本語') }}</option></select></template>
<style scoped>.language-switcher{width:auto!important;max-width:150px;font:inherit;padding:6px!important;min-height:36px!important;border:1px solid #d5d8e1;border-radius:8px;background:white;color:#15161a}</style>
