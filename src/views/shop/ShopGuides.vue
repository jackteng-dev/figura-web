<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { locale, tr } from '@/i18n'
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { guide, guides, type Guide } from '@/api/guides'
const route = useRoute()
const list = ref<Guide[]>([]), current = ref<Guide>(), error = ref(''), notFound = ref(false), loading = ref(false)
watch(() => route.params.slug, async slug => {
  loading.value = true; error.value = ''; notFound.value = false; current.value = undefined
  try {
    if (typeof slug === 'string' && slug) current.value = await guide(slug)
    else list.value = await guides()
  } catch (e: any) { if (e?.status === 404) notFound.value = true; else error.value = e?.message || tr('指南暫時無法載入') }
  finally { loading.value = false }
}, { immediate: true })
</script>
<template>
  <section class="shop-panel guide">
    <p v-if="locale !== 'zh-Hant'" role="note">{{tr('本頁僅提供繁體中文版本，以中文為準')}}</p>
    <nav class="crumbs" :aria-label="tr('麵包屑')"><router-link to="/shop">{{ tr('首頁') }}</router-link> › <router-link v-if="current || notFound" to="/shop/guides">{{ tr('購物指南') }}</router-link><span v-else>{{ tr('購物指南') }}</span><template v-if="current"> › {{ current.title }}</template></nav>
    <LoadingSkeleton v-if="loading" />
    <p v-else-if="error" class="shop-error" role="alert">{{ error }}</p>
    <template v-else-if="notFound"><h1>{{ tr('找不到這篇指南') }}</h1><p><router-link to="/shop/guides">{{ tr('看看所有購物指南 →') }}</router-link></p></template>
    <article v-else-if="current">
      <h1>{{ current.title }}</h1>
      <p class="lead">{{ current.description }}</p>
      <template v-for="s in current.sections" :key="s.heading">
        <h2>{{ s.heading }}</h2>
        <p v-for="(p, i) in s.paragraphs" :key="i">{{ p }}</p>
      </template>
      <template v-if="current.faqs.length">
        <h2>{{ tr('常見問題') }}</h2>
        <details v-for="f in current.faqs" :key="f.question" open><summary>{{ f.question }}</summary><p>{{ f.answer }}</p></details>
      </template>
      <p class="muted">{{ tr('最後更新：{updated}', { updated: toDisplayString(current.updated) }) }}</p>
    </article>
    <template v-else>
      <h1>{{ tr('購物指南與知識') }}</h1>
      <ul class="guide-list"><li v-for="g in list" :key="g.slug"><router-link :to="'/shop/guides/' + g.slug">{{ g.title }}</router-link><span>{{ g.description }}</span></li></ul>
    </template>
  </section>
</template>
<style scoped>
.guide { max-width: 820px; }
.crumbs { font-size: 13px; color: #4b5060; margin-bottom: 8px; }
.lead { font-size: 16px; color: #2b2e38; }
.guide h2 { font-size: 20px; margin: 24px 0 8px; }
.guide p { line-height: 1.8; }
details { border: 1px solid #e3e5ec; border-radius: 10px; padding: 10px 14px; margin: 8px 0; background: #fff; }
summary { font-weight: 700; cursor: pointer; }
.muted { color: #6b7080; font-size: 13px; margin-top: 24px; }
.guide-list { list-style: none; padding: 0; display: grid; gap: 12px; }
.guide-list li { display: flex; flex-direction: column; gap: 4px; background: #fff; border: 1px solid #e3e5ec; border-radius: 12px; padding: 14px; }
.guide-list a { font-weight: 700; font-size: 16px; }
.guide-list span { font-size: 14px; color: #4b5060; }
</style>
