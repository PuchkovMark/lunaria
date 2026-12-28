import { Account, AccountLink } from '../cloud/Account.tsx'
import { cloudEnabled, description } from '../cloud/sync.ts'
import { Options } from '../device/Options.tsx'
import type { Device } from '../device/useDevice.ts'
import type { Progress } from '../engine.ts'
import { About } from '../library/About.tsx'
import { Gallery } from '../library/Gallery.tsx'
import { Chapters } from '../library/Library.tsx'
import { confirmRestart, type Restart } from '../library/status.ts'
import { Journal } from '../reader/Journal.tsx'
import { Modal } from '../ui/Modal.tsx'
import type { GameNavigation } from './useNavigation.ts'
import type { ReadingProgress } from './useProgress.ts'

const titles = {
  account: 'Сохранения',
  about: 'Об истории',
  gallery: 'Галерея',
  settings: 'Настройки',
  chapters: 'Главы',
  replayChapter: 'Пройти главу заново?',
  restart: 'Начать заново?',
}

type PanelProps = {
  nav: GameNavigation
  device: Device
  progress: ReadingProgress
  go: (next: Progress) => void
  play: () => void
  playMovie: (id: string) => void
}

export function Panels({ nav, device, progress, go, play, playMovie }: PanelProps) {
  const { panel, home, screen, open } = nav
  if (!panel) return null
  const story = screen.kind === 'catalog' ? undefined : screen.story
  const { cloud, account, guest, game, warn } = progress
  const { prefs, change, prompt, offline, motionReduced } = device
  const owner = account.user?.id
  const restart = typeof panel === 'object' ? panel : null
  function closePanel() {
    if (!account.changing) nav.close()
  }
  function confirm(request: Restart) {
    const next = story && confirmRestart(story, game, owner, request)
    if (next) return go(next)
    open(null)
    warn('Прохождение изменилось. Проверьте его перед повтором.')
  }
  return (
    <Modal
      key={panel === 'account' ? 'account' : 'game'}
      title={
        typeof panel === 'object'
          ? panel.from === 'chapters'
            ? titles.replayChapter
            : titles.restart
          : panel === 'journal'
            ? (story?.journal ?? 'Дневник')
            : titles[panel]
      }
      wide={panel === 'gallery'}
      close={closePanel}
    >
      {panel === 'account' && <Account key={account.user?.id} cloud={cloud} guest={guest} />}
      {cloudEnabled && panel === 'settings' && home && (
        <AccountLink cloud={cloud} open={() => open('account')} />
      )}
      {cloudEnabled && panel === 'settings' && !home && account.user && (
        <p className="fine">
          {description(account)}. Управление аккаунтом доступно в главном меню.
        </p>
      )}
      {panel === 'about' && story && <About story={story} />}
      {panel === 'gallery' && story && <Gallery story={story} game={game} play={playMovie} />}
      {panel === 'settings' && (
        <Options
          prefs={prefs}
          change={change}
          prompt={prompt}
          offline={offline}
          motionReduced={motionReduced}
        />
      )}
      {panel === 'journal' && story && game && (
        <Journal
          story={story}
          game={game}
          go={go}
          focusRestart={nav.returnFocus === 'journal'}
          restart={() => open({ from: 'journal', game, owner })}
        />
      )}
      {panel === 'chapters' && story && (
        <Chapters
          story={story}
          game={game}
          play={play}
          focusIndex={typeof nav.returnFocus === 'number' ? nav.returnFocus : undefined}
          restart={(index) => {
            if (game) open({ from: 'chapters', index, game, owner })
          }}
        />
      )}
      {restart && story && (
        <>
          <p>
            {story.isPrevious(restart.game, restart.from === 'chapters' ? restart.index : 0) &&
              'Откроется расширенная версия с новыми сценами. '}
            {restart.from === 'chapters'
              ? 'Начать главу «' +
                story.chapters[restart.index]!.title +
                '» с начала? Решения в ней и последующих главах будут отменены.'
              : 'История «' +
                story.title +
                '» начнётся с первой главы «' +
                story.chapters[0]!.title +
                '». Ваши решения будут отменены.'}{' '}
            Галерея сохранится.
          </p>
          <div className="actions">
            <button className="outline" onClick={closePanel} autoFocus>
              Отмена
            </button>
            <button className="link" onClick={() => confirm(restart)}>
              {restart.from === 'chapters' ? 'Пройти заново' : 'Начать заново'}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
