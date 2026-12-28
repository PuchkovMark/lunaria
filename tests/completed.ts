import type { Page } from '@playwright/test'
import { findStory } from '../src/catalog.ts'

export async function completedTide(page: Page) {
  const story = findStory('tide')!
  let game = story.begin()
  while (story.nextId(game) || story.current(game).kind === 'choice') {
    game = story.advance(game, story.available(game)[0]?.to)
  }
  await page.goto('/')
  await page.evaluate(
    (game) => localStorage.setItem('lunaria:game:tide', JSON.stringify(game)),
    game,
  )
  await page.goto('/?story=tide')
  return game
}
