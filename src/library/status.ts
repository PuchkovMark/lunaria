import type { Progress, Story } from '../engine.ts'

export function catalogPoster(story: Pick<Story, 'poster' | 'cover' | 'heroes'>) {
  return story.poster ?? { art: story.cover, caption: story.heroes }
}

export function chapterStatus(story: Story, game: Progress | null) {
  if (!game) return { action: 'start', label: 'Начать историю', active: 0 } as const
  const index = story.chapterIndex(game)
  if (story.nextChapter(game))
    return { action: 'next', label: 'Следующая глава', active: index + 1 } as const
  if (story.current(game).kind === 'end')
    return { action: 'restart', label: 'Играть снова', active: index } as const
  return { action: 'resume', label: 'Продолжить', active: index } as const
}

export type Restart = {
  game: Progress
  owner?: string
} & ({ from: 'cover' | 'journal' } | { from: 'chapters'; index: number })

export function confirmRestart(
  story: Story,
  game: Progress | null,
  owner: string | undefined,
  request: Restart,
) {
  if (
    !game ||
    request.owner !== owner ||
    story.id !== request.game.storyId ||
    game.storyId !== story.id ||
    game.path.length !== request.game.path.length ||
    !game.path.every((id, index) => request.game.path[index] === id)
  )
    return null
  return request.from === 'chapters' ? story.restartChapter(game, request.index) : story.begin(game)
}
