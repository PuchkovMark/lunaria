const params = new URLSearchParams(location.search)
export const inVK = params.has('vk_app_id') && params.has('vk_platform')

export async function connectVK() {
  if (!inVK) return
  const { default: bridge } = await import('@vkontakte/vk-bridge')
  if (!bridge.isEmbedded()) return
  await bridge.send('VKWebAppInit')
}

export async function cacheEpisode() {
  if (inVK || !import.meta.env.PROD || !('serviceWorker' in navigator)) return false
  const registration = await navigator.serviceWorker.register('/sw.js')
  const worker = registration.installing ?? registration.waiting
  if (!worker) return !!registration.active
  return new Promise<boolean>((resolve) => {
    const check = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', check)
        resolve(worker.state === 'activated')
      }
    }
    worker.addEventListener('statechange', check)
    check()
  })
}

export interface InstallEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>
}
