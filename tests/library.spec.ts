import { test } from './build.ts'
import { readUntil, choose } from './reading.ts'
import { oldGame } from './fixtures/published.ts'
import { completedTide } from './completed.ts'
import { expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.use({ reducedMotion: 'reduce', viewport: { width: 375, height: 667 } })

test('[AC-003-09] Главная страница сразу предлагает все три истории', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lunaria:active', 'midnight'))
  await page.goto('/')
  const title = page.getByRole('heading', { level: 1, name: 'Выберите историю' })
  await expect(title).toBeVisible()
  await expect(button(page, 'Начать историю')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [1366, 768],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(title).toBeInViewport({ ratio: 1 })
    for (const name of ['Маска полуночи', 'Голос прилива', 'Седьмая пластина'])
      await expect(button(page, name)).toBeInViewport({ ratio: 1 })
  }
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await click(page, 'Маска полуночи', 'Все истории', 'Голос прилива')
  await expect(page).toHaveURL(/\?story=tide$/)
  await page.goBack()
  await expect(title).toBeVisible()
  await expect(button(page, 'Голос прилива')).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('lunaria:game:tide'))).toBeNull()
})

test('[AC-003-10] Прямая ссылка на вторую историю и выход из чтения в каталог', async ({
  page,
}) => {
  await page.goto('/?story=tide')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Голос\s*прилива/)
  await click(
    page,
    'Все истории',
    'Голос прилива',
    'Начать историю',
    'Пропустить',
    'В главное меню',
  )
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Выберите историю')
  await click(page, 'Голос прилива', 'Продолжить')
  await expect(page.getByText(/Я уже уложила наушники/)).toBeVisible()
})

test('[AC-003-01] В каталоге меняются герои, обложка, описание, дневник и галерея', async ({
  page,
}) => {
  await page.goto('/')
  const tide = button(page, 'Голос прилива')
  await expect(tide).toBeInViewport({ ratio: 1 })
  await expect(tide).toHaveAccessibleDescription(/В эфире пропавший рейс/)
  await tide.focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Все истории')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Голос\s*прилива/)
  await expect(page.locator('.backdrop img.incoming')).toHaveAttribute('src', '/art/tide.webp')
  await button(page, 'Об истории').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Ника, Эрик и Соня')
  await expect(dialog).not.toContainText('Ливия')
  await button(page, 'Закрыть').click()
  await button(page, 'Галерея').click()
  await expect(button(page, 'Под северным сиянием')).toBeVisible()
  await expect(button(page, 'Под луной')).toHaveCount(0)
  await button(page, 'Закрыть').click()
  await button(page, 'Начать историю').click()
  await button(page, 'Пропустить').click()
  await button(page, 'Дневник Ники').click()
  await expect(dialog).toContainText('маяк')
  await expect(dialog).not.toContainText('Венеция')
})

async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}

async function finishSignal(page: Page, personal = true) {
  await click(page, 'Голос прилива', 'Начать историю')
  await choose(
    page,
    personal ? 'Назвать наш тайный позывной' : 'Передать координаты маяка',
    'Проверить, что я записала в ту ночь.',
  )
  await readUntil(page, button(page, 'Следующая глава'))
  await expect(page.getByRole('heading', { name: 'Два огня' })).toBeVisible()
}

test('[AC-003-02] Два прохождения, общие настройки и возврат к выбранной истории', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Настройки')
  await page.getByRole('switch', { name: 'Крупный текст' }).click()
  await click(
    page,
    'Закрыть',
    'Маска полуночи',
    'Начать историю',
    'Пропустить',
    'Далее',
    'Далее',
    'Далее',
    'Сохранить восковую печать',
    'В главное меню',
  )
  const saved = await page.evaluate(() => localStorage.getItem('lunaria:game'))
  await click(page, 'Голос прилива', 'Начать историю', 'Пропустить', 'Далее')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Голос\s*прилива/)
  await click(page, 'Продолжить')
  await expect(page.getByText(/пишу записку сменщику/)).toBeVisible()
  await click(page, 'В главное меню', 'Маска полуночи', 'Продолжить')
  await expect(page.getByText(/Он любит груши/)).toBeVisible()
  await click(page, 'Дневник Ливии')
  await expect(page.getByRole('dialog')).not.toContainText('передатчик')
  await click(page, 'Закрыть', 'В главное меню', 'Голос прилива', 'Настройки')
  await expect(page.getByRole('switch', { name: 'Крупный текст' })).toBeChecked()
  await click(page, 'Закрыть', 'Продолжить', 'Дневник Ники', 'Начать заново', 'Начать заново')
  await expect(page.getByText(/Северный маяк/)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('lunaria:game'))).toBe(saved)
})

