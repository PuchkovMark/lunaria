import { published, oldGame } from '../fixtures/published.ts'
import { test, expect } from '@playwright/test'
import { createHmac, randomUUID } from 'node:crypto'
import { firstStory, findStory } from '../../src/catalog.ts'

const headers = { 'x-lunaria': '1' }
const game = firstStory.begin()

test('[AC-004-02] Владельца определяет сессия, сервер проверяет ход игры и отзыв доступа', async ({
  request,
  playwright,
  baseURL,
}) => {
  const url = '/api/saves/' + game.storyId
  const data = { login: 'reader_' + randomUUID().slice(0, 8), password: randomUUID() }
  expect((await request.get('/api/profile')).status()).toBe(401)
  expect((await request.post('/api/auth/register', { data })).status()).toBe(403)
  const registration = await request.post('/api/auth/register', { data, headers })
  expect(registration.status()).toBe(200)
  expect(registration.headers()['set-cookie']).toMatch(/HttpOnly/i)
  expect(registration.headers()['cache-control']).toBe('no-store')
  const owner = (await registration.json()).user.id
  const write = { owner, game, revision: 0 }
  const second = await playwright.request.newContext({ baseURL })
  expect((await second.put(url, { data: write, headers })).status()).toBe(401)
  expect(
    (
      await second.post('/api/auth/login', { data: { ...data, password: randomUUID() }, headers })
    ).status(),
  ).toBe(401)
  expect((await second.post('/api/auth/register', { data, headers })).status()).toBe(409)
  await second.post('/api/auth/register', { data: { ...data, login: data.login + '_b' }, headers })
  expect((await second.put(url, { data: write, headers })).status()).toBe(403)
  const invalid = { ...game, path: ['intro', 'sunrise'] }
  expect((await request.put(url, { data: { ...write, game: invalid }, headers })).status()).toBe(
    400,
  )
  expect((await request.put('/api/saves/tide', { data: write, headers })).status()).toBe(400)
  const pair = await Promise.all([0, 1].map(() => request.put(url, { data: write, headers })))
  expect(pair.map((r) => r.status()).sort()).toEqual([200, 409])
  const updated = await request.put(url, {
    data: { ...write, revision: 1, game: firstStory.advance(game) },
    headers,
  })
  expect((await updated.json()).save.revision).toBe(2)
  const other = await second.get('/api/profile')
  expect((await other.json()).saves).toEqual([])
  await second.dispose()
  const previous = await playwright.request.newContext({
    baseURL,
    storageState: await request.storageState(),
  })
  expect((await request.post('/api/auth/logout', { headers, data: {} })).status()).toBe(200)
  expect((await previous.get('/api/profile')).status()).toBe(401)
  await previous.dispose()
  const login = await request.post('/api/auth/login', { data, headers })
  expect((await login.json()).saves[0].game.path).toEqual(['r5-carnival', 'seal'])
})

export function launchParams(now = Math.floor(Date.now() / 1000)) {
  const query = 'vk_app_id=126374&vk_platform=mobile_web&vk_ts=' + now + '&vk_user_id=12345'
  const sign = createHmac('sha256', 'demo-lunaria-synthetic').update(query).digest('base64url')
  return '?' + query + '&sign=' + sign
}

test('[AC-004-03] VK получает отдельную сессию после проверки параметров', async ({ request }) => {
  const login = (launch: string) => request.post('/api/auth/vk', { headers, data: { launch } })
  expect((await login(launchParams(100))).status()).toBe(401)
  expect((await login(launchParams().replace('12345', '12346'))).status()).toBe(401)
  const profile = await (await login(launchParams())).json()
  expect(profile.user.kind).toBe('vk')
  expect((await request.get('/api/profile')).status()).toBe(401)
  const access = { headers: { authorization: 'Bearer ' + profile.token } }
  expect((await (await request.get('/api/profile', access)).json()).user).toEqual(profile.user)
  expect((await (await login(launchParams())).json()).user).toEqual(profile.user)
})

