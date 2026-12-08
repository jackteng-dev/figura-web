import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import ts from 'typescript'
import { parse as parseSfc } from '@vue/compiler-sfc'
import { parse as parseTemplate } from '@vue/compiler-dom'
import { computed } from 'vue'
import { createI18n } from 'vue-i18n'
import zh from '../src/i18n/zh-Hant.ts'
import en from '../src/i18n/en.ts'
import ja from '../src/i18n/ja.ts'
import { setTranslator, tr, uiLocale } from '../src/i18n/text.ts'
import { translatedParts } from '../src/i18n/parts.ts'
import { prepareMessages } from '../src/utils/i18n.ts'
import { AI_DISCLAIMER, AI_IMAGE_NOTE } from '../src/utils/ai.ts'
import { CSV_HEADER, csvTextError } from '../src/utils/finance.ts'
import { reportValue } from '../src/utils/imports.ts'

const catalog = { 'zh-Hant': zh, en, ja } as Record<string, Record<string, string>>
const keys: Record<string, string> = JSON.parse(readFileSync(new URL('../src/i18n/messages.ts', import.meta.url), 'utf8').split('messageKeys: Record<string, string> = ')[1]!)
const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()

test('all UI catalogs have identical IDs, Chinese sources and named parameters', () => {
  const ids = Object.values(keys).sort()
  assert.equal(new Set(ids).size, ids.length, 'Each source has its own stable ID')
  for (const [language, messages] of Object.entries(catalog)) {
    assert.deepEqual(Object.keys(messages).sort(), ids, language)
    for (const [source, id] of Object.entries(keys)) {
      assert.ok(messages[id]?.length, language + ': ' + id)
      assert.deepEqual(placeholders(messages[id]!), placeholders(source), language + ': ' + id)
      if (language === 'zh-Hant') assert.equal(messages[id], source, id)
    }
  }
})

test('runtime switching translates complete messages, UI helpers and AI fallback notes', () => {
  const i18n = createI18n({ legacy: false, locale: 'zh-Hant', fallbackLocale: 'zh-Hant',
    messages: Object.fromEntries(Object.entries(catalog).map(([code, messages]) => [code, prepareMessages(messages)])) })
  setTranslator((source, params) => {
    const id = Object.prototype.hasOwnProperty.call(keys, source) ? keys[source] : undefined
    return id ? i18n.global.t(id, params) : source
  }, () => i18n.global.locale.value === 'zh-Hant' ? 'zh-TW' : i18n.global.locale.value)
  try {
    const source = '取消收藏 {title}', title = '商品 <script>{name}</script>'
    const label = computed(() => tr(source, { title }))
    const aiNote = computed(() => tr(AI_DISCLAIMER))
    assert.equal(label.value, '取消收藏 ' + title)
    for (const code of ['en', 'ja', 'zh-Hant']) {
      i18n.global.locale.value = code
      assert.equal(label.value, catalog[code]![keys[source]!]!.replace('{title}', title))
      assert.equal(aiNote.value, catalog[code]![keys[AI_DISCLAIMER]!]!)
      assert.equal(tr(AI_IMAGE_NOTE), catalog[code]![keys[AI_IMAGE_NOTE]!]!)
      assert.equal(reportValue('ORDER_REFUND'), catalog[code]![keys['訂單退款']!]!)
      assert.equal(reportValue('使用者輸入'), '使用者輸入')
      assert.equal(CSV_HEADER, 'transaction_id,amount_twd,fee_twd,settled_at')
      assert.equal(csvTextError(CSV_HEADER + '\n'), '')
      assert.ok(csvTextError('invalid header').includes(CSV_HEADER))
      assert.equal(tr('toString'), 'toString', 'Prototype names are not catalog messages')
    }
    assert.equal(uiLocale(), 'zh-TW')
  } finally {
    setTranslator(undefined)
  }
  assert.equal(tr('金額 {amount}', { amount: 0 }), '金額 0')
})

test('translated rich text reorders named slots and preserves parameter text without HTML', () => {
  const params = { title: '<script>“quoted”</script> \uFFFCslot:link\uFFFC' }
  const translate = (_source: string, values: Record<string, string | number>) => String(values.link) + ' → ' + values.title
  assert.deepEqual(translatedParts(translate, 'unused', params, ['link']), [
    { slot: 'link' }, { text: ' → ' + params.title },
  ])
  assert.deepEqual(params, { title: '<script>“quoted”</script> \uFFFCslot:link\uFFFC' })
  assert.deepEqual(translatedParts((_s, p) => p.title as string, 'unused', params), [{ text: params.title }])
})



test('Vue UI has no raw Chinese text or attributes and literal tr calls have catalog entries', () => {
  const root = new URL('../src/', import.meta.url), failures: string[] = []
  const cjk = /[぀-ヿ㐀-鿿]/
  const checkScript = (code: string, file: string) => {
    const ast = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText(ast) === 'tr') {
        const first = node.arguments[0]
        if (first && ts.isStringLiteral(first) && cjk.test(first.text) && !keys[first.text]) failures.push(file + ': missing ' + first.text)
      }
      ts.forEachChild(node, visit)
    }
    visit(ast)
  }
  for (const relative of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    const name = relative.replaceAll(String.fromCharCode(92), '/')
    if (!/\.(vue|ts)$/.test(name) || /^(assets|brand|i18n)\//.test(name)) continue
    const file = new URL(name, root), source = readFileSync(file, 'utf8')
    if (name.endsWith('.ts')) { checkScript(source, name); continue }
    const { descriptor } = parseSfc(source)
    for (const script of [descriptor.script, descriptor.scriptSetup]) if (script) checkScript(script.content, name)
    if (!descriptor.template) continue
    const visit = (node: any) => {
      if (node.type === 2 && cjk.test(node.content)) failures.push(name + ': raw ' + node.content)
      if (node.type === 5) checkScript(node.content.content, name)
      for (const prop of node.props || []) {
        if (prop.type === 6 && prop.value && cjk.test(prop.value.content)) failures.push(name + ': raw attribute ' + prop.name)
        if (prop.type === 7 && prop.exp) checkScript(prop.exp.content, name)
      }
      for (const child of node.children || []) visit(child)
    }
    visit(parseTemplate(descriptor.template.content))
  }
  assert.deepEqual(failures, [])
})