test('[AC-003-04] Список глав, продолжение и подтверждение возврата с сохранением галереи', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Голос прилива', 'Главы')
  const second = page.getByRole('button', { name: /До первого снега/ })
  await expect(second).toBeDisabled()
  await click(page, 'Закрыть', 'Все истории')
  await finishSignal(page)
  await click(page, 'В меню', 'Голос прилива')
  await page.reload()
  await expect(button(page, 'Следующая глава')).toBeVisible()
  await click(page, 'Главы')
  await expect(second).toBeEnabled()
  await second.click()
  await expect(page.getByText(/Другая я замахала/)).toBeVisible()
  await choose(
    page,
    'Напомнить Эрику про пирог',
    'Поцеловать Эрика первой.',
    'Можно. Давай с хорошего.',
  )
  await readUntil(page, button(page, 'Изменить выбор'))
  await expect(page.getByRole('heading', { name: 'Сахар и клюква' })).toBeVisible()
  await click(page, 'Дневник Ники')
  const journal = page.getByRole('dialog')
  await expect(journal).toContainText('Ночная частота')
  await expect(journal).toContainText('До первого снега')
  await click(page, 'Закрыть', 'В меню', 'Голос прилива', 'Главы')
  const first = page.getByRole('button', { name: /Ночная частота/ })
  await first.click()
  await click(page, 'Отмена')
  await expect(first).toBeFocused()
  await first.click()
  await page.keyboard.press('Escape')
  await expect(first).toBeFocused()
  await first.click()
  await click(page, 'Пройти заново')
  await expect(page.getByText(/Северный маяк/)).toBeVisible()
  await click(page, 'В главное меню', 'Голос прилива', 'Главы')
  await expect(second).toBeDisabled()
  await click(page, 'Закрыть', 'Галерея')
  await expect(page.getByRole('dialog')).toContainText('Сахар и клюква')
  await expect(page.getByRole('dialog')).toContainText('Два огня')
  await expect(page.getByRole('dialog')).toContainText('Финалов 1 из 3')
  await expect(page.getByRole('dialog')).toContainText('Финалов 0 из 2')
})

test('[AC-003-04] С конца главы можно продолжить, условие прежнего выбора остаётся в силе', async ({
  page,
}) => {
  await page.goto('/')
  await finishSignal(page, false)
  await click(page, 'Следующая глава')
  await readUntil(page, button(page, 'Зажечь фонарь у обломков'))
  await expect(button(page, 'Зажечь фонарь у обломков')).toBeVisible()
  await expect(button(page, 'Напомнить Эрику про пирог')).toHaveCount(0)
  await page.reload()
  await click(page, 'Продолжить')
  await expect(page.getByRole('region', { name: 'Ваш выбор' }).getByRole('button')).toHaveCount(2)
})

test('[AC-003-03] Повреждение второй истории не мешает продолжить старое сохранение Ливии', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'lunaria:game',
      JSON.stringify({
        version: 1,
        path: ['intro', 'seal', 'warning'],
        seen: ['letter'],
        endings: [],
      }),
    )
    localStorage.setItem('lunaria:game:tide', '{bad')
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await click(page, 'Голос прилива')
  await expect(page.getByRole('alert')).toContainText('повреждено')
  await click(page, 'Все истории', 'Маска полуночи', 'Продолжить')
  await expect(page.getByText(/до полуночи найди/)).toBeVisible()
})