test('[AC-004-03] Кнопка в мини-приложении входит через подписанный запуск без cookie сайта', async ({
  page,
}) => {
  await page.goto('/' + launchParams())
  await page.getByRole('button', { name: 'Аккаунт' }).click()
  await page.getByRole('button', { name: 'Войти через VK' }).click()
  await expect(page.getByRole('dialog')).toContainText('ВКонтакте')
  await expect(page.getByRole('status')).toHaveText('Сохранения синхронизированы')
  expect((await page.request.get('/api/profile')).status()).toBe(401)
  await page.getByRole('button', { name: 'Выйти из аккаунта' }).click()
  await expect(page.getByRole('button', { name: 'Войти через VK' })).toBeVisible()
})

test('[AC-004-07] Вход на сайте через VK ID и возврат в игру без токенов провайдера', async ({
  page,
  baseURL,
}) => {
  await page.route('https://id.vk.ru/authorize?*', async (route) => {
    const params = new URL(route.request().url()).searchParams
    expect(params.get('client_id')).toBe('126374')
    expect(params.get('code_challenge_method')).toBe('S256')
    expect(params.get('redirect_uri')).toBe(baseURL + '/api/auth/vkid/callback')
    const back = new URL(params.get('redirect_uri')!)
    back.searchParams.set('code', 'ok-' + params.get('code_challenge'))
    back.searchParams.set('state', params.get('state')!)
    back.searchParams.set('device_id', 'test-device')
    await route.fulfill({
      contentType: 'text/html',
      body: '<script>location.replace(' + JSON.stringify(back.href) + ')</script>',
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Аккаунт' }).click()
  await page.getByRole('button', { name: 'Войти через VK' }).click()
  await expect(page.getByRole('dialog')).toContainText('ВКонтакте', { timeout: 15000 })
  await expect(page).toHaveURL(baseURL + '/')
  const profile = await (await page.request.get('/api/profile')).json()
  expect(profile.user.kind).toBe('vk')
  expect(profile.token).toBeUndefined()
  const storage = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage, document.cookie]),
  )
  expect(storage).not.toContain('test-provider-token')
  expect(storage).not.toContain('lunaria_sid')
  await page.reload()
  await page.getByRole('button', { name: 'Аккаунт' }).click()
  await expect(page.getByRole('dialog')).toContainText('ВКонтакте')
  await expect(page.getByRole('status')).toHaveText('Сохранения синхронизированы')
})

test('[AC-004-07] Отмена VK ID и несовпадение state сохраняют гостевой режим', async ({
  request,
}) => {
  for (const mode of ['cancel', 'invalid']) {
    const result = await request.post('/api/auth/vkid/start', { data: {}, headers })
    const params = new URL((await result.json()).url).searchParams
    const callback = new URL(params.get('redirect_uri')!)
    callback.searchParams.set('state', mode === 'cancel' ? params.get('state')! : 'unmatched')
    if (mode === 'cancel') callback.searchParams.set('error', 'access_denied')
    else {
      callback.searchParams.set('code', 'ok-' + params.get('code_challenge'))
      callback.searchParams.set('device_id', 'test-device')
    }
    const reply = await request.get(callback.href, { maxRedirects: 0 })
    expect(reply.headers().location).toBe('/#vk-error')
    expect((await request.get('/api/profile')).status()).toBe(401)
  }
})

test('[AC-004-04] Сервер принимает обе редакции и отклоняет подмену начала внутри пути', async ({
  request,
}) => {
  const data = { login: 'editions_' + randomUUID().slice(0, 8), password: randomUUID() }
  const registration = await request.post('/api/auth/register', { data, headers })
  expect(registration.status()).toBe(200)
  const owner = (await registration.json()).user.id
  for (const id of ['midnight', 'tide']) {
    const story = findStory(id)!
    const url = '/api/saves/' + id
    let revision = 0
    const records = published.filter(({ game }) => game.storyId === id)
    for (const { game } of records) {
      const response = await request.put(url, { headers, data: { owner, revision, game } })
      expect(response.status()).toBe(200)
      const { save } = await response.json()
      expect(save.game).toEqual(game)
      expect(save.revision).toBe(++revision)
    }
    const old = oldGame(id, id === 'midnight' ? 'sunrise' : 'sugar')
    const impossible = { ...old, path: [story.begin().path[0], ...old.path.slice(1)] }
    expect(
      (await request.put(url, { headers, data: { owner, revision, game: impossible } })).status(),
    ).toBe(400)
    const current = story.begin(old)
    const saved = await request.put(url, { headers, data: { owner, revision, game: current } })
    expect(saved.status()).toBe(200)
    expect((await saved.json()).save.game).toEqual(current)
  }
})
