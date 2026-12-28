import assert from 'node:assert/strict'
import test from 'node:test'
import { settings, defaults } from '../src/device/storage.ts'
await test('Громкость 0 сохраняется, неверные значения заменяются по отдельности', () => {
  assert.deepEqual(settings('{"music":0,"muted":true,"large":"false","effects":180}'), {
    ...defaults,
    music: 0,
    muted: true,
  })
  assert.deepEqual(settings('null'), defaults)
  assert.deepEqual(settings('{'), defaults)
})
