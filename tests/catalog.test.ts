import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createStory } from '../src/engine.ts'
import { catalog, findStory } from '../src/catalog.ts'
import { tide as tideData } from '../src/stories/tide/index.ts'
import { signal } from '../src/stories/tide/signal.ts'
import { chapterRoutes, readings, walk } from '../scripts/routes.ts'

const midnight = findStory('midnight')!
const tide = findStory('tide')!

await test('[AC-003-03] Сохранение старого формата принадлежит только первой истории', () => {
  const legacy = JSON.stringify({
    version: 1,
    path: ['intro', 'seal', 'warning'],
    seen: ['cover', 'letter', 'canal', 'kiss'],
    endings: ['sunrise'],
  })
  const game = midnight.restore(legacy)!
  assert.equal(game.path.at(-1), 'warning')
  assert.deepEqual(game.movies, ['intro'])
  assert.deepEqual(game.endings, ['sunrise'])
  assert.ok(game.seen.includes('kiss'))
  assert.equal(tide.restore(legacy), null)
  assert.equal(tide.restore(JSON.stringify({ ...tide.begin(), storyId: 'midnight' })), null)
  assert.equal(tide.restore('{bad'), null)
  assert.deepEqual(tide.begin(game), tide.begin())
  assert.deepEqual(midnight.restore(JSON.stringify(game)), game)
})

await test('[AC-003-05] Старая развязка открывает новую главу, а позывной влияет на её выбор', () => {
  const old = createStory({ ...tideData, chapters: [signal] })
  for (const { game, choices } of walk(old)) {
    if (old.current(game).kind !== 'end') continue
    assert.equal(old.advance(game), game)
    const resumed = tide.restore(JSON.stringify(game))!
    assert.deepEqual(tide.earned(resumed, 0), game.endings)
    assert.deepEqual(tide.earned(resumed, 1), [])
    assert.equal(tide.nextChapter(resumed)?.id, 'landfall')
    const next = tide.advance(resumed)
    assert.equal(tide.chapterIndex(next), 1)
    assert.deepEqual(tide.restore(JSON.stringify(next)), next)
    const guide = [...walk(tide, next, [], 1)].find(
      ({ game }) => game.path.at(-1) === 'guide',
    )!.game
    const allowed = choices.includes('callsign')
    assert.equal(
      tide.available(guide).some((o) => o.to === 'pie'),
      allowed,
    )
    if (!allowed)
      assert.equal(tide.restore(JSON.stringify({ ...guide, path: [...guide.path, 'pie'] })), null)
    const back = tide.rewind(guide)
    assert.equal(back.path.at(-1), 'call')
    assert.equal(tide.chapterIndex(back), 0)
    assert.equal(tide.restartChapter(back, 1), back)
    assert.deepEqual(tide.restartChapter(guide, 1).path, next.path)
    assert.deepEqual(tide.restartChapter(guide, 0).path, ['r5-watchman'])
    assert.equal(tide.restore(JSON.stringify({ ...next, path: ['intro', 'beams'] })), null)
  }
})

await test('[AC-003-06] Все истории проходят от первой главы до финала с допустимыми переходами и иллюстрациями', () => {
  for (const story of catalog) {
    assert.match(story.id, /^[a-z0-9]+(-[a-z0-9]+)*$/)
    const reached = new Set<string>()
    const offered = new Set<string>()
    const art = (id: string) =>
      assert.ok(story.artwork[id], story.id + ' — неизвестная иллюстрация ' + id)
    art(story.cover)
    art(story.illustration)
    for (const id of Object.keys(story.artwork))
      assert.ok(existsSync('public/art/' + id + '.webp'), id)
    assert.ok(story.finalIds.length)
    for (const { book } of readings(story))
      for (const { game } of chapterRoutes(book)) {
        const id = game.path.at(-1)!
        const scene = story.current(game)
        if (!reached.has(id) || scene.kind === 'end') {
          assert.deepEqual(story.restore(JSON.stringify(game)), game)
        }
        reached.add(id)
        const options = story.available(game)
        assert.equal(new Set(options.map((o) => o.label)).size, options.length, id)
        for (const option of options) offered.add(id + ' → ' + option.to)
        if (scene.kind === 'end' && !story.nextChapter(game)) {
          assert.equal(story.advance(game), game)
          assert.ok(story.finalIds.includes(id))
        }
      }
    for (const chapter of story.chapters) {
      for (const [id, scene] of Object.entries(chapter.scenes)) {
        assert.ok(reached.has(id), story.id + ' — недоступная сцена ' + id)
        if (scene.kind === 'movie') {
          assert.ok(scene.shots.length >= 2, id)
          for (const frame of scene.shots) {
            assert.ok(frame.ms >= 2400, id)
            art(frame.art)
          }
        } else art(scene.art)
        if (scene.kind === 'choice') {
          assert.equal(new Set(scene.options.map((o) => o.to)).size, scene.options.length, id)
          for (const option of scene.options) {
            assert.ok(Object.hasOwn(chapter.scenes, option.to), id + ' → ' + option.to)
            assert.ok(offered.has(id + ' → ' + option.to), id + ' → ' + option.to)
          }
        } else if (scene.kind !== 'end') {
          const links =
            typeof scene.next === 'string'
              ? [scene.next]
              : [...scene.next.when.map((b) => b.to), scene.next.otherwise]
          for (const to of links) assert.ok(Object.hasOwn(chapter.scenes, to), id + ' → ' + to)
        }
      }
    }
  }
  assert.throws(() =>
    createStory({ ...tideData, chapters: [...tideData.chapters, tideData.chapters[0]!] }),
  )
  assert.throws(() =>
    createStory({
      ...tideData,
      chapters: [...tideData.chapters, { ...tideData.chapters[0]!, id: 'other' }],
    }),
  )
})
