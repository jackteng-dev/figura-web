<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

defineProps<{ busy: boolean; frozen: boolean; error: string; notice: string; pending?: { label: string; requestId: string } }>()
defineEmits<{ reload: []; retry: [] }>()
</script>
<template>
 <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="notice" role="status" class="success">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p>
 <button :disabled="frozen" @click="$emit('reload')">{{ tr("重新載入") }}</button>
 <template v-if="pending"><p>{{ tr('未確認操作：{value} · {requestId}。表單與選取已鎖定；重整後請先核對紀錄。', { value: toDisplayString(tr(pending.label)), requestId: toDisplayString(pending.requestId) }) }}</p><button :disabled="busy" @click="$emit('retry')">{{ tr('重試原操作') }}</button></template>
</template>
