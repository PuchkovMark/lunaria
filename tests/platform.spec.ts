import { installFromPage, test } from './build.ts'
import { expect, type Page } from '@playwright/test'
import { catalog } from '../src/catalog.ts'

test.use({ serviceWorkers: 'allow' })

const byName = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

// Дожидаемся рисунка сцены, иначе reload может отменить ещё идущий запрос.
async function waitForArt(page: Page, art: string) {
  const image = page.locator(`.backdrop img.incoming[data-art="${art}"]`)
  await image.evaluate((element: HTMLImageElement) => element.decode())
}

test('[AC-003-07] Манифест, сохранения и все материалы каталога доступны офлайн', async ({
  page,
  context,
  browserName,
  baseURL,
}) => {
  test.setTimeout(75000)
  if (browserName === 'webkit' && baseURL === 'https://lunaria.test') await installFromPage(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => {
    const url = new URL(r.url())
    // При перемотке Chrome отменяет предыдущее чтение локального диапазона.
    if (url.protocol === 'blob:' && r.failure()?.errorText === 'net::ERR_ABORTED') return
    errors.push(url.pathname + ' ' + r.failure()?.errorText)
  })
  await page.goto('/')
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!
    return (await fetch(link.href)).json()
  })
  expect(manifest.display).toBe('standalone')
  expect(manifest.start_url).toBe('/')
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(['192x192', '512x512'])
  await byName(page, 'Настройки').click()
  await expect(page.getByText('Все истории доступны без интернета.')).toBeVisible({
    timeout: 15000,
  })
  await byName(page, 'Закрыть').click()
  await byName(page, 'Маска полуночи').click()
  await byName(page, 'Начать историю').click()
  await byName(page, 'Пропустить').click()
  await byName(page, 'Далее').click()
  await expect(byName(page, 'Выключить звук')).toBeVisible()
  await waitForArt(page, 'letter')
  await context.unrouteAll({ behavior: 'wait' })
  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  await byName(page, 'Продолжить').click()
  await expect(page.getByText(/до полуночи найди/)).toBeVisible()
  await expect(byName(page, 'Выключить звук')).toBeVisible()
  await byName(page, 'В главное меню').click()
  const posters = page.locator('img[src$="-poster.webp"]')
  await expect(posters).toHaveCount(3)
  await posters.evaluateAll(async (images) =>
    Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
  )
  await byName(page, 'Голос прилива').click()
  await byName(page, 'Начать историю').click()
  await byName(page, 'Пропустить').click()
  await waitForArt(page, 'wireless')
  await page.reload()
  await byName(page, 'Продолжить').click()
  await expect(page.getByText(/Я уже уложила наушники/)).toBeVisible()
  await waitForArt(page, 'wireless')
  const offline = await page.evaluate(
    async (names) => {
      const responses = await Promise.all(
        names.map(async (name) => {
          const response = await fetch(name, { cache: 'no-store' })
          return response.ok && (await response.blob()).size > 0
        }),
      )
      return responses.every(Boolean)
    },
    [
      ...catalog.flatMap((story) => Object.keys(story.artwork).map((n) => '/art/' + n + '.webp')),
      ...catalog.flatMap((story) => (story.poster ? ['/art/' + story.poster.art + '.webp'] : [])),
      ...catalog.flatMap((story) =>
        story.chapters
          .flatMap((chapter) => Object.values(chapter.scenes))
          .flatMap((s) => (s.kind === 'movie' && s.video ? ['/video/' + s.video + '.webm'] : [])),
      ),
      ...['laguna', 'ballo', 'bell', 'water'].map((n) => '/audio/' + n + '.mp3'),
    ],
  )
  expect(offline).toBe(true)
  await byName(page, 'В главное меню').click()
  await byName(page, 'Седьмая пластина').click()
  await byName(page, 'Начать историю').click()
  const video = page.locator('video')
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(0.1)
  await expect(page.getByText(/выкупила у банка/)).toBeVisible({ timeout: 15000 })
  await page.reload()
  await byName(page, 'Продолжить').click()
  await expect(page.getByText(/выкупила у банка/)).toBeVisible()
  await waitForArt(page, 'ida')
  expect(errors).toEqual([])
})

test('[AC-003-07] Нехватка места не выдаётся за готовность и не мешает читать', async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.serviceWorker.register = async () => {
      throw new DOMException('Недостаточно места', 'QuotaExceededError')
    }
  })
  await page.goto('/?story=plate')
  await byName(page, 'Настройки').click()
  await expect(page.getByText(/Не удалось сохранить истории офлайн/)).toBeVisible()
  await byName(page, 'Закрыть').click()
  await byName(page, 'Начать историю').click()
  await byName(page, 'Пропустить').click()
  await expect(page.getByText(/выкупила у банка/)).toBeVisible()
  await page.reload()
  await expect(byName(page, 'Продолжить')).toBeVisible()
})

test.describe('Мобильный экран', () => {
  test.use({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  test('Тап, ручная катсцена, звук и размер текста сохраняются', async ({ page }) => {
    await page.goto('/')
    await byName(page, 'Настройки').tap()
    await page.getByRole('switch', { name: 'Крупный текст' }).tap()
    await page.getByRole('switch', { name: 'Без звука' }).tap()
    await expect(page.getByRole('switch', { name: 'Меньше движения' })).toBeChecked()
    await byName(page, 'Закрыть').tap()
    await byName(page, 'Маска полуночи').tap()
    await byName(page, 'Начать историю').tap()
    await expect(byName(page, 'Пауза')).toHaveCount(0)
    await expect(page.getByText(/Последняя ночь/)).toBeVisible()
    await byName(page, 'Далее').tap()
    await expect(page.getByText(/В гондоле меня ждало/)).toBeVisible()
    await byName(page, 'Далее').tap()
    await expect(page.getByText(/На сургуче/)).toBeVisible()
    await page.reload()
    await byName(page, 'Продолжить').tap()
    await expect(page.getByText(/На сургуче/)).toHaveCSS('font-size', '19.84px')
    await expect(byName(page, 'Включить звук')).toBeVisible()
    await byName(page, 'Включить звук').tap()
    await expect(byName(page, 'Выключить звук')).toBeVisible()
    await page.touchscreen.tap(140, 210)
    await expect(page.getByText(/до полуночи найди/)).toBeVisible()
  })

  test('Имитация VK Mini Apps на Android вызывает только инициализацию', async ({ page }) => {
    const methods: string[] = []
    await page.exposeFunction('recordMethod', (method: string) => methods.push(method))
    await page.addInitScript(() => {
      Object.assign(window, {
        AndroidBridge: new Proxy(
          {},
          {
            get(_target, key) {
              return (params: string) => {
                void (window as Window & { recordMethod?: (name: string) => void }).recordMethod?.(
                  String(key),
                )
                window.dispatchEvent(
                  new CustomEvent('VKWebAppEvent', {
                    detail: {
                      type: 'VKWebAppInitResult',
                      data: { result: true, request_id: JSON.parse(params).request_id },
                    },
                  }),
                )
              }
            },
          },
        ),
      })
    })
    await page.goto('/?vk_app_id=10&vk_platform=mobile_android')
    await expect.poll(() => methods).toEqual(['VKWebAppInit'])
    await expect(byName(page, 'На весь экран')).toHaveCount(0)
    await byName(page, 'Маска полуночи').tap()
    await byName(page, 'Начать историю').tap()
    await byName(page, 'Пропустить').tap()
    await expect(page.getByText(/На сургуче/)).toBeVisible()
    expect(
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
    ).toBe(0)
    expect(methods).toEqual(['VKWebAppInit'])
  })
})
