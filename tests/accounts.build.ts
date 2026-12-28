import { expect, type BrowserContext, type Page, type Route } from '@playwright/test'
import { serveBuild, test } from './build.ts'
import { catalog, findStory } from '../src/catalog.ts'
import { walk } from '../scripts/routes.ts'
import { earlierReadings } from './fixtures/published.ts'
import type { Saved } from '../src/cloud/model.ts'

const story = findStory('plate')!
const choice = walk(story).find(({ game }) => story.current(game).kind === 'choice')!.game
const user = { id: 'reader-003', name: 'Читатель', kind: 'web' }
const key = 'lunaria:slot:' + user.id + ':plate'
const slot = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

function profile(beforeReply?: () => Promise<void>) {
  const saves = new Map<string, Saved>()
  for (const book of catalog) {
    saves.set(book.id, {
      game: book.id === 'plate' ? choice : book.begin(),
      revision: 1,
      updatedAt: new Date().toISOString(),
    })
  }
  async function respond(route: Route) {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/profile')
      return route.fulfill({ json: { user, saves: [...saves.values()] } })
    if (path === '/api/auth/logout') return route.fulfill({ json: { ok: true } })
    const id = path.split('/').at(-1)!
    const prior = saves.get(id)
    if (!prior || request.method() !== 'PUT') return route.fulfill({ status: 404 })
    const { owner, revision, game } = request.postDataJSON()
    const validated = findStory(id)!.restore(JSON.stringify(game))
    if (!validated || owner !== user.id) return route.fulfill({ status: 400 })
    if (prior.revision !== revision) return route.fulfill({ status: 409, json: { save: prior } })
    const save = { game: validated, revision: revision + 1, updatedAt: new Date().toISOString() }
    saves.set(id, save)
    await beforeReply?.()
    await route.fulfill({ json: { save } })
  }
  async function connect(context: BrowserContext) {
    await context.route('https://lunaria.test/api/**', respond)
    await context.addInitScript(
      ({ user, guest }) => {
        if (localStorage.getItem('lunaria:game:plate')) return
        localStorage.setItem('lunaria:reader', JSON.stringify(user))
        localStorage.setItem('lunaria:game:plate', JSON.stringify(guest))
      },
      { user, guest: story.begin() },
    )
  }
  return { saves, connect }
}

async function resume(page: Page) {
  await page.goto('/?story=plate')
  await button(page, 'Продолжить').click()
}

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })

test('[AC-004-04] На втором устройстве открывается тот же фильм. У гостя остаётся своё прохождение', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const { saves, connect } = profile()
  await connect(context)
  await resume(page)
  const other = await context.newPage()
  await other.goto('/?story=tide')
  await button(other, 'Продолжить').click()
  await button(other, 'Пропустить').click()
  await page.getByRole('button', { name: /Вывести всех/ }).click()
  await expect.poll(() => saves.get('plate')?.game.path.at(-1)).toBe('p1-net')
  await expect.poll(() => saves.get('tide')?.revision).toBe(2)
  await other.close()
  const device = await browser.newContext({
    baseURL,
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  })
  try {
    await serveBuild(device)
    await connect(device)
    const reader = await device.newPage()
    await resume(reader)
    await expect(reader.getByText(/Пассажиры по сетке/)).toBeVisible()
    await expect(reader.locator('video')).toHaveAttribute('poster', '/art/film-net-0.webp')
    await button(reader, 'Пропустить').click()
    await expect
      .poll(() => saves.get('plate')?.game)
      .toEqual(story.advance(story.advance(choice, 'p1-net')))
    await reader.reload()
    await button(reader, 'Продолжить').click()
    await expect(reader.locator('.line')).toBeVisible()
    await button(reader, 'В главное меню').click()
    await button(reader, 'Аккаунт').click()
    await expect(reader.getByRole('dialog').getByRole('listitem')).toHaveCount(3)
    await button(reader, 'Выйти из аккаунта').click()
    await expect(button(reader, 'Войти')).toBeVisible()
    await button(reader, 'Закрыть').click()
    await button(reader, 'Седьмая пластина').click()
    await button(reader, 'Продолжить').click()
    await expect(reader.getByText(/Пристёгиваюсь к потолку/)).toBeVisible()
    expect(saves.get('midnight')?.revision).toBe(1)
  } finally {
    await device.close()
  }
})

test('[AC-004-05] Задержка отправки, возврат связи и выбор двух вариантов ролика', async ({
  page,
  context,
}) => {
  const gate = Promise.withResolvers<void>()
  const pending = Promise.withResolvers<void>()
  const { saves, connect } = profile(() => {
    pending.resolve()
    return gate.promise
  })
  await connect(context)
  await resume(page)
  try {
    await page.getByRole('button', { name: /Дёрнуть за кольцо/ }).click()
    await pending.promise
    await button(page, 'Пропустить').click()
    expect((await slot(page)).game.path.at(-1)).toBe('p1-wall')
  } finally {
    gate.resolve()
  }
  await expect.poll(() => saves.get('plate')?.game.path.at(-1)).toBe('p1-wall')
  await expect.poll(async () => (await slot(page)).dirty).toBe(false)
  await context.setOffline(true)
  await button(page, 'Далее').click()
  expect((await slot(page)).dirty).toBe(true)
  saves.set('plate', {
    game: story.advance(choice, 'p1-net'),
    revision: 4,
    updatedAt: new Date().toISOString(),
  })
  await context.setOffline(false)
  await button(page, 'В главное меню').click()
  await button(page, 'Аккаунт').click()
  await expect(page.getByText(/Пути разошлись/)).toBeVisible()
  await page.getByRole('button', { name: /Загрузить с сервера/ }).click()
  await expect(page.getByRole('status')).toHaveText('Сохранения синхронизированы')
  expect(saves.get('plate')?.game.path.at(-1)).toBe('p1-net')
  expect(saves.get('plate')?.game.movies.toSorted()).toEqual(['p1-net', 'p1-start', 'p1-winch'])
  expect(saves.get('tide')?.revision).toBe(1)
})

// Продолжение чтения прежней редакции, в том числе после смены вкладки.
test('[AC-004-04] Аккаунт дочитывает сохранённую реплику 004, не переводя её в новую редакцию', async ({
  page,
  context,
}) => {
  const { saves, connect } = profile()
  const old = earlierReadings.find(
    (g) => g.storyId === 'plate' && g.path[0] === 'r4-p1-start' && story.current(g).kind === 'line',
  )!
  saves.set('plate', { game: old, revision: 3, updatedAt: new Date().toISOString() })
  const line = story.current(old)
  if (line.kind !== 'line') throw new Error('Ожидалась реплика')
  await connect(context)
  await resume(page)
  await expect(page.locator('.line p')).toHaveText(line.text)
  await page.reload()
  await button(page, 'Продолжить').click()
  await expect(page.locator('.line p')).toHaveText(line.text)
  await button(page, 'Далее').click()
  await expect.poll(() => saves.get('plate')?.game).toEqual(story.advance(old))
  expect(saves.get('midnight')?.revision).toBe(1)
})
