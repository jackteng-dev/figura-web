<script setup lang="ts">
import { useCustomerStore } from '@/stores/customer'
import NotificationFeed from './NotificationFeed.vue'
const customer = useCustomerStore()
</script>

<template>
  <NotificationFeed v-if="customer.profile" :key="customer.profile.id" />
</template>
