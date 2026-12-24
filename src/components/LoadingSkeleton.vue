<script setup lang="ts">
import { tr } from '@/i18n/text'

withDefaults(defineProps<{ rows?: number; inline?: boolean; cards?: boolean }>(), { rows: 2 })
</script>

<template>
  <span class="fg-skeleton" :class="{ 'is-inline': inline, 'is-cards': cards }"
    role="status" aria-busy="true" :aria-label="tr('載入中…')">
    <span v-for="n in inline ? 1 : rows" :key="n" class="fg-placeholder" aria-hidden="true"><span></span></span>
  </span>
</template>
