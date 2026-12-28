import type { Progress } from '../engine.ts'

export type User = { id: string; name: string; kind: 'web' | 'vk' }
export type Saved = { game: Progress; revision: number; updatedAt: string }
export type Profile = { user: User; saves: Saved[]; token?: string }
export type Slot = {
  game: Progress
  revision: number
  dirty: boolean
  conflict?: Saved
  alternative?: Progress
}
export type Slots = Record<string, Slot>

export function combine(selected: Progress, other: Progress): Progress {
  return {
    ...selected,
    seen: [...new Set([...selected.seen, ...other.seen])],
    endings: [...new Set([...selected.endings, ...other.endings])],
    movies: [...new Set([...selected.movies, ...other.movies])],
  }
}

export function reconcile(local: Slot | undefined, remote: Saved | undefined): Slot {
  if (local?.alternative) return local
  if (!remote) {
    if (!local) throw new Error('save')
    return { game: local.game, revision: 0, dirty: true }
  }
  if (local?.dirty && JSON.stringify(local.game) !== JSON.stringify(remote.game)) {
    if (local.revision !== remote.revision) return { ...local, conflict: remote }
    return { game: local.game, revision: local.revision, dirty: true }
  }
  return { game: remote.game, revision: remote.revision, dirty: false }
}
