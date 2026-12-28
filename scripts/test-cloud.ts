import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { firstStory } from '../src/catalog.ts'

// У стенда свои имена проекта, образов, сети и томов. Файлы .env рабочей игры не нужны.
const project = 'lunaria-test-' + randomUUID().slice(0, 12)
const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const address = server.address()
assert(address && typeof address === 'object')
const port = String(address.port)
await new Promise<void>((resolve) => {
  server.close(() => resolve())
})
const origin = 'http://127.0.0.1:' + port
const env = {
  ...process.env,
  LUNARIA_PORT: port,
  LUNARIA_LAB_PORT: port,
  VK_APP_ID: '',
  VK_APP_SECRET: '',
  VK_ID_CLIENT_ID: '',
  PUBLIC_ORIGIN: '',
  COOKIE_SECURE: 'false',
  COMPOSE_PROFILES: '',
}
const base = ['compose', '--env-file', '/dev/null', '-p', project, '-f', 'compose.yaml']
function compose(...args: string[]) {
  execFileSync('docker', [...base, ...args], { env, stdio: 'inherit' })
}
const inContainer = (service: string, ...args: string[]) =>
  execFileSync('docker', [...base, 'exec', '-T', service, ...args], {
    env,
    encoding: 'utf8',
  }).trim()

// После пересоздания контейнера его старое HTTP-соединение уже закрыто.
const headers = { 'content-type': 'application/json', 'x-lunaria': '1', connection: 'close' }
const register = (path: string, payload: unknown) =>
  fetch(origin + '/api/auth/' + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })

try {
  compose('up', '--build', '-d', '--wait', '--wait-timeout', '110')
  assert.equal((await fetch(origin + '/api/health', { headers })).status, 200)
  assert.equal((await register('vk', {})).status, 503)
  assert.equal((await register('vkid/start', {})).status, 503)
  assert.equal(inContainer('app', 'id', '-un'), 'node')
  assert.equal(inContainer('db', 'id', '-un'), 'postgres')
  assert.equal(
    inContainer('db', 'psql', '-U', 'lunaria', '-d', 'lunaria', '-Atqc', 'SHOW listen_addresses'),
    '',
  )
  assert.equal(
    inContainer('db', 'psql', '-U', 'lunaria', '-d', 'lunaria', '-Atqc', 'SHOW is_superuser'),
    'off',
  )
  inContainer(
    'app',
    'sh',
    '-ec',
    'test ! -e /app/.local && test ! -e /app/.env && test ! -e /app/tests && test ! -w /app',
  )
  const created = await register('register', { login: 'demo_reader', password: randomUUID() })
  assert.equal(created.status, 200)
  const owner = (await created.json()).user.id
  const cookie = created.headers.get('set-cookie')!.split(';')[0]!
  const game = firstStory.advance(firstStory.begin())
  const saved = await fetch(origin + '/api/saves/' + game.storyId, {
    method: 'PUT',
    headers: { ...headers, cookie },
    body: JSON.stringify({ owner, game, revision: 0 }),
  })
  assert.equal(saved.status, 200)
  console.log('Проверены запуск без VK, изоляция базы и первая запись.')
  compose('stop', 'db')
  assert.equal((await fetch(origin + '/api/health', { headers })).status, 503)
  assert.equal((await fetch(origin + '/', { headers })).status, 200)
  compose('up', '--no-build', '-d', '--wait', '--wait-timeout', '110')
  const profile = () =>
    fetch(origin + '/api/profile', { headers: { ...headers, cookie } }).then((reply) =>
      reply.json(),
    )
  assert.deepEqual((await profile()).saves[0].game, game)
  compose('down')
  compose(
    '-f',
    'tests/cloud/compose.fixture.yaml',
    'up',
    '--no-build',
    '-d',
    '--wait',
    '--wait-timeout',
    '110',
  )
  const restored = await profile()
  assert.equal(restored.user.id, owner)
  assert.deepEqual(restored.saves[0].game, game)
  assert.equal(restored.saves[0].revision, 1)
  console.log('Проверены восстановление связи, сохранность сессии и данных при пересоздании.')
  const browsers = process.argv.includes('--webkit') ? ['--project=webkit'] : ['--project=chromium']
  execFileSync(
    'node_modules/.bin/playwright',
    ['test', '-c', 'playwright.cloud.config.ts', ...browsers],
    { env, stdio: 'inherit' },
  )
  inContainer(
    'db',
    'sh',
    '-ec',
    `
    pg_dump -U postgres -Fc -d lunaria -f /tmp/test.dump
    createdb -U postgres restore_test
    pg_restore -U postgres -d restore_test --exit-on-error /tmp/test.dump
  `,
  )
  const copy = inContainer(
    'db',
    'psql',
    '-U',
    'postgres',
    '-d',
    'restore_test',
    '-Atqc',
    "SELECT game FROM lunaria.saves JOIN lunaria.readers ON reader_id=id WHERE login='demo_reader'",
  )
  assert.deepEqual(JSON.parse(copy), game)
  console.log('Копия восстановлена в отдельную базу. Путь и открытия совпали.')
} finally {
  compose('down', '--volumes', '--rmi', 'local', '--remove-orphans')
}
