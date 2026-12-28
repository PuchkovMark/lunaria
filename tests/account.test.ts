import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifyLaunch, hashPassword, acceptsPassword } from '../server/auth.ts'
import { firstStory } from '../src/catalog.ts'
import { reconcile, combine, type Slot } from '../src/cloud/model.ts'

await test('[AC-004-03] Только свежий подписанный запуск своего приложения проходит проверку', () => {
  const secret = 'imaginary-app'
  const now = 1710000000
  const fields = 'vk_app_id=752&vk_platform=mobile_web&vk_ref=a%20b&vk_ts=1710000000&vk_user_id=45'
  const sign = createHmac('sha256', secret).update(fields).digest('base64url')
  const query = '?' + fields.split('&').reverse().join('&') + '&theme=day&sign=' + sign
  assert.equal(verifyLaunch(query, '752', secret, now), '45')
  assert.equal(verifyLaunch(query, '42', secret, now), null)
  assert.equal(verifyLaunch(query, '752', '', now), null)
  assert.equal(verifyLaunch(query, '752', secret, now + 601), null)
  assert.equal(verifyLaunch(query, '752', secret, now - 61), null)
  assert.equal(verifyLaunch(query + '&vk_ts=1710000000', '752', secret, now), null)
  assert.equal(verifyLaunch(query.replace('=45', '=44'), '752', secret, now), null)
})

await test('[AC-004-02] Пароли проверяются с индивидуальной солью', async () => {
  const pass = 'Случайная-фраза-267'
  const stored = await hashPassword(pass)
  assert.ok(!stored.includes(pass))
  assert.notEqual(stored, await hashPassword(pass))
  assert.ok(await acceptsPassword(pass, stored))
  assert.ok(!(await acceptsPassword('другая фраза', stored)))
})

await test('[AC-004-06] Повтор подтверждённой записи безопасен, расходящиеся версии требуют выбора', () => {
  const game = firstStory.begin()
  const local: Slot = { game, revision: 1, dirty: true }
  const saved = { game, revision: 2, updatedAt: '2026-12-28T15:00:00Z' }
  assert.deepEqual(reconcile(local, saved), { game, revision: 2, dirty: false })
  assert.equal(reconcile(local, undefined).dirty, true)
  const other = { ...saved, game: firstStory.advance(game) }
  const pending = reconcile(local, other)
  assert.equal(pending.conflict, other)
  const chosen = combine(game, other.game)
  assert.deepEqual(chosen.path, game.path)
  assert.ok(other.game.seen.every((item) => chosen.seen.includes(item)))
  assert.deepEqual(reconcile({ ...local, dirty: false }, other).game, other.game)
})
