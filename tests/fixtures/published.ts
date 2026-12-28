import { readFileSync } from 'node:fs'
import type { Progress } from '../../src/engine.ts'

export const published: { game: Progress; options: string[] }[] = JSON.parse(
  readFileSync('tests/fixtures/002-published.json', 'utf8'),
)

export function oldGame(id: string, scene: string) {
  return published.find(({ game }) => game.storyId === id && game.path.at(-1) === scene)!.game
}

// Контрольные записи редакций до и после первого пересмотра 18 глав.
export const earlierReadings: Progress[] = ['004', '005'].flatMap(
  (version) =>
    JSON.parse(readFileSync('tests/fixtures/' + version + '-published.json', 'utf8')) as Progress[],
)
