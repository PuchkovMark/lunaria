import { resolve } from 'node:path'
import Fastify, { type FastifyRequest, type FastifyReply } from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import files from '@fastify/static'
import { findStory } from '../src/catalog.ts'
import { acceptsPassword, hashPassword, newToken, tokenHash, verifyLaunch } from './auth.ts'
import { createSession, db, identify, listSaves, migrate, vkReader, writeSave } from './database.ts'
import { beginVK, callbackPath, exchangeVK, vkConfig } from './vkid.ts'

const app = Fastify({ bodyLimit: 65536, requestTimeout: 15000 })
const vkID = vkConfig(process.env.VK_ID_CLIENT_ID ?? '', process.env.PUBLIC_ORIGIN ?? '')
const secure = process.env.COOKIE_SECURE === 'true' || vkID?.redirect.startsWith('https:') === true
const cookieName = secure ? '__Host-lunaria' : 'lunaria_sid'
const flowCookie = cookieName + '_vk'
const cookieOptions = { path: '/', httpOnly: true, secure, sameSite: 'lax' } as const
const vkApp = process.env.VK_APP_ID ?? ''
const vkSecret = process.env.VK_APP_SECRET ?? ''
if (Boolean(vkApp) !== Boolean(vkSecret))
  throw new Error('Задайте оба параметра VK или оставьте оба пустыми.')

await app.register(cookie)
await app.register(rateLimit, { global: false })
app.addHook('onRequest', async (req, reply) => {
  reply.header('Referrer-Policy', 'no-referrer')
  reply.header('X-Content-Type-Options', 'nosniff')
  if (req.url.startsWith('/api/')) {
    reply.header('Cache-Control', 'no-store')
    // Сайт обращается только к своему origin. Межсайтовая форма не выставляет этот заголовок.
    if (
      req.method !== 'GET' &&
      (req.headers['x-lunaria'] !== '1' ||
        req.headers['sec-fetch-site'] === 'cross-site' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json')
    )
      return reply.code(403).send({ error: 'forbidden' })
  }
})
app.setErrorHandler((error: Error & { statusCode?: number }, req, reply) => {
  const status = error.statusCode ?? 503
  if (status >= 500) console.error('Ошибка сервера', req.id, error.name)
  return reply.code(status).send({ error: status >= 500 ? 'unavailable' : 'request' })
})

app.get('/api/health', async () => {
  const result = await db.query('SELECT 1 FROM schema_versions WHERE version=2')
  if (!result.rowCount) throw new Error('schema')
  return { ready: true }
})

function authorization(req: FastifyRequest) {
  const header = req.headers.authorization
  return header === undefined ? req.cookies[cookieName] : header.match(/^Bearer ([\w-]{43})$/)?.[1]
}

async function profile(req: FastifyRequest, reply: FastifyReply, reader?: string, vk = false) {
  let token = authorization(req)
  if (reader) {
    token = await createSession(reader, vk ? undefined : token)
    if (!vk) {
      reply.setCookie(cookieName, token, { ...cookieOptions, maxAge: 30 * 86400 })
    }
  }
  const user = await identify(token)
  if (!user) return reply.code(401).send({ error: 'session' })
  return { user, saves: await listSaves(user.id), ...(vk ? { token } : {}) }
}

app.get('/api/profile', async (req, reply) => profile(req, reply))
const limited = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }
for (const action of ['login', 'register']) {
  app.post<{ Body: { login?: unknown; password?: unknown } }>(
    '/api/auth/' + action,
    limited,
    async (req, reply) => {
      const { login, password } = req.body ?? {}
      if (
        typeof login !== 'string' ||
        !/^[a-zA-Z0-9_]{3,32}$/.test(login) ||
        typeof password !== 'string' ||
        password.length < 10 ||
        password.length > 128
      )
        return reply.code(400).send({ error: 'credentials' })
      const name = login.toLowerCase()
      if (action === 'register') {
        const { rows } = await db.query(
          'INSERT INTO readers(login,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
          [name, await hashPassword(password)],
        )
        if (!rows[0]) return reply.code(409).send({ error: 'taken' })
        return profile(req, reply, rows[0].id)
      }
      const { rows } = await db.query('SELECT id,password_hash FROM readers WHERE login=$1', [name])
      if (!(await acceptsPassword(password, rows[0]?.password_hash ?? null)))
        return reply.code(401).send({ error: 'invalid' })
      return profile(req, reply, rows[0].id)
    },
  )
}

