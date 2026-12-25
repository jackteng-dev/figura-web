import { test } from 'node:test'
import assert from 'node:assert/strict'
import { byDay, deadlineHint, eventsInMonth, listGroups, monthCells, shortTitle, taipeiDay } from '../src/utils/releaseCalendar.ts'

const arrival = {
  type:'PREORDER_ARRIVAL', id:'batch', productId:'p', title:'星星（概念展示）・預估到貨',
  start:'2027-01-31', end:'2027-02-03', month:null, monthOnly:false, allDay:true, estimated:true
}
const deadline = { ...arrival, type:'PREORDER_DEADLINE', title:'商品・預購截止', start:'2027-01-01T00:10:00+08:00', end:null, allDay:false }
const tbd = { ...arrival, type:'RELEASE', start:null, end:null, monthOnly:true, month:'2027-02' }

test('calendar uses complete Sunday weeks, leap day and six-week months', () => {
  assert.equal(monthCells('2024-02').filter(Boolean).length,29)
  assert.equal(monthCells('2026-11')[0],'2026-11-01')
  assert.equal(monthCells('2026-08').length,42)
})
test('estimated window crosses months, exclusive end and one list entry', () => {
  assert.deepEqual([...byDay([arrival],'2027-01').keys()],['2027-01-31'])
  assert.deepEqual([...byDay([arrival],'2027-02').keys()],['2027-02-01','2027-02-02'])
  assert.deepEqual(eventsInMonth([arrival],'2027-03'),[])
  assert.deepEqual(listGroups([arrival]),[['range',[arrival]]])
})
test('unknown days have their own group, not the first day', () => {
  assert.deepEqual(eventsInMonth([tbd],'2027-01'),[])
  assert.deepEqual(eventsInMonth([tbd],'2027-02'),[tbd])
  assert.deepEqual(listGroups([tbd]),[['unknown',[tbd]]])
  assert.equal(byDay([tbd],'2027-02').size,0)
})
test('Taipei deadlines cross calendar years and stop counting after closing', () => {
  assert.equal(taipeiDay(Date.parse('2026-12-31T16:00:00Z')),'2027-01-01')
  assert.equal(deadlineHint(deadline,Date.parse('2026-12-25T12:00:00+08:00')),'剩 7 天')
  assert.equal(deadlineHint(deadline,Date.parse('2026-12-31T15:59:00Z')),'明天截止')
  assert.equal(deadlineHint(deadline,Date.parse('2026-12-31T16:00:00Z')),'今天截止')
  assert.equal(deadlineHint(deadline,Date.parse(deadline.start)),'已截止')
  assert.equal(deadlineHint(arrival,Date.now()),'')
})
test('remove only matching suffix, retain concept and arbitrary title text', () => {
  assert.equal(shortTitle(arrival),'星星（概念展示）')
  assert.equal(shortTitle(deadline),'商品')
  assert.equal(shortTitle({ ...deadline, title:'商品・預購截止日' }),'商品・預購截止日')
  assert.equal(shortTitle({ ...deadline, type:'RELEASE' }),deadline.title)
})
