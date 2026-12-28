import { legacyStoryId, type Progress } from '../engine.ts'
import { catalog } from '../catalog.ts'

export const defaults = { muted: false, music: 65, effects: 60, large: false, still: false }
export type Settings = typeof defaults

export function settings(raw: string | null): Settings {
  if (!raw) return defaults
  try {
    const state = JSON.parse(raw)
    const level = (amount: unknown, fallback: number) =>
      typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 && amount <= 100
        ? amount
        : fallback
    return {
      muted: state.muted === true,
      large: state.large === true,
      still: state.still === true,
      music: level(state.music, defaults.music),
      effects: level(state.effects, defaults.effects),
    }
  } catch {
    return defaults
  }
}

// Keep the original key so the first published chapter needs no destructive migration.
function gameKey(id: string) {
  return id === legacyStoryId ? 'lunaria:game' : 'lunaria:game:' + id
}

export function readLocal() {
  const games: Record<string, Progress | null> = Object.create(null)
  const damaged: string[] = []
  try {
    for (const story of catalog) {
      const raw = localStorage.getItem(gameKey(story.id))
      games[story.id] = story.restore(raw)
      if (raw && !games[story.id]) damaged.push(story.id)
    }
    return {
      games,
      damaged,
      prefs: settings(localStorage.getItem('lunaria:prefs')),
      warning: '',
    }
  } catch {
    return {
      games,
      damaged,
      prefs: defaults,
      warning: 'Хранилище недоступно. Прогресс сохранится только до закрытия страницы.',
    }
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export const saveGame = (game: Progress) => write(gameKey(game.storyId), JSON.stringify(game))
export const saveActive = (id: string) => write('lunaria:active', id)
export const saveSettings = (prefs: Settings) => write('lunaria:prefs', JSON.stringify(prefs))