app.post<{ Body: { launch?: unknown } }>('/api/auth/vk', limited, async (req, reply) => {
  if (!vkApp || !vkSecret) return reply.code(503).send({ error: 'vk_disabled' })
  const query = req.body?.launch
  const vkId = typeof query === 'string' && verifyLaunch(query, vkApp, vkSecret)
  if (!vkId) return reply.code(401).send({ error: 'vk_invalid' })
  return profile(req, reply, await vkReader(vkApp, vkId), true)
})

app.post('/api/auth/vkid/start', limited, async (_req, reply) => {
  if (!vkID) return reply.code(503).send({ error: 'vk_disabled' })
  const { url, state, verifier } = beginVK(vkID)
  const flow = newToken()
  await db.query('DELETE FROM vk_flows WHERE expires_at <= now()')
  await db.query(
    `INSERT INTO vk_flows(digest,state,verifier,expires_at)
    VALUES ($1,$2,$3,now() + interval '10 minutes')`,
    [tokenHash(flow), state, verifier],
  )
  reply.setCookie(flowCookie, flow, { ...cookieOptions, maxAge: 600 })
  return { url }
})

app.get<{ Querystring: Record<string, unknown> }>(callbackPath, limited, async (req, reply) => {
  const flow = req.cookies[flowCookie]
  const { code, state, device_id: device } = req.query
  const failed = '/#vk-error'
  reply.clearCookie(flowCookie, cookieOptions)
  if (!vkID || !flow || typeof state !== 'string') return reply.redirect(failed, 303)
  const { rows } = await db.query(
    `DELETE FROM vk_flows
    WHERE digest=$1 AND state=$2 AND expires_at>now() RETURNING verifier`,
    [tokenHash(flow), state],
  )
  if (!rows[0] || !code || typeof code !== 'string' || !device || typeof device !== 'string')
    return reply.redirect(failed, 303)
  try {
    const vkId = await exchangeVK(vkID, code, device, state, rows[0].verifier)
    const reader = await vkReader(vkID.client, vkId)
    const token = await createSession(reader, authorization(req))
    reply.setCookie(cookieName, token, { ...cookieOptions, maxAge: 30 * 86400 })
    return await reply.redirect('/#vk-ok', 303)
  } catch {
    return reply.redirect(failed, 303)
  }
})

app.post<{ Body: { owner?: unknown } }>('/api/auth/logout', async (req, reply) => {
  const token = authorization(req)
  const user = await identify(token)
  if (user && req.body?.owner !== undefined && req.body.owner !== user.id)
    return reply.code(403).send({ error: 'owner' })
  if (token) await db.query('DELETE FROM sessions WHERE digest=$1', [tokenHash(token)])
  if (!req.headers.authorization)
    reply.clearCookie(cookieName, { path: '/', secure, httpOnly: true, sameSite: 'lax' })
  return { ok: true }
})

app.put<{ Params: { id: string }; Body: { owner?: unknown; revision?: number; game?: unknown } }>(
  '/api/saves/:id',
  async (req, reply) => {
    const user = await identify(authorization(req))
    if (!user) return reply.code(401).send({ error: 'session' })
    const { owner, revision, game } = req.body ?? {}
    if (owner !== user.id) return reply.code(403).send({ error: 'owner' })
    const story = findStory(req.params.id)
    const validated = story?.restore(JSON.stringify(game))
    if (
      !validated ||
      typeof revision !== 'number' ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      revision > 2147483646
    )
      return reply.code(400).send({ error: 'save' })
    const result = await writeSave(user.id, validated, revision)
    return reply.code(result.status).send({ save: result.save })
  },
)

await app.register(files, {
  root: resolve('dist'),
  setHeaders(res) {
    res.header('Cache-Control', 'no-cache')
  },
})
await migrate()
app.addHook('onClose', async () => db.end())
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    app.close().catch(() => {
      console.error('Не удалось завершить работу сервера')
      process.exitCode = 1
    })
  })
const address = await app.listen({
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 4173),
})
console.log('Lunaria запущена', address)
