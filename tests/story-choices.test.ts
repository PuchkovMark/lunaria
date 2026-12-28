import test from 'node:test'
import assert from 'node:assert/strict'
import { createStory, type Progress, type Story } from '../src/engine.ts'
import { north, venice } from './fixtures/continuations.ts'
import { tide } from '../src/stories/tide/index.ts'
import { signal } from '../src/stories/tide/signal.ts'
import { chapterStats, walk } from '../scripts/routes.ts'

function consequence(game: Progress, options: string[], expected: string) {
  assert.deepEqual(
    game.path.filter((id) => options.includes(id)),
    [expected],
    game.path.join('/'),
  )
}

await test('[AC-003-06] Решения каждой расширенной главы сохраняются на всех путях', () => {
  for (const story of [venice, north]) {
    for (const { game } of walk(story)) {
      const scene = story.current(game)
      if (scene.kind !== 'end') continue
      const chapter = story.chapters[story.chapterIndex(game)]!
      const { decisions } = chapterStats(story, game)
      assert.equal(
        decisions,
        story === venice
          ? 7
          : chapter.id === 'signal'
            ? game.path.includes('boat')
              ? 3
              : 2
            : game.path.includes('past')
              ? 1
              : game.path.includes('dateSonya')
                ? 4
                : 3,
      )
      assert.deepEqual(story.restore(JSON.stringify(game)), game)
    }
  }
})

await test('[AC-001-02] Бьянка, Лоренцо и дружба сохраняют условия полуночи на каждом пути', () => {
  const outcomes = {
    visit: 'knot',
    write: 'salutation',
    barefoot: 'slipper',
    duet: 'tuning',
    note: 'debtNote',
    portraits: 'drawing',
  }
  let total = 0
  for (const { game, choices } of walk(venice)) {
    const has = (id: string) => choices.includes(id)
    if (game.path.at(-1) === 'decide') {
      const expected = ['forget', 'again']
      if (has('share')) expected.push('split')
      if (has('glass') && has('share') && has('close')) expected.push('reflect')
      assert.deepEqual(
        venice
          .available(game)
          .map((o) => o.to)
          .sort(),
        expected.sort(),
      )
      assert.equal(game.path.includes('echo'), has('close'))
    }
    if (venice.current(game).kind !== 'end') continue
    total++
    consequence(game, ['chair', 'solo'], has('announce') ? 'chair' : 'solo')
    const branch = has('alone')
      ? ['visit', 'write']
      : has('bianca')
        ? ['barefoot', 'duet']
        : ['note', 'portraits']
    const decision = Object.keys(outcomes).find(has)!
    assert.ok(branch.includes(decision))
    consequence(game, Object.values(outcomes), outcomes[decision as keyof typeof outcomes])
    assert.ok(game.path.includes('shipyard'))
    assert.deepEqual(venice.restore(JSON.stringify(venice.rewind(game))), venice.rewind(game))
  }
  assert.equal(total, 252)
})

function checkLandfall(book: Story, start?: Progress) {
  let total = 0
  for (const { game } of walk(book, start)) {
    const has = (id: string) => game.path.includes(id)
    if (game.path.at(-1) === 'guide') {
      assert.deepEqual(
        book.available(game).map((o) => o.to),
        has('callsign') ? ['pie', 'lantern', 'past'] : ['lantern', 'past'],
      )
      assert.equal(has('boat'), has('phone') && has('position'))
      consequence(game, ['raft', 'axe'], has('row') ? 'raft' : 'axe')
      assert.equal(has('shadows'), has('phone'))
      assert.equal(has('blotter'), has('logbook'))
    }
    if (book.current(game).kind !== 'end' || book.nextChapter(game)) continue
    total++
    const end = game.path.at(-1)
    assert.equal(end, has('past') ? 'home' : has('pie') ? 'sugar' : 'morning')
    if (has('past')) {
      assert.equal(has('greet'), false)
      continue
    }
    consequence(game, ['allLogs', 'missingLogs'], has('row') ? 'allLogs' : 'missingLogs')
    consequence(
      game,
      ['secondKiss', 'letters', 'oldLetters'],
      has('kissErik') ? 'secondKiss' : has('intro') ? 'oldLetters' : 'letters',
    )
    assert.equal(has('cinema'), has('hug'))
    assert.equal(has('dance'), has('good'))
    assert.equal(has('things'), has('quiet'))
    assert.equal(has('ticket'), has('voyage'))
    assert.equal(has('buns'), has('sunday'))
    assert.equal(has('oldSkating'), has('intro'))
    assert.equal(has('oven'), has('pie') && has('hug'))
    assert.equal(has('kissSonya'), has('dateSonya'))
    assert.equal(has('rehearsal'), has('threeFriends'))
    assert.deepEqual(book.restore(JSON.stringify(game)), game)
  }
  return total
}

await test('[AC-003-05] После посадки возможны обе любовные линии и дружба независимо от сигнала', () => {
  assert.equal(checkLandfall(north), 40)
  const published = createStory({ ...tide, chapters: [signal] })
  for (const { game } of walk(published)) {
    if (published.current(game).kind !== 'end') continue
    const next = north.advance(game)
    assert.deepEqual(north.restore(JSON.stringify(next)), next)
    assert.equal(checkLandfall(north, next), game.path.includes('callsign') ? 11 : 6)
  }
})

await test('[AC-001-03] Откат и перезагрузка убирают последствия сближения с прежним партнёром', () => {
  for (const [book, prior, before, replacement, consequenceId, discarded] of [
    [venice, 'slipper', 'company', 'friends', 'debtNote', 'bianca'],
    [north, 'ticket', 'greet', 'kissErik', 'secondKiss', 'dateSonya'],
  ] as const) {
    const path = Array.from(walk(book)).find(({ game }) => game.path.at(-1) === prior)!.game
    let back = path
    while (back.path.at(-1) !== before) {
      const next = book.rewind(back)
      assert.notEqual(next, back)
      back = next
    }
    const changed = book.advance(book.restore(JSON.stringify(back))!, replacement)
    const alternate = Array.from(walk(book, changed)).find(
      ({ game }) => game.path.at(-1) === consequenceId,
    )!.game
    assert.deepEqual(book.restore(JSON.stringify(alternate)), alternate)
    assert.ok(!alternate.path.includes(discarded))
    assert.ok(!alternate.path.includes(prior))
    assert.ok(path.seen.every((id) => alternate.seen.includes(id)))
  }
})
