import { expect, type Page } from '@playwright/test'
import { test } from './build.ts'
import { findStory } from '../src/catalog.ts'
import { walk } from '../scripts/routes.ts'

const story = findStory('plate')!
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const currentTime = (page: Page) =>
  page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime)
const paused = (page: Page) => page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)
const save = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('lunaria:game:plate')!))

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true })

const films = story.chapters
  .flatMap((chapter) => Object.values(chapter.scenes))
  .flatMap((s) =>
    s.kind === 'movie' && s.video
      ? [{ file: s.video, times: s.shots.map((shot) => shot.ms / 1000) }]
      : [],
  )

for (const film of films) {
  const id = film.file
  test('[AC-003-06] Воспроизведение с движением в каждом плане · ' + id, async ({ page }) => {
    await page.goto('/')
    const result = await page.evaluate(async ({ file, times }) => {
      const resource = await fetch('/video/' + file + '.webm')
      const clip = document.createElement('video')
      clip.muted = true
      clip.playsInline = true
      const blob = await resource.blob()
      clip.src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error(file))
        reader.readAsDataURL(blob)
      })
      clip.style.cssText = 'position:fixed;inset:0;width:100%;z-index:100'
      document.body.append(clip)
      const canvas = document.createElement('canvas')
      canvas.width = 80
      canvas.height = 45
      const paint = canvas.getContext('2d', { willReadFrequently: true })!
      try {
        // При seek WebKit иногда передаёт предыдущий кадр уже с новым временем.
        // Читаем показанные кадры на обычной скорости вплоть до ended.
        let boundary = 0
        const windows = times.map((duration) => {
          const start = boundary
          boundary += duration
          return { start: start + 0.2, end: boundary - 0.27 }
        })
        const samples = new Map<number, Uint8ClampedArray>()
        const changes = times.map(() => 0)
        await new Promise<void>((resolve, reject) => {
          let last = -1
          const frame = () => {
            const mediaTime = clip.currentTime
            const i = windows.findIndex((w) => mediaTime >= w.start && mediaTime < w.end)
            if (i !== -1 && mediaTime - last >= 0.18) {
              last = mediaTime
              paint.drawImage(clip, 0, 0, 80, 45)
              const pixels = paint.getImageData(0, 0, 80, 45).data
              const first = samples.get(i)
              if (!first) samples.set(i, pixels)
              else if (mediaTime > windows[i]!.start + 0.6) {
                const difference = first.filter((v, j) => Math.abs(v - pixels[j]!) > 14).length
                changes[i] = Math.max(changes[i]!, difference)
              }
            }
          }
          clip.onended = () => resolve()
          clip.onerror = () => reject(new Error(file + ' ' + clip.error?.message))
          clip.ontimeupdate = frame
          void clip.play().catch(reject)
        })
        return {
          duration: clip.duration,
          width: clip.videoWidth,
          height: clip.videoHeight,
          changes,
        }
      } finally {
        clip.remove()
        clip.removeAttribute('src')
        clip.load()
      }
    }, film)
    expect(result.width, id).toBe(1920)
    expect(result.height, id).toBe(1080)
    expect(result.duration, id).toBeCloseTo(
      film.times.reduce((a, b) => a + b, 0),
      1,
    )
    expect(Math.min(...result.changes), id + ' ' + result.changes.join(', ')).toBeGreaterThan(45)
  })
}

test('[AC-003-04] Пауза, скрытие, пропуск, ручные кадры и повтор не выбирают ответ', async ({
  page,
}) => {
  await page.goto('/?story=plate')
  await button(page, 'Начать историю').tap()
  await expect.poll(() => currentTime(page)).toBeGreaterThan(0.1)
  await button(page, 'Пауза').tap()
  await expect.poll(() => paused(page)).toBe(true)
  const held = await currentTime(page)
  await button(page, 'Настройки').tap()
  await button(page, 'Закрыть').tap()
  expect(await currentTime(page)).toBeCloseTo(held, 1)
  await button(page, 'Продолжить сцену').click()
  await expect.poll(() => currentTime(page)).toBeGreaterThan(held + 0.05)
  await button(page, 'Настройки').click()
  await expect.poll(() => paused(page)).toBe(true)
  await button(page, 'Закрыть').click()
  await expect.poll(() => paused(page)).toBe(false)
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
    await expect.poll(() => paused(page)).toBe(hidden)
  }
  await button(page, 'Выключить звук').tap()
  await expect(page.locator('video')).toHaveJSProperty('muted', true)
  await page.locator('video').evaluate((v: HTMLVideoElement) => {
    v.currentTime = 5.4
  })
  await expect(page.getByText(/Город на её спине/)).toBeVisible()
  await page.reload()
  await button(page, 'Продолжить').click()
  await expect(page.getByText(/Пристёгиваюсь/)).toBeVisible()
  await button(page, 'Пропустить').tap()
  await expect(page.getByText(/выкупила у банка/)).toBeVisible()
  const game = await save(page)
  expect(game.path).toEqual(['r5-p1-start', 'p1-bag'])
  await button(page, 'В главное меню').click()
  await button(page, 'Седьмая пластина').click()
  await button(page, 'Галерея').click()
  await expect(button(page, 'Только вместе')).toHaveCount(0)
  await button(page, 'Левая передняя!').click()
  await button(page, 'Читать').click()
  await button(page, 'Далее').click()
  await expect(page.getByText(/Город на её спине/)).toBeVisible()
  await button(page, 'Далее').click()
  await button(page, 'Далее').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await save(page)).toEqual(game)
})

