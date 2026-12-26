import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { CustomerView } from '@/api/customer'
export const useCustomerStore = defineStore('customer', () => {
  const profile = ref<CustomerView | null>(null)
  const sessionChecked = ref(false)
  const sessionError = ref(false)
  return { profile, sessionChecked, sessionError, clear: () => {
    sessionError.value = false
    sessionChecked.value = true
    profile.value = null
  } }
})
