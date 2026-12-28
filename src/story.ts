export type Art = string
export type Mood = 'canal' | 'dance' | 'palace'
export type Shot = {
  art: Art
  text: string
  ms: number
  effect?: 'chime' | 'stars' | 'candle' | 'lights'
}
export type Option = { label: string; to: string; needs?: string[] }
type Next = string | { when: { needs: string[]; to: string }[]; otherwise: string }
export type Scene =
  | { kind: 'line'; art: Art; speaker: string; text: string; next: Next; note?: string }
  | { kind: 'choice'; art: Art; text: string; options: Option[] }
  | {
      kind: 'movie'
      title: string
      mood: Mood
      shots: Shot[]
      next: Next
      replayAs?: string
      video?: string
    }
  | { kind: 'end'; art: Art; title: string; text: string }

export function line(art: Art, text: string, next: Next, speaker = '', note?: string): Scene {
  return { kind: 'line', art, text, next, speaker, note }
}

export type Edition = {
  start: string
  scenes: Record<string, Scene>
  previous?: Edition
}

export type Chapter = Edition & {
  id: string
  title: string
}

// От самой новой редакции до самой первой публикации.
export function editionsOf(chapter: Chapter): Edition[] {
  const history: Edition[] = []
  for (let e: Edition | undefined = chapter; e; e = e.previous) {
    if (history.includes(e)) throw new Error('Цикл редакций ' + chapter.id)
    history.push(e)
  }
  return history
}

// Неподвижная опубликованная редакция остаётся доступна старым сохранениям.
export function expand(
  previous: Chapter,
  start: string,
  links: Record<string, Next>,
  additions: Record<string, Scene>,
): Chapter {
  const scenes = { ...previous.scenes }
  const opening = scenes[previous.start]!
  delete scenes[previous.start]
  scenes[start] =
    opening.kind === 'movie'
      ? { ...opening, replayAs: opening.replayAs ?? previous.start }
      : opening
  for (const [id, next] of Object.entries(links)) {
    const scene = scenes[id]
    if (!scene || (scene.kind !== 'line' && scene.kind !== 'movie'))
      throw new Error('Неизвестный переход из ' + id)
    scenes[id] = { ...scene, next }
  }
  return { ...previous, previous, start, scenes: { ...scenes, ...additions } }
}

export type Passage = readonly [art: Art, text: string, speaker?: string]

// Дополнение следует за одной репликой. Старые записи по-прежнему идут прямо к её продолжению.
export function revise(
  chapter: Chapter,
  revision: string,
  passages: Record<string, readonly Passage[]>,
): Chapter {
  const links: Record<string, Next> = {}
  const extra: Record<string, Scene> = {}
  for (const [anchor, rows] of Object.entries(passages)) {
    const scene = chapter.scenes[anchor]
    if (scene?.kind !== 'line' || !rows.length || anchor === chapter.start)
      throw new Error('Недопустимое место вставки ' + anchor)
    const prefix = revision + '-' + anchor + '-'
    links[anchor] = prefix + 1
    for (const [i, [art, text, speaker]] of rows.entries()) {
      const next = i + 1 < rows.length ? prefix + (i + 2) : scene.next
      extra[prefix + (i + 1)] = line(art, text, next, speaker)
    }
  }
  return expand(chapter, revision + '-' + chapter.start.replace(/^r[0-9]+-/, ''), links, extra)
}

export type StoryData = {
  id: string
  title: string
  motif?: 'mask' | 'compass'
  roses?: { art: Art[]; moods: Mood[] }
  heroes: string
  journal: string
  genre: string
  description: string[]
  poster?: { art: Art; caption: string; position?: string }
  cover: Art
  illustration: Art
  artwork: Record<Art, string>
  moods: Record<Art, Mood>
  chapters: Chapter[]
}
