import type { ReactNode } from 'react'
import {
  ArrowLeft,
  History,
  Maximize,
  Minimize,
  Settings2,
  UserRound,
  UserRoundCheck,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { User } from '../cloud/model.ts'
import { cloudEnabled } from '../cloud/sync.ts'
import type { Device } from '../device/useDevice.ts'
import type { GameNavigation } from './useNavigation.ts'

function Control({
  label,
  click,
  children,
}: {
  label: string
  click: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className="round" aria-label={label} title={label} onClick={click}>
      {children}
    </button>
  )
}

type HeaderProps = { nav: GameNavigation; device: Device; user: User | null; isMovie: boolean }

export function Header({ nav, device, user, isMovie }: HeaderProps) {
  const { screen, home, open, back: toMenu } = nav
  const { playing, change, full, canFull, toggleFull } = device
  return (
    <header className={home && cloudEnabled ? 'with-account' : ''}>
      {screen.kind === 'catalog' ? (
        <div className="brand">
          <img src="/icons/luna.svg" alt="" />
          Lunaria
        </div>
      ) : screen.kind === 'cover' ? (
        <button className="all-stories" onClick={toMenu}>
          <ArrowLeft /> Все истории
        </button>
      ) : (
        <div className="controls">
          <Control
            label={screen.kind === 'replay' ? 'Вернуться в галерею' : 'В главное меню'}
            click={toMenu}
          >
            <ArrowLeft />
          </Control>
          {!isMovie && (
            <Control label={screen.story.journal} click={() => open('journal')}>
              <History />
            </Control>
          )}
        </div>
      )}
      <div className="controls">
        {home && cloudEnabled && (
          <Control label="Аккаунт" click={() => open('account')}>
            {user ? <UserRoundCheck /> : <UserRound />}
          </Control>
        )}
        <Control
          label={playing ? 'Выключить звук' : 'Включить звук'}
          click={() => change({ muted: playing })}
        >
          {playing ? <Volume2 /> : <VolumeX />}
        </Control>
        {canFull && (
          <Control
            label={full ? 'Выйти из полноэкранного режима' : 'На весь экран'}
            click={toggleFull}
          >
            {full ? <Minimize /> : <Maximize />}
          </Control>
        )}
        <Control label="Настройки" click={() => open('settings')}>
          <Settings2 />
        </Control>
      </div>
    </header>
  )
}
