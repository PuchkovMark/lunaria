import { test as base, type BrowserContext, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

// Запросы из service worker WebKit обходят context.route. Во время установки
// передаём запросы в окно с файлами dist. После активации работает штатный fetch.
export async function installFromPage(page: Page) {
  await page.addInitScript(() => {
    async function transfer(file: string, port: MessagePort) {
      const response = await fetch(file)
      if (!response.ok) throw new Error(file)
      const body = await response.arrayBuffer()
      port.postMessage({ body, type: response.headers.get('Content-Type') }, [body])
    }
    navigator.serviceWorker.addEventListener('message', ({ data, ports }) => {
      const port = ports[0]
      if (typeof data?.dist === 'string' && port)
        void transfer(data.dist, port).catch(() => port.postMessage(null))
    })
  })
  const install = `
    self.addEventListener('install', () => {
      const nativeFetch = self.fetch
      self.fetch = async (input, options) => {
        const [page] = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
        const channel = new MessageChannel()
        const url = new Request(input, options).url
        return new Promise((resolve, reject) => {
          channel.port1.onmessage = ({ data }) => {
            channel.port1.close()
            if (!data) return reject(new Error(url))
            resolve(new Response(data.body, { headers: { 'Content-Type': data.type } }))
          }
          page.postMessage({ dist: url }, [channel.port2])
        })
      }
      self.addEventListener('activate', () => { self.fetch = nativeFetch })
    })
  `
  const body = install + readFileSync('dist/sw.js', 'utf8')
  await page
    .context()
    .route('https://lunaria.test/sw.js', (route) =>
      route.fulfill({ body, contentType: 'application/javascript' }),
    )
}

export async function serveBuild(context: BrowserContext) {
  const dist = resolve('dist')
  await context.route('https://lunaria.test/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    const path = resolve(dist, pathname === '/' ? 'index.html' : pathname.slice(1))
    if (!path.startsWith(dist + sep) || !existsSync(path)) {
      await route.fulfill({ status: 404 })
      return
    }
    await route.fulfill({ path })
  })
}

export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    if (baseURL === 'https://lunaria.test') await serveBuild(context)
    await use(context)
  },
})
