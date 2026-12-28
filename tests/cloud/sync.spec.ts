import { oldGame } from '../fixtures/published.ts'
import { walk } from '../../scripts/routes.ts'
import { findStory } from '../../src/catalog.ts'
import { readUntil } from '../reading.ts'
import { completedTide } from '../completed.ts'
import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import type { Profile } from '../../src/cloud/model.ts'

test.use({ reducedMotion: 'reduce', hasTouch: true, viewport: { width: 390, height: 844 } })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const credentials = () => ({ login: 'test_' + randomUUID().slice(0, 8), password: randomUUID() })
async function press(page: Page, ...actions: string[]) {
  for (const action of actions) await button(page, action).click()
}
async function account(page: Page) {
  await button(page, 'Настройки').click()
  await page.getByRole('button', { name: /Облачные сохранения/ }).click()
}
async function synced(page: Page) {
  await expect(page.getByRole('status')).toHaveText('Сохранения синхронизированы', {
    timeout: 12000,
  })
}
async function enter(page: Page, user: ReturnType<typeof credentials>, register = true) {
  await account(page)
  if (register) await press(page, 'Создать аккаунт')
  await page.getByLabel('Логин').fill(user.login)
  await page.getByLabel('Пароль').fill(user.password)
  await press(page, register ? 'Зарегистрироваться' : 'Войти')
  await synced(page)
}
async function path(page: Page, story = 'midnight') {
  const profile: Profile = await (await page.request.get('/api/profile')).json()
  return profile.saves.find((save) => save.game.storyId === story)?.game.path.at(-1)
}

test('[AC-004-04] Гость, перенос двух прохождений и продолжение с другого устройства', async ({
  page,
  browser,
  baseURL,
}) => {
  const user = credentials()
  await page.goto('/')
  await press(page, 'Маска полуночи', 'Начать историю', 'Пропустить', 'Далее', 'В главное меню')
  await enter(page, user)
  await expect(page.getByText('В аккаунте пока нет сохранений.')).toBeVisible()
  await press(page, 'Скопировать прогресс гостя')
  await synced(page)
  await press(
    page,
    'Закрыть',
    'Голос прилива',
    'Начать историю',
    'Пропустить',
    'Далее',
    'В главное меню',
  )
  await account(page)
  await synced(page)
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2)
  const device = await browser.newPage({ baseURL, reducedMotion: 'reduce' })
  try {
    await device.goto('/')
    await enter(device, user, false)
    await press(device, 'Закрыть', 'Маска полуночи', 'Продолжить')
    await expect(device.getByText(/до полуночи найди/)).toBeVisible()
    await press(device, 'В главное меню', 'Голос прилива', 'Продолжить')
    await expect(device.getByText(/пишу записку сменщику/)).toBeVisible()
  } finally {
    await device.close()
  }
  await press(page, 'Выйти из аккаунта')
  await expect(button(page, 'Войти')).toBeVisible()
  await press(page, 'Закрыть')
  await press(page, 'Голос прилива')
  await expect(button(page, 'Начать историю')).toBeVisible()
  await press(page, 'Все истории', 'Маска полуночи', 'Продолжить')
  await expect(page.getByText(/до полуночи найди/)).toBeVisible()
})

test('[AC-004-05] Офлайн-очередь проходит перезагрузку и отправляется после подключения', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await press(page, 'Настройки')
  await expect(page.getByText('Все истории доступны без интернета.')).toBeVisible({
    timeout: 15000,
  })
  await press(page, 'Закрыть')
  await enter(page, credentials())
  await press(page, 'Закрыть', 'Маска полуночи', 'Начать историю', 'Пропустить', 'В главное меню')
  await account(page)
  await synced(page)
  await press(page, 'Закрыть')
  await context.setOffline(true)
  await press(page, 'Маска полуночи', 'Продолжить', 'Далее', 'Далее')
  await page.reload()
  await press(page, 'Продолжить')
  await expect(page.getByText(/Даже клякса/)).toBeVisible()
  await press(page, 'В главное меню')
  await account(page)
  await expect(page.getByRole('status')).toHaveText('Нет связи с сервером')
  await context.setOffline(false)
  await synced(page)
  expect(await path(page)).toBe('tomorrow')
  const cached = await page.evaluate(async () => {
    for (const name of await caches.keys()) {
      if (
        (await (await caches.open(name)).keys()).some((r) =>
          new URL(r.url).pathname.startsWith('/api/'),
        )
      )
        return true
    }
    return false
  })
  expect(cached).toBe(false)
})