test('[AC-003-04] Повтор с обложки требует подтверждения и сохраняет открытия', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const game = await completedTide(page)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('lunaria:game:tide')!))
  const replay = button(page, 'Играть снова')
  await replay.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('Ночная частота')
  await page.evaluate(() => document.fonts.ready)
  const title = await page.getByRole('dialog').getByRole('heading').boundingBox()
  const close = await button(page, 'Закрыть').boundingBox()
  expect(title!.x + title!.width).toBeLessThanOrEqual(close!.x - 4)
  await expect(button(page, 'Отмена')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(replay).toBeFocused()
  await click(page, 'Играть снова', 'Отмена')
  await expect(replay).toBeFocused()
  expect(await saved()).toEqual(game)
  await page.reload()
  await click(page, 'Играть снова', 'Начать заново')
  await expect(page.getByText(/Северный маяк/)).toBeVisible()
  expect(await saved()).toEqual({ ...game, path: ['r5-watchman'] })
  await page.reload()
  await click(page, 'Продолжить', 'Пропустить')
  await expect(page.getByText(/Я уже уложила наушники/)).toBeVisible()
})

test('[AC-003-04] Начатую старую главу можно дочитать или отдельно подтвердить расширенную', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const game = oldGame('tide', 'guide')
  await page.evaluate((g) => localStorage.setItem('lunaria:game:tide', JSON.stringify(g)), game)
  await page.goto('/?story=tide')
  await click(page, 'Продолжить', 'Дневник Ники')
  await expect(page.getByRole('dialog')).toContainText('До первого снега')
  await expect(page.getByRole('dialog')).not.toContainText('Тихон')
  await click(page, 'Закрыть', 'В главное меню', 'Голос прилива', 'Главы')
  const expand = button(page, 'Читать расширенную версию')
  await expect(expand).toBeVisible()
  for (const escape of [true, false]) {
    await expand.click()
    if (escape) await page.keyboard.press('Escape')
    else await click(page, 'Отмена')
    await expect(expand).toBeFocused()
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('lunaria:game:tide')!)),
    ).toEqual(game)
  }
  await expand.click()
  await click(page, 'Пройти заново')
  await expect(page.getByText(/Другая я замахала/)).toBeVisible()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('lunaria:game:tide')!).path),
  ).toEqual([...game.path.slice(0, game.path.indexOf('beams')), 'r5-scarf'])
})

test('[AC-003-09] У книг свои постеры и подписи о завязке, при выборе карточек открытия не меняются', async ({
  page,
}) => {
  await page.goto('/')
  for (const [title, art, caption] of [
    ['Маска полуночи', 'midnight-poster', 'Письмо с завтрашней датой'],
    ['Голос прилива', 'tide-poster', 'Полночь. В эфире пропавший рейс'],
    ['Седьмая пластина', 'plate-poster', 'Город на спине исполинской черепахи'],
  ] as const) {
    const card = button(page, title)
    await expect(card.locator('img')).toHaveAttribute('src', '/art/' + art + '.webp')
    await expect(card).toHaveAccessibleDescription(new RegExp(caption))
    await card.locator('img').evaluate((img: HTMLImageElement) => img.decode())
    // Берём центр рисунка без счётчика и подписей. Успешный decode не гарантирует
    // отрисовку: в WebKit пустой CSS content заменял изображение фоном кнопки.
    const snapshot = await card.screenshot({ animations: 'disabled' })
    const contrast = await page.evaluate(async (png) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + png
      await image.decode()
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.drawImage(
        image,
        image.width * 0.2,
        image.height * 0.25,
        image.width * 0.6,
        image.height * 0.25,
        0,
        0,
        24,
        12,
      )
      const pixels = ctx.getImageData(0, 0, 24, 12).data
      const light = []
      for (let i = 0; i < pixels.length; i += 4)
        light.push((pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3)
      return Math.max(...light) - Math.min(...light)
    }, snapshot.toString('base64'))
    expect(contrast, title).toBeGreaterThan(30)
    await card.click()
    await click(page, 'Галерея')
    await expect(page.getByRole('dialog')).toContainText('Открыто 1 из')
    await expect(page.getByRole('dialog').locator('img[src$="-poster.webp"]')).toHaveCount(0)
    await click(page, 'Закрыть', 'Все истории')
    await expect(card).toBeFocused()
  }
  expect(
    await page.evaluate(() => [
      localStorage.getItem('lunaria:game'),
      localStorage.getItem('lunaria:game:tide'),
    ]),
  ).toEqual([null, null])
})
