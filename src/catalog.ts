import { createStory } from './engine.ts'
import { midnight } from './stories/midnight/index.ts'
import { plate } from './stories/plate/index.ts'
import { tide } from './stories/tide/index.ts'

// Порядок в этом массиве совпадает с порядком обложек в меню.
export const catalog = [midnight, tide, plate].map(createStory)
export const firstStory = catalog[0]!

if (new Set(catalog.map((story) => story.id)).size !== catalog.length)
  throw new Error('Идентификаторы историй должны быть уникальными')

export function findStory(id: string | null) {
  return catalog.find((story) => story.id === id)
}