test('[AC-004-06] Два устройства выбирают разные пути, читатель решает какую версию оставить', async ({
  page,
  browser,
  baseURL,
}) => {
  const user = credentials()
  await page.goto('/')
  await enter(page, user)
  await press(
    page,
    'Закрыть',
    'Маска полуночи',
    'Начать историю',
    'Пропустить',
    'Далее',
    'Далее',
    'Далее',
    'В главное меню',
  )
  await account(page)
  await synced(page)
  await press(page, 'Закрыть')
  const other = await browser.newPage({ baseURL, reducedMotion: 'reduce' })
  try {
    await other.goto('/')
    await enter(other, user, false)
    await press(other, 'Закрыть', 'Маска полуночи', 'Продолжить')
    await press(
      page,
      'Маска полуночи',
      'Продолжить',
      'Взять треснувшее зеркальце',
      'В главное меню',
    )
    await expect.poll(() => path(page)).toBe('glass')
    await press(other, 'Сохранить восковую печать', 'В главное меню')
    await press(other, 'Выберите сохранение')
    await other.getByRole('button', { name: /Загрузить с сервера/ }).click()
    await synced(other)
    await press(other, 'Закрыть', 'Маска полуночи', 'Продолжить')
    await expect(other.getByText(/солнечный зайчик/)).toBeVisible()
    await readUntil(other, other.getByText(/На семь минут позже/))
    await expect.poll(() => path(other)).toBe('late')
    await press(page, 'Маска полуночи', 'Продолжить', 'Далее', 'В главное меню')
    await press(page, 'Выберите сохранение')
    await page.getByRole('button', { name: /Оставить с устройства/ }).click()
    await synced(page)
    expect(await path(page)).toBe('masks')
    const profile: Profile = await (await page.request.get('/api/profile')).json()
    expect(profile.saves[0]?.game.seen).toContain('lorenzo')
  } finally {
    await other.close()
  }
})

test('[AC-004-04] Вход доступен с клавиатуры и на узком телефоне', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await button(page, 'Настройки').tap()
  await page.getByRole('button', { name: /Облачные сохранения/ }).tap()
  await expect(button(page, 'Создать аккаунт')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Сохранения')
  const audit = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Настройки')).toBeFocused()
})

test('[AC-004-05] После завершения сессии повторный вход отправляет изменения того же читателя', async ({
  page,
}) => {
  const user = credentials()
  await page.goto('/')
  await enter(page, user)
  await press(page, 'Закрыть', 'Маска полуночи', 'Начать историю', 'Пропустить')
  await expect.poll(() => path(page)).toBe('seal')
  const revoked = await page.request.post('/api/auth/logout', {
    headers: { 'x-lunaria': '1' },
    data: {},
  })
  expect(revoked.status()).toBe(200)
  await press(page, 'Далее', 'В главное меню', 'Войдите снова')
  await expect(page.getByLabel('Логин')).toHaveValue(user.login)
  await page.getByLabel('Пароль').fill(user.password)
  await press(page, 'Войти')
  await synced(page)
  expect(await path(page)).toBe('warning')
  expect(await page.evaluate(() => localStorage.getItem('lunaria:game'))).toBeNull()
})

test.describe('Медленное соединение', () => {
  test.use({ serviceWorkers: 'block' })
  test('[AC-004-05] Если ответ задержался, в базу попадает и последний прочитанный диалог', async ({
    page,
  }) => {
    await page.goto('/')
    await enter(page, credentials())
    let acknowledge!: () => void
    const delay = new Promise<void>((resolve) => {
      acknowledge = resolve
    })
    let reached!: () => void
    const started = new Promise<void>((resolve) => {
      reached = resolve
    })
    await page.route(
      '**/api/saves/midnight',
      async (route) => {
        const first = await route.fetch()
        reached()
        await delay
        await route.fulfill({ response: first })
      },
      { times: 1 },
    )
    await press(page, 'Закрыть', 'Маска полуночи', 'Начать историю')
    await started
    try {
      await press(page, 'Пропустить', 'Далее', 'Далее')
      await expect(page.getByText(/Даже клякса/)).toBeVisible()
      expect(await path(page)).toBe('r5-carnival')
    } finally {
      acknowledge()
    }
    await expect.poll(() => path(page)).toBe('tomorrow')
  })
})

test('[AC-004-04] Повтор с обложки меняет только путь аккаунта после подтверждения', async ({
  page,
}) => {
  const game = await completedTide(page)
  await enter(page, credentials())
  await press(page, 'Скопировать прогресс гостя')
  await synced(page)
  await press(page, 'Закрыть', 'Играть снова')
  await expect(page.getByRole('dialog')).toContainText('Ночная частота')
  await page.keyboard.press('Escape')
  await press(page, 'Играть снова', 'Отмена')
  await page.reload()
  await expect(button(page, 'Играть снова')).toBeVisible()
  expect(await path(page, 'tide')).toBe(game.path.at(-1))
  await press(page, 'Играть снова', 'Начать заново')
  await expect.poll(() => path(page, 'tide')).toBe('r5-watchman')
  const profile: Profile = await (await page.request.get('/api/profile')).json()
  expect(profile.saves[0]?.game).toEqual({ ...game, path: ['r5-watchman'] })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lunaria:game:tide')!))).toEqual(
    game,
  )
})

