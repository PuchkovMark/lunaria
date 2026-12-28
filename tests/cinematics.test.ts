import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { chapterStats, walk } from '../scripts/routes.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { findStory } from '../src/catalog.ts'

await test('[AC-003-01] Из каталога можно открыть пять глав «Седьмой пластины»', () => {
  const story = findStory('plate')
  assert.ok(story)
  assert.equal(story.chapters.length, 5)
})

await test('[AC-003-06] Два решения и два видео в каждой главе Иды, показаны последствия пути', () => {
  const book = findStory('plate')!
  const films = new Set<string>()
  const timing = new Set<string>()
  const combinations = new Set<string>()
  let total = 0
  for (const { game } of walk(book)) {
    if (book.current(game).kind !== 'end') continue
    const chapter = book.chapterIndex(game)
    assert.equal(chapterStats(book, game).decisions, 2)
    assert.equal(game.movies.length, 2 * (chapter + 1))
    if (book.nextChapter(game)) continue
    total++
    const has = (id: string) => game.path.includes(id)
    const clips = game.movies.map((id) => {
      const scene = book.scenes[id]!
      assert.ok(scene.kind === 'movie' && scene.video, id)
      assert.equal(scene.shots.length, 3)
      assert.ok(scene.shots.every((shot) => shot.ms >= 2400 && shot.text.trim()))
      timing.add(scene.shots.map((shot) => shot.ms).join('/'))
      films.add(scene.video)
      return scene.video
    })
    const cable = has('p1-winch'),
      down = has('p5-descend')
    assert.deepEqual(clips, [
      'tram',
      cable ? 'winch' : 'net',
      'snow',
      'shell',
      'bridge',
      'staple',
      cable ? 'ride' : 'walk',
      cable ? 'lift-new' : 'lift-old',
      'slide',
      down ? 'descend' : 'depart',
    ])
    assert.equal(has('p5-land'), down)
    assert.equal(has('p5-house'), !down)
    assert.equal(has('p5-naya'), has('p3-naya'))
    assert.equal(has('p5-lev'), has('p3-lev'))
    assert.equal(has('p5-friends'), !has('p3-lev') && !has('p3-naya'))
    combinations.add(
      [cable, down, has('p3-naya') ? 'naya' : has('p3-lev') ? 'lev' : 'friends'].join('/'),
    )
  }
  assert.equal(total, 1536)
  assert.equal(films.size, 14)
  assert.equal(timing.size, 14)
  assert.equal(combinations.size, 12)
  const files = [...films].map((name) => readFileSync('public/video/' + name + '.webm'))
  assert.equal(
    new Set(files.map((file) => createHash('sha256').update(file).digest('hex'))).size,
    14,
  )
  for (const file of files) {
    assert.equal(file.subarray(0, 4).toString('hex'), '1a45dfa3')
    assert.ok(file.length < 10 * 1024 * 1024)
  }
})

await test('[AC-003-04] Галерея помнит оба ролика. Откат меняет решение и отвергает вставку чужой сцены', () => {
  const book = findStory('plate')!
  const choice = walk(book).find(({ game }) => book.current(game).kind === 'choice')!.game
  const saved = book.advance(choice, 'p1-winch')
  assert.ok(saved.movies.includes('p1-winch'))
  assert.ok(!saved.movies.includes('p1-net'))
  const back = book.rewind(saved)
  const changed = book.advance(back, 'p1-net')
  assert.ok(!changed.path.includes('p1-winch'))
  assert.deepEqual(changed.movies, ['p1-start', 'p1-winch', 'p1-net'])
  assert.deepEqual(book.restore(JSON.stringify(changed)), changed)
  assert.deepEqual(book.restartChapter(changed, 0).movies, changed.movies)
  assert.equal(book.restore(JSON.stringify({ ...saved, path: [...saved.path, 'p1-net'] })), null)
  const fourth = walk(book, saved).find(({ game }) => game.path.at(-1) === 'p4-ride')!.game
  assert.equal(
    book.restore(JSON.stringify({ ...fourth, path: [...fourth.path.slice(0, -1), 'p4-walk'] })),
    null,
  )
})
