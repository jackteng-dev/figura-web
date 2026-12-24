<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { translations, saveTranslation, type Translation } from '@/api/i18n'
import { translationCommands, translationSending, translationResults, resolvedTranslation } from '@/stores/i18nCommands'
import { useUserInfoStore } from '@/stores/userInfo'
import { getUserInfoService } from '@/api/user'
import { utf16Length } from '@/utils/i18n'
import { tr } from '@/i18n'
const props = defineProps<{kind: 'products' | 'masters'; targetId: string}>()
const user = useUserInfoStore(), lang = ref<'en' | 'ja'>('en')
const suffix = computed(() => props.kind === 'masters' ? '.masters' : '')
const canRead = computed(() => user.permissions.some(p => p.code === 'i18n.read' + suffix.value))
const canWrite = computed(() => user.permissions.some(p => p.code === 'i18n.write' + suffix.value))
const key = computed(() => `${user.info?.id}:${props.kind}:${props.targetId}:${lang.value}`)
const pending = computed(() => translationCommands.get(key.value))
const sending = computed(() => translationSending.has(key.value))
const rows = ref<Translation[]>([]), ready = ref(false), loading = ref(false), error = ref(''), message = ref('')
const title = ref(''), description = ref(''), specNote = ref(''), name = ref('')
let generation = 0
function restore() {
 const source = pending.value || rows.value.find(row => row.locale === lang.value)
 title.value = source?.title || ''; description.value = source?.description || ''; specNote.value = source?.specNote || ''; name.value = source?.name || ''
}
async function load() {
 const seq = ++generation; ready.value = false; loading.value = true; error.value = ''
 try { const value = await translations(props.kind, props.targetId); if (seq === generation) {rows.value = value; ready.value = true; restore()} }
 catch (e: any) { if (seq === generation) error.value = e.response?.data?.message || tr('資料暫時無法載入，請稍後重試。') }
 finally { if (seq === generation) loading.value = false }
}
watch(() => [props.kind, props.targetId, user.info?.id, canRead.value], () => { ++generation; rows.value = []; ready.value = false; if (canRead.value) void load() }, {immediate: true})
watch(lang, () => {error.value = ''; message.value = ''; restore()})
watch(() => translationResults.get(key.value), async result => {
 if (!result || !canRead.value) return
 const target = key.value
 await load()
 if (target !== key.value) return
 if (result.conflict) error.value = tr(ready.value ? '譯文版本衝突，已重新載入；請核對後重新編輯。' : '譯文版本衝突，重新載入失敗；請先重新載入再編輯。')
 else message.value = tr('譯文已保存。')
})
onBeforeUnmount(() => { ++generation })
async function save() {
 if (!user.info?.id || !canWrite.value || sending.value || (!ready.value && !pending.value)) return
 const actor = user.info.id, commandKey = key.value, target = props.targetId, kind = props.kind, language = lang.value
 if (!pending.value) {
  if (utf16Length(title.value) > 120 || utf16Length(description.value) > 8000 || utf16Length(specNote.value) > 2000 || utf16Length(name.value) > 100) return
  const base = {requestId: crypto.randomUUID(), expectedVersion: rows.value.find(row => row.locale === language)?.version ?? 0}
  translationCommands.set(commandKey, Object.freeze(kind === 'products' ? {...base, title: title.value, description: description.value, specNote: specNote.value} : {...base, name: name.value}))
 }
 const body = translationCommands.get(commandKey)!
 translationSending.add(commandKey); error.value = ''; message.value = ''
 try {
  // Verify the live session before replaying a retained employee's command.
  // A failed identity read cannot resolve an earlier unknown write.
  try {
   const identity = await getUserInfoService()
   if (identity.data.id !== actor) { if (commandKey === key.value) error.value = tr('登入員工已變更，請重新載入並核對原操作。'); return }
  } catch { if (commandKey === key.value) error.value = tr('無法確認登入員工；已保留原操作，請重新登入後核對。'); return }
  const result = await saveTranslation(kind, target, language, body)
  if (!result?.translation || result.translation.locale !== language || !Number.isInteger(result.translation.version) || typeof result.replayed !== 'boolean') throw new Error('Unrecognized translation acknowledgement')
  translationCommands.delete(commandKey)
  // Replayed results are historical snapshots. Always GET current state after ACK.
  resolvedTranslation(commandKey)
 } catch (e: any) {
  const status = e.response?.status
  if (status && status >= 400 && status < 500 && status !== 408) {
   translationCommands.delete(commandKey)
   if (commandKey === key.value) {
    if (status !== 409) error.value = e.response?.data?.message || tr('操作失敗，請稍後重試。')
   }
   if (status === 409) resolvedTranslation(commandKey, true)
  } else if (commandKey === key.value) error.value = tr('結果尚未確認。請重試同一操作，表單暫時凍結。')
 } finally { translationSending.delete(commandKey) }
}
</script>
<template>
 <section v-if="canRead" class="translation-panel">
  <h3>{{tr('人工譯文')}}</h3><p>{{tr('繁體中文為權威內容；留空欄位會退回繁體中文。')}}</p>
  <div class="tabs" role="tablist" :aria-label="tr('譯文語言')"><button v-for="code in (['en','ja'] as const)" :key="code" role="tab" :aria-selected="lang === code" @click="lang = code">{{code === 'en' ? 'English' : tr('日本語')}}</button></div>
  <p v-if="error" role="alert">{{error}}</p><p v-if="message" role="status">{{message}}</p><LoadingSkeleton v-if="loading" :rows="1" />
  <button type="button" :disabled="loading || sending" @click="load">{{tr('重新載入')}}</button>
  <form @submit.prevent="save">
   <fieldset :disabled="!canWrite || !ready || !!pending || sending">
    <template v-if="kind === 'products'">
     <label>{{tr('商品名稱')}}<input v-model="title" maxlength="120"></label><small>{{utf16Length(title)}} / 120 UTF-16</small>
     <label>{{tr('商品介紹')}}<textarea v-model="description" maxlength="8000" rows="6" /></label><small>{{utf16Length(description)}} / 8000 UTF-16</small>
     <label>{{tr('規格備註')}}<textarea v-model="specNote" maxlength="2000" rows="3" /></label><small>{{utf16Length(specNote)}} / 2000 UTF-16</small>
    </template>
    <template v-else><label>{{tr('名稱')}}<input v-model="name" maxlength="100"></label><small>{{utf16Length(name)}} / 100 UTF-16</small></template>
   </fieldset>
   <p v-if="pending" role="status">{{ tr("結果待核對，請使用原內容與操作編號重試。 {requestId}", { requestId: toDisplayString(pending.requestId) }) }}</p>
   <button v-if="canWrite" :disabled="sending || loading || (!ready && !pending)">{{tr(pending ? '重試同一操作' : '儲存譯文')}}</button>
  </form>
 </section>
</template>
<style scoped>.translation-panel{border-top:1px solid #ddd;margin-top:20px;padding-top:16px}.tabs{display:flex;gap:8px}button{margin:4px}label{display:block;margin-top:10px}input,textarea{display:block;width:100%;padding:8px;border:1px solid #aaa;border-radius:4px}fieldset{border:0;padding:0}small{color:#555}</style>
