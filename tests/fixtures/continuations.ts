import { createStory } from '../../src/engine.ts'
import { midnight } from '../../src/stories/midnight/index.ts'
import { expandedLetter } from '../../src/stories/midnight/letter-expanded.ts'
import { tide } from '../../src/stories/tide/index.ts'
import { expandedSignal } from '../../src/stories/tide/signal-expanded.ts'
import { expandedLandfall } from '../../src/stories/tide/landfall-expanded.ts'

// Границы публикации 002 фиксированы даже после добавления следующих глав.
export const venice = createStory({ ...midnight, chapters: [expandedLetter] })
export const north = createStory({ ...tide, chapters: [expandedSignal, expandedLandfall] })

// Снимки всех сохранений, видимых сцен и доступных ответов до выхода продолжений.
export const baselines = [
  [venice, 0, 3969, 252, '400dbc0a58e58e0a6d9f617a6e41697a7ac7b68cef45800a2f312c8a3c0a1964'],
  [venice, 1, 182, 21, 'eefabc44f95abef05535cfeca9da8a74beed150d8252f097b020fb147be8875f'],
  [north, 0, 644, 40, '27d9dac1fd742554c17a0118475dc41a81804a0b584930ff329244c6549bd826'],
  [north, 1, 259, 17, '48df80ba85c0a179e9eef12d787ccef0b304a1ef1c0960d594e32c7325fb84d8'],
  [north, 2, 37, 5, 'cd10162a94d67eca98364ab3f52740cabd89e1110b00c42294ff3057fd5c8d62'],
] as const
