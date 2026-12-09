import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import en from '../src/i18n/en.ts'
import ja from '../src/i18n/ja.ts'
import { setTranslator } from '../src/i18n/text.ts'
import { tabTitle } from '../src/seo/tabTitle.ts'

const keys: Record<string, string> = JSON.parse(readFileSync(new URL('../src/i18n/messages.ts', import.meta.url), 'utf8').split('messageKeys: Record<string, string> = ')[1]!)

test('tab titles translate fixed segments outside zh-Hant but never product content', () => {
  for (const [lang, messages, all, home] of [['en', en, 'All products', 'Figures & Collectibles'], ['ja', ja, 'すべての商品', 'フィギュア・コレクション']] as const) {
    setTranslator(source => keys[source] ? (messages as Record<string, string>)[keys[source]!]! : source, () => lang)
    try {
      assert.equal(tabTitle({ title: '所有商品｜Figura', htmlLang: lang, ogType: 'website' }), `${all}｜Figura`)
      assert.equal(tabTitle({ title: 'Figura｜公仔與收藏品', htmlLang: lang, ogType: 'website' }), `Figura｜${home}`)
      // Product names are content: a name that happens to equal a UI string must stay as the server sent it.
      assert.equal(tabTitle({ title: '所有商品｜ELPSY｜Figura', htmlLang: lang, ogType: 'product' }), '所有商品｜ELPSY｜Figura')
      assert.equal(tabTitle({ title: '所有商品｜Figura', htmlLang: 'zh-Hant', ogType: 'website' }), '所有商品｜Figura')
    } finally { setTranslator(undefined) }
  }
})
