<script setup lang="ts">
// Landing page for https://<host>/app/oidc/<provider>/callback when the Figura app did not open it
// (App Links not verified, app not installed, or a desktop browser). It never reads or forwards the
// authorization code: the code is bound to the app's PKCE verifier and is useless here.
import { onMounted } from 'vue'
import { tr } from '@/i18n'
onMounted(() => { try { history.replaceState(null, '', location.pathname) } catch { /* keep the page usable */ } })
</script>
<template>
  <main class="app-link-fallback">
    <h1>{{ tr('請在 Figura App 中完成登入') }}</h1>
    <p>{{ tr('這個連結是給 Figura App 使用的。如果你在手機上已安裝 App，請用 App 開啟；在電腦或未安裝 App 時，請改用網站登入。') }}</p>
    <RouterLink to="/shop/login">{{ tr('前往網站登入') }}</RouterLink>
  </main>
</template>
<style scoped>
.app-link-fallback { max-width: 560px; margin: 64px auto; padding: 0 16px; line-height: 1.7; }
.app-link-fallback h1 { font-size: 1.4rem; margin-bottom: 12px; }
</style>
