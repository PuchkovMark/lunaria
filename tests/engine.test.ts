import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createStory } from '../src/engine.ts'
import { midnight as data } from '../src/stories/midnight/index.ts'
import { letter } from '../src/stories/midnight/letter.ts'
import { walk } from '../scripts/routes.ts'

const midnight = createStory({ ...data, chapters: [letter] })
const { advance, available, current, restore, begin, rewind, scenes: story } = midnight

await test('[AC-001-01] Каждый маршрут завершается, сохраняется и позволяет переиграть решение', () => {
  const titles = new Set<string>()
  const endings: Record<string, number> = {}
  for (const { game } of walk(midnight)) {
    const id = game.path.at(-1)!
    const scene = current(game)
    assert.deepEqual(restore(JSON.stringify(game)), game)
    if (scene.kind !== 'end') continue
    endings[id] = (endings[id] ?? 0) + 1
    titles.add(scene.title)
    assert.ok(game.endings.includes(id))
    assert.equal(current(rewind(game)).kind, 'choice')
    assert.deepEqual(begin(game).endings, game.endings)
  }
  assert.equal(titles.size, 4)
  assert.deepEqual(endings, { sunrise: 1, half: 4, new: 8, encore: 8 })
})

await test('Звуки микшера присутствуют в public', () => {
  for (const name of ['laguna', 'ballo', 'bell', 'water'])
    assert.ok(existsSync('public/audio/' + name + '.mp3'), name)
})

await test('Нельзя перепрыгнуть через выбор или восстановить невозможное прохождение', () => {
  const game = begin()
  assert.equal(advance(game, 'kiss'), game)
  assert.equal(restore('не JSON'), null)
  assert.equal(restore(JSON.stringify({ ...game, path: ['intro', '__proto__'] })), null)
  assert.equal(restore(JSON.stringify({ ...game, path: ['intro', 'kiss'] })), null)
  assert.equal(restore(JSON.stringify({ ...game, path: [] })), null)
  assert.equal(restore(JSON.stringify({ ...game, version: 42 })), null)
})

function follow(choices: string[]) {
  let game = begin()
  const limit = Object.keys(story).length
  for (let i = 0; i < limit; i++) {
    const scene = current(game)
    if (scene.kind === 'end') break
    if (scene.kind === 'choice' && !choices.length) break
    const next = advance(game, scene.kind === 'choice' ? choices.shift() : undefined)
    assert.notEqual(next, game)
    game = next
  }
  return game
}

await test('[AC-001-02] Условия развязок проверяются при выборе и при загрузке', () => {
  for (const item of ['glass', 'wax'])
    for (const trust of ['share', 'proof'])
      for (const bond of ['close', 'count']) {
        const game = follow([item, trust, bond])
        assert.equal(game.path.at(-1), 'decide')
        const expected = ['forget', 'again']
        if (trust === 'share') expected.push('split')
        if (item === 'glass' && trust === 'share' && bond === 'close') expected.push('reflect')
        assert.deepEqual(
          available(game)
            .map((o) => o.to)
            .sort(),
          expected.sort(),
          game.path.join(' → '),
        )
        for (const to of ['reflect', 'split'].filter((id) => !expected.includes(id))) {
          assert.equal(advance(game, to), game)
          assert.equal(restore(JSON.stringify({ ...game, path: [...game.path, to] })), null)
        }
      }
  assert.equal(follow(['glass', 'share', 'close', 'reflect']).path.at(-1), 'sunrise')
})

await test('[AC-001-03] После возврата сохраняются открытия, а последствия выбора отменяются', () => {
  const completed = follow(['glass', 'share', 'close', 'reflect'])
  const again = rewind(completed)
  assert.deepEqual(again.endings, ['sunrise'])
  assert.ok(again.seen.includes('kiss'))
  assert.equal(again.path.at(-1), 'decide')
  assert.ok(!again.path.includes('reflect'))
  const before = rewind(again)
  assert.ok(!before.path.includes('close'))
  const restarted = begin(completed)
  assert.deepEqual(restarted.path, ['intro'])
  for (const state of [before, restarted]) {
    assert.deepEqual(state.seen, completed.seen)
    assert.deepEqual(state.movies, completed.movies)
    assert.deepEqual(state.endings, completed.endings)
    assert.deepEqual(restore(JSON.stringify(state)), state)
  }
})
