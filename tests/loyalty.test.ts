import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampRedemption, tierProgress, ledgerKindLabel, tierReasonLabel, accountLabel, adjustmentError, tierWriteError, loyaltyAdminPath, loyaltyTime } from '../src/utils/loyalty.ts'
import { checkoutQuery, validatePromotion, cleanPromotionWrite } from '../src/utils/promotions.ts'
import type { PromotionWrite } from '../src/api/promotions.ts'
import type { TierWrite } from '../src/api/loyalty.ts'

test('折抵輸入只限制請求範圍，不推導可折金額', () => {
 assert.equal(clampRedemption('12.9', 100), 12)
 assert.equal(clampRedemption(500, 100), 100)
 assert.equal(clampRedemption(-1, 100), 0)
 assert.equal(clampRedemption('', 100), 0)
 assert.equal(clampRedemption('invalid', 100), 0)
 assert.equal(clampRedemption(Infinity, 100), 0)
 assert.equal(clampRedemption(100, 0), 0)
 assert.equal(clampRedemption(100, NaN), 0)
 assert.equal(clampRedemption(100000000, 100000001), 99999999)
})
test('升級進度使用消費額與伺服器差額，限制在 0–100%', () => {
 assert.equal(tierProgress(2500, 7500), 25)
 assert.equal(tierProgress(0, 10000), 0)
 assert.equal(tierProgress(10000, 0), 100)
 assert.equal(tierProgress(0, 0), 100)
 assert.equal(tierProgress(-100, 1000), 0)
 assert.equal(tierProgress(100, -1), 100)
 assert.equal(tierProgress(NaN, 100), 0)
})
test('帳務、回沖、到期與等級異動標籤，未知種類保留可核對值', () => {
 for (const kind of ['EARN', 'REDEEM', 'RELEASE', 'RESTORE', 'CLAWBACK', 'EXPIRE', 'BIRTHDAY', 'REFERRAL', 'ADJUST']) assert.notEqual(ledgerKindLabel(kind), kind)
 assert.equal(ledgerKindLabel('RESTORE'), '退款歸還')
 assert.equal(ledgerKindLabel('CLAWBACK'), '退款收回回饋')
 assert.equal(ledgerKindLabel('FUTURE'), 'FUTURE')
 assert.equal(accountLabel('POINTS'), '點數'); assert.equal(accountLabel('CREDIT'), '購物金')
 assert.equal(tierReasonLabel('UPGRADE'), '升級'); assert.equal(tierReasonLabel('DOWNGRADE'), '降級')
})
test('checkout query 保留優惠及兩種折抵，不以總額取代折抵請求', () => {
 const q = new URLSearchParams(checkoutQuery('CVS', 'COMBINED', ['HELLO'], ['coupon'], 300, 400))
 assert.equal(q.get('pointsToUse'), '300'); assert.equal(q.get('creditToUse'), '400')
 assert.deepEqual(q.getAll('couponCodes'), ['HELLO']); assert.deepEqual(q.getAll('couponIds'), ['coupon'])
 const zero = new URLSearchParams(checkoutQuery('HOME', 'SPLIT', [], [], 0, 0))
 assert.equal(zero.get('pointsToUse'), '0'); assert.equal(zero.get('creditToUse'), '0')
})
test('人工調整驗證正負整數、上限及必要原因', () => {
 const base = { account: 'POINTS' as const, delta: 10, reason: '補發回饋' }
 assert.equal(adjustmentError(base), '')
 assert.equal(adjustmentError({ ...base, account: 'CREDIT', delta: -1000000 }), '')
 for (const delta of [0, 0.1, NaN, Infinity, 1000001, -1000001]) assert.ok(adjustmentError({ ...base, delta }))
 for (const reason of ['', '  ', '字'.repeat(501)]) assert.ok(adjustmentError({ ...base, reason }))
})
test('等級編輯驗證代碼、順位、回饋基點及權益範圍', () => {
 const body: TierWrite = { code: 'GOLD', name: '金級', rank: 2, thresholdTwd: 10000, pointRateBp: 100, birthdayPoints: 500, benefits: '回饋 1%', enabled: true, expectedVersion: 3 }
 assert.equal(tierWriteError(body), '')
 for (const patch of [{ code: 'gold' }, { code: 'A' }, { name: '' }, { rank: 101 }, { thresholdTwd: -1 }, { pointRateBp: 2001 }, { pointRateBp: 1.5 }, { birthdayPoints: 100001 }, { benefits: '字'.repeat(501) }]) assert.ok(tierWriteError({ ...body, ...patch }))
})
test('生日促銷開放，等級促銷須選等級，切換對象清除隱藏 tierIds', () => {
 const id = '00000000-0000-0000-0000-000000000001'
 const body: PromotionWrite = { requestId: id, name: '生日優惠', kind: 'AMOUNT_OFF', triggerMode: 'AUTO', amountTwd: 100, audience: 'BIRTHDAY', startsAt: '2026-12-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' }
 assert.deepEqual(validatePromotion(body), [])
 assert.deepEqual(validatePromotion({ ...body, audience: 'TIER', tierIds: [id] }), [])
 assert.ok(validatePromotion({ ...body, audience: 'TIER', tierIds: [] }).length)
 assert.ok(validatePromotion({ ...body, audience: 'TIER', tierIds: ['invalid'] }).length)
 assert.ok(validatePromotion({ ...body, audience: 'TIER', tierIds: Array(21).fill(id) }).length)
 assert.equal(cleanPromotionWrite({ ...body, tierIds: [id] }).tierIds, undefined)
 assert.deepEqual(cleanPromotionWrite({ ...body, audience: 'TIER', tierIds: [id] }).tierIds, [id])
})
test('共用 adminRouter 不會讓等級與分群路由衝突，也不替寫入權限建立選單', () => {
 assert.equal(loyaltyAdminPath('members.list', '/admin/members'), '/admin/members')
 assert.equal(loyaltyAdminPath('tiers.list', '/admin/members'), '/admin/member-tiers')
 assert.equal(loyaltyAdminPath('members.segments', '/admin/members'), '/admin/members/segments')
 for (const code of ['members.detail', 'members.adjust', 'members.birthday', 'tiers.create', 'tiers.update']) assert.equal(loyaltyAdminPath(code, '/admin/members'), '')
 assert.equal(loyaltyAdminPath('promotions.list', '/admin/promotions'), '/admin/promotions')
})
test('ledger 時間接受 offset 與 SQL 時間，非法值不使畫面崩潰', () => {
 assert.equal(loyaltyTime(null), '—'); assert.equal(loyaltyTime('invalid'), '—')
 assert.equal(loyaltyTime('2026-11-30 12:00:00'), loyaltyTime('2026-11-30T12:00:00+08:00'))
 assert.equal(loyaltyTime('2026-11-30T04:00:00Z'), loyaltyTime('2026-11-30T12:00:00+08:00'))
})
