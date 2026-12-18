import { test } from 'node:test'
import assert from 'node:assert/strict'

// Minimal localStorage for node.
const store = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
const { forgetPushDevice, pushDeviceFor, rememberPushDevice } = await import('../src/utils/pushDevice.ts')
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'

test('this browser remembers only its own device id, per member', () => {
  rememberPushDevice('member-a', id)
  assert.equal(pushDeviceFor('member-a'), id)
  assert.equal(pushDeviceFor('member-b'), null, 'another member on the same browser sees nothing')
  assert.equal(pushDeviceFor(undefined), null)
})
test('forgetting a different device keeps the remembered one; forgetting without id clears it', () => {
  rememberPushDevice('member-a', id)
  forgetPushDevice('member-a', other); assert.equal(pushDeviceFor('member-a'), id)
  forgetPushDevice('member-a', id); assert.equal(pushDeviceFor('member-a'), null)
  rememberPushDevice('member-a', id); forgetPushDevice('member-a'); assert.equal(pushDeviceFor('member-a'), null)
})
test('a tampered value is ignored', () => {
  store.set('figura.pushDevice.member-a', 'not-a-device-id')
  assert.equal(pushDeviceFor('member-a'), null)
})
