<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { tr } from '@/i18n'
import { translatedParts } from '@/i18n/parts'

const props = defineProps<{ source: string; params?: Record<string, string | number> }>()
const slots = useSlots()
const parts = computed(() => translatedParts(tr, props.source, props.params, Object.keys(slots)))
</script>

<template><template v-for="(part, index) in parts" :key="index"><slot v-if="part.slot" :name="part.slot" /><template v-else>{{ part.text }}</template></template></template>
