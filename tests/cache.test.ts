import { readLocal, saveGame } from '../src/device/storage.ts'
import { earlierReadings, published } from './fixtures/published.ts'
import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { findStory, firstStory } from '../src/catalog.ts'
import { readSlots, storeSlots, forgetSlots } from '../src/cloud/cache.ts'
import type { Slot, User } from '../src/cloud/model.ts'

function cache(t: TestContext) {
  const data = new Map<string, string>()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => {
      data.delete(key)
    },
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  return storage
}

const owner: User = { id: '1', kind: 'web', name: 'Читатель' }
const tide = findStory('tide')!
const nika: Slot = { game: tide.begin(), revision: 1, dirty: true }
const livia: Slot = { game: firstStory.begin(), revision: 0, dirty: true }

await test('[AC-004-05] Старая очередь переживает запись другой книги, выход и смену владельца', (t) => {
  const storage = cache(t)
  storage.setItem('lunaria:saves:1', JSON.stringify({ midnight: livia }))
  assert.deepEqual(readSlots(owner), { midnight: livia })
  storeSlots(owner, { tide: nika })
  assert.deepEqual(readSlots(owner), { midnight: livia, tide: nika })
  assert.deepEqual(readSlots({ ...owner, id: '2' }), {})
  forgetSlots(owner)
  assert.deepEqual(readSlots(owner), { midnight: livia, tide: nika })
  const next = { ...livia, game: firstStory.advance(livia.game), dirty: false, revision: 1 }
  storeSlots(owner, { midnight: next }, { midnight: livia })
  assert.deepEqual(readSlots(owner), { midnight: next, tide: nika })
  forgetSlots(owner)
  assert.deepEqual(readSlots(owner), { tide: nika })
})

await test('[AC-004-05] Поздняя запись не заменяет ожидающий путь второй вкладки', (t) => {
  cache(t)
  const prior = { tide: nika }
  storeSlots(owner, prior)
  const newer = { ...nika, game: tide.advance(nika.game) }
  storeSlots(owner, { tide: newer }, prior, 'tide')
  storeSlots(owner, { tide: { ...nika, dirty: false, revision: 2 } }, prior)
  assert.deepEqual(readSlots(owner).tide?.game, newer.game)
  assert.equal(readSlots(owner).tide?.dirty, true)
})

await test('[AC-004-06] Разные решения в двух вкладках хранятся до явного выбора', (t) => {
  cache(t)
  let game = firstStory.begin()
  while (firstStory.current(game).kind !== 'choice') game = firstStory.advance(game)
  const prior = { midnight: { game, revision: 4, dirty: false } }
  storeSlots(owner, prior)
  const wax = { ...prior.midnight, dirty: true, game: firstStory.advance(game, 'wax') }
  const glass = { ...wax, game: firstStory.advance(game, 'glass') }
  storeSlots(owner, { midnight: wax }, prior, 'midnight')
  storeSlots(owner, { midnight: glass }, prior, 'midnight')
  assert.deepEqual(readSlots(owner).midnight?.game, glass.game)
  assert.deepEqual(readSlots(owner).midnight?.alternative, wax.game)
})

await test('[AC-004-05] Ошибка записи не выглядит как успешно сохранённая копия', (t) => {
  const storage = cache(t)
  storage.setItem = () => {
    throw new Error('нет места')
  }
  assert.equal(storeSlots(owner, { tide: nika }).failed, true)
  assert.deepEqual(readSlots(owner), {})
})

await test('[AC-004-05] Все опубликованные пути читаются у гостя и в очереди своего аккаунта', (t) => {
  const storage = cache(t)
  assert.equal(published.length, 219)
  for (const game of [...published.map((entry) => entry.game), ...earlierReadings]) {
    assert.ok(saveGame(game))
    const local = readLocal()
    assert.deepEqual(local.damaged, [])
    assert.deepEqual(local.games[game.storyId], game)
    const slot = { game, revision: 7, dirty: true }
    storage.setItem('lunaria:slot:' + owner.id + ':' + game.storyId, JSON.stringify(slot))
    assert.deepEqual(readSlots(owner)[game.storyId], slot)
    assert.deepEqual(readSlots({ ...owner, id: 'other' }), {})
  }
})

await test('[AC-004-05] Ролик Иды восстанавливается отдельно от книг на других устройствах', (t) => {
  const storage = cache(t)
  const plate = findStory('plate')!
  const game = plate.begin()
  const slot = { game, revision: 1, dirty: true }
  assert.equal(saveGame(game), true)
  assert.equal(saveGame(nika.game), true)
  assert.deepEqual(readLocal().games.plate, game)
  storeSlots(owner, { midnight: livia, tide: nika })
  storeSlots(owner, { plate: slot })
  assert.deepEqual(readSlots(owner), { midnight: livia, tide: nika, plate: slot })
  assert.deepEqual(readSlots({ ...owner, id: '2' }), {})
  const remote = JSON.parse(storage.getItem('lunaria:slot:1:plate')!)
  const restored = plate.restore(JSON.stringify(remote.game))
  assert.deepEqual(restored, game)
  assert.equal(tide.restore(JSON.stringify(remote.game)), null)
  assert.deepEqual(plate.advance(restored!).path, ['r5-p1-start', 'p1-bag'])
})
