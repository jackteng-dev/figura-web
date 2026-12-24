<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import TranslatedText from '@/components/TranslatedText.vue'
import { toDisplayString } from 'vue'
import { uiLocale,  locale, tr } from '@/i18n'
// 政策與說明（Commerce V2 Phase 6）：只顯示已審核發布的內容；未發布顯示「條款審核中」，不顯示草稿或推測內容。
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PolicyAssistant from './PolicyAssistant.vue'
import { sitePage, sitePages, type PublicPage } from '@/api/support'
const route = useRoute()
const list = ref<PublicPage[]>([]), current = ref<PublicPage>(), error = ref(''), notFound = ref(false), loading = ref(false)
watch(() => route.params.slug, async slug => {
  loading.value = true; error.value = ''; notFound.value = false; current.value = undefined
  try { if (typeof slug === 'string' && slug) current.value = await sitePage(slug); else list.value = await sitePages() }
  catch (e: any) { if (e?.status === 404) notFound.value = true; else error.value = e?.message || tr('頁面暫時無法載入') }
  finally { loading.value = false }
}, { immediate: true })
const date = (v: string | null) => v ? new Date(v).toLocaleDateString(uiLocale()) : ''
</script>
<template>
  <section class="shop-panel policy">
    <p v-if="locale !== 'zh-Hant'" role="note">{{tr('本頁僅提供繁體中文版本，以中文為準')}}</p>
    <nav class="crumbs" :aria-label="tr('麵包屑')"><router-link to="/shop">{{ tr('首頁') }}</router-link> › <router-link v-if="current || notFound" to="/shop/pages">{{ tr('政策與說明') }}</router-link><span v-else>{{ tr('政策與說明') }}</span><template v-if="current"> › {{ current.title }}</template></nav>
    <LoadingSkeleton v-if="loading" />
    <p v-else-if="error" class="shop-error" role="alert">{{ error }}</p>
    <template v-else-if="notFound"><h1>{{ tr('找不到頁面') }}</h1><p><router-link to="/shop/pages">{{ tr('看看所有政策與說明 →') }}</router-link></p></template>
    <article v-else-if="current">
      <h1>{{ current.title }}</h1>
      <template v-if="current.published">
        <div class="body">{{ current.body }}</div>
        <p class="muted">{{ tr('最後更新：{publishedAt}（第 {revision} 版）', { publishedAt: toDisplayString(date(current.publishedAt)), revision: toDisplayString(current.revision) }) }}</p>
      </template>
      <p v-else class="pending" role="status"><TranslatedText :source="'條款審核中。正式內容經審核後會公布在這裡；在此之前請以訂單頁顯示的資訊為準，或到 {support} 詢問。'"><template #support><router-link to="/shop/support">{{ tr('客服中心') }}</router-link></template></TranslatedText></p>
    </article>
    <template v-else>
      <h1>{{ tr('政策與說明') }}</h1>
      <ul class="page-list"><li v-for="p in list" :key="p.slug"><router-link :to="'/shop/pages/' + p.slug">{{ p.title }}</router-link><span v-if="!p.published" class="tag">{{ tr('審核中') }}</span></li></ul>
      <p class="muted"><TranslatedText :source="'購物流程、預購規則與材質知識請看 {guide}。'"><template #guide><router-link to="/shop/guides">{{ tr('購物指南') }}</router-link></template></TranslatedText></p>
    </template>
    <PolicyAssistant v-if="!loading && !error && !notFound && (current ? current.published : list.some(p => p.published))" />
  </section>
</template>
<style scoped>
.policy { max-width: 820px; }
.crumbs { font-size: 13px; color: #4b5060; margin-bottom: 8px; }
.body { white-space: pre-wrap; line-height: 1.9; }
.muted { color: #6b7080; font-size: 13px; margin-top: 20px; }
.pending { background: #fef3c7; color: #78350f; border-radius: 10px; padding: 12px 14px; }
.page-list { list-style: none; padding: 0; display: grid; gap: 8px; }
.page-list li { background: #fff; border: 1px solid #e3e5ec; border-radius: 10px; padding: 12px 14px; display: flex; gap: 8px; align-items: center; }
.page-list a { font-weight: 700; }
.tag { font-size: 12px; background: #eceef4; border-radius: 999px; padding: 2px 8px; color: #4b5060; }
</style>
