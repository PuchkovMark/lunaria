import { test } from './build.ts'
import { readUntil, choose } from './reading.ts'
import { oldGame } from './fixtures/published.ts'
import { expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement
    return { width: root.scrollWidth > innerWidth + 1, height: root.scrollHeight > innerHeight + 1 }
  })
  expect(overflow).toEqual({ width: false, height: false })
}

const runTo = (page: Page, name: string) => readUntil(page, button(page, name))

const announce = 'Объявить при всех, кто написал вальс'
const visit = ['Побыть наедине с Лоренцо. Меня к нему тянет.', 'Прийти ко мне до отплытия']

async function finalChoice(page: Page) {
  await button(page, 'Начать историю').click()
  await choose(
    page,
    'Взять треснувшее зеркальце',
    'Показать Лоренцо письмо',
    announce,
    'Прижаться ближе и назвать его по имени',
    ...visit,
  )
  await runTo(page, 'Позволить ему снять маску')
}

test('Клавиатура, окно истории, возврат фокуса и доступные названия', async ({ page }) => {
  await page.goto('/?story=midnight')
  const about = button(page, 'Об истории')
  await about.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('Почерк принадлежит')
  await page.keyboard.press('Escape')
  await expect(about).toBeFocused()
  for (const state of ['menu', 'settings', 'reader']) {
    if (state === 'settings') await button(page, 'Настройки').click()
    if (state === 'reader') {
      await button(page, 'Закрыть').click()
      await button(page, 'Начать историю').click()
      await button(page, 'Пропустить').click()
      await page.keyboard.press('Space')
      await expect(page.getByText(/до полуночи найди/)).toBeVisible()
    }
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      result.violations.map((v) => [v.id, v.nodes.map((x) => x.target)]),
      state,
    ).toEqual([])
  }
})

async function controlTime(page: Page) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
}

test('Катсцена идёт сама, пауза и настройки удерживают кадр', async ({ page }) => {
  await controlTime(page)
  await page.goto('/?story=midnight')
  await button(page, 'Начать историю').click()
  await expect(page.getByText(/Последняя ночь карнавала/)).toBeVisible()
  await button(page, 'Пауза').click()
  await expect(button(page, 'Выключить звук')).toBeVisible()
  await page.clock.fastForward(6000)
  await expect(page.getByText(/Последняя ночь карнавала/)).toBeVisible()
  await button(page, 'Продолжить сцену').click()
  await page.clock.fastForward(3700)
  await expect(page.getByText(/В гондоле меня ждало/)).toBeVisible()
  await button(page, 'Настройки').click()
  await page.clock.fastForward(6000)
  await button(page, 'Закрыть').click()
  await expect(page.getByText(/В гондоле меня ждало/)).toBeVisible()
  await page.clock.fastForward(3500)
  await expect(page.getByText(/На сургуче/)).toBeVisible()
})

test('Продолжение и отмена решения без потери записей в дневнике', async ({ page }) => {
  await page.goto('/?story=midnight')
  await button(page, 'Начать историю').click()
  await runTo(page, 'Сохранить восковую печать')
  await button(page, 'Сохранить восковую печать').click()
  await page.reload()
  await button(page, 'Продолжить').click()
  await expect(page.getByText(/Он любит груши/)).toBeVisible()
  await button(page, 'Дневник Ливии').click()
  await expect(page.getByRole('dialog')).toContainText('Сохранить восковую печать')
  await button(page, 'Начать заново').click()
  await button(page, 'Отмена').click()
  await expect(button(page, 'Начать заново')).toBeFocused()
  await button(page, 'Начать заново').click()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Начать заново')).toBeFocused()
  await button(page, 'К последнему выбору').click()
  await button(page, 'Взять треснувшее зеркальце').click()
  await expect(page.getByText('У вас есть зеркальце')).toBeVisible()
  await button(page, 'Дневник Ливии').click()
  await expect(page.getByRole('dialog')).not.toContainText('Сохранить восковую печать')
  await button(page, 'Начать заново').click()
  await button(page, 'Начать заново').click()
  await expect(page.getByText(/Последняя ночь карнавала/)).toBeVisible()
})

