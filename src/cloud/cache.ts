import { catalog, findStory } from '../catalog.ts'
import type { Story } from '../engine.ts'
import { reconcile, type Saved, type User, type Slots, type Slot, type Profile } from './model.ts'

const ownerKey = 'lunaria:reader'
const cacheKey = (id: string) => 'lunaria:saves:' + id

export function remember(user: User | null) {
  try {
    if (!user) localStorage.removeItem(ownerKey)
    else localStorage.setItem(ownerKey, JSON.stringify(user))
    return true
  } catch {
    return false
  }
}

export function rememberedUser(): User | null {
  try {
    const data = JSON.parse(localStorage.getItem(ownerKey) ?? 'null')
    return (data?.kind === 'web' || data?.kind === 'vk') &&
      typeof data.id === 'string' &&
      typeof data.name === 'string'
      ? { kind: data.kind, id: data.id, name: data.name }
      : null
  } catch {
    return null
  }
}

const slotKey = (user: User, id: string) => 'lunaria:slot:' + user.id + ':' + id

function readJson(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function readSlot(user: User, story: Story): Slot | undefined {
  const raw = readJson(slotKey(user, story.id)) ?? readJson(cacheKey(user.id))?.[story.id]
  if (!raw || !Number.isSafeInteger(raw.revision) || raw.revision < 0) return
  const game = story.restore(JSON.stringify(raw.game))
  if (!game) return
  const slot: Slot = { game, revision: raw.revision, dirty: raw.dirty === true }
  if (slot.dirty && raw.alternative) {
    const other = story.restore(JSON.stringify(raw.alternative))
    if (other) slot.alternative = other
  }
  return slot
}

export function readSlots(user: User): Slots {
  const slots: Slots = {}
  for (const story of catalog) {
    const slot = readSlot(user, story)
    if (slot) slots[story.id] = slot
  }
  return slots
}

export function forgetSlots(user: User) {
  try {
    // Перед очисткой общего снимка сохранить ожидающие записи, включая старый формат.
    const slots = readSlots(user)
    for (const [id, slot] of Object.entries(slots)) {
      if (slot.dirty && !localStorage.getItem(slotKey(user, id)))
        localStorage.setItem(slotKey(user, id), JSON.stringify(slot))
    }
    localStorage.removeItem(cacheKey(user.id))
    for (const [id, slot] of Object.entries(slots)) {
      if (!slot.dirty) localStorage.removeItem(slotKey(user, id))
    }
  } catch {
    // При отказе хранилища оставляем прежнюю копию.
  }
}

function sameGame(a: Slot, b: Slot | undefined) {
  return JSON.stringify(a.game) === JSON.stringify(b?.game)
}

// Решение игрока может расходиться с другой вкладкой. Ответ сервера не должен
// вытеснять несохранённое решение, принятое после отправки запроса.
function chooseSlot(
  next: Slot,
  prior: Slot | undefined,
  stored: Slot | undefined,
  editing: boolean,
): Slot {
  if (
    !stored ||
    (sameGame(stored, prior) &&
      stored.revision === prior?.revision &&
      stored.dirty === prior.dirty &&
      JSON.stringify(stored.alternative) === JSON.stringify(prior.alternative))
  )
    return next
  if (sameGame(stored, next)) {
    if (stored.alternative || stored.revision > next.revision) return stored
    return next
  }
  if (editing) {
    if (sameGame(stored, prior)) return { ...next, revision: stored.revision }
    return { ...next, dirty: true, revision: stored.revision, alternative: stored.game }
  }
  return stored.dirty || stored.revision >= next.revision ? stored : next
}

export function storeSlots(user: User, slots: Slots, previous: Slots = {}, editedId?: string) {
  const result = { ...slots }
  let failed = false
  for (const [id, slot] of Object.entries(slots)) {
    if (slot === previous[id]) continue
    const story = findStory(id)
    if (!story || slot.game.storyId !== id) throw new Error('save')
    const stored = readSlot(user, story)
    const next = chooseSlot(slot, previous[id], stored, id === editedId)
    result[id] = next
    if (next === stored) continue
    try {
      localStorage.setItem(slotKey(user, id), JSON.stringify(next))
    } catch {
      failed = true
    }
  }
  return { slots: result, failed }
}

// PostgreSQL jsonb меняет порядок ключей. Движок возвращает одинаковую структуру на обеих сторонах.
export function unpack(save: Saved) {
  const story = findStory(save.game.storyId)
  const game = story?.restore(JSON.stringify(save.game))
  if (!game || !Number.isSafeInteger(save.revision) || save.revision <= 0)
    throw new Error('version')
  return { ...save, game }
}

export function mergeProfile(local: Slots, profile: Profile): Slots {
  const result = { ...local }
  for (const saved of profile.saves) {
    const remote = unpack(saved)
    const key = remote.game.storyId
    result[key] = reconcile(local[key], remote)
  }
  for (const [id, slot] of Object.entries(local)) {
    if (!profile.saves.some((save) => save.game.storyId === id))
      result[id] = reconcile(slot, undefined)
  }
  return result
}
