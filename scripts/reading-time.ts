import { catalog } from '../src/catalog.ts'
import type { Progress, Story } from '../src/engine.ts'
import { futureFacts, walk } from './routes.ts'

function count(text: string) {
  return text.match(/[\p{L}\p{N}]+(?:[-‑][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

type Segment = {
  reading: number
  film: number
  choices: string[]
  following: Segment[]
}

// Единица времени — треть миллисекунды. При 180 словах в минуту слово занимает ровно 1000 единиц.
function timing(story: Story, game: Progress) {
  const chapter = story.chapters[story.chapterIndex(game)]!
  let reading = 0
  let film = 0
  for (let i = game.path.indexOf(chapter.start); i < game.path.length; i++) {
    const scene = chapter.scenes[game.path[i]!]!
    if (scene.kind === 'movie') {
      for (const shot of scene.shots) film += shot.ms * 3
      continue
    }
    reading += count(scene.text) * 1000 + 3000
    if (scene.kind !== 'choice') continue
    reading += 15000
    const before = { ...game, path: game.path.slice(0, i + 1) }
    for (const { label } of story.available(before)) reading += count(label) * 1000
  }
  return { reading, film }
}

// Объединяем только одинаковые продолжения. Длина уже прочитанной части остаётся у каждого пути.
function segments(story: Story) {
  const chapters = story.chapters.map((_, i) => ({
    facts: futureFacts(story, i - 1),
    cache: new Map<string, Segment[]>(),
  }))
  function explore(entry: Progress): Segment[] {
    const index = story.chapterIndex(entry)
    const { facts, cache } = chapters[index]!
    const key = JSON.stringify(entry.path.filter((id) => facts.has(id)).sort())
    const found = cache.get(key)
    if (found) return found
    const variants: Segment[] = []
    for (const { game, choices } of walk(story, entry, [], index)) {
      if (story.current(game).kind !== 'end') continue
      const following = story.nextChapter(game) ? explore(story.advance(game)) : []
      variants.push({ ...timing(story, game), choices, following })
    }
    cache.set(key, variants)
    return variants
  }
  return explore(story.begin())
}

type Example = { minutes: number; choices: string[]; count: number }

export function readingTime(story: Story) {
  const distribution = new Map<number, Example>()
  let total = 0
  let shortestText = Infinity
  const choices: string[] = []
  function visit(variants: Segment[], previous: number, movies: number) {
    for (const segment of variants) {
      const reading = previous + segment.reading
      const film = movies + segment.film
      const length = choices.length
      choices.push(...segment.choices)
      if (segment.following.length) visit(segment.following, reading, film)
      else {
        total++
        shortestText = Math.min(shortestText, reading)
        const duration = reading + film
        const known = distribution.get(duration)
        if (known) known.count++
        else
          distribution.set(duration, {
            minutes: duration / 180000,
            choices: [...choices],
            count: 1,
          })
      }
      choices.length = length
    }
  }
  visit(segments(story), 0, 0)
  const ordered = [...distribution.values()].sort((a, b) => a.minutes - b.minutes)
  let passed = 0
  const typical = ordered.find((sample) => {
    passed += sample.count
    return passed >= total / 2
  })!
  return {
    total,
    short: ordered[0]!,
    typical,
    long: ordered.at(-1)!,
    withoutFilms: shortestText / 180000,
  }
}

if (import.meta.main) {
  for (const story of catalog) {
    const times = readingTime(story)
    console.log(
      story.title,
      '· путей',
      times.total,
      '· минимум без видео',
      times.withoutFilms.toFixed(2),
      'мин',
    )
    for (const [label, run] of [
      ['Короткий', times.short],
      ['Типичный', times.typical],
      ['Длинный', times.long],
    ] as const) {
      console.log(label, run.minutes.toFixed(2), 'мин ·', run.choices.join(' → '))
    }
  }
}
