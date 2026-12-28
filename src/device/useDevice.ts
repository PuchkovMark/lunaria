import { useEffect, useState } from 'react'
import type { Mood } from '../story.ts'
import { Soundscape } from './audio.ts'
import { cacheEpisode, inVK, type InstallEvent } from './platform.ts'
import { saveSettings, type Settings } from './storage.ts'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export function useDevice(initial: Settings, mood: Mood | null, warn: (message: string) => void) {
  const [prefs, setPrefs] = useState(initial)
  const [motionReduced, reduce] = useState(reduced.matches)
  const [hidden, setHidden] = useState(document.hidden)
  const [full, setFull] = useState(false)
  const [prompt, install] = useState<InstallEvent | null>(null)
  const [offline, setOffline] = useState('Загружаем истории для игры без интернета…')
  const [sound] = useState(() => new Soundscape())
  const [started, setStarted] = useState(false)
  function audioError() {
    warn('Не удалось включить звук. Проверьте доступ к аудио и попробуйте снова.')
  }
  function enable() {
    if (!started)
      void sound
        .start()
        .then(() => setStarted(true))
        .catch(audioError)
  }
  function change(values: Partial<Settings>) {
    const updated = { ...prefs, ...values }
    if (values.muted === false) enable()
    setPrefs(updated)
    if (!saveSettings(updated)) warn('Не удалось сохранить настройки браузера.')
  }
  function installGame() {
    if (!prompt) return
    install(null)
    void prompt.prompt().catch(() => warn('Для установки откройте меню браузера.'))
  }
  useEffect(() => {
    if (started) sound.mix(mood, prefs)
  }, [started, sound, mood, prefs])
  useEffect(() => {
    const visibility = () => {
      setHidden(document.hidden)
      void sound.visibility(document.hidden).catch(audioError)
    }
    const fullscreen = () => setFull(!!document.fullscreenElement)
    const motion = () => reduce(reduced.matches)
    const canInstall = (e: Event) => {
      e.preventDefault()
      install(e as InstallEvent)
    }
    const installed = () => install(null)
    document.addEventListener('fullscreenchange', fullscreen)
    document.addEventListener('visibilitychange', visibility)
    reduced.addEventListener('change', motion)
    window.addEventListener('beforeinstallprompt', canInstall)
    window.addEventListener('appinstalled', installed)
    void cacheEpisode()
      .then((ok) =>
        setOffline(
          ok
            ? 'Все истории доступны без интернета.'
            : 'Эта версия работает только при подключении к серверу.',
        ),
      )
      .catch(() =>
        setOffline(
          'Не удалось сохранить истории офлайн. Перезагрузите страницу при подключении к сети.',
        ),
      )
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen)
      document.removeEventListener('visibilitychange', visibility)
      reduced.removeEventListener('change', motion)
      window.removeEventListener('beforeinstallprompt', canInstall)
      window.removeEventListener('appinstalled', installed)
    }
  }, [sound])

  function toggleFull() {
    const request = full ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    request.catch(() => warn('Полноэкранный режим недоступен.'))
  }
  return {
    prefs,
    change,
    hidden,
    sound,
    enable,
    motionReduced,
    offline,
    full,
    toggleFull,
    canFull: document.fullscreenEnabled && !inVK,
    playing: started && !prefs.muted,
    still: prefs.still || motionReduced,
    prompt: prompt ? installGame : null,
  }
}
export type Device = ReturnType<typeof useDevice>
