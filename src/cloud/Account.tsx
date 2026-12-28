import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  ChevronRight,
  Cloud as CloudIcon,
  CloudOff,
  LogOut,
  RefreshCw,
} from 'lucide-react'
import { catalog, findStory } from '../catalog.ts'
import type { Progress } from '../engine.ts'
import { inVK } from '../device/platform.ts'
import { Cloud, conflict, description, dirty } from './sync.ts'
import './account.css'

const messages: Record<string, string> = {
  taken: 'Этот логин уже занят. Попробуйте другой.',
  invalid: 'Не удалось войти. Проверьте логин и пароль.',
  credentials: 'Логин должен содержать от 3 до 32 символов, пароль — от 10 до 128.',
  vk_disabled: 'Вход через VK на этом сервере пока не настроен. Можно играть гостем.',
  vk_invalid: 'Не удалось подтвердить вход. Откройте игру в VK заново.',
  limit: 'Слишком много попыток. Повторите через минуту.',
  version: 'Обновите игру, чтобы загрузить сохранения.',
}

export function AccountLink({ cloud, open }: { cloud: Cloud; open: () => void }) {
  const state = cloud.snapshot()
  return (
    <button className="cloud-link" onClick={open}>
      {state.connection === 'offline' ? <CloudOff /> : <CloudIcon />}
      <span>
        Облачные сохранения<small>{description(state)}</small>
      </span>
      <ChevronRight />
    </button>
  )
}

function checkpoint(game: Progress) {
  const story = findStory(game.storyId)!
  const scene = story.current(game)
  const label = 'title' in scene ? scene.title : scene.text
  return (
    'Глава ' +
    (story.chapterIndex(game) + 1) +
    ' · ' +
    (label.length > 78 ? label.slice(0, 77) + '…' : label)
  )
}

type Props = { cloud: Cloud; guest: Record<string, Progress | null> }

export function Account({ cloud, guest }: Props) {
  const [register, setRegister] = useState(false)
  const [error, setError] = useState('')
  const notice = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (error) notice.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  const state = cloud.snapshot()
  const { user, slots, connection, changing } = state
  const disputed = conflict(state)
  const other = disputed?.alternative ?? disputed?.conflict?.game
  const expired = connection === 'expired'
  const busy = changing || connection === 'checking'
  const empty = Object.keys(slots).length === 0
  const guestGames = Object.values(guest).filter(Boolean).length

  function act(action: () => Promise<void>) {
    setError('')
    action().catch((e: unknown) => {
      const detail = e instanceof Error ? messages[e.message] : null
      setError(detail ?? 'Нет связи с сервером. Проверьте подключение и попробуйте снова.')
    })
  }

  return (
    <div className="account">
      {user && (
        <>
          <p className="reader-name">{user.name}</p>
          <p className="fine" role="status">
            {description(state)}
          </p>
          {state.cacheFailed && (
            <p role="alert" className="fine">
              Не удалось записать копию в браузер. Перед закрытием дождитесь синхронизации.
            </p>
          )}
          {connection === 'offline' && (
            <p className="fine">
              Можно продолжать чтение. Когда связь вернётся, игра отправит изменения.
            </p>
          )}
          {expired && (
            <p className="fine">
              Войдите в тот же аккаунт, чтобы отправить сохранения с устройства.
            </p>
          )}
        </>
      )}
      {state.vkFailed && (
        <p role="alert" className="fine">
          Вход через VK не завершён. Можно попробовать ещё раз.
        </p>
      )}
      {(!user || expired) && !register && (!user || user.kind === 'vk') && (
        <>
          {!expired && (
            <p className="fine">Войдите, чтобы продолжить чтение на другом устройстве.</p>
          )}
          <button
            disabled={busy}
            className="outline vk-login"
            onClick={() => act(() => cloud.startVK())}
          >
            Войти через VK
          </button>
        </>
      )}
      {(!user || expired) && !inVK && user?.kind !== 'vk' && (
        <>
          {register && (
            <p className="fine">
              Гостевые сохранения останутся в этом браузере. Их можно скопировать после регистрации.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              act(() =>
                cloud.signIn(
                  register ? 'register' : 'login',
                  String(data.get('login')),
                  String(data.get('password')),
                ),
              )
            }}
          >
            <label>
              Логин
              <input
                name="login"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                pattern="[a-zA-Z0-9_]{3,32}"
                minLength={3}
                maxLength={32}
                title="От 3 до 32 латинских букв, цифр или знаков подчёркивания"
                defaultValue={user?.name}
                readOnly={expired}
              />
            </label>
            {register && <small>От 3 до 32 символов. Латиница, цифры и знак подчёркивания.</small>}
            <label>
              Пароль
              <input
                name="password"
                type="password"
                autoComplete={register ? 'new-password' : 'current-password'}
                required
                minLength={10}
                maxLength={128}
                placeholder={register ? 'От 10 символов' : undefined}
              />
            </label>
            <button disabled={busy} className="outline">
              {changing ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}
            </button>
          </form>
          {!expired && (
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setRegister(!register)
                setError('')
              }}
            >
              {register ? 'У меня есть аккаунт' : 'Создать аккаунт'}
            </button>
          )}
        </>
      )}
      {user && !expired && (
        <>
          {disputed && other ? (
            <section className="divergence">
              <h3>{findStory(disputed.game.storyId)?.title}</h3>
              <p className="fine">
                Пути разошлись. Какой продолжить? Открытия из обеих версий останутся в галерее.
              </p>
              <button
                className="outline"
                disabled={busy}
                onClick={() => cloud.resolve(disputed.game.storyId, 'local')}
              >
                {disputed.alternative ? 'Текущий путь' : 'Оставить с устройства'}
                <small>{checkpoint(disputed.game)}</small>
              </button>
              <button
                className="outline"
                disabled={busy}
                onClick={() => cloud.resolve(disputed.game.storyId, 'remote')}
              >
                {disputed.alternative ? 'Другой путь с устройства' : 'Загрузить с сервера'}
                <small>{checkpoint(other)}</small>
              </button>
            </section>
          ) : empty ? (
            <div className="empty-cloud">
              <p className="fine">В аккаунте пока нет сохранений.</p>
              {guestGames > 0 && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => cloud.importGuest(guest)}
                >
                  Скопировать прогресс гостя
                </button>
              )}
            </div>
          ) : (
            <ul>
              {catalog.map((story) => {
                const saved = slots[story.id]
                return (
                  saved && (
                    <li key={story.id}>
                      <BookOpen />
                      <span>
                        {story.title}
                        <small>{checkpoint(saved.game)}</small>
                      </span>
                    </li>
                  )
                )
              })}
            </ul>
          )}
          <button className="link" disabled={busy} onClick={() => act(() => cloud.sync())}>
            <RefreshCw />
            Синхронизировать
          </button>
        </>
      )}
      {user && (
        <button
          className="link"
          disabled={busy || (!expired && dirty(state))}
          onClick={() => act(() => cloud.signOut())}
        >
          <LogOut />
          {expired ? 'Вернуться к гостю' : 'Выйти из аккаунта'}
        </button>
      )}
      {error && (
        <p role="alert" className="fine" ref={notice}>
          {error}
        </p>
      )}
    </div>
  )
}
