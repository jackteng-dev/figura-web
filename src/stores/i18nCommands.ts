import { reactive } from 'vue'
import type { TranslationWrite, RateWrite } from '@/api/i18n'
// Pending commands survive keyed product/master panels and route changes, never disk storage.
// Actor is part of the key: another signed-in employee cannot replay this employee's command.
export const translationCommands = reactive(new Map<string, Readonly<TranslationWrite>>())
export const translationSending = reactive(new Set<string>())
// A panel may have been replaced while a request was in flight. Notify the currently
// mounted panel to GET current versions, rather than applying a historical replay.
export const translationResults = reactive(new Map<string, { revision: number; conflict: boolean }>())
export function resolvedTranslation(key: string, conflict = false) {
 translationResults.set(key, {revision: (translationResults.get(key)?.revision ?? 0) + 1, conflict})
}
export const rateCommands = reactive(new Map<number, Readonly<RateWrite>>())
export const rateSending = reactive(new Set<number>())
export const rateResults = reactive(new Map<number, number>())
export function resolvedRate(actor: number) {
 rateResults.set(actor, (rateResults.get(actor) ?? 0) + 1)
}
