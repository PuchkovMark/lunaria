// Только для отдельного стенда. Запросы к VK остаются внутри процесса.
import { createHash } from 'node:crypto'
const original = globalThis.fetch
globalThis.fetch = async (input, options) => {
  const url = new URL(input)
  if (url.hostname === '127.0.0.1') return original(input, options)
  if (url.origin !== 'https://id.vk.ru' || options.method !== 'POST') throw new Error('external')
  const values = Object.fromEntries(options.body)
  const rejected = () => Response.json({ error: 'fixture' }, { status: 400 })
  if (values.client_id !== '126374') return rejected()
  if (url.pathname === '/oauth2/auth') {
    const challenge = createHash('sha256').update(values.code_verifier).digest('base64url')
    if (
      values.grant_type !== 'authorization_code' ||
      values.code !== 'ok-' + challenge ||
      values.device_id !== 'test-device' ||
      !values.redirect_uri.endsWith('/api/auth/vkid/callback')
    )
      return rejected()
    return Response.json({
      access_token: 'test-provider-token',
      user_id: 54321,
      state: values.state,
    })
  }
  if (url.pathname === '/oauth2/user_info' && values.access_token === 'test-provider-token')
    return Response.json({ user: { user_id: '54321' } })
  return rejected()
}
