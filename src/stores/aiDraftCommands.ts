import { createAiDraftCommandStore } from '@/utils/ai'

// Deliberately outside the panel lifecycle; never persisted to browser storage.
export const aiDraftCommands = createAiDraftCommandStore()
