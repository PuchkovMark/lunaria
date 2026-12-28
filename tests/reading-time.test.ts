import assert from 'node:assert/strict'
import test from 'node:test'
import { readingTime } from '../scripts/reading-time.ts'
import { createStory } from '../src/engine.ts'
import { catalog } from '../src/catalog.ts'
import { line } from '../src/story.ts'

await test('[AC-003-06] Время учитывает предложенные ответы и длительность показанного фильма один раз', () => {
  const book = createStory({
    ...catalog[0]!,
    chapters: [
      {
        id: 'sample',
        title: 'Проба',
        start: 'begin',
        scenes: {
          begin: {
            kind: 'choice',
            art: 'cover',
            text: 'Начать',
            options: [
              { label: 'Да', to: 'yes' },
              { label: 'Нет', to: 'no' },
              { label: 'Ещё один ответ', to: 'later', needs: ['yes'] },
            ],
          },
          yes: {
            kind: 'movie',
            title: 'А',
            mood: 'canal',
            shots: [{ art: 'cover', ms: 6000, text: 'Длинная подпись к ролику' }],
            next: 'end',
          },
          no: line('cover', 'Один два три', 'end'),
          end: { kind: 'end', art: 'cover', title: 'Финал', text: 'Раз два три' },
        },
      },
    ],
  })
  const result = readingTime(book)
  assert.equal(result.total, 2)
  // Три слова, секунда на смену и пять на выбор. Две секунды на финал.
  assert.equal(result.short.minutes, 11 / 60)
  assert.equal(result.long.minutes, 15 / 60)
  assert.equal(result.withoutFilms, 9 / 60)
  assert.deepEqual(result.short.choices, ['no'])
})

await test('[AC-003-06] Длительность одного прохождения всех трёх книг, включая быстрый путь без видео', () => {
  const totals: Record<string, number> = { midnight: 712704, tide: 40960, plate: 1536 }
  for (const book of catalog) {
    const { total, short, typical, long, withoutFilms } = readingTime(book)
    assert.equal(total, totals[book.id])
    if (book.id === 'plate') {
      assert.ok(withoutFilms > 60, String(withoutFilms))
      assert.ok(typical.minutes >= 75 && typical.minutes <= 90, String(typical.minutes))
    } else {
      assert.ok(short.minutes >= 55, book.id + ' ' + short.minutes)
      assert.ok(long.minutes <= 70, book.id + ' ' + long.minutes)
    }
  }
})
