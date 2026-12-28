import type { Story } from '../engine.ts'
import type { Restart } from '../library/status.ts'

type BookScreen = { kind: 'cover' | 'reader'; story: Story }
export type Screen =
  | { kind: 'catalog'; focusId?: string }
  | BookScreen
  | { kind: 'replay'; story: Story; movie: string; origin: BookScreen }

export type Panel = 'account' | 'settings' | 'about' | 'chapters' | 'gallery' | 'journal' | Restart
export type Navigation = {
  screen: Screen
  panel: Panel | null
  stopped: boolean
  returnFocus?: number | 'journal'
}
type Action =
  | { type: 'navigate'; story?: Story }
  | { type: 'read' }
  | { type: 'replay'; movie: string }
  | { type: 'back' }
  | { type: 'panel'; panel: Panel | null }
  | { type: 'close' }
  | { type: 'pause' }

export function startAt(story?: Story, panel: Panel | null = null): Navigation {
  return { screen: story ? { kind: 'cover', story } : { kind: 'catalog' }, panel, stopped: false }
}

export function navigate(state: Navigation, action: Action): Navigation {
  const { screen, panel } = state
  switch (action.type) {
    case 'panel':
      return { screen, panel: action.panel, stopped: state.stopped }
    case 'close': {
      if (panel && typeof panel === 'object' && panel.from !== 'cover') {
        return {
          ...state,
          panel: panel.from,
          returnFocus: panel.from === 'chapters' ? panel.index : 'journal',
        }
      }
      return { screen, panel: null, stopped: state.stopped }
    }
    case 'navigate':
      if (action.story) return startAt(action.story)
      return {
        screen: {
          kind: 'catalog',
          focusId: screen.kind === 'catalog' ? screen.focusId : screen.story.id,
        },
        panel: null,
        stopped: false,
      }
    case 'read':
      if (screen.kind !== 'cover' && screen.kind !== 'reader') return state
      return { screen: { kind: 'reader', story: screen.story }, panel: null, stopped: false }
    case 'replay':
      if (
        (screen.kind !== 'cover' && screen.kind !== 'reader') ||
        screen.story.scenes[action.movie]?.kind !== 'movie'
      )
        return state
      return {
        screen: { kind: 'replay', story: screen.story, movie: action.movie, origin: screen },
        panel: null,
        stopped: false,
      }
    case 'back':
      if (screen.kind === 'replay')
        return { screen: screen.origin, panel: 'gallery', stopped: false }
      return navigate(state, { type: 'navigate' })
    case 'pause':
      return { ...state, stopped: !state.stopped }
  }
}
