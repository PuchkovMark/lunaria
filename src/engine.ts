import { editionsOf, type Art, type Option, type Scene, type StoryData } from './story.ts'

export type Progress = {
  version: 1
  storyId: string
  path: string[]
  seen: Art[]
  endings: string[]
  movies: string[]
}

export const legacyStoryId = 'midnight'
export type Story = ReturnType<typeof createStory>

function optionsFor(scene: Extract<Scene, { kind: 'choice' }>, path: string[]) {
  return scene.options.filter((option) => option.needs?.every((id) => path.includes(id)) ?? true)
}

function destination(next: Extract<Scene, { kind: 'line' }>['next'], path: string[]) {
  if (typeof next === 'string') return next
  return (
    next.when.find((branch) => branch.needs.every((id) => path.includes(id)))?.to ?? next.otherwise
  )
}

// Scene IDs are local to one story. A complete path can span several chapters.
export function createStory(data: StoryData) {
  const { id: storyId, chapters, artwork, cover } = data
  const scenes: Record<string, Scene> = Object.create(null)
  const chapterOf = new Map<string, number>()
  const chapterIds = new Set<string>()
  const histories = chapters.map(editionsOf)
  const starts = new Map<string, number>()
  if (!chapters.length) throw new Error(storyId + ' — отсутствуют главы')
  for (const [index, chapter] of chapters.entries()) {
    if (chapterIds.has(chapter.id) || !Object.hasOwn(chapter.scenes, chapter.start))
      throw new Error(storyId + ' — повтор главы или неизвестное начало ' + chapter.id)
    chapterIds.add(chapter.id)
    const history = histories[index]!
    for (const edition of history) {
      if (
        !Object.hasOwn(edition.scenes, edition.start) ||
        history.some((other) => other !== edition && Object.hasOwn(other.scenes, edition.start))
      )
        throw new Error(storyId + ' — проверьте начала редакций ' + chapter.id)
      starts.set(edition.start, index)
      for (const [id, scene] of Object.entries(edition.scenes)) {
        if (chapterOf.has(id) && chapterOf.get(id) !== index)
          throw new Error(storyId + ' — повтор сцены ' + id)
        scenes[id] ??= scene
        chapterOf.set(id, index)
      }
    }
  }
  const chapterEndings = chapters.map((_, index) =>
    Object.keys(scenes).filter((id) => chapterOf.get(id) === index && scenes[id]!.kind === 'end'),
  )
  const finalIds = chapterEndings.at(-1)!

  function earned(game: Progress | null, index: number) {
    return game?.endings.filter((id) => chapterOf.get(id) === index) ?? []
  }

  function editionAt(game: Progress, index: number) {
    return histories[index]!.find((e) => game.path.includes(e.start)) ?? chapters[index]!
  }

  function isPrevious(game: Progress | null, index: number) {
    return !!game && !!chapters[index] && editionAt(game, index) !== chapters[index]
  }

  function chapterStartingAt(id: string) {
    const index = starts.get(id)
    return index === undefined ? undefined : chapters[index]
  }

  // Один и тот же ID внутри главы может вести дальше по разным редакциям.
  function sceneAt(game: Progress, id: string): Scene {
    const index = chapterOf.get(id)!
    return editionAt(game, index).scenes[id]!
  }

  function current(game: Progress): Scene {
    return sceneAt(game, game.path.at(-1)!)
  }

  function chapterIndex(game: Progress | null) {
    return game ? chapterOf.get(game.path.at(-1)!)! : 0
  }

  function nextChapter(game: Progress) {
    return current(game).kind === 'end' ? chapters[chapterIndex(game) + 1] : undefined
  }

  function visit(game: Progress, id: string): Progress {
    const path = [...game.path, id]
    const scene = sceneAt({ ...game, path }, id)
    const images = scene.kind === 'movie' ? scene.shots.map((s) => s.art) : [scene.art]
    return {
      ...game,
      path,
      seen: [...new Set([...game.seen, ...images])],
      movies:
        scene.kind === 'movie' ? [...new Set([...game.movies, scene.replayAs ?? id])] : game.movies,
      endings: scene.kind === 'end' ? [...new Set([...game.endings, id])] : game.endings,
    }
  }

  function startAt(id: string, old?: Progress | null): Progress {
    const kept = old?.storyId === storyId ? old : null
    return visit(
      {
        version: 1,
        storyId,
        path: [],
        seen: kept?.seen ?? [cover],
        endings: kept?.endings ?? [],
        movies: kept?.movies ?? [],
      },
      id,
    )
  }

  function begin(old?: Progress | null) {
    return startAt(chapters[0]!.start, old)
  }

  function available(game: Progress): Option[] {
    const scene = current(game)
    if (scene.kind !== 'choice') return []
    return optionsFor(scene, game.path)
  }

  function nextId(game: Progress) {
    const scene = current(game)
    if (scene.kind === 'choice') return
    if (scene.kind === 'end') return nextChapter(game)?.start
    return destination(scene.next, game.path)
  }

  function advance(game: Progress, choice?: string): Progress {
    const scene = current(game)
    if (scene.kind === 'choice') {
      const option = available(game).find((o) => o.to === choice)
      return option ? visit(game, option.to) : game
    }
    if (choice !== undefined) return game
    const next = nextId(game)
    return next ? visit(game, next) : game
  }

  function rewind(game: Progress): Progress {
    const last = game.path.slice(0, -1).findLastIndex((id) => sceneAt(game, id).kind === 'choice')
    return last === -1 ? game : { ...game, path: game.path.slice(0, last + 1) }
  }

  function restartChapter(game: Progress, index: number): Progress {
    const chapter = chapters[index]
    if (!chapter) return game
    const start = game.path.findIndex((id) => chapterOf.get(id) === index)
    return start < 0 ? game : visit({ ...game, path: game.path.slice(0, start) }, chapter.start)
  }

  // Replay checks both gated choices and chapter boundaries, including older saves.
  function restore(raw: string | null): Progress | null {
    if (!raw) return null
    let value: Partial<Progress> | null
    try {
      value = JSON.parse(raw)
    } catch {
      return null
    }
    if (
      value?.version !== 1 ||
      (value.storyId === undefined ? storyId !== legacyStoryId : value.storyId !== storyId) ||
      !Array.isArray(value.path) ||
      typeof value.path[0] !== 'string' ||
      starts.get(value.path[0]) !== 0 ||
      value.path.length > chapterOf.size ||
      !Array.isArray(value.seen) ||
      !value.seen.every((id) => typeof id === 'string' && Object.hasOwn(artwork, id)) ||
      !Array.isArray(value.endings) ||
      !value.endings.every((id) => typeof id === 'string' && scenes[id]?.kind === 'end')
    )
      return null
    const movies = value.movies ?? []
    if (
      !Array.isArray(movies) ||
      !movies.every((id) => typeof id === 'string' && scenes[id]?.kind === 'movie')
    )
      return null
    // Одно чтение пути. Проверяем каждый следующий ID до добавления в историю,
    // не копируя все предыдущие реплики и открытия заново на каждом шаге.
    const run = startAt(value.path[0])
    const seen = new Set<string>([...value.seen, ...run.seen])
    const endings = new Set<string>([...value.endings, ...run.endings])
    const found = new Set<string>(run.movies)
    let index = 0
    let edition = editionAt(run, 0)
    let scene = edition.scenes[edition.start]!
    for (const id of value.path.slice(1)) {
      if (typeof id !== 'string') return null
      if (scene.kind === 'end') {
        if (starts.get(id) !== index + 1) return null
        const from = histories[index]!.indexOf(edition)
        const versions = histories[++index]!
        const to = versions.findIndex((e) => e.start === id)
        if (to < 0 || to > from) return null
        edition = versions[to]!
      } else if (scene.kind === 'choice') {
        if (!optionsFor(scene, run.path).some((o) => o.to === id)) return null
      } else if (destination(scene.next, run.path) !== id) return null
      if (!Object.hasOwn(edition.scenes, id)) return null
      scene = edition.scenes[id]!
      run.path.push(id)
      if (scene.kind === 'movie') {
        found.add(scene.replayAs ?? id)
        for (const shot of scene.shots) seen.add(shot.art)
      } else {
        seen.add(scene.art)
        if (scene.kind === 'end') endings.add(id)
      }
    }
    const replays = movies.map((id: string) => {
      const scene = scenes[id]!
      return scene.kind === 'movie' ? (scene.replayAs ?? id) : id
    })
    return {
      ...run,
      movies: [...new Set([...replays, ...found])],
      seen: [...seen],
      endings: [...endings],
    }
  }

  return {
    ...data,
    scenes,
    chapterEndings,
    finalIds,
    earned,
    editionAt,
    chapterStartingAt,
    isPrevious,
    sceneAt,
    current,
    chapterIndex,
    nextChapter,
    nextId,
    begin,
    available,
    advance,
    rewind,
    restartChapter,
    restore,
  }
}
