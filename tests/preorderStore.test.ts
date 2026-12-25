import test from 'node:test'
import assert from 'node:assert/strict'
import { arrivalMonths, canOrder, openingDate, selection, stateText, storeParams, closingText } from '../src/utils/preorderStore.ts'

const now = Date.parse('2026-12-25T21:00:00+08:00')
const batch = {
  id: 'sample', productId: 'figure', name: 'first', description: '', productTitle: 'item', skuLabel: 'sku',
  status:'OPEN', priceTwd:1000, orderingEnabled:true, availableQuota:1, deadlineAt:'2027-01-01T01:00:00+08:00',
  arrivalFrom:'2027-03-05', arrivalTo:'2027-04-05', paymentMode:'FULL', depositTwd:null, balanceDays:null
} as const

test('preorder cards only offer checkout when available and before the actual cutoff', () => {
  assert.ok(canOrder(batch, now))
  assert.equal(closingText(batch, now), '剩 7 天')
  assert.equal(closingText(batch, Date.parse('2026-12-31T16:00:00Z')), '今天截止')
  assert.equal(canOrder(batch, Date.parse(batch.deadlineAt)), false)
  assert.equal(canOrder({...batch, orderingEnabled:false}, now), false)
  assert.equal(canOrder({...batch, availableQuota:0}, now), false)
  assert.equal(stateText({...batch, availableQuota:0}, now), '已額滿')
  assert.equal(stateText({...batch, status:'CLOSED'}, now), '已截單')
  assert.equal(stateText({...batch, status:'EXPIRED'}, now), '已截單')
})
test('Taipei deadlines and arrival periods are unambiguous across years', () => {
  assert.equal(openingDate('2026-12-31T17:00:00Z'), '2027/01/01 01:00')
  assert.equal(arrivalMonths(batch), '2027/03 – 04')
  assert.equal(arrivalMonths({...batch, arrivalTo:'2027-03-31'}), '2027/03')
  assert.equal(arrivalMonths({...batch, arrivalTo:'2028-01-01'}), '2027/03 – 2028/01')
})
test('route filters use allowed IDs and bands and never copy unrecognised keys', () => {
  const work='aabbccdd-1234-4567-89ab-abcdef000000'
  const q=storeParams(selection({work, brand:'invalid', price:'mid', page:'2', sort:'low', tab:'ending', customer:'ignored'}))
  assert.deepEqual(Object.fromEntries(q), {storefront:'true', pageSize:'12', page:'2', tab:'ending', sort:'low', work, brand:'', min:'1000', max:'1999'})
  const safe=selection({page:'-1',sort:'unknown',tab:['all'],price:'other'})
  assert.deepEqual(safe,selection({}))
  assert.equal(storeParams(selection({price:'premium'})).get('min'),'3000')
  assert.equal(storeParams(selection({price:'under'})).get('max'),'999')
})