test('Все четыре развязки и альбом на телефоне', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?story=midnight')
  await finalChoice(page)
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1366, 768],
  ] as const) {
    await page.setViewportSize({ width, height })
    await noOverflow(page)
    await expect(button(page, 'Остановить его и остаться в этой ночи')).toBeInViewport({ ratio: 1 })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const routes = [
    [/Отразить рассвет/, 'По ту сторону ночи'],
    [/разделить цену/, 'Год на двоих'],
    [/Позволить ему/, 'Будем знакомы'],
    [/Остановить его/, 'Ещё один вальс'],
  ] as const
  for (const [i, [action, title]] of routes.entries()) {
    if (i) await button(page, 'Изменить выбор').click()
    await page.getByRole('button', { name: action }).click()
    await runTo(page, 'Изменить выбор')
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByText(new RegExp('Открыто ' + (i + 1) + ' из 4'))).toBeVisible()
    await noOverflow(page)
  }
  await page.reload()
  await button(page, 'Галерея').click()
  await expect(page.getByRole('dialog')).toContainText('Финалов 4 из 4')
  await expect(page.getByRole('dialog')).toContainText('Финалов 0 из 2')
  await button(page, 'Первый поцелуй').click()
  await button(page, 'Следующая иллюстрация').click()
  await expect(page.getByText('Под луной')).toBeVisible()
  await button(page, 'К галерее').click()
  await expect(button(page, 'Первый поцелуй')).toBeFocused()
})

test('[AC-001-04] Другое решение закрывает тайный путь, но сохраняет финал в галерее', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?story=midnight')
  await finalChoice(page)
  const reflect = button(page, 'Отразить рассвет и поцеловать Лоренцо')
  await reflect.click()
  await runTo(page, 'Изменить выбор')
  await expect(page.getByRole('heading', { name: 'По ту сторону ночи' })).toBeVisible()
  await button(page, 'Изменить выбор').click()
  for (const previous of [
    'Прийти ко мне до отплытия',
    visit[0]!,
    'Спросить, сколько раз мы уже танцевали',
  ]) {
    await button(page, 'Дневник Ливии').click()
    await button(page, 'К последнему выбору').click()
    await expect(button(page, previous)).toBeVisible()
  }
  await choose(page, 'Спросить, сколько раз мы уже танцевали', ...visit)
  await runTo(page, 'Позволить ему снять маску')
  await expect(reflect).toHaveCount(0)
  await expect(button(page, 'Предложить разделить цену поровну')).toBeVisible()

  await page.reload()
  await button(page, 'Галерея').click()
  await expect(page.getByRole('dialog')).toContainText('Финалов 1 из 4')
  await expect(button(page, 'Первый поцелуй')).toBeVisible()
  await button(page, 'Закрыть').click()
  await button(page, 'Продолжить').click()
  await expect(button(page, 'Позволить ему снять маску')).toBeVisible()
  await expect(reflect).toHaveCount(0)
})

test('Браузер с запретом на хранилище сохраняет игру в памяти', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Недоступно')
      },
    }),
  )
  await page.goto('/?story=midnight')
  await expect(page.getByRole('alert')).toContainText('Хранилище недоступно')
  await button(page, 'Скрыть сообщение').click()
  await button(page, 'Начать историю').click()
  await button(page, 'Пропустить').click()
  await expect(page.getByText(/На сургуче/)).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Не удалось сохранить')
})

test('Повреждённое сохранение не мешает начать новую игру', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lunaria:game', '{bad'))
  await page.goto('/?story=midnight')
  await expect(page.getByRole('alert')).toContainText('повреждено')
  await button(page, 'Скрыть сообщение').click()
  await button(page, 'Начать историю').click()
  await button(page, 'Пропустить').click()
  await expect(page.getByText(/На сургуче/)).toBeVisible()
})

