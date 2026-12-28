import type { Progress } from '../engine.ts'
import { inVK } from '../device/platform.ts'
import {
  forgetSlots,
  mergeProfile,
  rememberedUser,
  readSlots,
  remember,
  storeSlots,
  unpack,
} from './cache.ts'
import { combine, reconcile, type Profile, type Saved, type Slots, type User } from './model.ts'

export const cloudEnabled = import.meta.env.MODE === 'server'
export const vkReturn =
  cloudEnabled && !inVK && ['#vk-ok', '#vk-error'].includes(location.hash) ? location.hash : ''
type Connection = 'ready' | 'checking' | 'offline' | 'expired' | 'incompatible'
type State = {
  user: User | null
  slots: Slots
  connection: Connection
  cacheFailed: boolean
  changing: boolean
  vkFailed: boolean
}
type Method = 'login' | 'register' | 'vk' | 'callback'

export const dirty = (state: State) => Object.values(state.slots).some((slot) => slot.dirty)
export const conflict = (state: State) =>
  Object.values(state.slots).find((slot) => slot.conflict || slot.alternative)

export function description(state: State) {
  if (!state.user) return 'Гостевой режим'
  if (state.connection === 'expired') return 'Войдите снова'
  if (state.connection === 'incompatible') return 'Обновите игру для синхронизации'
  if (conflict(state)) return 'Выберите сохранение'
  if (state.connection === 'offline') return 'Нет связи с сервером'
  if (dirty(state) || state.connection === 'checking') return 'Синхронизация…'
  return 'Сохранения синхронизированы'
}

export class Cloud {
  private token?: string
  private running = false
  private subscribers = new Set<() => void>()
  private state: State

  constructor() {
    const user = cloudEnabled && !inVK && vkReturn !== '#vk-ok' ? rememberedUser() : null
    this.state = {
      user,
      slots: user ? readSlots(user) : {},
      connection: user ? 'checking' : 'ready',
      changing: false,
      cacheFailed: false,
      vkFailed: vkReturn === '#vk-error',
    }
  }

  snapshot = () => this.state

  subscribe = (notify: () => void) => {
    this.subscribers.add(notify)
    return () => {
      this.subscribers.delete(notify)
    }
  }

  private update(change: Partial<State>, editedId?: string) {
    const next = { ...this.state, ...change }
    if (change.slots && next.user) {
      const previous =
        next.user.id === this.state.user?.id ? this.state.slots : readSlots(next.user)
      const saved = storeSlots(next.user, change.slots, previous, editedId)
      next.slots = saved.slots
      if (saved.failed) next.cacheFailed = true
    }
    this.state = next
    this.subscribers.forEach((fn) => fn())
  }