test('[AC-004-05] Две вкладки без сети сохраняют обе истории после обновления', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const user = credentials()
  await page.goto('/')
  await enter(page, user)
  await press(page, 'Закрыть')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  const second = await context.newPage()
  await second.goto('/?story=tide')
  await account(second)
  await synced(second)
  await press(second, 'Закрыть')
  await press(page, 'Маска полуночи')
  await context.setOffline(true)
  await press(page, 'Начать историю', 'Пропустить')
  await press(second, 'Начать историю', 'Пропустить', 'Далее')
  await page.reload()
  await expect(button(page, 'Продолжить')).toBeVisible()
  await press(page, 'Продолжить')
  await expect(page.getByText(/На сургуче/)).toBeVisible()
  await second.reload()
  await press(second, 'Продолжить')
  await expect(second.getByText(/пишу записку сменщику/)).toBeVisible()
  await second.close()
  await context.setOffline(false)
  await expect.poll(() => path(page)).toBe('seal')
  await expect.poll(() => path(page, 'tide')).toBe('noteToNext')
  const device = await browser.newPage({ baseURL, reducedMotion: 'reduce' })
  try {
    await device.goto('/')
    await enter(device, user, false)
    await press(device, 'Закрыть', 'Голос прилива', 'Продолжить')
    await expect(device.getByText(/пишу записку сменщику/)).toBeVisible()
    await press(device, 'В главное меню', 'Маска полуночи', 'Продолжить')
    await expect(device.getByText(/На сургуче/)).toBeVisible()
  } finally {
    await device.close()
  }
})

test('[AC-004-06] Разные решения в двух вкладках одного профиля сохраняются до выбора', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await enter(page, credentials())
  await press(
    page,
    'Закрыть',
    'Маска полуночи',
    'Начать историю',
    'Пропустить',
    'Далее',
    'Далее',
    'Далее',
    'В главное меню',
  )
  await account(page)
  await synced(page)
  await press(page, 'Закрыть', 'Маска полуночи', 'Продолжить')
  const second = await context.newPage()
  await second.goto('/?story=midnight')
  await account(second)
  await synced(second)
  await press(second, 'Закрыть', 'Продолжить')
  await second.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await press(page, 'Взять треснувшее зеркальце')
  await press(second, 'Сохранить восковую печать')
  await second.reload()
  await account(second)
  const alternative = second.getByRole('button', { name: /Другой путь с устройства/ })
  await expect(alternative).toContainText('солнечный зайчик')
  await expect(second.getByRole('button', { name: /Текущий путь/ })).toContainText('Он любит груши')
  await page.close()
  await alternative.click()
  await context.setOffline(false)
  await synced(second)
  expect(await path(second)).toBe('glass')
  await press(second, 'Закрыть', 'Продолжить')
  await expect(second.getByText(/солнечный зайчик/)).toBeVisible()
})

test('[AC-004-05] Прежняя очередь и новая встреча с Соней доступны на втором устройстве', async ({
  page,
  browser,
  baseURL,
}) => {
  const user = credentials()
  await page.goto('/')
  await enter(page, user)
  const profile: Profile = await (await page.request.get('/api/profile')).json()
  const old = oldGame('midnight', 'decide')
  const tide = findStory('tide')!
  const scene = walk(tide, tide.begin(), [], 1).find(
    ({ game }) => game.path.at(-1) === 'ticket',
  )!.game
  await page.evaluate(
    ({ id, games }) => {
      for (const game of games)
        localStorage.setItem(
          'lunaria:slot:' + id + ':' + game.storyId,
          JSON.stringify({ game, revision: 0, dirty: true }),
        )
    },
    { id: profile.user.id, games: [old, scene] },
  )
  await page.reload()
  await expect.poll(() => path(page)).toBe('decide')
  await expect.poll(() => path(page, 'tide')).toBe('ticket')
  const device = await browser.newPage({ baseURL, reducedMotion: 'reduce' })
  try {
    await device.goto('/')
    await enter(device, user, false)
    const remote: Profile = await (await device.request.get('/api/profile')).json()
    for (const game of [old, scene])
      expect(remote.saves.find((s) => s.game.storyId === game.storyId)?.game).toEqual(game)
    await press(device, 'Закрыть', 'Маска полуночи', 'Продолжить')
    await expect(button(device, 'Отразить рассвет и поцеловать Лоренцо')).toBeVisible()
    await press(device, 'В главное меню', 'Голос прилива', 'Продолжить')
    await expect(device.getByText(/одно место рядом с мотористом/)).toBeVisible()
    await press(device, 'Дневник Ники')
    await expect(device.getByRole('dialog')).toContainText('Возьми меня в первый рейс')
  } finally {
    await device.close()
  }
})
