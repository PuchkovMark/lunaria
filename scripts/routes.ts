import assert from 'node:assert/strict'
import { editionsOf } from '../src/story.ts'
import { catalog, findStory } from '../src/catalog.ts'
import { createStory, type Progress, type Story } from '../src/engine.ts'

// Одинаковые сцены после разных решений могут открывать разные ответы.
export function* walk(
  story: Story,
  game = story.begin(),
  choices: string[] = [],
  through = story.chapters.length - 1,
): Generator<{ game: Progress; choices: string[] }> {
  const id = game.path.at(-1)!
  assert(!game.path.slice(0, -1).includes(id), 'Цикл в ' + game.path.join(' → '))
  yield { game, choices }
  const scene = story.current(game)
  if (scene.kind === 'end' && story.chapterIndex(game) === through) return
  function step(to: string) {
    assert(Object.hasOwn(story.scenes, to), 'Нет перехода ' + id + ' → ' + to)
    const next = story.advance(game, scene.kind === 'choice' ? to : undefined)
    assert.notEqual(next, game, 'Переход отклонён ' + id + ' → ' + to)
    assert.equal(next.path.at(-1), to, 'Неверный переход из ' + id)
    return next
  }
  if (scene.kind === 'choice') {
    const options = story.available(game)
    assert(options.length >= 2, 'Меньше двух вариантов на пути ' + game.path.join(' → '))
    for (const { to } of options) yield* walk(story, step(to), [...choices, to], through)
  } else {
    const next = story.nextId(game)
    if (next) yield* walk(story, step(next), choices, through)
  }
}

// За границей главы два пути эквивалентны только по фактам, которые
// проверяют ВСЕ оставшиеся главы. На следующем шаге остаётся реальный путь.
export function futureFacts(story: Story, index: number) {
  const facts = new Set<string>()
  for (const chapter of story.chapters.slice(index + 1)) {
    for (const scene of Object.values(chapter.scenes)) {
      const branches =
        scene.kind === 'choice'
          ? scene.options
          : scene.kind !== 'end' && typeof scene.next !== 'string'
            ? scene.next.when
            : []
      for (const option of branches) for (const id of option.needs ?? []) facts.add(id)
    }
  }
  return facts
}

export function* chapterRoutes(story: Story, start = story.begin()) {
  let entries = [{ game: start, count: 1 }]
  for (let index = story.chapterIndex(start); index < story.chapters.length; index++) {
    const facts = futureFacts(story, index)
    const next = new Map<string, { game: Progress; count: number }>()
    for (const entry of entries) {
      for (const { game, choices } of walk(story, entry.game, [], index)) {
        yield { game, choices, count: entry.count }
        if (!story.nextChapter(game)) continue
        const key = JSON.stringify(game.path.filter((id) => facts.has(id)).sort())
        const prior = next.get(key)
        if (prior) prior.count += entry.count
        else next.set(key, { game: story.advance(game), count: entry.count })
      }
    }
    entries = [...next.values()]
  }
}

export function chapterStats(story: Story, game: Progress) {
  const index = story.chapterIndex(game)
  const edition = story.editionAt(game, index)
  let words = 0
  let decisions = 0
  for (const id of game.path) {
    const scene = edition.scenes[id]
    if (!scene) continue
    if (scene.kind === 'choice') decisions++
    const text =
      scene.kind === 'movie' ? scene.shots.map((shot) => shot.text).join(' ') : scene.text
    words += text.match(/[\p{L}\p{N}]+(?:[-‑][\p{L}\p{N}]+)*/gu)?.length ?? 0
  }
  return { words, decisions }
}

// Каждый исторический префикс можно продолжить в новой редакции.
// Соседние главы могли выходить в разное время и иметь разное число редакций.
export function* readings(story: Story) {
  yield { book: story, label: 'новое чтение' }
  const histories = story.chapters.map(editionsOf)
  for (let depth = 1; depth < Math.max(...histories.map((h) => h.length)); depth++) {
    const earlier = story.chapters.map((chapter, i) => {
      const versions = histories[i]!
      return { ...chapter, ...(versions[depth] ?? versions.at(-1)!), previous: undefined }
    })
    for (let length = 1; length <= earlier.length; length++) {
      if (!histories[length - 1]![depth]) continue
      const chapters = [...earlier.slice(0, length), ...story.chapters.slice(length)]
      const label = 'прежнее чтение · редакций назад ' + depth + ' · глав ' + length
      yield { book: createStory({ ...story, chapters }), label }
    }
  }
}

function editions(story: Story) {
  const visited = new Set<string>()
  for (const { book, label } of readings(story)) report(book, label, visited)
  console.log(
    'Уникальных ID во всех редакциях',
    visited.size,
    'из',
    Object.keys(story.scenes).length,
  )
}

function report(story: Story, label: string, allScenes: Set<string>) {
  console.log('\n' + story.title + ' (' + story.id + ') · ' + label)
  const counts = new Map<string, number>()
  const visited = new Set<string>()
  let total = 0
  const ranges = new Map<string, { words: number[]; decisions: number[]; count: number }>()
  for (const { game, count } of chapterRoutes(story)) {
    const id = game.path.at(-1)!
    visited.add(id)
    allScenes.add(id)
    const scene = story.current(game)
    if (scene.kind !== 'end') continue
    const { words, decisions } = chapterStats(story, game)
    const title = story.chapters[story.chapterIndex(game)]!.title
    const range = ranges.get(title) ?? { words: [], decisions: [], count: 0 }
    range.words.push(words)
    range.decisions.push(decisions)
    range.count += count
    ranges.set(title, range)
    if (story.nextChapter(game)) continue
    counts.set(id, (counts.get(id) ?? 0) + count)
    total += count
  }
  for (const [title, { words, decisions, count }] of ranges) {
    console.log(
      title,
      '· Слов',
      Math.min(...words),
      '–',
      Math.max(...words),
      '· Решений',
      Math.min(...decisions),
      '–',
      Math.max(...decisions),
      '· Путей',
      count,
    )
  }
  console.log('Сцен пройдено', visited.size, '· Маршрутов', total)
  for (const [id, count] of counts) console.log(id, '×', count)
}

if (import.meta.main) {
  const id = process.argv[2]
  if (!id) catalog.forEach(editions)
  else {
    const selected = findStory(id)
    assert(selected, 'Нет истории ' + id)
    editions(selected)
  }
}
