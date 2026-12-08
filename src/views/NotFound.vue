<script setup lang="ts">
import { tr } from '@/i18n'
import { useRoute } from 'vue-router'
const route = useRoute()
</script>
<template>
    <div>
        <h1>{{ tr('找不到這個頁面 😢') }}</h1>
        <router-link :to="route.path.startsWith('/shop') ? '/shop' : '/'">{{ tr('返回首頁') }}</router-link>
    </div>
</template>