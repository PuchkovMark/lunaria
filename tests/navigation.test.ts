import { oldGame } from './fixtures/published.ts'
import { navigate, startAt } from '../src/app/navigation.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createStory } from '../src/engine.ts'
import { tide } from '../src/stories/tide/index.ts'
import { signal } from '../src/stories/tide/signal.ts'
import { walk } from '../scripts/routes.ts'
import {
  catalogPoster,
  chapterStatus,
  confirmRestart,
  type Restart,
} from '../src/library/status.ts'

const story = createStory(tide)
const book = createStory({ ...tide, chapters: [signal] })

await test('[AC-003-05] На месте повтора появляется продолжение после выпуска главы', () => {
  assert.equal(chapterStatus(story, null).action, 'start')
  assert.equal(chapterStatus(story, story.begin()).action, 'resume')
  const ends = Array.from(walk(book)).filter(({ game }) => book.current(game).kind === 'end')
  assert.equal(ends.length, 2)
  for (const { game } of ends) {
    assert.equal(chapterStatus(book, game).action, 'restart')
    assert.deepEqual(chapterStatus(story, game), {
      action: 'next',
      active: 1,
      label: 'Следующая глава',
    })
  }
})

await test('[AC-003-04] Подтверждение повтора действительно только для выбранного пути и владельца', () => {
  const end = Array.from(walk(story, story.begin(), [], 1)).find(
    ({ game }) => game.path.at(-1) === 'sugar',
  )!.game
  const request: Restart = { from: 'cover', game: end, owner: 'nika' }
  assert.equal(confirmRestart(story, end, undefined, request), null)
  assert.equal(confirmRestart(story, end, 'livia', request), null)
  assert.equal(confirmRestart(story, story.rewind(end), 'nika', request), null)
  assert.deepEqual(confirmRestart(story, structuredClone(end), 'nika', request), {
    ...end,
    path: ['r5-watchman'],
  })
  const chapter = confirmRestart(story, end, 'nika', { ...request, from: 'chapters', index: 1 })!
  assert.equal(chapter.path.at(-1), story.chapters[1]!.start)
  assert.ok(chapter.path.includes('callsign'))
  assert.deepEqual(chapter.endings, end.endings)
})

await test('[AC-003-10] Выход из повтора возвращает к галерее, выход из чтения — к обложкам', () => {
  const cover = navigate(startAt(), { type: 'navigate', story })
  const reading = navigate(cover, { type: 'read' })
  for (const origin of [cover, reading]) {
    const gallery = navigate(origin, { type: 'panel', panel: 'gallery' })
    const preview = navigate(gallery, { type: 'replay', movie: 'intro' })
    assert.equal(preview.screen.kind, 'replay')
    assert.equal(preview.panel, null)
    const paused = navigate(preview, { type: 'pause' })
    assert.deepEqual(navigate(paused, { type: 'back' }), gallery)
    const back = navigate(paused, { type: 'navigate' })
    assert.deepEqual(back, {
      screen: { kind: 'catalog', focusId: 'tide' },
      panel: null,
      stopped: false,
    })
  }
  assert.deepEqual(navigate(reading, { type: 'back' }).screen, { kind: 'catalog', focusId: 'tide' })
  assert.equal(navigate(reading, { type: 'replay', movie: 'request' }), reading)
})

await test('[AC-003-04] Отмена возвращает к источнику повтора', () => {
  const game = story.begin()
  for (const from of ['journal', 'chapters', 'cover'] as const) {
    const source = from === 'chapters' ? { from, index: 0, game } : { from, game }
    const active = navigate(startAt(story), { type: 'panel', panel: source })
    const closed = navigate(active, { type: 'close' })
    assert.equal(closed.panel, from === 'cover' ? null : from)
    assert.equal(
      closed.returnFocus,
      from === 'chapters' ? 0 : from === 'journal' ? 'journal' : undefined,
    )
  }
})

await test('[AC-003-04] Из прежней версии повтор ведёт в расширенную, продолжение сохраняет текущий путь', () => {
  const old = oldGame('tide', 'guide')
  assert.equal(chapterStatus(story, old).action, 'resume')
  const request: Restart = { from: 'chapters', game: old, index: 1 }
  const again = confirmRestart(story, old, undefined, request)!
  assert.equal(again.path.at(-1), 'r5-scarf')
  assert.deepEqual(again.path.slice(0, -1), old.path.slice(0, old.path.indexOf('beams')))
  assert.equal(confirmRestart(story, again, undefined, request), null)
  assert.equal(confirmRestart(story, old, 'new', request), null)
  assert.equal(story.advance(oldGame('tide', 'watch')).path.at(-1), 'r5-scarf')
  assert.equal(story.begin().path[0], 'r5-watchman')
})

await test('[AC-003-01] Книга без постера показывает обложку и героев', () => {
  assert.deepEqual(catalogPoster({ heroes: 'Герои', cover: 'book' }), {
    art: 'book',
    caption: 'Герои',
  })
})
