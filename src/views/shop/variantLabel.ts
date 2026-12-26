import { tr } from '@/i18n'

// Only adjust the storefront caption. Preserve SKU IDs and order snapshots.
export const variantLabel = (label: string) => label === '標準展示款' ? tr('標準版') : label
