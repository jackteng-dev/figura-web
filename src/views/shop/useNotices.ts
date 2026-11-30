// 頁首未讀通知數：登入時讀一次，通知頁操作後更新
import { ref } from 'vue'
import { notificationUnread } from '@/api/notify'
export const unreadCount = ref<number | null>(null)
let generation = 0
export function clearUnread() { generation++; unreadCount.value = null }
/** Confirmed count from a read/inbox response: invalidates any older in-flight refresh. */
export function setUnread(value: number) { generation++; unreadCount.value = value }
export async function refreshUnread() {
  const token = ++generation
  try { const result = await notificationUnread(); if (token === generation) unreadCount.value = result.unread } catch { if (token === generation) unreadCount.value = null }
}
