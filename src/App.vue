<script setup>
import MaintenanceBanner from '@/components/MaintenanceBanner.vue'
import { pageLoading } from '@/utils/pageLoad'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
</script>

<template>
  <MaintenanceBanner />
  <LoadingSkeleton v-if="pageLoading" class="fg-page-loading" :rows="8" />
  <div style="display: contents" :inert="pageLoading">
    <router-view />
  </div>
</template>

<style scoped>
</style>
