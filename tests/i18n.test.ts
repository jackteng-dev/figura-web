import test from 'node:test'
import assert from 'node:assert/strict'
import { referencePrice, formatReference, parseRateJson, resolveLocale, navigationLang, shopLangQuery, needsTranslationNotice, utf16Length, prepareMessages } from '../src/utils/i18n.ts'

test('USD uses exact HALF_UP at both sides of a half boundary', () => {
  assert.equal(referencePrice('1.00499999', '1', 'USD'), '1.00')
  assert.equal(referencePrice('1.005', '1', 'USD'), '1.01')
  assert.equal(referencePrice('1.00500001', '1', 'USD'), '1.01')
  assert.equal(referencePrice('1', '8', 'USD'), '0.13')
  assert.equal(referencePrice('395', '32.00000000', 'USD'), '12.34')
  assert.equal(referencePrice(0, '32', 'USD'), '0.00')
})
test('large amounts and decimal rates never pass through binary rounding', () => {
  assert.equal(referencePrice('9007199254740993.005', '1.00000000', 'USD'), '9007199254740993.01')
  assert.equal(referencePrice('9999999999', '0.00000100', 'USD'), '9999999999000000.00')
  assert.equal(referencePrice('123456789', '32.12345600', 'USD'), '3843197.60')
  assert.throws(() => referencePrice(Number.MAX_SAFE_INTEGER + 1, '1', 'USD'), RangeError)
  assert.deepEqual(parseRateJson('{"twdPerUnit":9999999999.12345600,"previousTwdPerUnit":32.00000000,"note":"unchanged"}'), {
    twdPerUnit: '9999999999.12345600', previousTwdPerUnit: '32.00000000', note: 'unchanged'
  })
})
test('JPY rounds to whole yen with HALF_UP and groups without losing precision', () => {
  assert.equal(referencePrice('246.699999', '0.2', 'JPY'), '1233')
  assert.equal(referencePrice('246.7', '0.2', 'JPY'), '1234')
  assert.equal(referencePrice('246.700001', '0.2', 'JPY'), '1234')
  assert.equal(formatReference('1234', 'JPY', 'ja'), '¥1,234')
  assert.equal(formatReference('1234.50', 'USD', 'en'), 'US$1,234.50')
  assert.equal(formatReference('9007199254740993.01', 'USD', 'zh-Hant'), 'US$9,007,199,254,740,993.01')
  for (const rate of ['0', '-1', 'NaN', '']) assert.throws(() => referencePrice('10', rate, 'USD'), RangeError)
})
test('decimal exponent rates are exact, including signs, case and HALF_UP boundaries', () => {
  assert.equal(referencePrice(1, '3.2e1', 'USD'), '0.03')
  assert.equal(referencePrice(1, '1E-2', 'USD'), '100.00')
  for (const rate of ['3.200e+01', '32e0', '3200E-2', '0.032e3']) {
    assert.equal(referencePrice('395', rate, 'USD'), '12.34', rate)
  }
  assert.equal(referencePrice('0.0100499999', '1E-2', 'USD'), '1.00')
  assert.equal(referencePrice('0.01005', '1E-2', 'USD'), '1.01')
  assert.equal(referencePrice('246.7', '2e-1', 'JPY'), '1234')
  // The significant digits exceed binary floating point precision.
  assert.equal(referencePrice('9007199254740992.5', '9.007199254740993e15', 'JPY'), '1')
  assert.equal(referencePrice('9007199254740992', '1.8014398509481985e16', 'JPY'), '0')
  assert.equal(referencePrice('9007199254740992.5', '1.8014398509481985e16', 'JPY'), '1')
  assert.equal(referencePrice('1', '1e-30', 'USD'), '1000000000000000000000000000000.00')
  assert.equal(referencePrice('1000000000000000000000000000000', '1e30', 'USD'), '1.00')
  const parsed = parseRateJson('{"twdPerUnit":3.2e1,"previousTwdPerUnit":1E-2}') as {twdPerUnit: string; previousTwdPerUnit: string}
  assert.deepEqual(parsed, {twdPerUnit: '3.2e1', previousTwdPerUnit: '1E-2'})
  assert.equal(referencePrice(1, parsed.twdPerUnit, 'USD'), '0.03')
  assert.equal(referencePrice(1, parsed.previousTwdPerUnit, 'USD'), '100.00')
})
test('zero, negative and malformed exponent rates remain rejected', () => {
  for (const rate of ['0e1', '0.000E-2', '-1e2', '-0E1', 'NaN', 'Infinity', '', '1e', '1e+', '1e-', '1e1.2', '1e--2', '1e2e3', ' 1e2', '1e2 ', '1e2\n', '1e2\r\n', '+1e2', '.1e2', '1.e2', '0x10']) {
    assert.throws(() => referencePrice('10', rate, 'USD'), RangeError, rate)
  }
})
test('shop URL is authoritative; otherwise stored preference then zh-Hant', () => {
  assert.equal(resolveLocale('/shop/products/x', 'en', 'ja'), 'en')
  assert.equal(resolveLocale('/shop', 'ja', 'en'), 'ja')
  for (const invalid of ['EN', 'en-US', 'xx', '', null, ['en', 'ja']]) assert.equal(resolveLocale('/shop', invalid, 'ja'), 'zh-Hant')
  assert.equal(resolveLocale('/shop', undefined, 'ja'), 'ja')
  assert.equal(resolveLocale('/admin/products', 'en', 'ja'), 'ja')
  assert.equal(resolveLocale('/shopping', 'ja', undefined), 'zh-Hant')
  assert.equal(resolveLocale('/shop', undefined, 'invalid'), 'zh-Hant')
})
test('lang query survives shop navigation, respects explicit query and removes only lang for Chinese', () => {
  const query = {q: 'figure', page: '2'}
  assert.deepEqual(shopLangQuery(query, 'en'), {...query, lang: 'en'})
  assert.deepEqual(shopLangQuery({...query, lang: 'ja'}, 'zh-Hant'), query)
  assert.deepEqual(navigationLang('/shop/cart', query, '/shop/products', {lang: 'ja'}), {...query, lang: 'ja'})
  assert.equal(navigationLang('/shop/products', query, '/shop/products', {lang: 'ja'}, 'zh-Hant'), query)
  assert.deepEqual(navigationLang('/shop/cart', query, '/shop/products', {lang: 'ja'}, 'ja'), {...query, lang: 'ja'})
  assert.deepEqual(navigationLang('/shop/cart', {lang: 'en'}, '/shop', {lang: 'ja'}), {lang: 'en'})
  assert.deepEqual(navigationLang('/shop', {lang: ''}, '/shop', {lang: 'ja'}), {lang: ''})
  assert.equal(navigationLang('/admin', query, '/shop', {lang: 'ja'}), query)
  assert.equal(navigationLang('/shop', query, '/admin', {lang: 'ja'}), query)
  assert.deepEqual(query, {q: 'figure', page: '2'})
})
test('fallback notice checks only displayed non-empty translatable fields', () => {
  const content = {contentLocale: 'zh-Hant', translatedFields: ['title']}
  assert.equal(needsTranslationNotice('en', content, {title: 'English title'}), false)
  assert.equal(needsTranslationNotice('en', content, {title: 'English title', description: '繁中介紹'}), true)
  assert.equal(needsTranslationNotice('ja', {}, {title: '繁中'}), true) // public flag off
  assert.equal(needsTranslationNotice('ja', content, {title: 'Title', work: null, specNote: '  '}), false)
  assert.equal(needsTranslationNotice('en', {translatedFields: ['name']}, {name: 'Brand'}), false)
  assert.equal(needsTranslationNotice('zh-Hant', {}, {title: '繁中'}), false)
})
test('counters match Java UTF-16 lengths, including surrogate pairs', () => {
  assert.equal(utf16Length('繁體中文'), 4)
  assert.equal(utf16Length('😀'), 2)
  assert.equal(utf16Length('e\u0301'), 2)
  assert.equal(utf16Length('😀'.repeat(60)), 120)
  assert.equal(utf16Length('😀'.repeat(60) + 'a'), 121)
})

test('runtime messages interpolate named values and preserve literal text', () => {
  const messages = prepareMessages({literal: 'name@example.com <b>{title}</b> {missing} {0}'})
  assert.equal(messages.literal!({named: name => name === 'title' ? '<script>"日本語"</script>' : undefined}),
    'name@example.com <b><script>"日本語"</script></b>  {0}')
})