test('Повтор из галереи не меняет сохранение и возвращает в галерею', async ({ page }) => {
  await page.goto('/?story=midnight')
  await button(page, 'Начать историю').click()
  await button(page, 'Пропустить').click()
  await button(page, 'Далее').click()
  const saved = await page.evaluate(() => localStorage.getItem('lunaria:game'))
  await button(page, 'В главное меню').click()
  await button(page, 'Маска полуночи').click()
  await button(page, 'Галерея').click()
  await button(page, 'Письмо из будущего').click()
  await expect(page.getByText(/Последняя ночь карнавала/)).toBeVisible()
  await button(page, 'Пропустить').click()
  await expect(page.getByRole('dialog', { name: 'Галерея' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('lunaria:game'))).toBe(saved)
  await button(page, 'Закрыть').click()
  await button(page, 'Продолжить').click()
  await expect(page.getByText(/до полуночи найди/)).toBeVisible()
})

test('В микшере звучат вода и музыка, на балу меняется тема, в полночь звучит колокол', async ({
  page,
}) => {
  await controlTime(page)
  await page.addInitScript(() => {
    const sources: AudioBufferSourceNode[] = []
    const levels = new Map<AudioBufferSourceNode, GainNode>()
    Object.assign(window, {
      playingTracks: () => {
        return sources
          .filter((s) => (levels.get(s)?.gain.value ?? 0) > 0.05 && s.context.state === 'running')
          .map((s) => Math.round(s.buffer!.duration))
          .sort((a, b) => a - b)
      },
    })
    const connect = AudioBufferSourceNode.prototype.connect
    AudioBufferSourceNode.prototype.connect = new Proxy(connect, {
      apply(target, source: AudioBufferSourceNode, args) {
        if (args[0] instanceof GainNode) levels.set(source, args[0])
        return Reflect.apply(target, source, args)
      },
    })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      sources.push(this)
      this.onended = () => levels.delete(this)
      start.apply(this, args)
    }
  })
  const tracks = () =>
    page.evaluate(() => (window as Window & { playingTracks?: () => number[] }).playingTracks?.())
  await page.goto('/?story=midnight')
  await button(page, 'Начать историю').click()
  await expect.poll(tracks).toEqual([26, 74])
  await button(page, 'Выключить звук').click()
  await expect.poll(tracks).toEqual([])
  await button(page, 'Включить звук').click()
  await expect.poll(tracks).toEqual([26, 74])
  for (const name of ['Взять треснувшее зеркальце', 'Показать Лоренцо письмо']) {
    await runTo(page, name)
    await button(page, name).click()
  }
  await choose(page, announce)
  await readUntil(page, page.getByRole('group', { name: 'Третий поворот' }))
  await expect(page.getByRole('group', { name: 'Третий поворот' })).toBeVisible()
  await expect.poll(tracks).toEqual([67])
  await runTo(page, 'Прижаться ближе и назвать его по имени')
  await button(page, 'Прижаться ближе и назвать его по имени').click()
  await choose(page, ...visit)
  await readUntil(page, page.getByRole('group', { name: 'Полночь' }))
  await expect(page.getByRole('group', { name: 'Полночь' })).toBeVisible()
  await expect.poll(tracks).toContain(7)
})

test.describe('Финальная развилка с крупным текстом', () => {
  test.use({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce', hasTouch: true })

  test.beforeEach(async ({ page }) => {
    await page.goto('/?story=midnight')
    await button(page, 'Настройки').tap()
    await page.getByRole('switch', { name: 'Крупный текст' }).tap()
    await button(page, 'Закрыть').tap()
  })

  async function checkChoices(page: Page, count: number) {
    const area = page.getByRole('region', { name: 'Ваш выбор' })
    const choices = area.getByRole('button')
    await expect(choices).toHaveCount(count)
    const toolbar = await button(page, 'В главное меню').boundingBox()
    const question = await area.getByText(/Остался один удар/).boundingBox()
    expect(question!.y).toBeGreaterThan(toolbar!.y + toolbar!.height)
    for (const item of await choices.all()) {
      await expect(item).toBeInViewport({ ratio: 1 })
      await expect(item).toBeEnabled()
    }
    await noOverflow(page)
  }

  test('[AC-002-01] Четыре ответа и вопрос помещаются на маленьком телефоне', async ({ page }) => {
    await finalChoice(page)
    await checkChoices(page, 4)
    await button(page, 'Остановить его и остаться в этой ночи').tap()
    await expect(page.getByText(/Не сегодня. Дай мне ещё один вечер/)).toBeVisible()
  })

  test('[AC-002-02] Два ответа без доверия и переход к снятию маски', async ({ page }) => {
    await button(page, 'Начать историю').tap()
    for (const name of [
      'Сохранить восковую печать',
      'Попросить доказать, что мы знакомы',
      'Передать Рицци тетрадь без огласки',
      'Спросить, сколько раз мы уже танцевали',
      'Остаться втроём. Сейчас мне нужны друзья.',
      'Составить честную записку',
    ]) {
      await runTo(page, name)
      await button(page, name).tap()
    }
    await runTo(page, 'Позволить ему снять маску')
    await checkChoices(page, 2)
    await button(page, 'Позволить ему снять маску').tap()
    await expect(page.getByText(/Маска упала на мрамор/)).toBeVisible()
  })
})

test('[AC-003-03] Прежний финал остаётся в галерее после запуска расширенной главы', async ({
  page,
}) => {
  const old = oldGame('midnight', 'sunrise')
  await page.goto('/')
  await page.evaluate((game) => localStorage.setItem('lunaria:game', JSON.stringify(game)), old)
  await page.goto('/?story=midnight')
  await button(page, 'Главы').click()
  await page.getByRole('button', { name: /Письмо из будущего.*расширенную/ }).click()
  await button(page, 'Пройти заново').click()
  await expect(page.getByText(/Последняя ночь карнавала/)).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lunaria:game')!))
  expect(saved).toEqual({ ...old, path: ['r5-carnival'] })
})
