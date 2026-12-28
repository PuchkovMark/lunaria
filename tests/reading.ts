import type { Locator, Page } from '@playwright/test'

// Останавливаемся на заданной реплике или действии. Решения делает сам тест.
export async function readUntil(page: Page, target: Locator) {
  const skip = page.getByRole('button', { name: 'Пропустить', exact: true })
  const next = page.getByRole('button', { name: 'Далее', exact: true })
  for (let step = 0; step < 150; step++) {
    if (await target.isVisible()) return
    if (await skip.isVisible()) await skip.click()
    else if (await next.isVisible()) await page.keyboard.press('ArrowRight')
    else
      throw new Error(
        'Путь прервался перед ' +
          target.toString() +
          ' на ' +
          (await page.locator('main').innerText()),
      )
  }
  throw new Error('Не удалось дойти до ' + target.toString())
}

export async function choose(page: Page, ...answers: string[]) {
  for (const answer of answers) {
    const button = page.getByRole('button', { name: answer, exact: true })
    await readUntil(page, button)
    await button.click()
  }
}
