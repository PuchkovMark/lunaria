import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
export const newToken = () => randomBytes(32).toString('base64url')

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('base64url')
  return ['scrypt1', salt, (await derive(password, salt)).toString('base64url')].join('$')
}

export async function acceptsPassword(password: string, stored: string | null) {
  const [format, salt, encoded] = stored?.split('$') ?? []
  const key = await derive(password, salt || 'missing')
  const expected = Buffer.from(encoded ?? '', 'base64url')
  return format === 'scrypt1' && key.length === expected.length && timingSafeEqual(key, expected)
}

// https://github.com/VKCOM/vk-apps-launch-params/blob/master/examples/node.js
export function verifyLaunch(
  query: string,
  appId: string,
  secret: string,
  now = Math.floor(Date.now() / 1000),
) {
  if (!appId || !secret || query.length > 8192) return null
  const params = new URLSearchParams(query)
  const id = params.get('vk_user_id')
  const timestamp = Number(params.get('vk_ts'))
  const signature = params.get('sign')
  if (
    !id ||
    !/^[1-9]\d{0,18}$/.test(id) ||
    params.get('vk_app_id') !== appId ||
    !params.get('vk_platform') ||
    !Number.isSafeInteger(timestamp) ||
    timestamp < now - 600 ||
    timestamp > now + 60 ||
    !signature ||
    !/^[\w-]{43}$/.test(signature) ||
    params.getAll('sign').length !== 1
  )
    return null
  const keys = Array.from(params.keys())
    .filter((k) => k.startsWith('vk_'))
    .sort()
  if (new Set(keys).size !== keys.length || keys.some((k) => !/^vk_\w+$/.test(k))) return null
  const message = keys.map((key) => key + '=' + encodeURIComponent(params.get(key)!)).join('&')
  const expected = createHmac('sha256', secret).update(message).digest('base64url')
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? id : null
}
