import { createHash } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { chapterRoutes, walk } from '../scripts/routes.ts'
import { catalog, findStory } from '../src/catalog.ts'
import { createStory, type Story } from '../src/engine.ts'
import { baselines } from './fixtures/continuations.ts'
import { chapterStatus } from '../src/library/status.ts'

function publication(book: Story, previous: number) {
  return createStory({
    ...book,
    chapters: book.chapters.map((chapter, i) =>
      i < previous ? { ...chapter, ...chapter.previous, previous: undefined } : chapter,
    ),
  })
}

await test('[AC-004-04] Любой путь с полной галереей укладывается в лимит запроса', () => {
  for (const story of catalog) {
    // Циклы запрещены. Даже сумма всех взаимоисключающих сцен ограничена.
    const path = Object.keys(story.scenes)
    const game = {
      ...story.begin(),
      path,
      seen: Object.keys(story.artwork),
      movies: path.filter((id) => story.scenes[id]!.kind === 'movie'),
      endings: story.chapterEndings.flat(),
    }
    const body = JSON.stringify({ owner: '0'.repeat(36), revision: 2147483646, game })
    assert.ok(Buffer.byteLength(body) < 65536, story.id)
  }
})

await test('[AC-003-06] Обход по главам сохраняет все варианты и число полных путей', () => {
  for (const [book, previous] of baselines) {
    const story = publication(book, previous)
    const full = new Map<string, number>()
    const grouped = new Map<string, number>()
    for (const { game } of walk(story)) {
      const id = game.path.at(-1)!
      full.set(id, (full.get(id) ?? 0) + 1)
    }
    for (const { game, count } of chapterRoutes(story)) {
      const id = game.path.at(-1)!
      grouped.set(id, (grouped.get(id) ?? 0) + count)
    }
    assert.deepEqual(grouped, full)
  }
})

await test('[AC-003-03] Сохранились реплики, решения и открытия всех редакций до продолжений', () => {
  for (const [book, previous, states, finals, snapshot] of baselines) {
    const current = findStory(book.id)!
    const published = publication(book, previous)
    const digest = createHash('sha256')
    let count = 0
    let ends = 0
    for (const { game } of walk(published)) {
      count++
      const saved = current.restore(JSON.stringify(game))!
      assert.deepEqual(saved, game)
      digest.update(JSON.stringify([saved, current.current(saved), current.available(saved)]))
      if (published.current(game).kind !== 'end' || published.nextChapter(game)) continue
      ends++
      assert.equal(chapterStatus(published, game).action, 'restart')
    }
    assert.equal(count, states)
    assert.equal(ends, finals)
    assert.equal(digest.digest('hex'), snapshot)
  }
})

await test('[AC-003-05] Все 335 финальных путей открывают продолжение без потери прежних решений', () => {
  for (const [book, previous, , finals] of baselines) {
    const current = findStory(book.id)!
    const published = publication(book, previous)
    let count = 0
    for (const { game } of walk(published)) {
      if (published.current(game).kind !== 'end' || published.nextChapter(game)) continue
      const saved = current.restore(JSON.stringify(game))!
      assert.equal(chapterStatus(current, saved).action, 'next')
      const next = current.advance(saved)
      assert.deepEqual(next.path, [...saved.path, current.chapters[book.chapters.length]!.start])
      assert.deepEqual(next.endings, saved.endings)
      assert.ok(!current.finalIds.includes(saved.path.at(-1)!))
      assert.deepEqual(current.restore(JSON.stringify(next)), next)
      count++
    }
    assert.equal(count, finals)
  }
})

await test('[AC-003-05] В продолжениях учитываются память, знакомства, бенефис и судьба школы', () => {
  for (const [book, previous] of baselines) {
    const current = findStory(book.id)!
    const original = publication(book, previous)
    const edition = createStory({
      ...current,
      chapters: [...original.chapters, ...current.chapters.slice(book.chapters.length)],
    })
    let endings = 0
    for (const { game, count } of chapterRoutes(edition)) {
      if (edition.current(game).kind !== 'end') continue
      const chapter = edition.chapterIndex(game) + 1
      if (chapter <= book.chapters.length) continue
      const has = (id: string) => game.path.includes(id)
      const exactly = (group: string[], id: string) => assert.deepEqual(group.filter(has), [id])
      if (book.id === 'midnight') {
        if (chapter === 2) {
          exactly(
            ['m2-roof', 'm2-cup', 'm2-pear', 'm2-basket'],
            has('sunrise')
              ? 'm2-roof'
              : has('half')
                ? 'm2-cup'
                : has('new')
                  ? 'm2-pear'
                  : 'm2-basket',
          )
          assert.equal(has('m2-divide') || has('m2-pay'), has('encore'))
        }
        if (chapter === 4) {
          assert.equal(has('m4-intro'), has('encore') || previous === 1)
          assert.equal(has('m4-listen'), has('new') || has('m2-pay'))
          assert.equal(has('m4-piece'), has('half') || has('m2-divide'))
        }
        if (chapter === 5) {
          exactly(['m5-empty', 'm5-full'], has('m3-erase') ? 'm5-empty' : 'm5-full')
          exactly(['m5-jug', 'm5-coat'], has('m3-hands') ? 'm5-jug' : 'm5-coat')
        }
        if (chapter === 6) {
          for (const role of ['lorenzo', 'bianca', 'friends', 'solo'])
            assert.equal(has('m6-' + role), has('m4-' + role))
          assert.equal(has('m6-loss'), has('new') || has('m2-pay'))
          assert.equal(has('m6-halves'), has('half') || has('m2-divide'))
          assert.equal(has('m6-kiss-b') || has('m6-friend-b'), has('m4-bianca'))
          assert.equal(has('m6-kiss-l') || has('m6-friend-l'), has('m4-lorenzo'))
        }
      } else {
        if (chapter === 3)
          exactly(
            ['t3-oven', 't3-ferry', 't3-pier'],
            has('home') ? 't3-pier' : has('sugar') ? 't3-oven' : 't3-ferry',
          )
        if (chapter === 4) {
          exactly(
            ['t4-check', 't4-full', 't4-search', 't4-shipment'],
            has('home')
              ? 't4-check'
              : has('allLogs')
                ? 't4-full'
                : has('missingLogs')
                  ? 't4-search'
                  : 't4-shipment',
          )
          assert.equal(has('t4-watchman'), !has('school'))
          assert.equal(has('t4-first'), previous === 2 && has('sugar'))
          exactly(['t4-roof', 't4-ears'], has('t3-tower') ? 't4-roof' : 't4-ears')
        }
        if (chapter === 5) {
          assert.equal(has('t5-paper'), has('t4-photo'))
          assert.equal(has('t5-drawing'), has('t4-map'))
        }
        if (chapter === 6) assert.equal(has('t6-knot'), has('t6-touch'))
        if (chapter === 7) {
          exactly(['t7-yard', 't7-bridge'], has('t5-yard') ? 't7-yard' : 't7-bridge')
          exactly(['t7-order', 't7-knock'], has('t6-command') ? 't7-order' : 't7-knock')
        }
      }
      if (!edition.nextChapter(game)) endings += count
    }
    assert.equal(
      endings,
      book.id === 'midnight' ? [712704, 59392][previous] : [40960, 17408, 5120][previous],
    )
  }
})
