import { catalog, findStory } from '../src/catalog.ts'
import { milestones } from './fixtures/004-scenes.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createStory } from '../src/engine.ts'
import { expand } from '../src/story.ts'
import { north } from './fixtures/continuations.ts'
import { earlierReadings, oldGame } from './fixtures/published.ts'
import { walk, chapterRoutes } from '../scripts/routes.ts'

await test('[AC-003-04] Три редакции главы различаются по входу и сохраняют один ключ пролога', () => {
  const book = createStory({
    ...north,
    chapters: north.chapters.map((c) => expand(c, 'latest-' + c.id, {}, {})),
  })
  const first = oldGame('tide', 'guide')
  const second = walk(north).find(({ game }) => game.path.at(-1) === 'guide')!.game
  for (const saved of [first, second]) {
    assert.deepEqual(book.restore(JSON.stringify(saved)), saved)
    assert.equal(book.isPrevious(saved, 1), true)
    const next = book.advance(saved, book.available(saved)[0]!.to)
    assert.deepEqual(book.restore(JSON.stringify(next)), next)
    const replay = book.restartChapter(saved, 1)
    assert.equal(book.isPrevious(replay, 1), false)
    assert.deepEqual(book.restore(JSON.stringify(replay)), replay)
  }
  const now = book.begin()
  assert.deepEqual(now.movies, north.begin().movies)
  assert.deepEqual(book.restore(JSON.stringify(now)), now)
  const impossible = { ...second, path: [book.chapters[0]!.start, ...second.path.slice(1)] }
  assert.equal(book.restore(JSON.stringify(impossible)), null)
})

await test('[AC-003-06] На любом пути каждой главы встречаются три последовательных авторских события', () => {
  for (const book of catalog) {
    const groups = milestones[book.id]!
    assert.equal(groups.length, book.chapters.length)
    const reached = new Set<number>()
    for (const { game } of chapterRoutes(book)) {
      if (book.current(game).kind !== 'end') continue
      const index = book.chapterIndex(game)
      const path = game.path.slice(game.path.indexOf(book.chapters[index]!.start))
      const anchors = groups[index]!
      assert.equal(anchors.length, 3)
      let after = -1
      for (const alternatives of anchors) {
        after = path.findIndex((id, i) => i > after && alternatives.includes(id))
        assert.ok(after >= 0, book.id + ' ' + index + ' ' + alternatives.join(' / '))
      }
      assert.ok(path.slice(1).some((id) => id.startsWith('r4-')))
      reached.add(index)
    }
    assert.equal(reached.size, groups.length)
  }
})

await test('[AC-003-04] Чтение из публикаций 003 и 004 возобновляется без смены редакции или потери галереи', () => {
  const visited = new Set<string>()
  for (const game of earlierReadings) {
    const story = findStory(game.storyId)!
    assert.deepEqual(story.restore(JSON.stringify(game)), game)
    const index = story.chapterIndex(game)
    visited.add(story.id + story.editionAt(game, index).start)
    assert.ok(story.isPrevious(game, index))
    const next = story.advance(game, story.available(game)[0]?.to)
    assert.deepEqual(story.restore(JSON.stringify(next)), next)
    const again = story.restartChapter(game, index)
    assert.equal(again.path.at(-1), story.chapters[index]!.start)
    assert.ok(game.movies.every((id) => again.movies.includes(id)))
    assert.deepEqual(story.restore(JSON.stringify(again)), again)
  }
  assert.equal(visited.size, 36)
})