  private async request(path: string, body?: unknown, method = 'POST') {
    const response = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : method,
      cache: 'no-store',
      credentials: inVK ? 'omit' : 'same-origin',
      signal: AbortSignal.timeout(10000),
      headers: {
        'x-lunaria': '1',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}),
      },
      body: JSON.stringify(body),
    })
    if (!response.ok && !(response.status === 409 && method === 'PUT')) {
      const detail = await response.json().catch(() => null)
      throw new Error(response.status === 429 ? 'limit' : (detail?.error ?? 'offline'))
    }
    return { status: response.status, data: await response.json() }
  }

  async startVK() {
    if (inVK) return this.signIn('vk')
    this.update({ changing: true, vkFailed: false })
    try {
      const { data } = await this.request('auth/vkid/start', {})
      location.assign(data.url)
    } finally {
      this.update({ changing: false })
    }
  }

  async signIn(method: Method, login = '', password = '') {
    if (this.state.changing || this.running) return
    this.update({ changing: true, vkFailed: false })
    try {
      const body = method === 'vk' ? { launch: location.search } : { login, password }
      const { data: profile }: { data: Profile } =
        method === 'callback'
          ? await this.request('profile')
          : await this.request('auth/' + method, body)
      const user = profile.user
      const local = this.state.user?.id === user.id ? this.state.slots : readSlots(user)
      this.token = profile.token
      const slots = mergeProfile(local, profile)
      this.update({ user, slots, connection: 'ready', cacheFailed: !inVK && !remember(user) })
    } finally {
      this.update({ changing: false })
    }
    this.sync(false).catch(reportError)
  }

  async signOut() {
    const { user, connection } = this.state
    if (!user || this.state.changing || this.running) return
    this.update({ changing: true })
    try {
      if (connection !== 'expired') await this.request('auth/logout', { owner: user.id })
      this.token = undefined
      if (!inVK) remember(null)
      forgetSlots(user)
      this.update({ user: null, slots: {}, connection: 'ready', cacheFailed: false })
    } finally {
      this.update({ changing: false })
    }
  }

  save(game: Progress) {
    const { slots, user } = this.state
    if (!user || slots[game.storyId]?.game === game) return
    const prior = slots[game.storyId]
    const next = { ...prior, game, revision: prior?.revision ?? 0, dirty: true }
    this.update({ slots: { ...slots, [game.storyId]: next } }, game.storyId)
    this.sync(false).catch(reportError)
  }

  importGuest(games: Record<string, Progress | null>) {
    for (const game of Object.values(games)) {
      if (game && !this.state.slots[game.storyId]) this.save(game)
    }
  }

  resolve(id: string, keep: 'local' | 'remote') {
    const slot = this.state.slots[id]
    const remote = slot?.conflict
    const other = slot?.alternative ?? remote?.game
    if (!slot || !other) return
    const game = keep === 'local' ? combine(slot.game, other) : combine(other, slot.game)
    const next = {
      game,
      revision: remote?.revision ?? slot.revision,
      dirty: !!slot.alternative || JSON.stringify(game) !== JSON.stringify(remote?.game),
    }
    this.update({ slots: { ...this.state.slots, [id]: next } }, id)
    this.sync(false).catch(reportError)
  }

  // Один запрос записи за раз. Во время ожидания читатель может пройти ещё несколько сцен.
  private async flush(user: User) {
    while (true) {
      const sent = Object.values(this.state.slots).find(
        (slot) => slot.dirty && !slot.conflict && !slot.alternative,
      )
      if (!sent) return
      const id = sent.game.storyId
      const { status, data } = await this.request(
        'saves/' + encodeURIComponent(id),
        {
          owner: user.id,
          revision: sent.revision,
          game: sent.game,
        },
        'PUT',
      )
      const latest = this.state.slots[id]!
      const saved: Saved | undefined = data.save ? unpack(data.save) : undefined
      if (saved ? saved.game.storyId !== id : status === 200 || sent.revision === 0)
        throw new Error('version')
      const next =
        status === 200 && saved
          ? { ...latest, revision: saved.revision, dirty: latest !== sent }
          : reconcile(latest, saved)
      this.update({ slots: { ...this.state.slots, [id]: next } })
    }
  }

  sync = async (refresh = true) => {
    const { user, connection } = this.state
    if (!user || this.running || this.state.changing || connection === 'expired') return
    if (!navigator.onLine) return this.update({ connection: 'offline' })
    this.running = true
    this.update({ connection: 'checking' })
    try {
      if (refresh) {
        const { data: profile }: { data: Profile } = await this.request('profile')
        if (profile.user.id !== user.id) throw new Error('owner')
        const local = this.state.cacheFailed
          ? this.state.slots
          : { ...this.state.slots, ...readSlots(user) }
        this.update({ slots: mergeProfile(local, profile) })
      }
      await this.flush(user)
      this.update({ connection: 'ready' })
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      this.update({
        connection: ['owner', 'session'].includes(reason)
          ? 'expired'
          : ['version', 'save'].includes(reason)
            ? 'incompatible'
            : 'offline',
      })
    } finally {
      this.running = false
    }
  }

  mount = () => {
    if (!cloudEnabled) return
    const reconnect = () => {
      this.sync().catch(reportError)
    }
    const offline = () => {
      if (this.state.user) this.update({ connection: 'offline' })
    }
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', offline)
    const retry = window.setInterval(() => {
      if (this.state.connection === 'offline' && navigator.onLine) reconnect()
    }, 15000)
    if (vkReturn) history.replaceState(null, '', location.pathname + location.search)
    if (vkReturn === '#vk-ok')
      void this.signIn('callback').catch(() => this.update({ vkFailed: true }))
    else reconnect()
    return () => {
      window.removeEventListener('online', reconnect)
      window.removeEventListener('offline', offline)
      window.clearInterval(retry)
    }
  }
}
