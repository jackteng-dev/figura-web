import { test } from 'node:test'
import assert from 'node:assert/strict'
import { invoiceDraft, taxIdValid, carrierValid, carrierHints, profileError, CSV_HEADER, CSV_LIMIT, csvTextError, readStatementFile, financeStatus, financePeriod } from '../src/utils/finance.ts'
import type { InvoiceProfileWrite } from '../src/api/finance.ts'

test('統編提示使用伺服器擴充檢查碼及第七碼為 7 特例', () => {
 assert.equal(taxIdValid('24536806'), true)
 assert.equal(taxIdValid('04595257'), true)
 assert.equal(taxIdValid('00000005'), true) // expanded: sum divisible by 5, not 10
 assert.equal(taxIdValid('00000079'), true) // seventh digit 7: sum + 1 divisible by 5
 for (const invalid of ['', '1234567', '123456789', '24536807', '２４５３６８０６', ' 24536806', 'abcdefgh']) assert.equal(taxIdValid(invalid), false, invalid)
})
test('手機、自然人、會員與無載具格式提示對齊伺服器', () => {
 assert.equal(carrierValid('NONE', null), true)
 assert.equal(carrierValid('NONE', 'ABC'), false)
 for (const id of ['/ABC1234', '/A+-.123']) assert.equal(carrierValid('MOBILE', id), true)
 for (const id of ['/abc1234', 'ABC1234', '/ABC12345', '/ABC_123', '/ABC 123']) assert.equal(carrierValid('MOBILE', id), false)
 assert.equal(carrierValid('CITIZEN', 'AB12345678901234'), true)
 assert.equal(carrierValid('CITIZEN', 'Ab12345678901234'), false)
 assert.equal(carrierValid('CITIZEN', 'AB1234567890123'), false)
 assert.equal(carrierValid('MEMBER', 'my-member_1', 'my-member_1'), true)
 assert.equal(carrierValid('MEMBER', 'another', 'my-member_1'), false)
 assert.equal(carrierValid('MEMBER', 'a'.repeat(65)), false)
 assert.equal(carrierValid('UNKNOWN', 'a'), false)
 assert.match(carrierHints.MEMBER, /本人/)
 assert.match(carrierHints.CITIZEN, /14/)
})
test('公司、捐贈與個人設定互斥，會員載具只接受本人', () => {
 const p: InvoiceProfileWrite = { expectedVersion: 0, type: 'PERSONAL', carrierType: 'NONE', carrierId: null, taxId: null, companyName: null, donationCode: null }
 assert.equal(profileError(p, 'owner'), '')
 assert.notEqual(profileError({ ...p, taxId: '24536806' }, 'owner'), '')
 assert.equal(profileError({ ...p, type: 'COMPANY', taxId: '24536806', companyName: '公司' }, 'owner'), '')
 assert.notEqual(profileError({ ...p, type: 'COMPANY', taxId: '24536806', companyName: ' ' }, 'owner'), '')
 assert.notEqual(profileError({ ...p, type: 'COMPANY', taxId: '24536806', companyName: '公司', carrierType: 'MOBILE', carrierId: '/ABC1234' }, 'owner'), '')
 assert.equal(profileError({ ...p, type: 'DONATION', donationCode: '1234567' }, 'owner'), '')
 for (const code of ['12', '12345678', 'ABC', '１２３']) assert.notEqual(profileError({ ...p, type: 'DONATION', donationCode: code }, 'owner'), '')
 assert.notEqual(profileError({ ...p, carrierType: 'MEMBER', carrierId: 'other' }, 'owner'), '')
})
const csv = CSV_HEADER + '\nTX123,100,3,2026-11-01T12:00:00+08:00\n'
test('CSV 在讀檔前檢查副檔名、大小，拒絕無效 UTF-8 與 BOM', async () => {
 let reads = 0
 const arrayBuffer = async () => { reads++; return new TextEncoder().encode(csv).buffer as ArrayBuffer }
 await assert.rejects(readStatementFile({ name: 'statement.html', size: 100, arrayBuffer }), /csv/)
 await assert.rejects(readStatementFile({ name: 'statement.csv', size: CSV_LIMIT + 1, arrayBuffer }), /1 MB/)
 await assert.rejects(readStatementFile({ name: 'statement.csv', size: 0, arrayBuffer }), /1 byte/)
 assert.equal(reads, 0)
 assert.equal(await readStatementFile({ name: 'STATEMENT.CSV', size: 100, arrayBuffer }), csv)
 await assert.rejects(readStatementFile({ name: 'bad.csv', size: 2, arrayBuffer: async () => new Uint8Array([0xff, 0xfe]).buffer }), TypeError)
 await assert.rejects(readStatementFile({ name: 'bom.csv', size: 100, arrayBuffer: async () => new TextEncoder().encode('\ufeff' + csv).buffer as ArrayBuffer }), /首列/)
 await assert.rejects(readStatementFile({ name: 'failed.csv', size: 100, arrayBuffer: async () => { throw new Error('讀檔失敗') } }), /讀檔失敗/)
})
test('CSV 文字也核對 UTF-8 byte 上限、欄名與筆數', () => {
 assert.equal(csvTextError(csv), '')
 assert.equal(csvTextError(CSV_HEADER + '\r\n'), '')
 assert.notEqual(csvTextError('transaction_id,fee_twd,amount_twd,settled_at\n'), '')
 assert.match(csvTextError(CSV_HEADER + '\n' + '列'.repeat(350000)), /1 MB/)
 assert.equal(csvTextError(CSV_HEADER + '\n' + 'x\n'.repeat(5000)), '')
 assert.match(csvTextError(CSV_HEADER + '\n' + 'x\n'.repeat(5001)), /5,000/)
})
test('財務／出貨狀態使用繁體中文，未知值保留以便核對', () => {
 const expected = { DRAFT: '草稿', CLOSED: '已結案', MATCHED: '金額相符', AMOUNT_MISMATCH: '金額不符', MISSING_IN_STATEMENT: '對帳單缺漏', MISSING_IN_SYSTEM: '系統缺漏', OPEN: '待處理', RESOLVED: '已處理', ISSUED: '已開立', VOIDED: '已作廢', PICKING: '揀貨中', SHIPPED: '已出貨（模擬）', CANCELLED: '已取消', DAMAGED: '毀損', LOST: '遺失', RETURNED: '退回', ADDRESS: '地址問題', OTHER: '其他' }
 for (const [key, value] of Object.entries(expected)) assert.equal(financeStatus(key), value)
 assert.equal(financeStatus('FUTURE'), 'FUTURE')
})
test('財務期間明確指定台北時區、起含迄不含及 366 天上限', () => {
 assert.deepEqual(financePeriod('2026-11-01T00:00', '2026-12-01T00:00'), { from: '2026-11-01T00:00:00+08:00', to: '2026-12-01T00:00:00+08:00' })
 assert.throws(() => financePeriod('2026-12-01T00:00', '2026-11-01T00:00'))
 assert.throws(() => financePeriod('', '2026-11-01T00:00'))
 assert.throws(() => financePeriod('2025-01-01T00:00', '2026-12-01T00:00'))
})

test('結帳只帶入所選發票類型的資料，預設版本保留供更新核對',()=>{
 const defaults=invoiceDraft()
 assert.equal(defaults.type,'PERSONAL')
 assert.equal(defaults.carrierType,'NONE')
 assert.equal(profileError(defaults,'me'),'')
 const p=invoiceDraft({mock:true,label:'',version:8,type:'DONATION',carrierType:'NONE',donationCode:'0123',companyName:'舊資料',taxId:'24536806',carrierId:'/ABC1234'})
 assert.deepEqual(p,{...defaults,expectedVersion:8,type:'DONATION',donationCode:'0123'})
 assert.equal(profileError(p,'me'),'')
 assert.ok(profileError({...defaults,carrierType:'MEMBER',carrierId:'other'},'me'))
})
