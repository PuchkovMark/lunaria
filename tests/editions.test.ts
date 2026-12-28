import test from 'node:test'
import assert from 'node:assert/strict'
import { published } from './fixtures/published.ts'
import { findStory } from '../src/catalog.ts'
import { createStory, type Progress } from '../src/engine.ts'
import { line } from '../src/story.ts'
import { tide } from '../src/stories/tide/index.ts'
import { letter } from '../src/stories/midnight/letter.ts'
import { signal } from '../src/stories/tide/signal.ts'
import { landfall } from '../src/stories/tide/landfall.ts'
import { chapterStats } from '../scripts/routes.ts'

await test('[AC-003-03] Все прежние реплики, выборы и открытия восстанавливаются', () => {
  for (const [id, count] of [
    ['midnight', 182],
    ['tide', 37],
  ] as const) {
    const story = findStory(id)!
    const records = published.filter(({ game }) => game.storyId === id)
    assert.equal(new Set(records.map(({ game }) => game.path.join('/'))).size, count)
    for (const { game, options } of records) {
      const restored = story.restore(JSON.stringify(game))
      assert.deepEqual(restored, game)
      const chapter = id === 'midnight' ? letter : game.path.includes('beams') ? landfall : signal
      assert.deepEqual(story.current(restored), chapter.scenes[game.path.at(-1)!])
      assert.deepEqual(
        story.available(restored).map((o) => o.to),
        options,
      )
      if (game.path.length >= 3) {
        const skipped = game.path.slice()
        skipped.splice(-2, 1)
        assert.equal(story.restore(JSON.stringify({ ...game, path: skipped })), null)
      }
    }
  }
})

await test('Длина прежних глав считается по видимому тексту каждого пути отдельно', () => {
  const ranges = new Map<string, number[]>()
  for (const { game } of published) {
    const book = findStory(game.storyId)!
    if (book.current(game).kind !== 'end') continue
    const chapter = book.chapters[book.chapterIndex(game)]!
    const { words, decisions } = chapterStats(book, game)
    assert.equal(decisions, game.storyId === 'midnight' ? 4 : 1)
    const counts = ranges.get(chapter.id) ?? []
    counts.push(words)
    ranges.set(chapter.id, counts)
  }
  assert.deepEqual(
    Array.from(ranges, ([id, v]) => [id, Math.min(...v), Math.max(...v)]),
    [
      ['letter', 413, 450],
      ['signal', 133, 140],
      ['landfall', 99, 115],
    ],
  )
})

await test('[AC-003-05] На границе глав сохраняется старый путь или начинается новая редакция', () => {
  const book = createStory({
    ...tide,
    chapters: [signal, landfall].map((chapter) => ({
      ...chapter,
      previous: chapter,
      start: 'new-' + chapter.start,
      scenes: {
        ...Object.fromEntries(
          Object.entries(chapter.scenes).filter(([id]) => id !== chapter.start),
        ),
        ['new-' + chapter.start]: line(
          'beacon',
          'Новая встреча',
          chapter === signal ? 'static' : 'storm',
        ),
      },
    })),
  })
  const old = published.find(({ game }) => game.path.at(-1) === 'sugar')!.game
  const resume = (game: Progress) => book.restore(JSON.stringify(game))
  assert.deepEqual(resume(old), old)
  assert.equal(book.begin().path[0], 'new-intro')
  const watch = published.find(
    ({ game }) => game.path.at(-1) === 'watch' && game.path.includes('callsign'),
  )!.game
  const mixed = book.advance(watch)
  assert.deepEqual(mixed.path, [...watch.path, 'new-beams'])
  assert.deepEqual(resume(mixed), mixed)
  assert.equal(book.restartChapter(watch, 1), watch)
  const replay = book.restartChapter(old, 1)
  assert.deepEqual(replay.path, mixed.path)
  assert.deepEqual(replay.endings, old.endings)
  assert.deepEqual(resume(replay), replay)
  assert.equal(book.rewind(replay).path.at(-1), 'call')
  assert.deepEqual(book.restartChapter(old, 0).path, ['new-intro'])
  for (const path of [
    ['new-intro', ...old.path.slice(1)],
    ['intro', 'new-intro', 'static'],
    ['intro', 'new-beams'],
    old.path.filter((id) => id !== 'call'),
    old.path.filter((id) => id !== 'watch'),
    old.path.filter((id) => id !== 'beams'),
  ])
    assert.equal(resume({ ...old, path }), null, path.join('/'))
})
