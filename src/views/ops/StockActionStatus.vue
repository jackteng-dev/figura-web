<script setup lang="ts">
import { tr } from '@/i18n'

defineProps<{ busy: boolean; frozen: boolean; error: string; notice: string; pending?: { label: string; requestId: string } }>()
defineEmits<{ reload: []; retry: [] }>()
</script>
<template>
 <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="notice" role="status" class="success">{{ notice }}</p><p v-if="busy" role="status">處理中…</p>
 <button :disabled="frozen" @click="$emit('reload')">{{ tr("重新載入") }}</button>
 <template v-if="pending"><p>未確認操作：{{ pending.label }} · {{ pending.requestId }}。表單與選取已鎖定；重整後請先核對紀錄。</p><button :disabled="busy" @click="$emit('retry')">重試原操作</button></template>
</template>
