import { existsSync } from 'node:fs'
import { chromium, type Page } from '@playwright/test'
import { createServer } from 'vite'
import { firstStory, findStory } from '../src/catalog.ts'
import { walk } from './routes.ts'

const args = process.argv.slice(2)
const large = args.includes('--large')
const storyId = args.find((arg) => arg.startsWith('--story='))?.slice(8)
const id = storyId ?? firstStory.id
const [target = '', ...prefix] = args.filter(
  (arg) => arg !== '--large' && !arg.startsWith('--story='),
)
const story = findStory(id)
if (!story) throw new Error('Нет истории ' + id)
const selected = story

function route() {
  if (!target)
    throw new Error(
      'Пример запуска: npm run story:shots -- decide glass share announce close alone visit --large',
    )
  if (target === 'menu' && !prefix.length) return { path: [], choices: [] }
  for (const { game, choices } of walk(selected)) {
    if (game.path.at(-1) === target && prefix.every((id, i) => choices[i] === id)) {
      return { path: game.path, choices }
    }
  }
  throw new Error('Нет такого пути к сцене. Сверь идентификаторы с npm run story:routes.')
}

async function openScene(page: Page, path: string[]) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  if (target === 'menu' && !storyId) {
    await page.getByRole('heading', { name: 'Выберите историю' }).waitFor()
    return
  }
  await button(selected.title).click()
  await button('Начать историю').waitFor()
  if (!path.length) return
  await button('Начать историю').click()
  for (const [i, id] of path.entries()) {
    const scene = selected.scenes[id]!
    const next = path[i + 1]
    const text = scene.kind === 'movie' ? scene.shots[0]!.text : scene.text
    await page.getByText(text, { exact: true }).waitFor()
    if (!next) return
    if (scene.kind === 'choice') {
      await button(scene.options.find((option) => option.to === next)!.label).click()
    } else {
      await button(
        scene.kind === 'movie' ? 'Пропустить' : scene.kind === 'end' ? 'Следующая глава' : 'Далее',
      ).click()
    }
  }
}

async function capture() {
  const { path, choices } = route()
  const name = [selected.id, target, ...choices, ...(large ? ['large'] : [])]
    .map(encodeURIComponent)
    .join('-')
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  })
  try {
    await server.listen()
    const browser = await chromium.launch({
      channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
    })
    try {
      const page = await browser.newPage({ reducedMotion: 'reduce' })
      await page.addInitScript(
        (large) => localStorage.setItem('lunaria:prefs', JSON.stringify({ large, muted: true })),
        large,
      )
      await page.goto(server.resolvedUrls!.local[0]!)
      await openScene(page, path)
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [844, 390],
        [1366, 768],
      ] as const) {
        await page.setViewportSize({ width, height })
        await page.evaluate(async () => {
          await document.fonts.ready
          await Promise.all(Array.from(document.images, (image) => image.decode()))
        })
        const file = '.local/shots/' + name + '-' + width + 'x' + height + '.png'
        await page.screenshot({ path: file, animations: 'disabled' })
        const { x, y } = await page.evaluate(() => ({
          x: document.documentElement.scrollWidth - innerWidth,
          y: document.documentElement.scrollHeight - innerHeight,
        }))
        console.log(
          file + (x > 1 || y > 1 ? ' — прокрутка по X ' + x + ' px, по Y ' + y + ' px' : ''),
        )
      }
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}

capture().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