test('[AC-003-06] Запрет автозапуска даёт ручной старт. В конце ролика срабатывает один переход', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const start = HTMLMediaElement.prototype.play
    let blocked = true
    HTMLMediaElement.prototype.play = function () {
      if (!blocked) return start.call(this)
      blocked = false
      return Promise.reject(new DOMException('Запуск вручную', 'NotAllowedError'))
    }
  })
  await page.goto('/?story=plate')
  await button(page, 'Начать историю').click()
  await button(page, 'Воспроизвести').tap()
  await expect.poll(() => currentTime(page)).toBeGreaterThan(0.05)
  await page.locator('video').evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.4
  })
  await expect(page.getByText(/выкупила у банка/)).toBeVisible()
  expect((await save(page)).path).toEqual(['r5-p1-start', 'p1-bag'])
})

test('[AC-003-06] Пауза при запуске и пропуск у конца не теряют переход', async ({ page }) => {
  await page.addInitScript(() => {
    const start = HTMLMediaElement.prototype.play
    let first = true
    HTMLMediaElement.prototype.play = function () {
      if (!first) return start.call(this)
      first = false
      this.dataset.started = 'true'
      return Promise.reject(new DOMException('Пауза во время запуска', 'AbortError'))
    }
  })
  await page.goto('/?story=plate')
  await button(page, 'Начать историю').click()
  await expect(page.locator('video')).toHaveAttribute('data-started', 'true')
  await button(page, 'Пауза').click()
  await button(page, 'Продолжить сцену').click()
  await expect.poll(() => currentTime(page)).toBeGreaterThan(0.05)
  await page.locator('video').evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.05
    const skip = document.querySelector<HTMLButtonElement>('.movie-controls button:last-child')!
    skip.click()
    v.dispatchEvent(new Event('ended'))
  })
  await expect(page.getByText(/выкупила у банка/)).toBeVisible()
  expect((await save(page)).path).toEqual(['r5-p1-start', 'p1-bag'])
})

test('[AC-003-06] Медленная загрузка продолжается, при остановке доступны ручные кадры', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.goto('/?story=plate')
  await page.evaluate(() => {
    const original = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (input !== '/video/tram.webm') return original(input, init)
      const body = new ReadableStream({
        start(stream) {
          stream.enqueue(new Uint8Array([0x1a, 0x45]))
          window.setTimeout(() => stream.enqueue(new Uint8Array([0xdf, 0xa3])), 10000)
          init?.signal?.addEventListener('abort', () => stream.close(), { once: true })
        },
      })
      return Promise.resolve(new Response(body))
    }
  })
  await button(page, 'Начать историю').click()
  await expect(button(page, 'Пауза')).toBeVisible()
  await page.clock.fastForward(10000)
  await page.clock.fastForward(6000)
  await expect(button(page, 'Пауза')).toBeVisible()
  await page.clock.fastForward(10000)
  await expect(page.getByText(/Видео недоступно/)).toBeVisible()
  await button(page, 'Далее').tap()
  await expect(page.getByText(/Город на её спине/)).toBeVisible()
  await button(page, 'Пропустить').tap()
  expect((await save(page)).path).toEqual(['r5-p1-start', 'p1-bag'])
})

test('[AC-003-06] При ошибке файла можно прочитать сцену и закончить тот же эпизод', async ({
  page,
}) => {
  await page.route('**/video/tram.webm', (r) => r.fulfill({ status: 404 }))
  await page.goto('/?story=plate')
  await button(page, 'Начать историю').click()
  await expect(page.getByText(/Видео недоступно/)).toBeVisible()
  for (const text of [/Пристёгиваюсь/, /Город на её спине/, /уходят рельсы/]) {
    await expect(page.getByText(text)).toBeVisible()
    await button(page, 'Далее').tap()
  }
  expect((await save(page)).path).toEqual(['r5-p1-start', 'p1-bag'])
})

test('[AC-002-01] Выключенное движение и крупные подписи на маленьком экране', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('lunaria:prefs', JSON.stringify({ large: true })))
  await page.goto('/?story=plate')
  await button(page, 'Начать историю').tap()
  await expect(page.locator('video')).toHaveCount(0)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1366, 768],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.captions')).toBeInViewport({ ratio: 1 })
    for (const label of ['Далее', 'Пропустить'])
      await expect(button(page, label)).toBeInViewport({ ratio: 1 })
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await button(page, 'Пропустить').tap()
  const choice = walk(story).find(({ game }) => story.current(game).kind === 'choice')!.game
  await page.evaluate(
    (game) => localStorage.setItem('lunaria:game:plate', JSON.stringify(game)),
    choice,
  )
  await page.reload()
  await button(page, 'Продолжить').tap()
  const answers = page.getByRole('region', { name: 'Ваш выбор' }).getByRole('button')
  await expect(answers).toHaveCount(2)
  await expect(answers.last()).toBeInViewport({ ratio: 1 })
  await answers.first().focus()
  await page.keyboard.press('Tab')
  await expect(answers.last()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Пассажиры по сетке/)).toBeVisible()
  expect((await save(page)).movies).toEqual(['p1-start', 'p1-net'])
})
