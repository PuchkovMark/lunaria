import { createHash } from 'node:crypto'
import { newToken } from './auth.ts'

export const callbackPath = '/api/auth/vkid/callback'
const provider = 'https://id.vk.ru'

export function vkConfig(client: string, origin: string) {
  if (!client && !origin) return null
  if (!/^[1-9]\d+$/.test(client) || !origin)
    throw new Error('Для VK ID задайте VK_ID_CLIENT_ID и PUBLIC_ORIGIN.')
  const site = new URL(origin)
  const localhost = ['localhost', '127.0.0.1'].includes(site.hostname) && site.protocol === 'http:'
  if ((!localhost && site.protocol !== 'https:') || site.origin !== origin.replace(/\/$/, '')) {
    throw new Error('PUBLIC_ORIGIN должен быть адресом сайта с HTTPS без пути и параметров.')
  }
  return { client, redirect: site.origin + callbackPath }
}
type Config = NonNullable<ReturnType<typeof vkConfig>>

export function beginVK(config: Config) {
  const state = newToken()
  const verifier = newToken()
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.client,
    redirect_uri: config.redirect,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  })
  return { state, verifier, url: provider + '/authorize?' + params }
}

async function post(path: string, values: Record<string, string>) {
  const response = await fetch(provider + '/oauth2/' + path, {
    method: 'POST',
    body: new URLSearchParams(values),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('vk_exchange')
  const data = await response.json()
  if (!data || data.error) throw new Error('vk_exchange')
  return data
}

export async function exchangeVK(
  config: Config,
  code: string,
  device: string,
  state: string,
  verifier: string,
) {
  const token = await post('auth', {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: config.redirect,
    client_id: config.client,
    device_id: device,
    state,
  })
  if (!token.access_token || token.state !== state) throw new Error('vk_exchange')
  const profile = await post('user_info', {
    client_id: config.client,
    access_token: token.access_token,
  })
  const id = String(profile.user?.user_id)
  if (!/^[1-9]\d{0,18}$/.test(id) || (token.user_id != null && id !== String(token.user_id)))
    throw new Error('vk_profile')
  return id
}
