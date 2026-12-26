import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrivalLabel, arrivalMonth, inWindow, filteredPage } from '../src/utils/shopTiming.ts'
const batch = { arrivalFrom:'2026-12-28', arrivalTo:'2027-02-02', deadlineAt:'2026-12-06T15:59:00Z', orderingEnabled:true }
test('arrival weeks overlap both boundary months and intervening months',()=>{
  assert.equal(arrivalLabel(batch),'2026/12–2027/02')
  assert.equal(arrivalMonth('2027-13'),'')
  for(const m of ['2026-12','2027-01','2027-02']) assert.ok(inWindow(batch,m,'',0))
  assert.ok(!inWindow(batch,'2027-03','',0))
})
test('Taipei Sunday and closing time are respected',()=>{
  const t = Date.parse('2026-12-05T16:00Z')
  assert.ok(inWindow(batch,'','today',t))
  assert.ok(!inWindow(batch,'','today',t-1))
  assert.ok(inWindow(batch,'','week',t-1))
  assert.ok(!inWindow({...batch,deadlineAt:'2026-12-06T16:00Z'},'','week',t))
  assert.ok(!inWindow(batch,'','today',Date.parse(batch.deadlineAt)))
})
test('match across pages in server order and reject changing data',async()=>{
  const page = (n:number)=>Promise.resolve({items:[{id:String(n)}],total:3})
  const result = await filteredPage(page,x=>x.id!=='1',2,1,()=>false)
  assert.deepEqual(result.items,[{id:'3'}])
  assert.equal(result.total,2)
  await assert.rejects(filteredPage(()=>page(1),()=>true,1,1,()=>false))
})
