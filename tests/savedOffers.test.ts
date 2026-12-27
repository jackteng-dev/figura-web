import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changes, resetOffers } from '../src/utils/savedOffers.ts'
const product={id:'p',skus:[{id:'a',priceTwd:200,available:false}]} as any
test('same session, same offer only',()=>{
  resetOffers()
  assert.equal(changes(product,0).restocked,false)
  const row={...product,skus:[{id:'a',priceTwd:160,available:true}]}
  assert.deepEqual(changes(row,0),{restocked:true,cheaper:true,closing:false})
  resetOffers()
  assert.equal(changes(row,0).cheaper,false)
  assert.equal(changes({...row,skus:[{id:'b',priceTwd:100,available:true}]},0).cheaper,false)
})
test('closing requires an active offer',()=>{
  const row={...product,preorder:{batchId:'x',orderingEnabled:true,priceTwd:80,deadlineAt:new Date(3000).toISOString()}}
  assert.equal(changes(row,0).closing,true)
  assert.equal(changes(row,3000).closing,false)
})
