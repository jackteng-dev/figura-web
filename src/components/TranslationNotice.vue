<script setup lang="ts">
import { computed } from 'vue'
import { needsTranslationNotice, type LocalizedContent } from '@/utils/i18n'
import { locale, tr } from '@/i18n'
const props = defineProps<{ content: LocalizedContent; fields: Record<string, unknown> }>()
const visible = computed(() => needsTranslationNotice(locale.value, props.content, props.fields))
</script>
<template><span v-if="visible" class="translation-notice" role="note">{{tr('此內容尚未提供{language}版本，以下為繁體中文', {language: locale === 'ja' ? tr('日文') : tr('英文')})}}</span></template>
<style scoped>.translation-notice{display:block;font-size:12px;font-weight:400;color:#785c19;background:#fffbeb;padding:4px 8px;border-radius:4px;white-space:normal}</style>
