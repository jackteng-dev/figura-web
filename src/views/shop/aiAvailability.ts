import { ref } from 'vue'

// Only feature availability is kept for the tab session; never questions, images, or AI text.
function flag(key: string) { try { return sessionStorage.getItem(key) === '1' } catch { return false } }
export const semanticDisabled = ref(flag('figura.ai.semantic-disabled'))
export const imageSearchDisabled = ref(flag('figura.ai.image-disabled'))
export function disableSemantic() { semanticDisabled.value = true; try { sessionStorage.setItem('figura.ai.semantic-disabled', '1') } catch { /* memory fallback */ } }
export function disableImageSearch() { imageSearchDisabled.value = true; try { sessionStorage.setItem('figura.ai.image-disabled', '1') } catch { /* memory fallback */ } }
